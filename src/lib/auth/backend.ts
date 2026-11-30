import { NextResponse } from "next/server";
import { env } from "@/env";

export const SESSION_COOKIE = "realm_auth_token";
export const OAUTH_NONCE_COOKIE = "realm_oauth_nonce";
export const PENDING_2FA_COOKIE = "realm_2fa_pending";

const SESSION_MAX_AGE = 7 * 24 * 60 * 60;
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

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE, token, cookieOptions(SESSION_MAX_AGE));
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

/** Revokes a session server-side; failures are ignored because the cookie is cleared anyway. */
export async function revokeSession(token: string): Promise<void> {
  await backendPost("/v1/auth/logout", undefined, token);
}

/**
 * Turns a backend login response into a browser response: a session cookie on success,
 * or a pending-2FA cookie (never exposed to JS) when a second factor is required.
 */
export function finishLogin(
  data: Record<string, unknown>,
  successStatus = 200,
): NextResponse {
  if (data.two_factor_required && typeof data.temp_token === "string") {
    const res = NextResponse.json({
      status: "2fa_required",
      two_factor_required: true,
    });
    setShortLivedCookie(res, PENDING_2FA_COOKIE, data.temp_token);
    return res;
  }

  if (typeof data.token !== "string" || !data.token) {
    return NextResponse.json({ error: "Authentication failed" }, { status: 401 });
  }

  const res = NextResponse.json(
    { status: "success", message: data.message, user: data.user },
    { status: successStatus },
  );
  setSessionCookie(res, data.token);
  clearCookie(res, PENDING_2FA_COOKIE);
  return res;
}

/** Only allow same-origin relative paths as redirect targets. */
export function safeRedirectPath(raw: string | null | undefined): string {
  if (!raw) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return "/";
  }
  return raw;
}
