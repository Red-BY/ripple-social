import type { Prisma } from "../../generated/prisma/client.js";
import { isForeignKeyViolation, prisma } from "../lib/prisma.js";
import { type LikeState, likeStateSelect, toLikeState } from "../likes/likes.js";
import { type ContentAuthor, containsLink, GUEST_LINK_MESSAGE } from "../moderation/links.js";
import { containsBannedText } from "../moderation/moderation.js";
import { toUserLabel, type UserLabel, userLabelSelect } from "../profiles/user-label.js";

// client/src/lib/comments.ts mirrors this limit.
const MAX_COMMENT_TEXT_LENGTH = 280;

/** A Comment as a signed-in User sees it; likedByMe is from that User's side. */
export type Comment = LikeState & {
  id: string;
  postId: string;
  text: string;
  createdAt: Date;
  author: UserLabel;
};

/** Selects what toComment needs to show a Comment to the User with this id. */
export function commentSelect(viewerId: string) {
  return {
    id: true,
    postId: true,
    text: true,
    createdAt: true,
    author: { select: userLabelSelect },
    ...likeStateSelect(viewerId),
  } as const satisfies Prisma.CommentSelect;
}

type SelectedComment = Prisma.CommentGetPayload<{ select: ReturnType<typeof commentSelect> }>;

export function toComment({ _count, likes, author, ...comment }: SelectedComment): Comment {
  return { ...comment, author: toUserLabel(author), ...toLikeState({ _count, likes }) };
}

export type CommentCreateResult =
  | { ok: true; comment: Comment }
  | { ok: false; reason: "invalid"; message: string }
  | { ok: false; reason: "no-such-post" };

/** Create a Comment by this User on the Post with this id, after checking its text. */
export async function createComment(
  author: ContentAuthor,
  postId: string,
  input: { text: unknown },
): Promise<CommentCreateResult> {
  const authorId = author.id;
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (text === "" || text.length > MAX_COMMENT_TEXT_LENGTH) {
    return { ok: false, reason: "invalid", message: `A Comment must be 1–${MAX_COMMENT_TEXT_LENGTH} characters.` };
  }
  if (containsBannedText(text)) {
    return { ok: false, reason: "invalid", message: "That Comment isn't allowed. Please reword it." };
  }
  if (author.isGuest && containsLink(text)) {
    return { ok: false, reason: "invalid", message: GUEST_LINK_MESSAGE };
  }
  try {
    // No separate existence check: the foreign key also catches a Post deleted while this request runs.
    const comment = await prisma.comment.create({ data: { authorId, postId, text }, select: commentSelect(authorId) });
    return { ok: true, comment: toComment(comment) };
  } catch (error) {
    if (isForeignKeyViolation(error)) return { ok: false, reason: "no-such-post" };
    throw error;
  }
}

/** All of the Post's Comments, oldest first, as the User with this id sees them, or null if there is no Post with this id. */
export async function listComments(viewerId: string, postId: string): Promise<Comment[] | null> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { comments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: commentSelect(viewerId) } },
  });
  return post ? post.comments.map(toComment) : null;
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

/** Delete the Comment with this id whoever authored it (its Likes cascade), as an admin takedown; false if there was none. */
export async function takeDownComment(commentId: string): Promise<boolean> {
  const { count } = await prisma.comment.deleteMany({ where: { id: commentId } });
  return count === 1;
}
