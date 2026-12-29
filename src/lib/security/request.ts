import "server-only";

import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { appUrl } from "@/lib/auth/oidc";

type HeaderReader = Pick<Headers, "get">;

/**
 * The visitor's address, or null when there is no valid one. Vercel sets both headers
 * itself and overwrites whatever the client sent. Other headers (cf-connecting-ip and the
 * like) are not read, because anyone can send those.
 */
export function visitorIp(headers: HeaderReader): string | null {
  for (const name of ["x-vercel-forwarded-for", "x-real-ip"]) {
    const address = headers.get(name)?.split(",")[0]?.trim();
    if (address && isIP(address)) return address;
  }
  return null;
}

export const clientIp = (headers: HeaderReader) =>
  visitorIp(headers) ?? "127.0.0.1";

/** One IPv6 visitor usually holds a whole /64, so those addresses count as one. */
function limitKey(address: string): string {
  if (isIP(address) !== 6) return address;
  const [head, tail] = address.toLowerCase().split("%")[0].split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(":") : [];
    while (groups.length + rest.length < 8) groups.push("0");
    groups.push(...rest);
  }
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(":");
}

interface Window {
  count: number;
  resetAt: number;
}

const MAX_WINDOWS = 10_000;
const windows = new Map<string, Window>();

/**
 * Counts a request against a fixed window and returns the seconds to wait when the
 * window is full, or 0 when the request may go on. The counters live in this server
 * instance only, so they slow one visitor down but are no global quota.
 */
export function rateLimit(
  scope: string,
  headers: HeaderReader,
  max: number,
  windowMs = 60_000,
): number {
  const now = Date.now();
  const key = `${scope}:${limitKey(clientIp(headers))}`;
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    windows.delete(key);
    if (windows.size >= MAX_WINDOWS) {
      for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
      // Still full: drop the oldest entry
      if (windows.size >= MAX_WINDOWS) {
        const oldest = windows.keys().next().value;
        if (oldest !== undefined) windows.delete(oldest);
      }
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return 0;
  }

  current.count += 1;
  return current.count > max ? Math.ceil((current.resetAt - now) / 1000) : 0;
}

/** A 429 response when the visitor is over the limit, otherwise null. */
export function limited(
  scope: string,
  request: Request,
  max: number,
  windowMs?: number,
): NextResponse | null {
  const retryAfter = rateLimit(scope, request.headers, max, windowMs);
  if (!retryAfter) return null;
  return NextResponse.json(
    { error: "Too many requests. Please try again later." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

/**
 * Whether a browser sent this request from another origin. SameSite cookies still
 * travel between the other irvanma.eu.org sites, so writes need this check as well.
 */
export function isCrossOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    const site = request.headers.get("sec-fetch-site");
    return site === "cross-site" || site === "same-site";
  }
  const host = request.headers.get("host");
  return (
    origin !== appUrl() &&
    !(URL.canParse(origin) && host && new URL(origin).host === host)
  );
}

export const crossOriginResponse = () =>
  NextResponse.json({ error: "Cross-origin request refused" }, { status: 403 });

/** Reads a JSON object and stops at maxBytes. Null means too large or not an object. */
export async function readJson(
  request: Request,
  maxBytes: number,
): Promise<Record<string, unknown> | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export const badBodyResponse = () =>
  NextResponse.json({ error: "Invalid request body" }, { status: 400 });
