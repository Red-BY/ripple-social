import { api } from "./api";
import { postPath } from "./posts";

/** How a Post or Comment's Likes look to the signed-in User; mirrors LikeState in server/src/likes/likes.ts. */
export type LikeState = { likeCount: number; likedByMe: boolean };

/** Something the signed-in User can Like: a Post, or a Comment on the Post with `postId`. */
export type LikeTarget = { kind: "post"; id: string } | { kind: "comment"; id: string; postId: string };

function likePath({ kind, id }: LikeTarget): string {
  return kind === "post" ? `${postPath(id)}/like` : `/comments/${encodeURIComponent(id)}/like`;
}

/** Like the target (liked: true) or remove the Like (liked: false); answers its LikeState after the change. */
export async function setLiked(target: LikeTarget, liked: boolean): Promise<LikeState> {
  return api<LikeState>(likePath(target), { method: liked ? "PUT" : "DELETE" });
}

/** The state after the signed-in User toggles their Like, shown before the server confirms it. */
export function toggledLike({ likeCount, likedByMe }: LikeState): LikeState {
  return { likeCount: likeCount + (likedByMe ? -1 : 1), likedByMe: !likedByMe };
}

/** How many Likes something has, as a label: "No Likes", "1 Like", "1,234 Likes". */
export function formatLikeCount(count: number): string {
  if (count === 0) return "No Likes";
  return `${count.toLocaleString("en-US")} ${count === 1 ? "Like" : "Likes"}`;
}
