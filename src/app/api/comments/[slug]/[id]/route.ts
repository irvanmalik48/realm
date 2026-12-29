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

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  if (isCrossOrigin(req)) return crossOriginResponse();
  const refused = limited("comments-write", req, 10);
  if (refused) return refused;

  const { slug, id } = await params;
  if (!slug || !id) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  try {
    const token =
      req.cookies.get("realm_auth_token")?.value ||
      req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: login required" },
        { status: 401 },
      );
    }

    const body = await readJson(req, MAX_BODY_BYTES);
    if (!body) return badBodyResponse();

    const client = getCommentClient();
    const metadata = createMetadata({ token, visitor: req.headers });

    const data = await promisifyUnary<
      { id: string; content: string },
      { comment?: unknown }
    >(
      client,
      "UpdateComment",
      {
        id,
        content: typeof body.content === "string" ? body.content : "",
      },
      metadata
    );

    return NextResponse.json({
      status: "success",
      comment: data.comment,
    });
  } catch (err: unknown) {
    return grpcErrorResponse(err);
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string; id: string }> },
) {
  if (isCrossOrigin(req)) return crossOriginResponse();
  const refused = limited("comments-write", req, 10);
  if (refused) return refused;

  const { slug, id } = await params;
  if (!slug || !id) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  try {
    const token =
      req.cookies.get("realm_auth_token")?.value ||
      req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: login required" },
        { status: 401 },
      );
    }

    const client = getCommentClient();
    const metadata = createMetadata({ token, visitor: req.headers });

    const data = await promisifyUnary<
      { id: string },
      { message?: string }
    >(
      client,
      "DeleteComment",
      { id },
      metadata
    );

    return NextResponse.json({
      status: "success",
      message: data.message || "Comment deleted",
    });
  } catch (err: unknown) {
    return grpcErrorResponse(err);
  }
}

