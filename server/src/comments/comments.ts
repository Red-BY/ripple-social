import { prisma } from "../lib/prisma.js";
import { containsBannedText } from "../moderation/moderation.js";

// client/src/lib/comments.ts mirrors this limit.
const MAX_COMMENT_TEXT_LENGTH = 280;

/** A Comment as any signed-in User sees it. */
export type Comment = {
  id: string;
  postId: string;
  text: string;
  createdAt: Date;
  author: { username: string; displayName: string };
};

export const commentSelect = {
  id: true,
  postId: true,
  text: true,
  createdAt: true,
  author: { select: { username: true, displayName: true } },
} as const;

export type CommentCreateResult =
  | { ok: true; comment: Comment }
  | { ok: false; reason: "invalid"; message: string }
  | { ok: false; reason: "no-such-post" };

/** Create a Comment by the User with this id on the Post with this id, after checking its text. */
export async function createComment(
  authorId: string,
  postId: string,
  input: { text: unknown },
): Promise<CommentCreateResult> {
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (text === "" || text.length > MAX_COMMENT_TEXT_LENGTH) {
    return { ok: false, reason: "invalid", message: `A Comment must be 1–${MAX_COMMENT_TEXT_LENGTH} characters.` };
  }
  if (containsBannedText(text)) {
    return { ok: false, reason: "invalid", message: "That Comment isn't allowed. Please reword it." };
  }
  try {
    // No separate existence check: the foreign key also catches a Post deleted while this request runs.
    const comment = await prisma.comment.create({ data: { authorId, postId, text }, select: commentSelect });
    return { ok: true, comment };
  } catch (error) {
    if (isForeignKeyViolation(error)) return { ok: false, reason: "no-such-post" };
    throw error;
  }
}

function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2003";
}

/** All of the Post's Comments, oldest first, or null if there is no Post with this id. */
export async function listComments(postId: string): Promise<Comment[] | null> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { comments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: commentSelect } },
  });
  return post?.comments ?? null;
}

export type CommentDeleteResult = { ok: true } | { ok: false; reason: "not-found" | "not-author" };

/** Delete the Comment with this id, if the User with this id authored it. */
export async function deleteComment(userId: string, commentId: string): Promise<CommentDeleteResult> {
  // One statement, so the author check and the delete can't be split by a concurrent request.
  const { count } = await prisma.comment.deleteMany({ where: { id: commentId, authorId: userId } });
  if (count === 1) return { ok: true };
  const exists = await prisma.comment.count({ where: { id: commentId } });
  return { ok: false, reason: exists ? "not-author" : "not-found" };
}
