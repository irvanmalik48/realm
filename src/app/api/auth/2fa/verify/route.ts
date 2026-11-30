import { NextRequest, NextResponse } from "next/server";
import {
  backendPost,
  clearCookie,
  finishLogin,
  PENDING_2FA_COOKIE,
} from "@/lib/auth/backend";

// Completes a password or OAuth sign-in that required a second factor.
// The challenge token lives only in an HttpOnly cookie set by the login/callback routes.
export async function POST(req: NextRequest) {
  const tempToken = req.cookies.get(PENDING_2FA_COOKIE)?.value;
  if (!tempToken) {
    return NextResponse.json(
      { error: "Your sign-in attempt expired. Please sign in again." },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code) {
    return NextResponse.json(
      { error: "Please enter your verification or recovery code." },
      { status: 400 },
    );
  }

  const result = await backendPost("/v1/auth/2fa/verify", {
    temp_token: tempToken,
    code,
  });

  if (!result) {
    return NextResponse.json(
      { error: "Authentication service is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (result.status !== 200 || !result.data) {
    const res = NextResponse.json(
      { error: (result.data?.error as string) || "Invalid verification code." },
      { status: result.status || 401 },
    );
    // An expired or invalid challenge cannot be retried
    if (result.status === 401 && /expired|invalid; please log in/i.test(String(result.data?.error ?? ""))) {
      clearCookie(res, PENDING_2FA_COOKIE);
    }
    return res;
  }

  return finishLogin(result.data);
}
