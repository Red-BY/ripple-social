/**
 * Remembered content (ADR-0004): what each page loads, kept for the session so coming back shows it at once and
 * refreshes it quietly, and the signed-in User's own actions, which change every remembered copy they touch so a
 * return never shows the state from before them.
 */
import { type InfiniteData, infiniteQueryOptions, type QueryClient, type QueryKey, queryOptions } from "@tanstack/react-query";
import { type Comment, fetchComments } from "./comments";
import type { LikeState } from "./likes";
import { CARD_COMMENT_COUNT, type Feed, fetchFeed, fetchPost, fetchPostsBy, type PagedPosts, type Post } from "./posts";
import type { Relationship } from "./follows";
import { fetchProfile, type Profile } from "./profiles";
import type { UserLabel } from "./users";

/** A list of Posts' loaded pages, as remembered. */
type PostPages = InfiniteData<PagedPosts, string | undefined>;

/** The first part of each remembered query's key, which says what it remembers. */
const FEED = "feed";
const PROFILE = "profile";
const PROFILE_POSTS = "profilePosts";
const POST = "post";
const COMMENTS = "comments";

/** Where a Feed's Posts are remembered. */
export function feedQueryKey(feed: Feed) {
  return [FEED, feed] as const;
}

/** Where a User's Profile is remembered. */
export function profileQueryKey(username: string) {
  return [PROFILE, username] as const;
}

/** Where a User's Posts, as their Profile lists them, are remembered. */
export function profilePostsQueryKey(username: string) {
  return [PROFILE_POSTS, username] as const;
}

/** Where a Post, as its own page shows it, is remembered. */
export function postQueryKey(postId: string) {
  return [POST, postId] as const;
}

/** Where a Post's Comments are remembered. */
export function commentsQueryKey(postId: string) {
  return [COMMENTS, postId] as const;
}

