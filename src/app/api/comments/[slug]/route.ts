import { NextRequest, NextResponse } from "next/server";
import { getCommentClient, promisifyUnary, createMetadata } from "@/lib/grpc/client";
import { grpcErrorResponse } from "@/lib/grpc/errors";
import {
  badBodyResponse,
  crossOriginResponse,
  isCrossOrigin,
  limited,
  readJson,
} from "@/lib/security/request";

const MAX_BODY_BYTES = 16 * 1024;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const refused = limited("comments-read", req, 120);
  if (refused) return refused;

  const { slug } = await params;
  if (!slug) {
    return NextResponse.json({ error: "Missing slug" }, { status: 400 });
  }

  const token =
    req.cookies.get("realm_auth_token")?.value ||
    req.headers.get("authorization")?.replace("Bearer ", "");

  try {
    const client = getCommentClient();
    const metadata = createMetadata({ token, visitor: req.headers });

    const data = await promisifyUnary<
      { slug: string },
      { slug?: string; total_count?: number; comments?: unknown[] }
    >(
      client,
      "GetComments",
      { slug },
      metadata
    );

    return NextResponse.json({
      slug: data.slug,
      total_count: data.total_count || 0,
      comments: data.comments || [],
    });
  } catch (err: unknown) {
    return grpcErrorResponse(err);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  if (isCrossOrigin(req)) return crossOriginResponse();
  const refused = limited("comments-write", req, 10);
  if (refused) return refused;

  const { slug } = await params;
  if (!slug) {
    return NextResponse.json({ error: "Missing slug" }, { status: 400 });
  }

  try {
    const token =
      req.cookies.get("realm_auth_token")?.value ||
      req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: login required to post a comment" },
        { status: 401 },
      );
    }

    const body = await readJson(req, MAX_BODY_BYTES);
    if (!body) return badBodyResponse();

    const client = getCommentClient();
    const metadata = createMetadata({ token, visitor: req.headers });

    const data = await promisifyUnary<
      { slug: string; content: string; parent_id?: string },
      { comment?: unknown }
    >(
      client,
      "CreateComment",
      {
        slug,
        content: typeof body.content === "string" ? body.content : "",
        parent_id:
          typeof body.parent_id === "string" && body.parent_id
            ? body.parent_id
            : undefined,
      },
      metadata
    );

    return NextResponse.json(
      {
        status: "success",
        comment: data.comment,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    return grpcErrorResponse(err);
  }
}

