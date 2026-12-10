import { NextResponse } from "next/server";
import * as client from "openid-client";
import { oidcConfig, redirectUri } from "@/lib/auth/oidc";
import {
  cookieOptions,
  FLOW_COOKIE,
  FLOW_MAX_AGE,
  safeReturnTo,
  seal,
} from "@/lib/auth/session";

// Starts sign-in through realm-api. PKCE, state and nonce are kept in a short-lived
// encrypted cookie and checked again in /auth/callback.
export async function GET(request: Request) {
  const returnTo = safeReturnTo(
    new URL(request.url).searchParams.get("returnTo"),
  );
  const codeVerifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();

  const authorizationUrl = client.buildAuthorizationUrl(await oidcConfig(), {
    redirect_uri: redirectUri(),
    scope: "openid profile email offline_access",
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set(
    FLOW_COOKIE,
    await seal({ codeVerifier, state, nonce, returnTo }, FLOW_MAX_AGE),
    cookieOptions(FLOW_MAX_AGE),
  );
  return response;
}
