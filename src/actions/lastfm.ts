"use server";

import { headers } from "next/headers";
import { rateLimit } from "@/lib/security/request";
import { parseSongs, parseUser } from "@/lib/lastfm/lastfm";
import { LastFMTrackResponseBody, LastFMUserResponseBody } from "@/lib/types/lastfm";
import { getLastFMClient, promisifyUnary, createMetadata } from "@/lib/grpc/client";

// Server actions can be called with any arguments; the site only ever shows its owner
const ALLOWED_USERNAME = "irvanmalik48";
const MAX_TRACKS = 50;

async function refuse(username: unknown): Promise<boolean> {
  return (
    username !== ALLOWED_USERNAME ||
    rateLimit("lastfm", await headers(), 30) > 0
  );
}

export async function getRecentTracksAction(username: string, limit: number = 8) {
  if (await refuse(username)) return parseSongs(null, "large");

  const client = getLastFMClient();
  const metadata = createMetadata({ visitor: await headers() });

  try {
    const res = await promisifyUnary<
      { username: string; limit: number },
      { raw_json?: string }
    >(
      client,
      "GetRecentTracks",
      {
        username,
        limit: Math.min(Math.max(Math.trunc(Number(limit)) || 1, 1), MAX_TRACKS),
      },
      metadata
    );

    if (res.raw_json) {
      const body: LastFMTrackResponseBody = JSON.parse(res.raw_json);
      return parseSongs(body, "large");
    }

    return parseSongs(null, "large");
  } catch {
    return parseSongs(null, "large");
  }
}

export async function getUserInfoAction(username: string) {
  if (await refuse(username)) return parseUser(null, "large");

  const client = getLastFMClient();
  const metadata = createMetadata({ visitor: await headers() });

  try {
    const res = await promisifyUnary<
      { username: string },
      { raw_json?: string }
    >(
      client,
      "GetUserInfo",
      {
        username,
      },
      metadata
    );

    if (res.raw_json) {
      const body: LastFMUserResponseBody = JSON.parse(res.raw_json);
      return parseUser(body, "large");
    }

    return parseUser(null, "large");
  } catch {
    return parseUser(null, "large");
  }
}
