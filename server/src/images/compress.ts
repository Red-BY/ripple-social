import sharp from "sharp";
import type { ImageKind } from "../../generated/prisma/enums.js";

export type { ImageKind };

/** Shown whenever an upload isn't an image we accept; client/src/lib/images.ts mirrors it. */
export const UNSUPPORTED_IMAGE_MESSAGE = "Images must be JPEG, PNG, WebP, or GIF.";

/** The longest side, in pixels, an image of each kind is stored at (ADR-0003). */
const MAX_SIZE: Record<ImageKind, number> = { post: 1280, avatar: 400 };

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
 * fit it within its kind's size without enlarging it, and encode it as WebP (animated GIFs stay animated).
 */
export async function compressImage(input: Buffer, kind: ImageKind): Promise<Buffer> {
  const format = await sharp(input)
    .metadata()
    .then((metadata) => metadata.format, () => undefined);
  if (!format || !ACCEPTED_FORMATS.has(format)) throw new UnreadableImageError();

  const size = MAX_SIZE[kind];
  try {
    // animated: keep every frame of a GIF or WebP; resize then applies to each frame.
    // sharp drops EXIF and other metadata unless asked to keep it.
    return await sharp(input, { animated: true })
      .autoOrient()
      .resize(size, size, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();
  } catch {
    // A truncated or corrupt file can pass the header check and fail while decoding.
    throw new UnreadableImageError();
  }
}
