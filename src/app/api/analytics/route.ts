import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/env";

function getBackendUrl(): string {
  return (
    env.API_URL ||
    env.NEXT_PUBLIC_API_URL ||
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8080"
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const backendUrl = getBackendUrl();
    const country =
      req.headers.get("cf-ipcountry") ||
      req.headers.get("x-country-code") ||
      "";

    const host =
      req.headers.get("x-forwarded-host") ||
      req.headers.get("host") ||
      req.nextUrl.hostname ||
      "";
    const siteDomain =
      body.site || (host ? host.split(",")[0].trim().split(":")[0] : "");

    const payload = {
      ...body,
      site: siteDomain,
      country_code:
        body.country_code || (country && country !== "XX" ? country : undefined),
    };

    const forwardRes = await fetch(`${backendUrl}/v1/analytics/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": req.headers.get("user-agent") || "",
        "X-Forwarded-For":
          req.headers.get("x-forwarded-for") ||
          req.headers.get("x-real-ip") ||
          "",
        "CF-IPCountry": country,
        "X-Country-Code": country,
        "X-Site": siteDomain,
      },
      body: JSON.stringify(payload),
      // Bound how long a slow backend can hold this request and its socket.
      signal: AbortSignal.timeout(5000),
    });

    if (!forwardRes.ok) {
      // Release the upstream connection; an unread body keeps the socket busy until GC.
      await forwardRes.body?.cancel().catch(() => {});
      return NextResponse.json(
        { error: "Failed to forward analytics event" },
        { status: forwardRes.status },
      );
    }

    const data = await forwardRes.json().catch(() => ({ status: "recorded" }));
    return NextResponse.json(data, {
      status: forwardRes.status,
    });
  } catch (err) {
    console.error("Error logging analytics event in realm-reference:", err);
    return NextResponse.json(
      { error: "Failed to record analytics event" },
      { status: 500 },
    );
  }
}
