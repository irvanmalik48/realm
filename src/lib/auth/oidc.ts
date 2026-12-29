import "server-only";

import * as client from "openid-client";
import { env } from "@/env";
import { getApiBase } from "@/lib/auth/backend";
import type { Session } from "@/lib/auth/session";
import {
  isPrivateChannel,
  type Visitor,
  visitorHeaders,
} from "@/lib/security/visitor";

// How long an expired session survives failed refreshes, e.g. while realm-api restarts
const OUTAGE_GRACE_MS = 10 * 60_000;

let configPromise: Promise<client.Configuration> | null = null;

const issuerUrl = () => (env.OIDC_ISSUER || getApiBase()).replace(/\/+$/, "");

export function appUrl(): string {
  return (
    env.NEXT_PUBLIC_SITE_URL ||
    (env.NODE_ENV === "production"
      ? "https://irvanma.eu.org"
      : "http://localhost:3000")
  ).replace(/\/+$/, "");
}

/** The site's OIDC client configuration, discovered once per server instance. */
export function oidcConfig(): Promise<client.Configuration> {
  if (!configPromise) {
    if (!env.SITE_CLIENT_SECRET) {
      return Promise.reject(
        new Error("SITE_CLIENT_SECRET must be set to sign in through realm-api"),
      );
    }
    const issuer = new URL(issuerUrl());
    configPromise = client
      .discovery(
        issuer,
        env.SITE_CLIENT_ID,
        { id_token_signed_response_alg: "EdDSA" },
        client.ClientSecretBasic(env.SITE_CLIENT_SECRET),
        issuer.protocol === "http:"
          ? { execute: [client.allowInsecureRequests] }
          : undefined,
      )
      .catch((error: unknown) => {
        configPromise = null;
        throw error;
      });
  }
  return configPromise;
}

/**
 * The same configuration for a token request made for one visitor. It is a copy, so the
 * visitor's address cannot end up on somebody else's request.
 */
export async function oidcConfigFor(
  visitor: Visitor,
): Promise<client.Configuration> {
  const shared = await oidcConfig();
  const config = new client.Configuration(
    shared.serverMetadata(),
    env.SITE_CLIENT_ID,
    { id_token_signed_response_alg: "EdDSA" },
    client.ClientSecretBasic(env.SITE_CLIENT_SECRET),
  );
  const issuer = new URL(issuerUrl());
  if (issuer.protocol === "http:") client.allowInsecureRequests(config);
  if (isPrivateChannel(issuer)) {
    const extra = visitorHeaders(visitor);
    // openid-client never follows redirects on these requests
    config[client.customFetch] = (url, options) =>
      fetch(url, {
        ...options,
        headers:
          new URL(url).origin === issuer.origin
            ? { ...options.headers, ...extra }
            : options.headers,
      } as RequestInit);
  }
  return config;
}

export const redirectUri = () => `${appUrl()}/auth/callback`;
/** Where realm-api sends the browser after signing out. */
export const signedOutUri = () => `${appUrl()}/`;

type TokenSet = client.TokenEndpointResponse &
  client.TokenEndpointResponseHelpers;

export function sessionFromTokens(
  tokens: TokenSet,
  previous?: Session,
): Session {
  const sub = tokens.claims()?.sub ?? previous?.sub;
  if (!sub) throw new Error("token response carried no subject");
  return {
    sub,
    accessToken: tokens.access_token,
    accessTokenExpiresAt: Date.now() + (tokens.expiresIn() ?? 300) * 1000,
    refreshToken: tokens.refresh_token ?? previous?.refreshToken,
    idToken: tokens.id_token ?? previous?.idToken ?? "",
  };
}

/**
 * Exchanges the refresh token. Returns null when the grant is no longer valid. When
 * realm-api cannot be reached, the session comes back unchanged for a while, so that a
 * brief outage does not sign anyone out.
 */
export async function refreshSession(
  session: Session,
  visitor: Visitor,
): Promise<Session | null> {
  if (!session.refreshToken) return null;
  try {
    const tokens = await client.refreshTokenGrant(
      await oidcConfigFor(visitor),
      session.refreshToken,
    );
    return sessionFromTokens(tokens, session);
  } catch (error) {
    const refused =
      error instanceof client.ResponseBodyError &&
      error.status < 500 &&
      error.status !== 429;
    const outlived =
      Date.now() > session.accessTokenExpiresAt + OUTAGE_GRACE_MS;
    return refused || outlived ? null : session;
  }
}
