import { type NextRequest, NextResponse } from "next/server";
import {
  getImageMetadata,
  ImageLimitError,
  ImageRequestError,
} from "@/lib/media/image-metadata";
import { limited, readJson } from "@/lib/security/request";

const MAX_BODY_BYTES = 8 * 1024;
const MAX_URL_LENGTH = 2048;

async function respond(req: NextRequest, url: unknown) {
  if (typeof url !== "string" || !url.trim() || url.length > MAX_URL_LENGTH) {
    return NextResponse.json(
      { error: "Image URL is required. Provide 'url' in JSON body or as a query parameter." },
      { status: 400 },
    );
  }

  try {
    const metadata = await getImageMetadata(url, req.headers);
    return NextResponse.json(
      {
        status: "success",
        ...metadata,
        data: metadata,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        },
      },
    );
  } catch (error: unknown) {
    if (error instanceof ImageLimitError) {
      return NextResponse.json(
        { error: error.message },
        { status: 429, headers: { "Retry-After": String(error.retryAfter) } },
      );
    }
    if (error instanceof ImageRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Failed to process image metadata" },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  const refused = limited("image-metadata", req, 60);
  if (refused) return refused;

  const body = await readJson(req, MAX_BODY_BYTES);
  return respond(req, body?.url || req.nextUrl.searchParams.get("url"));
}

export async function GET(req: NextRequest) {
  const refused = limited("image-metadata", req, 60);
  if (refused) return refused;

  return respond(req, req.nextUrl.searchParams.get("url"));
}
