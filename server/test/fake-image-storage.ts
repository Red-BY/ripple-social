import type { ImageKind } from "../src/images/compress.js";
import type { ImageStorage, StoredFile } from "../src/images/image-storage.js";

/** Keeps files in memory so tests never reach Cloudinary; tests read `files` to see what was stored. */
export class FakeImageStorage implements ImageStorage {
  readonly files = new Map<string, { file: Buffer; kind: ImageKind }>();
  /** Set to make every save() fail, as an unreachable provider would. */
  failSaves = false;
  /** Set to make every remove() fail, as an unreachable provider would. */
  failRemovals = false;
  private nextId = 1;

  async save(file: Buffer, kind: ImageKind): Promise<StoredFile> {
    if (this.failSaves) throw new Error("Fake image storage is unreachable.");
    const providerId = `fake/${this.nextId++}`;
    this.files.set(providerId, { file, kind });
    return { providerId, url: `https://images.test/${providerId}.webp` };
  }

  async remove(providerId: string): Promise<void> {
    if (this.failRemovals) throw new Error("Fake image storage is unreachable.");
    this.files.delete(providerId);
  }
}
