import { type NextRequest, NextResponse } from "next/server";
import { backendPost, getPublicApiBase, SESSION_COOKIE } from "@/lib/auth/backend";

/**
 * Hands the browser a short-lived, upload-only token for direct uploads to the backend.
 * The HttpOnly session token itself is never returned to JavaScript.
 */
export async function GET(req: NextRequest) {
  const session = req.cookies.get(SESSION_COOKIE)?.value;
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await backendPost("/v1/auth/upload-token", undefined, session);
  if (!result) {
    return NextResponse.json(
      { error: "Storage service is temporarily unavailable." },
      { status: 503 },
    );
  }
  const token = result.data?.token;
  if (result.status !== 200 || typeof token !== "string") {
    return NextResponse.json(
      { error: (result.data?.error as string) || "Could not authorize upload" },
      { status: result.status || 500 },
    );
  }

  return NextResponse.json(
    {
      token,
      expiresIn: result.data?.expires_in,
      uploadUrl: `${getPublicApiBase()}/v1/storage/upload`,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
