import { NextRequest, NextResponse } from "next/server";
import { backendPost, finishLogin } from "@/lib/auth/backend";

// Uses the REST endpoint because it can return a 2FA challenge; the gRPC Login RPC cannot.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));

  const result = await backendPost("/v1/auth/login", {
    identifier: body.identifier || "",
    password: body.password || "",
  });

  if (!result) {
    return NextResponse.json(
      { error: "Authentication service is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (result.status !== 200 || !result.data) {
    return NextResponse.json(
      { error: (result.data?.error as string) || "Invalid username/email or password." },
      { status: result.status || 401 },
    );
  }

  return finishLogin(result.data);
}