/** A list of Posts, page by page. */
function pagedPostsQuery(queryKey: readonly string[], fetchPage: (cursor?: string) => Promise<PagedPosts>) {
  return infiniteQueryOptions({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

/** A Feed's Posts, page by page. */
export function feedQuery(feed: Feed) {
  return pagedPostsQuery(feedQueryKey(feed), (cursor) => fetchFeed(feed, cursor));
}

/** A User's Profile. */
export function profileQuery(username: string) {
  return queryOptions({ queryKey: profileQueryKey(username), queryFn: () => fetchProfile(username) });
}

/** A User's Posts, newest first, page by page. */
export function profilePostsQuery(username: string) {
  return pagedPostsQuery(profilePostsQueryKey(username), (cursor) => fetchPostsBy(username, cursor));
}

/** A Post, for its own page. */
export function postQuery(postId: string) {
  return queryOptions({ queryKey: postQueryKey(postId), queryFn: () => fetchPost(postId) });
}

/** All of a Post's Comments, oldest first. */
export function commentsQuery(postId: string) {
  return queryOptions({ queryKey: commentsQueryKey(postId), queryFn: () => fetchComments(postId) });
}

/**
 * Change every remembered query whose key starts with `queryKey` and has loaded, after the signed-in User changed it
 * on the server. A load already under way may have started before that change and would undo it when it lands, so it's
 * cancelled (keeping the change) and started again.
 */
function changeRemembered<T>(client: QueryClient, queryKey: QueryKey, change: (data: T) => T) {
  for (const query of client.getQueryCache().findAll({ queryKey })) {
    client.setQueryData<T>(query.queryKey, (data) => data && change(data));
    if (query.state.fetchStatus !== "fetching") continue;
    // Cancelling is synchronous: it puts back the data as changed above, or a first load's pending state.
    void client.cancelQueries({ queryKey: query.queryKey, exact: true });
    void client.refetchQueries({ queryKey: query.queryKey, exact: true });
  }
}

/** Change a list's Posts page by page, keeping each page's cursor. */
function eachPage(change: (posts: Post[]) => Post[]) {
  return (data: PostPages): PostPages => ({ ...data, pages: data.pages.map((page) => ({ ...page, posts: change(page.posts) })) });
}

/** Change the Posts in every remembered list of them (both Feeds, every Profile's), page by page. */
function changePostLists(client: QueryClient, change: (posts: Post[]) => Post[]) {
  for (const root of [FEED, PROFILE_POSTS]) changeRemembered(client, [root], eachPage(change));
}

/** Change every remembered copy of the Post with `postId`: in the lists, and its own page. */
function changePost(client: QueryClient, postId: string, change: (post: Post) => Post) {
  changePostLists(client, (posts) => posts.map((listed) => (listed.id === postId ? change(listed) : listed)));
  changeRemembered<Post>(client, postQueryKey(postId), change);
}

/** Change every remembered Post, wherever it's remembered. */
function changeEveryPost(client: QueryClient, change: (post: Post) => Post) {
  changePostLists(client, (posts) => posts.map(change));
  changeRemembered<Post>(client, [POST], change);
}

/** Put `post` at the top of a list's first page, unless it's already listed. */
function withPostOnTop(post: Post) {
  return (data: PostPages): PostPages => {
    if (data.pages.some((page) => page.posts.some((listed) => listed.id === post.id))) return data;
    const [first, ...rest] = data.pages;
    return first ? { ...data, pages: [{ ...first, posts: [post, ...first.posts] }, ...rest] } : data;
  };
}

/**
 * The signed-in User wrote `post`: it heads their Following Feed (their own Posts never show in Discover) and their
 * Profile's Posts.
 */
export function postWritten(client: QueryClient, post: Post): void {
  changeRemembered(client, feedQueryKey("following"), withPostOnTop(post));
  changeRemembered(client, profilePostsQueryKey(post.author.username), withPostOnTop(post));
}

/** The signed-in User deleted the Post with `postId`: it leaves every remembered list, and its page is forgotten. */
export function postDeleted(client: QueryClient, postId: string): void {
  changePostLists(client, (posts) => posts.filter((listed) => listed.id !== postId));
  client.removeQueries({ queryKey: postQueryKey(postId), exact: true });
  client.removeQueries({ queryKey: commentsQueryKey(postId), exact: true });
}

/** The signed-in User Liked or unLiked the Post with `postId`, which now has `likes`: every remembered copy shows them. */
export function postLikeChanged(client: QueryClient, postId: string, likes: LikeState): void {
  changePost(client, postId, (post) => ({ ...post, ...likes }));
}

/** Change the Comment with `commentId` wherever it's listed. */
function changeComment(comments: Comment[], commentId: string, change: (comment: Comment) => Comment): Comment[] {
  return comments.map((listed) => (listed.id === commentId ? change(listed) : listed));
}

/**
 * The signed-in User commented on a Post: its remembered Comments end with `comment`, and every remembered copy of
 * the Post counts it and shows it among its card's newest.
 */
export function commentAdded(client: QueryClient, comment: Comment): void {
  const isThisComment = (listed: Comment) => listed.id === comment.id;
  changeRemembered<Comment[]>(client, commentsQueryKey(comment.postId), (comments) =>
    comments.some(isThisComment) ? comments : [...comments, comment],
  );
  changePost(client, comment.postId, (post) =>
    post.latestComments.some(isThisComment)
      ? post
      : {
          ...post,
          commentCount: post.commentCount + 1,
          latestComments: [...post.latestComments, comment].slice(-CARD_COMMENT_COUNT),
        },
  );
}

/** The signed-in User deleted `comment`: it leaves every remembered list of Comments, and its Post counts one fewer. */
export function commentDeleted(client: QueryClient, comment: Comment): void {
  const isOtherComment = (listed: Comment) => listed.id !== comment.id;
  changeRemembered<Comment[]>(client, commentsQueryKey(comment.postId), (comments) => comments.filter(isOtherComment));
  changePost(client, comment.postId, (post) => ({
    ...post,
    commentCount: Math.max(0, post.commentCount - 1),
    latestComments: post.latestComments.filter(isOtherComment),
  }));
}

/** The signed-in User Liked or unLiked `comment`, which now has `likes`: every remembered copy shows them. */
export function commentLikeChanged(client: QueryClient, comment: Pick<Comment, "id" | "postId">, likes: LikeState): void {
  const withLikes = (listed: Comment) => ({ ...listed, ...likes });
  changeRemembered<Comment[]>(client, commentsQueryKey(comment.postId), (comments) =>
    changeComment(comments, comment.id, withLikes),
  );
  changePost(client, comment.postId, (post) => ({
    ...post,
    latestComments: changeComment(post.latestComments, comment.id, withLikes),
  }));
}

/** A change in how the signed-in User (`me`) stands towards another User (`username`). */
export type RelationshipChange = { me: string; username: string; before: Relationship; after: Relationship };

/**
 * The signed-in User's relationship to another User changed (a Follow Request sent or cancelled, an unfollow, or one
 * found accepted): their remembered Profile shows it, both Profiles count a Follow begun or ended, and unfollowing
 * takes the User's Posts out of the remembered Following Feed (ADR-0001).
 */
export function relationshipChanged(client: QueryClient, { me, username, before, after }: RelationshipChange): void {
  const follows = (relationship: Relationship) => (relationship === "following" ? 1 : 0);
  const followDelta = follows(after) - follows(before);
  changeRemembered<Profile>(client, profileQueryKey(username), (profile) => ({
    ...profile,
    relationship: after,
    followerCount: Math.max(0, profile.followerCount + followDelta),
  }));
  if (followDelta !== 0) {
    changeRemembered<Profile>(client, profileQueryKey(me), (profile) => ({
      ...profile,
      followingCount: Math.max(0, profile.followingCount + followDelta),
    }));
  }
  if (followDelta < 0) {
    changeRemembered(client, feedQueryKey("following"), eachPage((posts) => posts.filter((post) => post.author.username !== username)));
  }
}

/**
 * The signed-in User edited their Profile, which is now `profile`: it's remembered as edited, and their Posts and
 * Comments show the new name and avatar wherever they're remembered.
 */
export function profileEdited(client: QueryClient, profile: Profile): void {
  changeRemembered<Profile>(client, profileQueryKey(profile.username), () => profile);
  const label: UserLabel = { username: profile.username, displayName: profile.displayName, avatarUrl: profile.avatarUrl };
  const relabel = <T extends { author: UserLabel }>(authored: T): T =>
    authored.author.username === profile.username ? { ...authored, author: label } : authored;
  changeEveryPost(client, (post) => ({ ...relabel(post), latestComments: post.latestComments.map(relabel) }));
  changeRemembered<Comment[]>(client, [COMMENTS], (comments) => comments.map(relabel));
}
