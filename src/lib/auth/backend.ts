import { NextResponse } from "next/server";
import { env } from "@/env";

export const SESSION_COOKIE = "realm_auth_token";
export const OAUTH_NONCE_COOKIE = "realm_oauth_nonce";

const SHORT_LIVED_MAX_AGE = 5 * 60;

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

/** realm-api base URL as seen by the browser (used for redirects and direct uploads). */
export function getPublicApiBase(): string {
  const base =
    env.NEXT_PUBLIC_API_URL ||
    env.API_URL ||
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

export function setShortLivedCookie(
  res: NextResponse,
  name: string,
  value: string,
): void {
  res.cookies.set(name, value, cookieOptions(SHORT_LIVED_MAX_AGE));
}

/** POSTs JSON to realm-api. Returns null when the backend cannot be reached. */
export async function backendPost(
  path: string,
  body?: unknown,
  token?: string,
): Promise<{ status: number; data: Record<string, unknown> | null } | null> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    // Callers decide by the returned status
    // react-doctor-disable-next-line react-doctor/no-fetch-response-used-without-status-check
    const res = await fetch(`${getApiBase()}${path}`, {
      method: "POST",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    return { status: res.status, data };
  } catch {
    return null;
  }
}

