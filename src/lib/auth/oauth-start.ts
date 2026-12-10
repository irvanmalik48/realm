import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import {
  backendPost,
  getPublicApiBase,
  OAUTH_NONCE_COOKIE,
  SESSION_COOKIE,
  setShortLivedCookie,
} from "@/lib/auth/backend";

/**
 * Links Google or GitHub to the signed-in account. Signing in with a provider now happens
 * at Realm Accounts, so a visitor without a session is sent there instead. A short-lived
 * link ticket (not the session token) authorizes linking, and a random nonce in an
 * HttpOnly cookie binds the result to this browser.
 */
export async function startOAuth(
  req: NextRequest,
  provider: "google" | "github",
): Promise<NextResponse> {
  const session = req.cookies.get(SESSION_COOKIE)?.value;
  if (!session) {
    return NextResponse.redirect(new URL("/auth/sign-in", req.url));
  }

  const ticket = await backendPost(
    "/v1/auth/oauth/link-ticket",
    undefined,
    session,
  );
  const value = ticket?.status === 200 ? ticket.data?.ticket : undefined;
  if (typeof value !== "string" || !value) {
    return NextResponse.redirect(new URL("/settings?error=link_failed", req.url));
  }

  const url = new URL(`${getPublicApiBase()}/v1/auth/${provider}`);
  const nonce = randomBytes(24).toString("base64url");
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("link", value);

  const res = NextResponse.redirect(url.toString());
  setShortLivedCookie(res, OAUTH_NONCE_COOKIE, nonce);
  return res;
}
