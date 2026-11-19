import { type UploadApiResponse, v2 as cloudinary } from "cloudinary";
import type { ImageKind } from "./compress.js";
import type { ImageStorage, StoredFile } from "./image-storage.js";

/**
 * Image storage on Cloudinary, configured by CLOUDINARY_URL. Files are stored and served as uploaded:
 * no Cloudinary transformations, which would spend the free plan's credits (ADR-0003).
 * CLOUDINARY_URL is checked on use, not at startup, so the app (and its tests) run without it until an image is stored.
 */
export function createCloudinaryStorage(): ImageStorage {
  function configure() {
    if (!process.env.CLOUDINARY_URL) {
      throw new Error("CLOUDINARY_URL is not set; copy it from server/.env.example into server/.env");
    }
    // The SDK reads CLOUDINARY_URL itself; this only asks for https URLs.
    cloudinary.config({ secure: true });
  }

  return {
    async save(file: Buffer, kind: ImageKind): Promise<StoredFile> {
      configure();
      const result = await new Promise<UploadApiResponse>((resolve, reject) => {
        cloudinary.uploader
          .upload_stream({ folder: `ripple/${kind}`, resource_type: "image" }, (error, response) => {
            if (error || !response) reject(error ?? new Error("Cloudinary returned no upload result."));
            else resolve(response);
          })
          .end(file);
      });
      return { providerId: result.public_id, url: result.secure_url };
    },

    async remove(providerId: string): Promise<void> {
      configure();
      const { result } = await cloudinary.uploader.destroy(providerId, { resource_type: "image", invalidate: true });
      // "not found" means it is already gone, which is what we wanted.
      if (result !== "ok" && result !== "not found") {
        throw new Error(`Cloudinary couldn't delete ${providerId}: ${result}`);
      }
    },
  };
}
