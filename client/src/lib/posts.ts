import { api } from "./api";
import type { Comment } from "./comments";
import type { LikeState } from "./likes";
import { profilePath } from "./profiles";
import type { UserLabel } from "./users";

/** A Post, as the API returns it; likedByMe is from the signed-in User's side. */
export type Post = LikeState & {
  id: string;
  /** Empty when the Post is just an image. */
  text: string;
  image: PostImage | null;
  /** ISO 8601; set once the Post's image was removed to free up space, null if it never was. */
  imageRemovedAt: string | null;
  /** ISO 8601. */
  createdAt: string;
  author: UserLabel;
  commentCount: number;
  /** The newest CARD_COMMENT_COUNT Comments, oldest first, for the Post's card; the Post page fetches them all. */
  latestComments: Comment[];
};

/** A Post's image; width and height are the stored file's, in pixels, or null for an image stored before they were recorded. */
export type PostImage = { url: string; width: number | null; height: number | null };

/** One page of Posts, newest first; nextCursor fetches the page after it and is null on the last page. */
export type PagedPosts = { posts: Post[]; nextCursor: string | null };

/** How many of its newest Comments a Post's card shows; mirrors CARD_COMMENT_COUNT in server/src/posts/posts.ts. */
export const CARD_COMMENT_COUNT = 2;

/** Mirrors the limit in server/src/posts/posts.ts, so the composer can stop overlong input before sending it. */
export const MAX_POST_TEXT_LENGTH = 280;

/** The page showing this Post; the API serves the same path under /api. */
export function postPath(postId: string): string {
  return `/posts/${encodeURIComponent(postId)}`;
}

/** Create a Post from text, an image, or both; with an image it is sent as a multipart upload. */
export async function createPost(text: string, image: File | null): Promise<Post> {
  let body: unknown = { text };
  if (image) {
    const form = new FormData();
    form.append("text", text);
    form.append("image", image);
    body = form;
  }
  const { post } = await api<{ post: Post }>("/posts", { method: "POST", body });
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
  return api<PagedPosts>(`${profilePath(username)}/posts${cursorQuery(cursor)}`);
}

/**
 * Following: Posts by the signed-in User and the Users they Follow. Discover: Posts by everyone else.
 * Mirrors FEEDS in server/src/posts/posts.ts.
 */
export const FEEDS = ["discover", "following"] as const;
export type Feed = (typeof FEEDS)[number];

/** One page of a Feed; omit the cursor for the newest page. */
export async function fetchFeed(feed: Feed, cursor?: string): Promise<PagedPosts> {
  return api<PagedPosts>(`/feeds/${feed}${cursorQuery(cursor)}`);
}

function cursorQuery(cursor: string | undefined): string {
  return cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
}
