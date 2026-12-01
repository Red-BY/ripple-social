/**
 * Remembered content (ADR-0004): what each page loads, kept for the session so coming back shows it at once and
 * refreshes it quietly, and the signed-in User's own actions, which change every remembered copy they touch so a
 * return never shows the state from before them.
 */
import { type InfiniteData, infiniteQueryOptions, type QueryClient, type QueryKey, queryOptions } from "@tanstack/react-query";
import { type Comment, fetchComments } from "./comments";
import type { LikeState } from "./likes";
import { CARD_COMMENT_COUNT, type Feed, fetchFeed, fetchPost, fetchPostsBy, type PagedPosts, type Post } from "./posts";
import { fetchFollowers, fetchFollowRequests, fetchIncomingRequestCount, type FollowRequests, type PendingRequest, type Relationship } from "./follows";
import { fetchProfile, type Profile } from "./profiles";
import { fetchUsers, type UserLabel, type UserSummary } from "./users";

/** A list of Posts' loaded pages, as remembered. */
type PostPages = InfiniteData<PagedPosts, string | undefined>;

/** A list of Users' loaded pages (the Users index, a User's followers), as remembered. */
type UserPages<U extends UserLabel> = InfiniteData<{ users: U[]; nextCursor: string | null }, string | undefined>;

/** The first part of each remembered query's key, which says what it remembers. */
const FEED = "feed";
const PROFILE = "profile";
const PROFILE_POSTS = "profilePosts";
const POST = "post";
const COMMENTS = "comments";
const USERS = "users";
const FOLLOWERS = "followers";

/** Where the signed-in User's pending Follow Requests, both ways, are remembered. */
export const followRequestsQueryKey = ["followRequests"] as const;

/** Where the number of Follow Requests waiting on the signed-in User, which the navigation badge shows, is remembered. */
export const requestCountQueryKey = ["followRequestCount"] as const;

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

/** Where the Users index's results for `search` ("" for every User) are remembered. */
export function usersQueryKey(search: string) {
  return [USERS, search] as const;
}

/** Where a User's followers are remembered. */
export function followersQueryKey(username: string) {
  return [FOLLOWERS, username] as const;
}

/** A server list (Posts, Users), page by page; a page's nextCursor fetches the page after it, and is null on the last. */
function pagedQuery<P extends { nextCursor: string | null }>(queryKey: readonly string[], fetchPage: (cursor?: string) => Promise<P>) {
  return infiniteQueryOptions({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });
}

/** A Feed's Posts, page by page. */
export function feedQuery(feed: Feed) {
  return pagedQuery(feedQueryKey(feed), (cursor) => fetchFeed(feed, cursor));
}

/** The Users index's results for `search` ("" for every User), page by page; each search is remembered on its own. */
export function usersQuery(search: string) {
  return pagedQuery(usersQueryKey(search), (cursor) => fetchUsers(search, cursor));
}

/** A User's followers, most recent Follow first, page by page. */
export function followersQuery(username: string) {
  return pagedQuery(followersQueryKey(username), (cursor) => fetchFollowers(username, cursor));
}

/** The signed-in User's pending Follow Requests, incoming and outgoing. */
export function followRequestsQuery() {
  return queryOptions({ queryKey: followRequestsQueryKey, queryFn: fetchFollowRequests });
}

/** How many Follow Requests are waiting on the signed-in User. */
export function requestCountQuery() {
  return queryOptions({ queryKey: requestCountQueryKey, queryFn: fetchIncomingRequestCount });
}

/** A User's Profile. */
export function profileQuery(username: string) {
  return queryOptions({ queryKey: profileQueryKey(username), queryFn: () => fetchProfile(username) });
}

/** A User's Posts, newest first, page by page. */
export function profilePostsQuery(username: string) {
  return pagedQuery(profilePostsQueryKey(username), (cursor) => fetchPostsBy(username, cursor));
}

/**
 * A Post, for its own page. One that isn't remembered but is listed on a card (in a Feed or a Profile's Posts) starts
 * from that card's copy, so it shows in the first frame and refreshes at once; a Post no card lists (a pasted link)
 * starts with nothing.
 */
export function postQuery(client: QueryClient, postId: string) {
  return queryOptions({
    queryKey: postQueryKey(postId),
    queryFn: () => fetchPost(postId),
    initialData: () => listedPost(client, postId)?.post,
    initialDataUpdatedAt: () => listedPost(client, postId)?.updatedAt,
  });
}

