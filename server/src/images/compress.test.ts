import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { animatedGif, solidImage } from "../../test/images.js";
import { compressImage, UnreadableImageError } from "./compress.js";

describe("compressImage for a Post", () => {
  it("shrinks a large JPEG to fit within 1280×1280 as WebP, keeping its aspect ratio", async () => {
    const output = await compressImage(await solidImage(3000, 2000, "jpeg"), "post");

    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe("webp");
    expect([metadata.width, metadata.height]).toEqual([1280, 853]);
  });

  it("never enlarges a small image", async () => {
    const output = await compressImage(await solidImage(200, 100, "png"), "post");

    const metadata = await sharp(output).metadata();
    expect([metadata.width, metadata.height]).toEqual([200, 100]);
  });

  it("rotates a photo upright from its EXIF orientation, then strips the metadata", async () => {
    // Orientation 6: stored landscape, meant to be shown rotated 90° clockwise (portrait).
    const input = await solidImage(400, 300, "jpeg", { exifOrientation: 6 });

    const metadata = await sharp(await compressImage(input, "post")).metadata();

    expect([metadata.width, metadata.height]).toEqual([300, 400]);
    expect(metadata.orientation).toBeUndefined();
    expect(metadata.exif).toBeUndefined();
  });

  it("turns an animated GIF into an animated WebP with every frame", async () => {
    const output = await compressImage(await animatedGif(64, 48, 3), "post");

    const metadata = await sharp(output, { animated: true }).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.pages).toBe(3);
    expect([metadata.width, metadata.pageHeight]).toEqual([64, 48]);
  });

  it("fits each frame of a large animated GIF within 1280×1280", async () => {
    const output = await compressImage(await animatedGif(2560, 1280, 2), "post");

    const metadata = await sharp(output, { animated: true }).metadata();
    expect(metadata.pages).toBe(2);
    expect([metadata.width, metadata.pageHeight]).toEqual([1280, 640]);
  });

  it.each([
    ["not an image", Buffer.from("definitely not pixels")],
    ["an image format we don't accept", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')],
  ])("rejects input that is %s", async (_case, input) => {
    await expect(compressImage(input, "post")).rejects.toBeInstanceOf(UnreadableImageError);
  });
});

describe("compressImage for an avatar", () => {
  it("cover-crops a landscape photo to 400×400 WebP", async () => {
    const output = await compressImage(await solidImage(1200, 800, "jpeg"), "avatar");

    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe("webp");
    expect([metadata.width, metadata.height]).toEqual([400, 400]);
  });

  it("brings a small image up to 400×400 too, so every avatar is the same size", async () => {
    const output = await compressImage(await solidImage(100, 150, "png"), "avatar");

    const metadata = await sharp(output).metadata();
    expect([metadata.width, metadata.height]).toEqual([400, 400]);
  });

  it("crops every frame of an animated GIF to 400×400", async () => {
    const output = await compressImage(await animatedGif(800, 400, 2), "avatar");

    const metadata = await sharp(output, { animated: true }).metadata();
    expect(metadata.pages).toBe(2);
    expect([metadata.width, metadata.pageHeight]).toEqual([400, 400]);
  });
});
