import type { ImageKind } from "./compress.js";

/** A file the storage provider holds: its id (to delete it) and the URL it is served from as-is. */
export type StoredFile = { providerId: string; url: string };

/** Where compressed image files live (Cloudinary in production, a fake in tests; ADR-0003). */
export interface ImageStorage {
  /** Store this already-compressed WebP file. */
  save(file: Buffer, kind: ImageKind): Promise<StoredFile>;
  /** Delete the file with this provider id. */
  remove(providerId: string): Promise<void>;
}
