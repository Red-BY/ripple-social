import type { Prisma } from "../../generated/prisma/client.js";
import { type Comment, commentSelect, toComment } from "../comments/comments.js";
import { UnreadableImageError } from "../images/compress.js";
import type { ImageStorage } from "../images/image-storage.js";
import { discardStoredFile, type ImageStore, type StoredImage, storeImage } from "../images/images.js";
import { makeRoomFor, StorageFullError } from "../images/storage-budget.js";
import { type LikeState, likeStateSelect, toLikeState } from "../likes/likes.js";
import { isRecordNotFound, prisma } from "../lib/prisma.js";
import { type ContentAuthor, containsLink, GUEST_LINK_MESSAGE } from "../moderation/links.js";
import { containsBannedText } from "../moderation/moderation.js";
import { toUserLabel, type UserLabel, userLabelSelect } from "../profiles/user-label.js";

// client/src/lib/posts.ts mirrors this limit.
const MAX_POST_TEXT_LENGTH = 280;

/** How many of a Post's newest Comments its card shows. */
const CARD_COMMENT_COUNT = 2;

/** A Post as a signed-in User sees it; likedByMe (on it and its Comments) is from that User's side. */
export type Post = LikeState & {
  id: string;
  /** Empty when the Post is just an image. */
  text: string;
  /** width and height are the stored file's, in pixels; null for an image stored before they were recorded. */
  image: { url: string; width: number | null; height: number | null } | null;
  /** When the Post's image was evicted to free up space (ADR-0003); null if it never was. */
  imageRemovedAt: Date | null;
  createdAt: Date;
  author: UserLabel;
  commentCount: number;
  /** The newest CARD_COMMENT_COUNT Comments, oldest first, for the Post's card; the Post page fetches them all. */
  latestComments: Comment[];
};

/** Selects what toPost needs to show a Post to the User with this id. */
function postSelect(viewerId: string) {
  return {
    id: true,
    text: true,
    image: { select: { url: true, width: true, height: true } },
    imageRemovedAt: true,
    createdAt: true,
    author: { select: userLabelSelect },
    ...likeStateSelect(viewerId),
    // Overrides likeStateSelect's _count, adding the comment count to the like count.
    _count: { select: { comments: true, likes: true } },
    comments: {
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: CARD_COMMENT_COUNT,
      select: commentSelect(viewerId),
    },
  } as const satisfies Prisma.PostSelect;
}

type SelectedPost = Prisma.PostGetPayload<{ select: ReturnType<typeof postSelect> }>;

function toPost({ _count, comments, likes, author, ...post }: SelectedPost): Post {
  return {
    ...post,
    author: toUserLabel(author),
    ...toLikeState({ _count, likes }),
    commentCount: _count.comments,
    latestComments: comments.toReversed().map(toComment),
  };
}

export type PostCreateResult = { ok: true; post: Post } | { ok: false; message: string };

/** Create a Post by this User from its text, an uploaded image, or both, after checking them. */
export async function createPost(
  images: ImageStore,
  author: ContentAuthor,
  input: { text: unknown; image: Buffer | undefined },
): Promise<PostCreateResult> {
  const authorId = author.id;
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (text.length > MAX_POST_TEXT_LENGTH) {
    return { ok: false, message: `A Post's text can be at most ${MAX_POST_TEXT_LENGTH} characters.` };
  }
  if (text === "" && !input.image) {
    return { ok: false, message: `A Post needs text (up to ${MAX_POST_TEXT_LENGTH} characters), an image, or both.` };
  }
  if (containsBannedText(text)) {
    return { ok: false, message: "That Post isn't allowed. Please reword it." };
  }
  if (author.isGuest && containsLink(text)) {
    return { ok: false, message: GUEST_LINK_MESSAGE };
  }

  let image: StoredImage | undefined;
  try {
    image = input.image && (await storeImage(images.storage, input.image, "post"));
  } catch (error) {
    if (error instanceof UnreadableImageError) return { ok: false, message: error.message };
    throw error;
  }

  let committed: { post: SelectedPost; evicted: string[] };
  try {
    committed = await prisma.$transaction(async (tx) => {
      // The new file is already stored, so nothing is evicted unless its Post is saved too (ADR-0003).
      const evicted = image ? await makeRoomFor(tx, image.bytes, images.budgetBytes) : [];
      const post = await tx.post.create({
        data: { author: { connect: { id: authorId } }, text, ...(image && { image: { create: image } }) },
        select: postSelect(authorId),
      });
      return { post, evicted };
    });
  } catch (error) {
    // Nothing committed, so no file was evicted; don't leave a stored file that no row points at.
    if (image) await discardStoredFile(images.storage, image.providerId);
    if (error instanceof StorageFullError) return { ok: false, message: error.message };
    throw error;
  }

  // The evicted rows are gone, so their files go too; failures are only logged.
  for (const providerId of committed.evicted) await discardStoredFile(images.storage, providerId);
  return { ok: true, post: toPost(committed.post) };
}

/** The Post with this id as the User with this id sees it, or null if there is none. */
export async function findPost(viewerId: string, postId: string): Promise<Post | null> {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: postSelect(viewerId) });
  return post && toPost(post);
}

