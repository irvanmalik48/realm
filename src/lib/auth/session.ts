import "server-only";

import { EncryptJWT, jwtDecrypt } from "jose";
import { env } from "@/env";

// The site signs in through realm-api's OpenID Connect provider. The refresh and ID tokens live
// in an encrypted HttpOnly cookie; the current access token is also mirrored into the
// HttpOnly "realm_auth_token" cookie that API routes already forward to realm-api.
// src/proxy.ts keeps the two in step and refreshes the access token before it expires.

export type Session = {
  sub: string;
  accessToken: string;
  accessTokenExpiresAt: number;
  refreshToken?: string;
  idToken: string;
};

export type LoginFlow = {
  codeVerifier: string;
  state: string;
  nonce: string;
  returnTo: string;
};

export const SESSION_COOKIE = "realm_site_session";
export const FLOW_COOKIE = "realm_site_flow";
export const ACCESS_COOKIE = "realm_auth_token";

export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
export const FLOW_MAX_AGE = 10 * 60;

export const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge,
});

function key(): Uint8Array {
  if (!env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET must be set to sign in through realm-api");
  }
  return Uint8Array.from(
    env.SESSION_SECRET.match(/../g)?.map((byte) => Number.parseInt(byte, 16)) ??
      [],
  );
}

export async function seal(
  payload: Session | LoginFlow,
  maxAge: number,
): Promise<string> {
  return new EncryptJWT({ data: payload })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime(`${maxAge}s`)
    .encrypt(key());
}

export async function unseal<T extends Session | LoginFlow>(
  value: string | undefined,
): Promise<T | null> {
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, key());
    return (payload.data as T) ?? null;
  } catch {
    return null;
  }
}

/** Only same-origin paths may be used as a post-login destination. */
export function safeReturnTo(value: string | null | undefined): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return "/";
  }
  return value;
}

/** The access token cookie lives only as long as the token itself. */
export const accessCookieMaxAge = (session: Session) =>
  Math.max(0, Math.floor((session.accessTokenExpiresAt - Date.now()) / 1000));
