import sharp, { type ResizeOptions } from "sharp";
import type { ImageKind } from "../../generated/prisma/enums.js";

export type { ImageKind };

/** Shown whenever an upload isn't an image we accept; client/src/lib/images.ts mirrors it. */
export const UNSUPPORTED_IMAGE_MESSAGE = "Images must be JPEG, PNG, WebP, or GIF.";

/**
 * How each kind is resized (ADR-0003): a Post image fits within 1280×1280 without enlarging;
 * an avatar is cover-cropped (centred) to exactly 400×400, so every avatar is the same square.
 */
const RESIZE: Record<ImageKind, ResizeOptions> = {
  post: { width: 1280, height: 1280, fit: "inside", withoutEnlargement: true },
  avatar: { width: 400, height: 400, fit: "cover" },
};

/** The input formats we accept; anything else (SVG, TIFF, HEIC, …) is refused. */
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "gif"]);

const WEBP_QUALITY = 80;

/** The input wasn't a JPEG, PNG, WebP, or GIF that sharp could decode. */
export class UnreadableImageError extends Error {
  constructor() {
    super(UNSUPPORTED_IMAGE_MESSAGE);
  }
}

/**
 * Compress an uploaded image for storage (ADR-0003): rotate it upright, strip its metadata,
 * resize it for its kind, and encode it as WebP (animated GIFs stay animated).
 */
export async function compressImage(input: Buffer, kind: ImageKind): Promise<Buffer> {
  const format = await sharp(input)
    .metadata()
    .then((metadata) => metadata.format, () => undefined);
  if (!format || !ACCEPTED_FORMATS.has(format)) throw new UnreadableImageError();

  try {
    // animated: keep every frame of a GIF or WebP; resize then applies to each frame.
    // sharp drops EXIF and other metadata unless asked to keep it.
    return await sharp(input, { animated: true })
      .autoOrient()
      .resize(RESIZE[kind])
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    // A truncated or corrupt file can pass the header check and fail while decoding.
    throw new UnreadableImageError();
  }
}

/** A compressed image's size in pixels; for an animated image, one frame's. */
export async function imageSize(file: Buffer): Promise<{ width: number; height: number }> {
  const { width, height, pageHeight } = await sharp(file).metadata();
  return { width, height: pageHeight ?? height };
}
