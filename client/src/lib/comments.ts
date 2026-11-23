import { api } from "./api";
import type { LikeState } from "./likes";
import { postPath } from "./posts";
import type { UserLabel } from "./users";

/** A Comment, as the API returns it; likedByMe is from the signed-in User's side. */
export type Comment = LikeState & {
  id: string;
  postId: string;
  text: string;
  /** ISO 8601. */
  createdAt: string;
  author: UserLabel;
};

/** Mirrors the limit in server/src/comments/comments.ts, so the composer can stop overlong input before sending it. */
export const MAX_COMMENT_TEXT_LENGTH = 280;

export async function createComment(postId: string, text: string): Promise<Comment> {
  const { comment } = await api<{ comment: Comment }>(`${postPath(postId)}/comments`, {
    method: "POST",
    body: { text },
  });
  return comment;
}

/** All of the Post's Comments, oldest first. */
export async function fetchComments(postId: string): Promise<Comment[]> {
  const { comments } = await api<{ comments: Comment[] }>(`${postPath(postId)}/comments`);
  return comments;
}

export async function deleteComment(commentId: string): Promise<void> {
  await api(`/comments/${encodeURIComponent(commentId)}`, { method: "DELETE" });
}
