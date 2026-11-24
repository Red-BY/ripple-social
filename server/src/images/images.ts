import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { compressImage, type ImageKind, imageSize, UnreadableImageError } from "./compress.js";
import type { ImageStorage, StoredFile } from "./image-storage.js";
import { lockStorageBudget, makeRoomFor, StorageFullError } from "./storage-budget.js";

/** Where images are stored, and how many bytes they may take there in all (ADR-0003). */
export type ImageStore = { storage: ImageStorage; budgetBytes: number };

/** What an Image row records about a stored file: the data to create it with. */
export type StoredImage = StoredFile & { bytes: number; kind: ImageKind; width: number; height: number };

/** The caller's write's result, or why the image wasn't stored (it isn't one we accept, or there's no room for it). */
export type StoreResult<T> = { ok: true; value: T } | { ok: false; message: string };

/**
 * Store an uploaded Post image and write its Image row with the Post that `createPost` creates, in one
 * transaction (ADR-0003). `createPost` runs while the storage budget is locked, so it should only write its Post,
 * with `image: { create: image }`.
 */
export function storePostImage<T>(
  images: ImageStore,
  upload: Buffer,
  createPost: (tx: Prisma.TransactionClient, image: StoredImage) => Promise<T>,
): Promise<StoreResult<T>> {
  return storeImage(images, upload, "post", { write: createPost });
}

/**
 * Store an uploaded avatar and make it the avatar of the User with this id, discarding the avatar it replaces.
 * Avatars count toward the storage budget, so storing one may evict the oldest Post images, but are never
 * evicted themselves (ADR-0003). The replaced avatar's space is freed first, so it doesn't count against the new one.
 */
export function storeAvatar(images: ImageStore, userId: string, upload: Buffer): Promise<StoreResult<void>> {
  return storeImage(images, upload, "avatar", {
    async free(tx) {
      // The budget lock is held, so concurrent replacements of this avatar take turns and none is left orphaned.
      const { avatarImageId } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarImageId: true } });
      return deleteImageRows(tx, avatarImageId ? [avatarImageId] : []);
    },
    async write(tx, image) {
      await tx.user.update({ where: { id: userId }, data: { avatarImage: { create: image } } });
    },
  });
}

/**
 * The steps of storing an image, in the order that keeps the stored files and the Image rows in step:
 *
 * 1. Compress and store the file, before the transaction, so a slow upload doesn't hold the budget lock.
 * 2. In one transaction: lock the budget, `free` the rows the new image supersedes (so their space counts), make
 *    room within the budget, then `write` the new Image row with the caller's row. Only one such transaction runs
 *    at a time.
 * 3. If nothing committed, discard the new file; otherwise discard the files whose rows `free` and eviction deleted.
 *
 * File removals that fail are only logged (PRD I4); a failure to store the file or to write is thrown.
 */
async function storeImage<T>(
  images: ImageStore,
  upload: Buffer,
  kind: ImageKind,
  steps: {
    /** Delete the Image rows the new image supersedes, returning their files' provider ids. */
    free?: (tx: Prisma.TransactionClient) => Promise<string[]>;
    write: (tx: Prisma.TransactionClient, image: StoredImage) => Promise<T>;
  },
): Promise<StoreResult<T>> {
  let image: StoredImage;
  try {
    const file = await compressImage(upload, kind);
    const { providerId, url } = await images.storage.save(file, kind);
    image = { providerId, url, bytes: file.byteLength, kind, ...(await imageSize(file)) };
  } catch (error) {
    if (error instanceof UnreadableImageError) return { ok: false, message: error.message };
    throw error;
  }

  let committed: { value: T; deleted: string[] };
  try {
    committed = await prisma.$transaction(async (tx) => {
      // First, so every transaction that writes an Image row locks in the same order: the budget, then any rows.
      // (Freeing an avatar updates its User's row, which a concurrent Post insert by that User key-share locks.)
      await lockStorageBudget(tx);
      const freed = (await steps.free?.(tx)) ?? [];
      const evicted = await makeRoomFor(tx, image.bytes, images.budgetBytes);
      const value = await steps.write(tx, image);
      return { value, deleted: [...freed, ...evicted] };
    });
  } catch (error) {
    // Nothing committed, so nothing was freed or evicted, and no row points at the new file.
    await discardStoredFile(images.storage, image.providerId);
    if (error instanceof StorageFullError) return { ok: false, message: error.message };
    throw error;
  }

  for (const providerId of committed.deleted) await discardStoredFile(images.storage, providerId);
  return { ok: true, value: committed.value };
}

/** What a deletion run by deleteWithImages returns: its result, and the ids of the Image rows to delete with it. */
export type DeletedRows<T> = { value: T; imageIds: readonly (string | null)[] };

/**
 * Delete rows that use Images, and those Images, in one transaction, then discard the Images' stored files.
 * `deleteRows` deletes the caller's rows and returns the ids of the Image rows they used (nulls are skipped):
 * Image rows don't cascade from their Post or User, so it must read the ids before deleting the rows.
 *
 * The transaction holds the storage budget lock, so it takes turns with storing images. The files are discarded
 * only once it commits; a removal that fails is only logged (PRD I4).
 */
export async function deleteWithImages<T>(
  storage: ImageStorage,
  deleteRows: (tx: Prisma.TransactionClient) => Promise<DeletedRows<T>>,
): Promise<T> {
  const { value, providerIds } = await prisma.$transaction(async (tx) => {
    // First, as when storing an image, so every transaction that deletes Image rows locks in the same order. (Freeing
    // an avatar locks its Image row and then its User's; deleting the User locks them the other way round.)
    await lockStorageBudget(tx);
    const { value, imageIds } = await deleteRows(tx);
    return { value, providerIds: await deleteImageRows(tx, imageIds.filter((id) => id !== null)) };
  });
  for (const providerId of providerIds) await discardStoredFile(storage, providerId);
  return value;
}

/**
 * Delete the Image rows with these ids, returning the provider ids of the stored files to discard once the
 * transaction commits. Seed data's Images take no storage (their files are served from elsewhere), so they have
 * no stored file to discard.
 */
async function deleteImageRows(tx: Prisma.TransactionClient, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const images = await tx.image.findMany({ where: { id: { in: ids } }, select: { providerId: true, bytes: true } });
  await tx.image.deleteMany({ where: { id: { in: ids } } });
  return images.filter((image) => image.bytes > 0).map((image) => image.providerId);
}

/** Delete a stored file whose row is gone (or never got written). A failure is logged, never thrown (PRD I4). */
async function discardStoredFile(storage: ImageStorage, providerId: string): Promise<void> {
  try {
    await storage.remove(providerId);
  } catch (error) {
    console.error(`Couldn't delete stored image ${providerId}`, error);
  }
}
