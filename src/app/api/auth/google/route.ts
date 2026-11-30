import { NextRequest } from "next/server";
import { startOAuth } from "@/lib/auth/oauth-start";

export async function GET(req: NextRequest) {
  return startOAuth(req, "google");
}
