import { NextRequest, NextResponse } from "next/server";
import {
  clearCookie,
  PENDING_2FA_COOKIE,
  revokeSession,
  SESSION_COOKIE,
} from "@/lib/auth/backend";

export async function POST(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    // Revoke server-side so the token stops working everywhere, not just in this browser
    await revokeSession(token);
  }

  const res = NextResponse.json({
    status: "success",
    message: "Logged out successfully",
  });
  clearCookie(res, SESSION_COOKIE);
  clearCookie(res, PENDING_2FA_COOKIE);
  return res;
}
