import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiBase } from "@/lib/auth/backend";
import {
  badBodyResponse,
  clientIp,
  crossOriginResponse,
  isCrossOrigin,
  limited,
  readJson,
} from "@/lib/security/request";
import { isPrivateChannel, visitorHeaders } from "@/lib/security/visitor";

const MAX_BODY_BYTES = 8 * 1024;

const text = (max: number) =>
  z
    .string()
    .transform((value) => value.slice(0, max))
    .optional();

// Only what the tracker sends; the site and the address come from the request itself
const eventSchema = z.object({
  path: z.string().startsWith("/").transform((value) => value.slice(0, 2048)),
  title: text(512),
  post_slug: text(256),
  referrer: text(2048),
  screen_resolution: text(32),
  session_id: text(64),
});

export async function POST(req: NextRequest) {
  if (isCrossOrigin(req)) return crossOriginResponse();
  const refused = limited("analytics", req, 120);
  if (refused) return refused;

  const event = eventSchema.safeParse(await readJson(req, MAX_BODY_BYTES));
  if (!event.success) return badBodyResponse();

  try {
    const site = (req.headers.get("host") || req.nextUrl.hostname).split(":")[0];

    const endpoint = new URL(`${getApiBase()}/v1/analytics/events`);
    const forwardRes = await fetch(endpoint, {
      method: "POST",
      // The client login must not follow a redirect to another host
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": (req.headers.get("user-agent") || "").slice(0, 512),
        "X-Forwarded-For": clientIp(req.headers),
        "X-Site": site,
        ...(isPrivateChannel(endpoint) ? visitorHeaders(req.headers) : {}),
      },
      body: JSON.stringify({ ...event.data, site }),
      // Bound how long a slow backend can hold this request and its socket.
      signal: AbortSignal.timeout(5000),
    });

    if (!forwardRes.ok) {
      // Release the upstream connection; an unread body keeps the socket busy until GC.
      await forwardRes.body?.cancel().catch(() => {});
      const retryAfter = forwardRes.headers.get("retry-after");
      return NextResponse.json(
        { error: "Failed to forward analytics event" },
        {
          status: forwardRes.status,
          headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
        },
      );
    }

    const data = await forwardRes.json().catch(() => ({ status: "recorded" }));
    return NextResponse.json(data, {
      status: forwardRes.status,
    });
  } catch (err) {
    console.error("Error logging analytics event:", err);
    return NextResponse.json(
      { error: "Failed to record analytics event" },
      { status: 500 },
    );
  }
}
