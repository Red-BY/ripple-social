import { UnreadableImageError } from "../images/compress.js";
import { discardStoredFile, type ImageStore, type StoredImage, storeImage } from "../images/images.js";
import { makeRoomFor, StorageFullError } from "../images/storage-budget.js";
import { prisma } from "../lib/prisma.js";
import { findProfile, type Profile } from "./profiles.js";

export type AvatarReplaceResult = { ok: true; profile: Profile } | { ok: false; message: string };

/**
 * Make this upload the avatar of the User with this id: compress it to a 400×400 WebP, store it, and delete
 * the avatar it replaces (a failure to remove the old file is only logged, PRD I4). Avatars count toward the
 * storage budget, so storing one may evict the oldest Post images, but are never evicted themselves (ADR-0003).
 */
export async function replaceAvatar(images: ImageStore, userId: string, upload: Buffer): Promise<AvatarReplaceResult> {
  let image: StoredImage;
  try {
    image = await storeImage(images.storage, upload, "avatar");
  } catch (error) {
    if (error instanceof UnreadableImageError) return { ok: false, message: error.message };
    throw error;
  }

  let committed: { username: string; replaced: string | null; evicted: string[] };
  try {
    committed = await prisma.$transaction(async (tx) => {
      // Locks the User's row, so concurrent replacements of the same avatar take turns and none is left orphaned.
      // NO KEY UPDATE, not UPDATE: it doesn't block the key-share lock a concurrent Post insert by this User takes
      // while holding the eviction lock, which would deadlock with makeRoomFor below.
      const [user] = await tx.$queryRaw<[{ avatarImageId: string | null }]>`
        SELECT "avatarImageId" FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
      // Removed before making room, so the old avatar's bytes don't count against the new one.
      const replaced = user.avatarImageId
        ? (await tx.image.delete({ where: { id: user.avatarImageId }, select: { providerId: true } })).providerId
        : null;
      const evicted = await makeRoomFor(tx, image.bytes, images.budgetBytes);
      const { username } = await tx.user.update({
        where: { id: userId },
        data: { avatarImage: { create: image } },
        select: { username: true },
      });
      return { username, replaced, evicted };
    });
  } catch (error) {
    // Nothing committed: the old avatar stays, and the new file, which no row points at, goes.
    await discardStoredFile(images.storage, image.providerId);
    if (error instanceof StorageFullError) return { ok: false, message: error.message };
    throw error;
  }

  // Their rows are gone, so their files go too; failures are only logged.
  const { username, replaced, evicted } = committed;
  for (const providerId of [...(replaced ? [replaced] : []), ...evicted]) {
    await discardStoredFile(images.storage, providerId);
  }
  return { ok: true, profile: (await findProfile(username, userId))! };
}
