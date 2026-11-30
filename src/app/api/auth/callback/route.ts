import { NextRequest, NextResponse } from "next/server";
import {
  backendPost,
  clearCookie,
  OAUTH_NONCE_COOKIE,
  PENDING_2FA_COOKIE,
  safeRedirectPath,
  setSessionCookie,
  setShortLivedCookie,
} from "@/lib/auth/backend";

// OAuth return leg. The backend redirects here with a one-time exchange code (never a session
// token). The code is only redeemable together with the nonce this browser stored when it
// started the flow, so an attacker cannot log a victim into the attacker's account.
export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const code = searchParams.get("code");
  const nonce = req.cookies.get(OAUTH_NONCE_COOKIE)?.value || "";
  const safeRedirect = safeRedirectPath(searchParams.get("redirect"));
  const baseUrl = req.nextUrl.origin;

  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/login?error=${reason}`, baseUrl));
    clearCookie(res, OAUTH_NONCE_COOKIE);
    return res;
  };

  if (!code || !nonce) {
    return fail("oauth_failed");
  }

  const result = await backendPost("/v1/auth/oauth/exchange", { code, nonce });
  if (!result) {
    return fail("service_unavailable");
  }
  if (result.status !== 200 || !result.data) {
    return fail(result.status === 403 ? "account_deactivated" : "oauth_failed");
  }

  const data = result.data;

  if (data.two_factor_required && typeof data.temp_token === "string") {
    const res = NextResponse.redirect(new URL("/login?step=2fa", baseUrl));
    setShortLivedCookie(res, PENDING_2FA_COOKIE, data.temp_token);
    clearCookie(res, OAUTH_NONCE_COOKIE);
    return res;
  }

  if (typeof data.token !== "string" || !data.token) {
    return fail("oauth_failed");
  }

  const res = NextResponse.redirect(new URL(safeRedirect, baseUrl));
  setSessionCookie(res, data.token);
  clearCookie(res, OAUTH_NONCE_COOKIE);
  return res;
}
