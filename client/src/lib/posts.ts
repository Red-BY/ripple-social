import { api } from "./api";
import { profilePath } from "./profiles";

/** A Post, as the API returns it. */
export type Post = {
  id: string;
  text: string;
  /** ISO 8601. */
  createdAt: string;
  author: { username: string; displayName: string };
};

/** One page of Posts, newest first; nextCursor fetches the page after it and is null on the last page. */
export type PagedPosts = { posts: Post[]; nextCursor: string | null };

/** Mirrors the limit in server/src/posts/posts.ts, so the composer can stop overlong input before sending it. */
export const MAX_POST_TEXT_LENGTH = 280;

/** The page showing this Post; the API serves the same path under /api. */
export function postPath(postId: string): string {
  return `/posts/${encodeURIComponent(postId)}`;
}

export async function createPost(text: string): Promise<Post> {
  const { post } = await api<{ post: Post }>("/posts", { method: "POST", body: { text } });
  return post;
}

export async function fetchPost(postId: string): Promise<Post> {
  const { post } = await api<{ post: Post }>(postPath(postId));
  return post;
}

export async function deletePost(postId: string): Promise<void> {
  await api(postPath(postId), { method: "DELETE" });
}

/** One page of this User's Posts; omit the cursor for the newest page. */
export async function fetchPostsBy(username: string, cursor?: string): Promise<PagedPosts> {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return api<PagedPosts>(`${profilePath(username)}/posts${query}`);
}
