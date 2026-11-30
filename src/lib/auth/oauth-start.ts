import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  backendPost,
  getPublicApiBase,
  OAUTH_NONCE_COOKIE,
  SESSION_COOKIE,
  setShortLivedCookie,
} from "@/lib/auth/backend";

/**
 * Starts an OAuth flow. A random nonce is stored in an HttpOnly cookie on this site and sent to
 * the backend, which binds the resulting exchange code to it. When the user is signed in, a
 * short-lived link ticket (not the session token) authorizes linking the provider.
 */
export async function startOAuth(
  req: NextRequest,
  provider: "google" | "github",
): Promise<NextResponse> {
  const url = new URL(`${getPublicApiBase()}/v1/auth/${provider}`);

  const nonce = randomBytes(24).toString("base64url");
  url.searchParams.set("nonce", nonce);

  const session = req.cookies.get(SESSION_COOKIE)?.value;
  if (session) {
    const ticket = await backendPost("/v1/auth/oauth/link-ticket", undefined, session);
    const value = ticket?.status === 200 ? ticket.data?.ticket : undefined;
    if (typeof value === "string" && value) {
      url.searchParams.set("link", value);
    }
  }

  const res = NextResponse.redirect(url.toString());
  setShortLivedCookie(res, OAUTH_NONCE_COOKIE, nonce);
  return res;
}
