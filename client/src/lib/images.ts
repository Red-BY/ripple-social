/** Mirrors the limits in server/src/images/upload.ts, so the composer can refuse a file before uploading it. */
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Why this file can't be a Post's image, or null if it can. */
export function imageFileProblem(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return "Images must be JPEG, PNG, WebP, or GIF.";
  if (file.size > MAX_IMAGE_BYTES) return "Images can be at most 10 MB.";
  return null;
}
