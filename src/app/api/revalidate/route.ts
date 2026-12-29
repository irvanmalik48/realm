import { createHash, timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/env";
import { limited } from "@/lib/security/request";

// Slugs as realm-api writes them, and the tags and pages built from them
const SLUG = /^[a-z0-9_-]{1,200}$/;
const TAG = /^(?:posts|post-[a-z0-9_-]{1,200})$/;
const PATH = /^\/blog(?:\/[a-z0-9_-]{1,200})?$/;

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function POST(req: NextRequest) {
  const refused = limited("revalidate", req, 30);
  if (refused) return refused;

  const expectedSecret = env.REVALIDATION_SECRET;
  if (!expectedSecret) {
    console.error("Revalidation refused: REVALIDATION_SECRET is not set");
    return NextResponse.json({ message: "Invalid secret" }, { status: 401 });
  }

  const params = req.nextUrl.searchParams;
  const secret =
    req.headers.get("x-revalidate-secret") || params.get("secret") || "";
  if (!timingSafeEqual(digest(secret), digest(expectedSecret))) {
    return NextResponse.json({ message: "Invalid secret" }, { status: 401 });
  }

  const tag = params.get("tag");
  const path = params.get("path");
  const slug = params.get("slug");
  if (
    (tag && !TAG.test(tag)) ||
    (path && !PATH.test(path)) ||
    (slug && !SLUG.test(slug))
  ) {
    return NextResponse.json(
      { revalidated: false, error: "Invalid tag, path or slug" },
      { status: 400 },
    );
  }

  try {
    const revalidated: string[] = [];

    // Revalidate collection tag & path
    revalidateTag("posts", "max");
    revalidated.push("tag:posts");

    revalidatePath("/blog", "page");
    revalidated.push("path:/blog");

    if (slug) {
      revalidateTag(`post-${slug}`, "max");
      revalidated.push(`tag:post-${slug}`);
      revalidatePath(`/blog/${slug}`, "page");
      revalidated.push(`path:/blog/${slug}`);
    }

    if (tag && tag !== "posts") {
      revalidateTag(tag, "max");
      revalidated.push(`tag:${tag}`);
    }

    if (path && path !== "/blog") {
      revalidatePath(path, "page");
      revalidated.push(`path:${path}`);
    }

    return NextResponse.json({
      revalidated: true,
      timestamp: new Date().toISOString(),
      targets: revalidated,
    });
  } catch (err) {
    console.error("Revalidation error:", err);
    return NextResponse.json(
      { revalidated: false, error: "Revalidation failed" },
      { status: 500 },
    );
  }
}
