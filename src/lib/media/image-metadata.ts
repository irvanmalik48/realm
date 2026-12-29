import path from "node:path";
import fs from "node:fs/promises";
import sharp from "sharp";
import { encode } from "blurhash";
import { isPrivateChannel, type Visitor, visitorHeaders } from "@/lib/security/visitor";
import { ForbiddenAddressError, fetchPublic } from "@/lib/security/remote-fetch";

export interface ImageMetadata {
  src: string;
  width: number;
  height: number;
  aspectRatio: number;
  format: string;
  size: number;
  blurhash: string;
  blurDataURL: string;
  blurWidth?: number;
  blurHeight?: number;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15MB
const MAX_DIMENSION = 4096;
const MAX_PIXELS = 4096 * 4096; // 16.7 megapixels

const PUBLIC_DIR = path.join(process.cwd(), "public");

/** An error whose message is safe to show to the caller. */
export class ImageRequestError extends Error {}

/** realm-api's own limit was hit; the visitor should wait this many seconds. */
export class ImageLimitError extends Error {
  constructor(readonly retryAfter: number) {
    super("Too many requests. Please try again later.");
  }
}

/**
 * Analyzes an image buffer using Sharp, extracting dimensions, Blurhash, and a Next.js-compatible blurDataURL.
 */
export async function processImageBuffer(
  buffer: Buffer,
  src: string,
): Promise<ImageMetadata> {
  if (!buffer || buffer.length === 0) {
    throw new Error("Empty image buffer");
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error(
      `Image size (${buffer.length} bytes) exceeds maximum limit of ${MAX_IMAGE_BYTES} bytes`,
    );
  }

  const imageInstance = sharp(buffer, { limitInputPixels: MAX_PIXELS });
  const meta = await imageInstance.metadata();

  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  if (width <= 0 || height <= 0) {
    throw new Error(`Invalid image dimensions (${width}x${height})`);
  }

  if (
    width > MAX_DIMENSION ||
    height > MAX_DIMENSION ||
    width * height > MAX_PIXELS
  ) {
    throw new Error(
      `Image dimensions (${width}x${height}) exceed maximum allowed bounds (${MAX_DIMENSION}x${MAX_DIMENSION})`,
    );
  }

  const aspectRatio = Number((width / height).toFixed(3));
  const format = meta.format ?? "unknown";

  // 1. Generate Blurhash from downscaled raw RGBA pixels (32px boundary)
  const xComponents = width >= height ? 4 : 3;
  const yComponents = height > width ? 4 : 3;

  const raw = await sharp(buffer)
    .resize(32, 32, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const blurhash = encode(
    new Uint8ClampedArray(raw.data),
    raw.info.width,
    raw.info.height,
    xComponents,
    yComponents,
  );

  // 2. Generate a proportional, tiny low-res WebP placeholder for next/image's blurDataURL (16px base)
  const targetW = 16;
  const targetH = Math.max(1, Math.min(32, Math.round((targetW * height) / width)));

  let blurDataURL: string;
  try {
    const blurBuffer = await sharp(buffer)
      .resize(targetW, targetH, { fit: "fill" })
      .webp({ quality: 20 })
      .toBuffer();
    blurDataURL = `data:image/webp;base64,${blurBuffer.toString("base64")}`;
  } catch {
    // Fallback to PNG placeholder if WebP fails
    const blurBuffer = await sharp(buffer)
      .resize(targetW, targetH, { fit: "fill" })
      .png({ quality: 20 })
      .toBuffer();
    blurDataURL = `data:image/png;base64,${blurBuffer.toString("base64")}`;
  }

  return {
    src,
    width,
    height,
    aspectRatio,
    format,
    size: buffer.length,
    blurhash,
    blurDataURL,
    blurWidth: targetW,
    blurHeight: targetH,
  };
}

/**
 * Resolves an image URL or local path, attempts Go realm-api proxying when applicable,
 * and falls back gracefully to local Sharp/Blurhash computation.
 */
export async function getImageMetadata(
  rawUrl: string,
  visitor: Visitor,
): Promise<ImageMetadata> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new ImageRequestError("Image URL is required");
  }

  // 1. Handle local static assets directly from public/ directory
  if (trimmed.startsWith("/") || !trimmed.startsWith("http")) {
    const localFilePath = path.join(PUBLIC_DIR, trimmed);
    if (!localFilePath.startsWith(PUBLIC_DIR + path.sep)) {
      throw new ImageRequestError("Image path is invalid");
    }

    try {
      const fileBuffer = await fs.readFile(localFilePath);
      return await processImageBuffer(fileBuffer, trimmed);
    } catch (err: unknown) {
      // The cause can name server paths, so it stays out of the message
      throw new Error("Failed to load local image", { cause: err });
    }
  }

  // 2. Validate external URL (fetchPublic refuses private addresses)
  const parsed = URL.parse(trimmed);
  if (!parsed || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) {
    throw new ImageRequestError("Image URL is invalid");
  }

  // 3. Attempt to fetch from backend Go realm-api if configured
  const backendApiUrl =
    process.env.REALM_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8080";

  try {
    const backendEndpoint = new URL(
      `${backendApiUrl.replace(/\/+$/, "")}/v1/storage/image-metadata`,
    );
    const backendResponse = await fetch(backendEndpoint, {
      method: "POST",
      // The client login must not follow a redirect to another host
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        ...(isPrivateChannel(backendEndpoint) ? visitorHeaders(visitor) : {}),
      },
      body: JSON.stringify({ url: trimmed }),
      signal: AbortSignal.timeout(3000), // 3s timeout for backend
    });

    if (backendResponse.status === 429) {
      throw new ImageLimitError(
        Number.parseInt(backendResponse.headers.get("retry-after") ?? "", 10) || 60,
      );
    }
    if (backendResponse.ok) {
      const json = await backendResponse.json();
      const meta = json.data || json;
      if (meta && meta.width && meta.height && meta.blurDataURL) {
        return {
          src: meta.src || trimmed,
          width: Number(meta.width),
          height: Number(meta.height),
          aspectRatio: Number(meta.aspectRatio || meta.aspect_ratio || (meta.width / meta.height).toFixed(3)),
          format: meta.format || "unknown",
          size: Number(meta.size || 0),
          blurhash: meta.blurhash || "",
          blurDataURL: meta.blurDataURL || meta.blur_data_url || "",
          blurWidth: meta.blurWidth || meta.blur_width,
          blurHeight: meta.blurHeight || meta.blur_height,
        };
      }
    }
  } catch (err: unknown) {
    if (err instanceof ImageLimitError) throw err;
    // Backend service not reachable or timed out; fall through to local Sharp processing
  }

  // 4. Fallback: Fetch directly from external CDN and process with Sharp
  let buffer: Buffer;
  try {
    buffer = await fetchPublic(parsed, {
      headers: {
        "User-Agent": "Realm-Image-Bot/1.0 (+https://realm.irvanmalik48.com)",
        Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
      },
      maxBytes: MAX_IMAGE_BYTES,
      timeoutMs: 10_000,
    });
  } catch (err: unknown) {
    if (err instanceof ForbiddenAddressError) {
      throw new ImageRequestError("Image URL is not allowed");
    }
    throw err;
  }

  return await processImageBuffer(buffer, trimmed);
}
