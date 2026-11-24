import { type ImageStore, storeAvatar } from "../images/images.js";
import { prisma } from "../lib/prisma.js";
import { findProfile, type Profile } from "./profiles.js";

export type AvatarReplaceResult = { ok: true; profile: Profile } | { ok: false; message: string };

/**
 * Make this upload the avatar of the User with this id: compress it to a 400×400 WebP, store it, and delete
 * the avatar it replaces (a failure to remove the old file is only logged, PRD I4). Avatars count toward the
 * storage budget, so storing one may evict the oldest Post images, but are never evicted themselves (ADR-0003).
 */
export async function replaceAvatar(images: ImageStore, userId: string, upload: Buffer): Promise<AvatarReplaceResult> {
  const stored = await storeAvatar(images, userId, upload);
  if (!stored.ok) return stored;
  const { username } = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { username: true } });
  return { ok: true, profile: (await findProfile(username, userId))! };
}
