import { compressImage, type ImageKind, imageSize } from "./compress.js";
import type { ImageStorage, StoredFile } from "./image-storage.js";

/** Where images are stored, and how many bytes they may take there in all (ADR-0003). */
export type ImageStore = { storage: ImageStorage; budgetBytes: number };

/** What an Image row records about a stored file. */
export type StoredImage = StoredFile & { bytes: number; kind: ImageKind; width: number; height: number };

/**
 * Compress an uploaded image (throwing UnreadableImageError if it isn't one we accept) and store it.
 * The caller then writes its Image row in a transaction that first calls makeRoomFor.
 */
export async function storeImage(storage: ImageStorage, upload: Buffer, kind: ImageKind): Promise<StoredImage> {
  const file = await compressImage(upload, kind);
  const { providerId, url } = await storage.save(file, kind);
  return { providerId, url, bytes: file.byteLength, kind, ...(await imageSize(file)) };
}

/** Delete a stored file whose row is gone (or never got written). A failure is logged, never thrown (PRD I4). */
export async function discardStoredFile(storage: ImageStorage, providerId: string): Promise<void> {
  try {
    await storage.remove(providerId);
  } catch (error) {
    console.error(`Couldn't delete stored image ${providerId}`, error);
  }
}
