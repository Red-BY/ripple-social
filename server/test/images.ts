import sharp from "sharp";

/** A solid-colour image of this size and format, made on the fly so the tests need no binary fixtures. */
export function solidImage(
  width: number,
  height: number,
  format: "jpeg" | "png" | "webp" | "gif",
  options: { exifOrientation?: number } = {},
): Promise<Buffer> {
  let image = sharp({ create: { width, height, channels: 3, background: { r: 30, g: 120, b: 200 } } }).toFormat(format);
  if (options.exifOrientation) image = image.withMetadata({ orientation: options.exifOrientation });
  return image.toBuffer();
}

/** An animated GIF with this many frames, each a different colour. */
export async function animatedGif(width: number, height: number, frames: number): Promise<Buffer> {
  const frameImages = await Promise.all(
    Array.from({ length: frames }, (_, index) =>
      sharp({ create: { width, height, channels: 3, background: { r: index * 60, g: 80, b: 160 } } })
        .png()
        .toBuffer(),
    ),
  );
  return sharp(frameImages, { join: { animated: true } }).gif().toBuffer();
}