export type PostDeleteResult = { ok: true } | { ok: false; reason: "not-found" | "not-author" };

/** Delete the Post with this id, if the User with this id authored it, and its image (a failure to remove the file is only logged). */
export async function deletePost(imageStorage: ImageStorage, userId: string, postId: string): Promise<PostDeleteResult> {
  // The author check and the delete are one statement, so a concurrent request can't split them.
  if (await deletePostWhere(imageStorage, { id: postId, authorId: userId })) return { ok: true };
  const exists = await prisma.post.count({ where: { id: postId } });
  return { ok: false, reason: exists ? "not-author" : "not-found" };
}

/** Delete the Post with this id whoever authored it, and its image, as an admin takedown; false if there was none. */
export function takeDownPost(imageStorage: ImageStorage, postId: string): Promise<boolean> {
  return deletePostWhere(imageStorage, { id: postId });
}

/** Delete the Post matching `where` (its Comments and Likes cascade), its Image row, and then its stored file. */
async function deletePostWhere(imageStorage: ImageStorage, where: Prisma.PostWhereUniqueInput): Promise<boolean> {
  const deleted = await prisma.$transaction(async (tx) => {
    const post = await tx.post
      .delete({ where, select: { image: { select: { id: true, providerId: true } } } })
      .catch((error: unknown) => {
        if (isRecordNotFound(error)) return null;
        throw error;
      });
    if (post?.image) await tx.image.delete({ where: { id: post.image.id } });
    return post;
  });
  if (!deleted) return false;
  if (deleted.image) await discardStoredFile(imageStorage, deleted.image.providerId);
  return true;
}

const PAGE_SIZE = 20;

/** One page of Posts, newest first; pass nextCursor back to get the page after it (null on the last page). */
export type PagedPosts = { posts: Post[]; nextCursor: string | null };

export type PagedPostsResult = { ok: true; page: PagedPosts } | { ok: false; reason: "no-such-user" | "bad-cursor" };

/** The Posts by the User with this Username (any letter case), newest first, one page at a time, as the viewer sees them. */
export async function listPostsBy(viewerId: string, username: string, cursor: unknown): Promise<PagedPostsResult> {
  const after = cursor === undefined ? null : decodeCursor(cursor);
  if (after === undefined) return { ok: false, reason: "bad-cursor" };

  const author = await prisma.user.findUnique({ where: { usernameLower: username.toLowerCase() }, select: { id: true } });
  if (!author) return { ok: false, reason: "no-such-user" };

  return { ok: true, page: await pageOfPosts(viewerId, { authorId: author.id }, after) };
}

/** Following: by the viewer and the Users they Follow. Discover: by every other User. client/src/lib/posts.ts mirrors this list. */
export const FEEDS = ["discover", "following"] as const;
export type Feed = (typeof FEEDS)[number];

export type FeedResult = { ok: true; page: PagedPosts } | { ok: false; reason: "bad-cursor" };

/** One page of a Feed for the User with this id, newest first. */
export async function listFeed(viewerId: string, feed: Feed, cursor: unknown): Promise<FeedResult> {
  const after = cursor === undefined ? null : decodeCursor(cursor);
  if (after === undefined) return { ok: false, reason: "bad-cursor" };

  const followedByViewer: Prisma.UserWhereInput = { followers: { some: { followerId: viewerId } } };
  const where: Prisma.PostWhereInput =
    feed === "following"
      ? { OR: [{ authorId: viewerId }, { author: followedByViewer }] }
      : { authorId: { not: viewerId }, author: { NOT: followedByViewer } };
  return { ok: true, page: await pageOfPosts(viewerId, where, after) };
}

/** The page of Posts matching `where` that comes after the cursor position (or the newest page, given null), as the viewer sees them. */
async function pageOfPosts(viewerId: string, where: Prisma.PostWhereInput, after: Cursor | null): Promise<PagedPosts> {
  const posts = await prisma.post.findMany({
    where: {
      AND: [
        where,
        // Keyset pagination: Posts made after the first page loaded can't shift later pages.
        after
          ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] }
          : {},
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: PAGE_SIZE + 1,
    select: postSelect(viewerId),
  });
  const hasMore = posts.length > PAGE_SIZE;
  const page = posts.slice(0, PAGE_SIZE);
  return { posts: page.map(toPost), nextCursor: hasMore ? encodeCursor(page.at(-1)!) : null };
}

type Cursor = { createdAt: Date; id: string };

function encodeCursor({ createdAt, id }: Cursor): string {
  return Buffer.from(JSON.stringify([createdAt.toISOString(), id])).toString("base64url");
}

/** The position a cursor marks, or undefined if it isn't one encodeCursor made. */
function decodeCursor(cursor: unknown): Cursor | undefined {
  if (typeof cursor !== "string") return undefined;
  try {
    const [iso, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const createdAt = new Date(iso);
    if (typeof iso !== "string" || typeof id !== "string" || Number.isNaN(createdAt.getTime())) return undefined;
    return { createdAt, id };
  } catch {
    return undefined;
  }
}
