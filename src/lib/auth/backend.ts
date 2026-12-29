import { NextResponse } from "next/server";
import { env } from "@/env";

export const SESSION_COOKIE = "realm_auth_token";

/** realm-api base URL for server-to-server calls. */
export function getApiBase(): string {
  const base =
    env.API_URL ||
    env.NEXT_PUBLIC_API_URL ||
    (env.NODE_ENV === "development"
      ? "http://localhost:8080"
      : "https://api.irvanma.eu.org");
  return base.replace(/\/+$/, "");
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function clearCookie(res: NextResponse, name: string): void {
  res.cookies.set(name, "", cookieOptions(0));
}
