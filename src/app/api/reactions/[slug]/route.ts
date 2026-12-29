import { NextRequest, NextResponse } from "next/server";
import { getReactionClient, promisifyUnary, createMetadata } from "@/lib/grpc/client";
import { grpcErrorResponse } from "@/lib/grpc/errors";
import {
  badBodyResponse,
  clientIp,
  crossOriginResponse,
  isCrossOrigin,
  limited,
  readJson,
} from "@/lib/security/request";

const MAX_BODY_BYTES = 4 * 1024;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const refused = limited("reactions-read", req, 120);
  if (refused) return refused;

  const { slug } = await params;
  if (!slug) {
    return NextResponse.json({ error: "Missing slug" }, { status: 400 });
  }

  const token =
    req.cookies.get("realm_auth_token")?.value ||
    req.headers.get("authorization")?.replace("Bearer ", "");

  try {
    const client = getReactionClient();
    const metadata = createMetadata({
      token,
      ip: clientIp(req.headers),
      visitor: req.headers,
    });

    const data = await promisifyUnary<
      { slug: string },
      {
        slug?: string;
        total_count?: number;
        reactions?: Record<string, number>;
        user_reaction?: unknown;
        user_reactions?: unknown[];
      }
    >(
      client,
      "GetReactions",
      { slug },
      metadata
    );

    return NextResponse.json({
      slug: data.slug,
      total_count: data.total_count || 0,
      reactions: data.reactions || {
        like: 0,
        love: 0,
        fire: 0,
        dislike: 0,
        frown: 0,
        skull: 0,
      },
      user_reaction: data.user_reaction || null,
      user_reactions: data.user_reactions || [],
    });
  } catch {
    // Return empty reactions if unavailable
    return NextResponse.json({
      slug,
      total_count: 0,
      reactions: {
        like: 0,
        love: 0,
        fire: 0,
        dislike: 0,
        frown: 0,
        skull: 0,
      },
      user_reaction: null,
      user_reactions: [],
    });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  if (isCrossOrigin(req)) return crossOriginResponse();
  const refused = limited("reactions-write", req, 60);
  if (refused) return refused;

  const { slug } = await params;
  if (!slug) {
    return NextResponse.json({ error: "Missing slug" }, { status: 400 });
  }

  try {
    const token =
      req.cookies.get("realm_auth_token")?.value ||
      req.headers.get("authorization")?.replace("Bearer ", "");
    // Without this the call would go out with the site's own API token
    if (!token) {
      return NextResponse.json(
        { error: "Unauthorized: login required" },
        { status: 401 },
      );
    }

    const body = await readJson(req, MAX_BODY_BYTES);
    if (!body) return badBodyResponse();

    const client = getReactionClient();
    const metadata = createMetadata({
      token,
      ip: clientIp(req.headers),
      visitor: req.headers,
    });

    const data = await promisifyUnary<
      { slug: string; reaction: string },
      {
        slug?: string;
        reaction?: string;
        active?: boolean;
        total_count?: number;
        reactions?: Record<string, number>;
        user_reaction?: unknown;
        user_reactions?: unknown[];
      }
    >(
      client,
      "ToggleReaction",
      {
        slug,
        reaction: typeof body.reaction === "string" ? body.reaction : "",
      },
      metadata
    );

    return NextResponse.json({
      slug: data.slug,
      reaction: data.reaction,
      active: data.active,
      total_count: data.total_count || 0,
      reactions: data.reactions || {},
      user_reaction: data.user_reaction || null,
      user_reactions: data.user_reactions || [],
    });
  } catch (err: unknown) {
    return grpcErrorResponse(err);
  }
}