/** The most recently loaded copy of the Post with `postId` in any remembered list of Posts, and when it was loaded. */
export function listedPost(client: QueryClient, postId: string): { post: Post; updatedAt: number } | undefined {
  let found: { post: Post; updatedAt: number } | undefined;
  for (const root of [FEED, PROFILE_POSTS]) {
    for (const query of client.getQueryCache().findAll({ queryKey: [root] })) {
      const { data, dataUpdatedAt } = query.state as { data: PostPages | undefined; dataUpdatedAt: number };
      const post = data?.pages.flatMap((page) => page.posts).find((listed) => listed.id === postId);
      if (post && (!found || dataUpdatedAt > found.updatedAt)) found = { post, updatedAt: dataUpdatedAt };
    }
  }
  return found;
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
    client.setQueryData<T>(query.queryKey, (data) => (data === undefined ? data : change(data)));
    if (query.state.fetchStatus !== "fetching") continue;
    // Cancelling is synchronous: it puts back the data as changed above, or a first load's pending state.
    void client.cancelQueries({ queryKey: query.queryKey, exact: true });
    // A first load no page is showing yet (a preload) counts as disabled, which refetching skips: start it directly.
    if (query.state.data === undefined && query.getObserversCount() === 0) void query.fetch().catch(() => {});
    else void client.refetchQueries({ queryKey: query.queryKey, exact: true });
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

/**
 * The Post with `postId` is gone: the signed-in User deleted it, or a refresh found it deleted. It leaves every
 * remembered list, and its page and Comments are forgotten, so going Back never shows it.
 */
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

/** Change a list of Users page by page, keeping each page's cursor. */
function eachUsersPage<U extends UserLabel>(change: (users: U[]) => U[]) {
  return (data: UserPages<U>): UserPages<U> => ({
    ...data,
    pages: data.pages.map((page) => ({ ...page, users: change(page.users) })),
  });
}

/** Just how `user` is labelled, without whatever else it carries (a relationship, a bio). */
function labelOf({ username, displayName, avatarUrl }: UserLabel): UserLabel {
  return { username, displayName, avatarUrl };
}

/** Put `user` at the top of a list of Users' first page, unless they're already listed. */
function withUserOnTop<U extends UserLabel>(user: U) {
  return (data: UserPages<U>): UserPages<U> => {
    if (data.pages.some((page) => page.users.some((listed) => listed.username === user.username))) return data;
    const [first, ...rest] = data.pages;
    return first ? { ...data, pages: [{ ...first, users: [user, ...first.users] }, ...rest] } : data;
  };
}

/** Take the User called `username` out of a list of Users, page by page. */
function withoutUser(username: string) {
  return eachUsersPage<UserLabel>((users) => users.filter((listed) => listed.username !== username));
}

/** Change one side of the remembered Follow Requests. */
function changeRequests(client: QueryClient, side: keyof FollowRequests, change: (requests: PendingRequest[]) => PendingRequest[]) {
  changeRemembered<FollowRequests>(client, followRequestsQueryKey, (requests) => ({ ...requests, [side]: change(requests[side]) }));
}

/** Take the request to or from the User called `username` out of a side of the Follow Requests. */
function withoutRequestFrom(username: string) {
  return (requests: PendingRequest[]) => requests.filter((request) => request.user.username !== username);
}

/** A change in how the signed-in User (`me`) stands towards another User (`user`). */
export type RelationshipChange = { me: UserLabel; user: UserLabel; before: Relationship; after: Relationship };

/**
 * The signed-in User's relationship to another User changed (a Follow Request sent or cancelled, an unfollow, or one
 * found accepted): their remembered Profile shows it, both Profiles count a Follow begun or ended, and unfollowing
 * takes the User's Posts out of the remembered Following Feed (ADR-0001).
 */
export function relationshipChanged(client: QueryClient, { me, user, before, after }: RelationshipChange): void {
  const { username } = user;
  const follows = (relationship: Relationship) => (relationship === "following" ? 1 : 0);
  const followDelta = follows(after) - follows(before);
  changeRemembered<Profile>(client, profileQueryKey(username), (profile) => ({ ...profile, relationship: after }));
  if (followDelta !== 0) followChanged(client, { follower: me, followee: username, begun: followDelta > 0 });
  changeRemembered(
    client,
    [USERS],
    eachUsersPage<UserSummary>((users) => users.map((listed) => (listed.username === username ? { ...listed, relationship: after } : listed))),
  );
  if (after === "requested" && before !== "requested") {
    const request: PendingRequest = { user: labelOf(user), createdAt: new Date().toISOString() };
    changeRequests(client, "outgoing", (requests) =>
      requests.some((listed) => listed.user.username === username) ? requests : [request, ...requests],
    );
  } else if (before === "requested" && after !== "requested") {
    changeRequests(client, "outgoing", withoutRequestFrom(username));
  }
  if (followDelta < 0) {
    changeRemembered(client, feedQueryKey("following"), eachPage((posts) => posts.filter((post) => post.author.username !== username)));
  }
}

/**
 * A Follow of `followee` by `follower` began or ended: it counts on both remembered Profiles, and `follower` heads or
 * leaves the followee's remembered followers.
 */
function followChanged(client: QueryClient, { follower, followee, begun }: { follower: UserLabel; followee: string; begun: boolean }) {
  const delta = begun ? 1 : -1;
  changeRemembered<Profile>(client, profileQueryKey(followee), (profile) => ({
    ...profile,
    followerCount: Math.max(0, profile.followerCount + delta),
  }));
  changeRemembered<Profile>(client, profileQueryKey(follower.username), (profile) => ({
    ...profile,
    followingCount: Math.max(0, profile.followingCount + delta),
  }));
  changeRemembered(client, followersQueryKey(followee), begun ? withUserOnTop(labelOf(follower)) : withoutUser(follower.username));
}

/** A Follow Request to the signed-in User was answered (or found gone): it leaves the incoming Requests and the badge. */
function incomingRequestAnswered(client: QueryClient, requester: string) {
  changeRequests(client, "incoming", withoutRequestFrom(requester));
  changeRemembered<number>(client, requestCountQueryKey, (count) => Math.max(0, count - 1));
}

/**
 * The signed-in User (`me`) accepted `requester`'s Follow Request: it's no longer waiting, and the new Follow heads
 * their remembered followers and counts on both Profiles.
 */
export function followRequestAccepted(client: QueryClient, { me, requester }: { me: string; requester: UserLabel }): void {
  incomingRequestAnswered(client, requester.username);
  followChanged(client, { follower: requester, followee: me, begun: true });
}

/** The signed-in User declined the Follow Request from `requester`: it's no longer waiting. */
export function followRequestDeclined(client: QueryClient, requester: string): void {
  incomingRequestAnswered(client, requester);
}

/**
 * The Follow Request from `requester` turned out to be gone already (they cancelled it, or it was answered in another
 * tab): it's no longer waiting. Whether a Follow began is unknown until the remembered copies next refresh.
 */
export function followRequestGone(client: QueryClient, requester: string): void {
  incomingRequestAnswered(client, requester);
}

/** The signed-in User (`me`) removed `follower` from their followers: the Follow leaves their list and both Profiles. */
export function followerRemoved(client: QueryClient, { me, follower }: { me: string; follower: UserLabel }): void {
  followChanged(client, { follower, followee: me, begun: false });
}

/**
 * The signed-in User edited their Profile, which is now `profile`: it's remembered as edited, and their Posts and
 * Comments, and they in other Users' followers, show the new name and avatar wherever they're remembered.
 */
export function profileEdited(client: QueryClient, profile: Profile): void {
  changeRemembered<Profile>(client, profileQueryKey(profile.username), () => profile);
  const label: UserLabel = { username: profile.username, displayName: profile.displayName, avatarUrl: profile.avatarUrl };
  const relabel = <T extends { author: UserLabel }>(authored: T): T =>
    authored.author.username === profile.username ? { ...authored, author: label } : authored;
  changeEveryPost(client, (post) => ({ ...relabel(post), latestComments: post.latestComments.map(relabel) }));
  changeRemembered<Comment[]>(client, [COMMENTS], (comments) => comments.map(relabel));
  changeRemembered(
    client,
    [FOLLOWERS],
    eachUsersPage<UserLabel>((users) => users.map((listed) => (listed.username === profile.username ? label : listed))),
  );
}
