import { status as grpcStatus } from "@grpc/grpc-js";
import { NextRequest, NextResponse } from "next/server";
import { clearCookie, SESSION_COOKIE } from "@/lib/auth/backend";
import { getAuthClient, promisifyUnary, createMetadata } from "@/lib/grpc/client";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ user: null });
  }

  try {
    const client = getAuthClient();
    const metadata = createMetadata({ token, visitor: req.headers });
    const data = await promisifyUnary<Record<string, never>, { user?: unknown }>(
      client,
      "GetProfile",
      {},
      metadata
    );
    return NextResponse.json({ status: "success", user: data.user ?? null });
  } catch (error: unknown) {
    const code = (error as { code?: number } | undefined)?.code;
    // Only a definite rejection ends the session; outages must not sign everyone out
    if (code === grpcStatus.UNAUTHENTICATED || code === grpcStatus.NOT_FOUND) {
      const res = NextResponse.json({ user: null });
      clearCookie(res, SESSION_COOKIE);
      return res;
    }
    return NextResponse.json(
      { user: null, error: "Authentication service unavailable" },
      { status: 503 }
    );
  }
}
