import { takeDownComment } from "../comments/comments.js";
import type { ImageStorage } from "../images/image-storage.js";
import { discardStoredFile } from "../images/images.js";
import { prisma } from "../lib/prisma.js";
import { takeDownPost } from "../posts/posts.js";

export type AdminDeleteResult = { ok: boolean; message: string };

const USAGE = "Usage: pnpm admin:delete <post|comment|user> <post id|comment id|username>";

/**
 * Take down a Post, Comment, or User (PRD M2), given the CLI's arguments: `post <id>`, `comment <id>`, or
 * `user <username>`. Everything that depends on it goes too, and stored image files are removed afterwards
 * (a failure to remove one is only logged, PRD I4).
 */
export async function adminDelete(imageStorage: ImageStorage, args: readonly string[]): Promise<AdminDeleteResult> {
  if (args.length !== 2) return { ok: false, message: USAGE };
  const [kind, target] = args as [string, string];

  switch (kind) {
    case "post":
      return (await takeDownPost(imageStorage, target))
        ? { ok: true, message: `Deleted Post ${target}, with its Comments, Likes, and image.` }
        : { ok: false, message: `No Post has the id ${target}.` };
    case "comment":
      return (await takeDownComment(target))
        ? { ok: true, message: `Deleted Comment ${target}, with its Likes.` }
        : { ok: false, message: `No Comment has the id ${target}.` };
    case "user":
      return (await deleteUser(imageStorage, target))
        ? { ok: true, message: `Deleted User ${target}, with everything they made, and signed them out.` }
        : { ok: false, message: `No User has the Username ${target}.` };
    default:
      return { ok: false, message: USAGE };
  }
}

/**
 * Delete the User with this Username (any letter case): their Posts, Comments, Likes, Follows, and Follow
 * Requests cascade; their avatar and Post images, and their sessions, are deleted here. False if there was none.
 */
async function deleteUser(imageStorage: ImageStorage, username: string): Promise<boolean> {
  const providerIds = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { usernameLower: username.toLowerCase() },
      select: { id: true, avatarImageId: true, posts: { where: { imageId: { not: null } }, select: { imageId: true } } },
    });
    if (!user) return null;
    // Image rows don't cascade from their Post or User, so collect them before those rows go.
    const imageIds = [user.avatarImageId, ...user.posts.map((post) => post.imageId)].filter((id) => id !== null);
    const images = await tx.image.findMany({ where: { id: { in: imageIds } }, select: { providerId: true } });
    await tx.user.delete({ where: { id: user.id } });
    await tx.image.deleteMany({ where: { id: { in: imageIds } } });
    // Their session would stop resolving to a User anyway; deleting it signs them out at once and frees the row.
    await tx.$executeRaw`DELETE FROM "session" WHERE sess -> 'passport' ->> 'user' = ${user.id}`;
    return images.map((image) => image.providerId);
  });
  if (!providerIds) return false;
  for (const providerId of providerIds) await discardStoredFile(imageStorage, providerId);
  return true;
}
