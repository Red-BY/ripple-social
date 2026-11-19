import { isForeignKeyViolation, prisma } from "../lib/prisma.js";

/** How a Post or Comment's Likes look to one User; client/src/lib/likes.ts mirrors it. */
export type LikeState = { likeCount: number; likedByMe: boolean };

/** Selects what toLikeState needs, from the side of the User with this id; spread into a Post or Comment select. */
export function likeStateSelect(viewerId: string) {
  return {
    _count: { select: { likes: true } },
    // At most one row: whether the viewer Liked it.
    likes: { where: { userId: viewerId }, select: { userId: true } },
  } as const;
}

/** The LikeState from the fields likeStateSelect picked. */
export function toLikeState(selected: { _count: { likes: number }; likes: unknown[] }): LikeState {
  return { likeCount: selected._count.likes, likedByMe: selected.likes.length > 0 };
}

/** null when there is no Post or Comment with that id. */
export type LikeResult = LikeState | null;

/** Like the Post with this id as the User with this id; Liking it again changes nothing. */
export async function likePost(userId: string, postId: string): Promise<LikeResult> {
  if (!(await ignoringMissingTarget(prisma.postLike.createMany({ data: { userId, postId }, skipDuplicates: true })))) {
    return null;
  }
  return postLikeState(postId, true);
}

/** Remove the User's Like of the Post with this id, if they had one. */
export async function unlikePost(userId: string, postId: string): Promise<LikeResult> {
  await prisma.postLike.deleteMany({ where: { userId, postId } });
  return postLikeState(postId, false);
}

/** Like the Comment with this id as the User with this id; Liking it again changes nothing. */
export async function likeComment(userId: string, commentId: string): Promise<LikeResult> {
  if (
    !(await ignoringMissingTarget(prisma.commentLike.createMany({ data: { userId, commentId }, skipDuplicates: true })))
  ) {
    return null;
  }
  return commentLikeState(commentId, true);
}

/** Remove the User's Like of the Comment with this id, if they had one. */
export async function unlikeComment(userId: string, commentId: string): Promise<LikeResult> {
  await prisma.commentLike.deleteMany({ where: { userId, commentId } });
  return commentLikeState(commentId, false);
}

/**
 * Whether the insert went through, or false if its target doesn't exist. No separate existence check:
 * the foreign key also catches a target deleted while the request runs.
 */
async function ignoringMissingTarget(insert: Promise<unknown>): Promise<boolean> {
  try {
    await insert;
    return true;
  } catch (error) {
    if (isForeignKeyViolation(error)) return false;
    throw error;
  }
}

async function postLikeState(postId: string, likedByMe: boolean): Promise<LikeResult> {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { _count: { select: { likes: true } } } });
  return post && { likeCount: post._count.likes, likedByMe };
}

async function commentLikeState(commentId: string, likedByMe: boolean): Promise<LikeResult> {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { _count: { select: { likes: true } } },
  });
  return comment && { likeCount: comment._count.likes, likedByMe };
}
