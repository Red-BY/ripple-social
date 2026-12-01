import { type InfiniteData, InfiniteQueryObserver, type QueryClient, QueryObserver } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Comment } from "./comments";
import type { Feed, PagedPosts, Post } from "./posts";
import {
  commentAdded,
  commentDeleted,
  commentLikeChanged,
  commentsQueryKey,
  feedQuery,
  feedQueryKey,
  followersQueryKey,
  followerRemoved,
  followRequestAccepted,
  followRequestDeclined,
  followRequestsQueryKey,
  postDeleted,
  postLikeChanged,
  postQuery,
  postQueryKey,
  postWritten,
  profileEdited,
  profilePostsQueryKey,
  profileQueryKey,
  relationshipChanged,
  requestCountQueryKey,
  usersQueryKey,
} from "./remembered";
import type { FollowRequests, PagedFollowers, PendingRequest, Relationship } from "./follows";
import type { PagedUsers, UserLabel, UserSummary } from "./users";
import type { Profile } from "./profiles";
import { createQueryClient } from "./query-client";

function post(id: string, overrides: Partial<Post> = {}): Post {
  return {
    id,
    text: `Post ${id}`,
    image: null,
    imageRemovedAt: null,
    createdAt: "2026-12-01T12:00:00.000Z",
    author: { username: "ada", displayName: "Ada", avatarUrl: null },
    commentCount: 0,
    latestComments: [],
    likeCount: 0,
    likedByMe: false,
    ...overrides,
  };
}

function remember(client: QueryClient, feed: Feed, pages: Post[][]) {
  client.setQueryData<InfiniteData<PagedPosts, string | undefined>>(feedQueryKey(feed), {
    pages: pages.map((posts, index) => ({ posts, nextCursor: index < pages.length - 1 ? `c${index + 1}` : null })),
    pageParams: pages.map((_, index) => (index === 0 ? undefined : `c${index}`)),
  });
}

function comment(id: string, postId: string, overrides: Partial<Comment> = {}): Comment {
  return {
    id,
    postId,
    text: `Comment ${id}`,
    createdAt: "2026-12-01T12:00:00.000Z",
    author: { username: "bo", displayName: "Bo", avatarUrl: null },
    likeCount: 0,
    likedByMe: false,
    ...overrides,
  };
}

type PostPages = InfiniteData<PagedPosts, string | undefined>;

function pagedData(pages: Post[][]): PostPages {
  return {
    pages: pages.map((posts, index) => ({ posts, nextCursor: index < pages.length - 1 ? `c${index + 1}` : null })),
    pageParams: pages.map((_, index) => (index === 0 ? undefined : `c${index}`)),
  };
}

function rememberProfilePosts(client: QueryClient, username: string, pages: Post[][]) {
  client.setQueryData(profilePostsQueryKey(username), pagedData(pages));
}

function rememberedProfilePosts(client: QueryClient, username: string): string[][] | undefined {
  return client
    .getQueryData<InfiniteData<PagedPosts>>(profilePostsQueryKey(username))
    ?.pages.map((page) => page.posts.map((listed) => listed.id));
}

function remembered(client: QueryClient, feed: Feed): string[][] | undefined {
  return client
    .getQueryData<InfiniteData<PagedPosts>>(feedQueryKey(feed))
    ?.pages.map((page) => page.posts.map((listed) => listed.id));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

/** The Following Feed's query, loading its pages from `fetchPage` instead of the server. */
function followingQueryWith(fetchPage: () => Promise<PagedPosts>) {
  return { ...feedQuery("following"), queryFn: fetchPage };
}

let client: QueryClient;
beforeEach(() => {
  client = createQueryClient();
});

describe("postWritten", () => {
  it("puts the new Post at the top of the remembered Following Feed, and nowhere else", () => {
    remember(client, "following", [[post("b"), post("a")]]);
    remember(client, "discover", [[post("x")]]);
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toEqual([["c", "b", "a"]]);
    expect(remembered(client, "discover")).toEqual([["x"]]);
  });

  it("doesn't list a Post twice", () => {
    remember(client, "following", [[post("c"), post("b")]]);
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
  });

  it("loads the Following Feed again when a load already under way may predate the Post", async () => {
    remember(client, "following", [[post("b")]]);
    // The server as it was when the refresh started, then as it is after the Post was written.
    const responses = [deferred<PagedPosts>(), deferred<PagedPosts>()];
    let call = 0;
    const refresh = client.fetchInfiniteQuery(followingQueryWith(() => responses[call++]!.promise));
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
    responses[0]!.resolve({ posts: [post("b")], nextCursor: null });
    responses[1]!.resolve({ posts: [post("c"), post("b")], nextCursor: null });
    await refresh.catch(() => {});
    await vi.waitFor(() => expect(client.getQueryState(feedQueryKey("following"))?.fetchStatus).toBe("idle"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
  });

  it("starts the on-screen Following Feed's first load again when it may predate the Post", async () => {
    const responses = [deferred<PagedPosts>(), deferred<PagedPosts>()];
    let call = 0;
    // The Following Feed on screen, loading its first page.
    const onScreen = new InfiniteQueryObserver(client, followingQueryWith(() => responses[call++]!.promise));
    const unsubscribe = onScreen.subscribe(() => {});
    postWritten(client, post("c"));
    responses[0]!.resolve({ posts: [post("b")], nextCursor: null });
    responses[1]!.resolve({ posts: [post("c"), post("b")], nextCursor: null });
    await vi.waitFor(() => expect(client.getQueryState(feedQueryKey("following"))?.fetchStatus).toBe("idle"));
    expect(remembered(client, "following")).toEqual([["c", "b"]]);
    unsubscribe();
  });

  it("leaves a Following Feed that was never loaded to its first load, which will include the Post", () => {
    postWritten(client, post("c"));
    expect(remembered(client, "following")).toBeUndefined();
  });

  it("heads the author's remembered Profile Posts, and no one else's", () => {
    rememberProfilePosts(client, "ada", [[post("b")]]);
    rememberProfilePosts(client, "bo", [[post("y")]]);
    postWritten(client, post("c"));
    expect(rememberedProfilePosts(client, "ada")).toEqual([["c", "b"]]);
    expect(rememberedProfilePosts(client, "bo")).toEqual([["y"]]);
  });
});

describe("postDeleted", () => {
  it("takes the Post out of every remembered Feed and page, keeping the rest in order", () => {
    remember(client, "following", [[post("d"), post("c")], [post("b"), post("a")]]);
    remember(client, "discover", [[post("x"), post("b")]]);
    postDeleted(client, "b");
    expect(remembered(client, "following")).toEqual([["d", "c"], ["a"]]);
    expect(remembered(client, "discover")).toEqual([["x"]]);
  });

  it("takes the Post out of every remembered Profile's Posts", () => {
    rememberProfilePosts(client, "ada", [[post("b"), post("a")]]);
    rememberProfilePosts(client, "bo", [[post("y")]]);
    postDeleted(client, "b");
    expect(rememberedProfilePosts(client, "ada")).toEqual([["a"]]);
    expect(rememberedProfilePosts(client, "bo")).toEqual([["y"]]);
  });

  it("forgets the Post's own page and its Comments, leaving other Posts' pages", () => {
    client.setQueryData(postQueryKey("b"), post("b"));
    client.setQueryData(commentsQueryKey("b"), [comment("c1", "b")]);
    client.setQueryData(postQueryKey("a"), post("a"));
    postDeleted(client, "b");
    expect(client.getQueryData(postQueryKey("b"))).toBeUndefined();
    expect(client.getQueryData(commentsQueryKey("b"))).toBeUndefined();
    expect(client.getQueryData<Post>(postQueryKey("a"))?.id).toBe("a");
  });
});

/** The Post page's query for `postId`, loading the Post from `fetchPost` instead of the server. */
function postQueryWith(postId: string, fetchPost: () => Promise<Post>) {
  return { ...postQuery(client, postId), queryFn: fetchPost };
}

describe("postQuery", () => {
  it("shows a Post listed on a card at once, then swaps in the Post as loaded", async () => {
    remember(client, "discover", [[post("x"), post("a", { likeCount: 4 })]]);
    const loaded = deferred<Post>();
    const onScreen = new QueryObserver(client, postQueryWith("a", () => loaded.promise));
    expect(onScreen.getCurrentResult().data).toMatchObject({ id: "a", likeCount: 4 });
    const unsubscribe = onScreen.subscribe(() => {});
    expect(onScreen.getCurrentResult().fetchStatus).toBe("fetching");
    loaded.resolve(post("a", { likeCount: 5 }));
    await vi.waitFor(() => expect(onScreen.getCurrentResult().data).toMatchObject({ likeCount: 5 }));
    unsubscribe();
  });

  it("finds the Post among a Profile's Posts too", () => {
    rememberProfilePosts(client, "ada", [[post("b")], [post("a", { text: "From the Profile" })]]);
    const onScreen = new QueryObserver(client, postQueryWith("a", () => new Promise<Post>(() => {})));
    expect(onScreen.getCurrentResult().data).toMatchObject({ id: "a", text: "From the Profile" });
  });

  it("starts with nothing when no card lists the Post, as for a pasted link", () => {
    remember(client, "following", [[post("b")]]);
    const onScreen = new QueryObserver(client, postQueryWith("a", () => new Promise<Post>(() => {})));
    expect(onScreen.getCurrentResult().data).toBeUndefined();
    expect(onScreen.getCurrentResult().status).toBe("pending");
  });
});

describe("postLikeChanged", () => {
  it("gives the Post its new Likes wherever it's remembered, leaving other Posts as they were", () => {
    remember(client, "following", [[post("b"), post("a", { likeCount: 4 })]]);
    remember(client, "discover", [[post("x")], [post("a", { likeCount: 4 })]]);
    postLikeChanged(client, "a", { likeCount: 5, likedByMe: true });
    const likesOf = (feed: Feed) =>
      client
        .getQueryData<InfiniteData<PagedPosts>>(feedQueryKey(feed))
        ?.pages.flatMap((page) => page.posts.map(({ id, likeCount, likedByMe }) => ({ id, likeCount, likedByMe })));
    expect(likesOf("following")).toEqual([
      { id: "b", likeCount: 0, likedByMe: false },
      { id: "a", likeCount: 5, likedByMe: true },
    ]);
    expect(likesOf("discover")).toEqual([
      { id: "x", likeCount: 0, likedByMe: false },
      { id: "a", likeCount: 5, likedByMe: true },
    ]);
  });

  it("gives the Post its new Likes on its own page and in a Profile's Posts", () => {
    client.setQueryData(postQueryKey("a"), post("a", { likeCount: 4 }));
    client.setQueryData(postQueryKey("b"), post("b"));
    rememberProfilePosts(client, "ada", [[post("a", { likeCount: 4 })]]);
    postLikeChanged(client, "a", { likeCount: 5, likedByMe: true });
    expect(client.getQueryData<Post>(postQueryKey("a"))).toMatchObject({ likeCount: 5, likedByMe: true });
    expect(client.getQueryData<Post>(postQueryKey("b"))).toMatchObject({ likeCount: 0, likedByMe: false });
    expect(client.getQueryData<PostPages>(profilePostsQueryKey("ada"))?.pages[0]?.posts[0]).toMatchObject({ likeCount: 5 });
  });
});

/** Every remembered copy of the Post with `postId`, from its page, the Feeds, and the Profiles' Posts. */
function copiesOf(client: QueryClient, postId: string): Post[] {
  const lists = client
    .getQueriesData<PostPages>({ predicate: (query) => query.queryKey[0] !== "post" && query.queryKey[0] !== "profile" && query.queryKey[0] !== "comments" })
    .flatMap(([, data]) => data?.pages.flatMap((page) => page.posts) ?? []);
  const own = client.getQueryData<Post>(postQueryKey(postId));
  return [...lists, ...(own ? [own] : [])].filter((listed) => listed.id === postId);
}

describe("commentAdded", () => {
  it("adds the Comment to the end of the Post's remembered Comments", () => {
    client.setQueryData(commentsQueryKey("a"), [comment("c1", "a")]);
    client.setQueryData(commentsQueryKey("b"), [comment("x1", "b")]);
    commentAdded(client, comment("c2", "a"));
    expect(client.getQueryData<Comment[]>(commentsQueryKey("a"))?.map(({ id }) => id)).toEqual(["c1", "c2"]);
    expect(client.getQueryData<Comment[]>(commentsQueryKey("b"))?.map(({ id }) => id)).toEqual(["x1"]);
  });

  it("doesn't list a Comment twice", () => {
    client.setQueryData(commentsQueryKey("a"), [comment("c1", "a")]);
    commentAdded(client, comment("c1", "a"));
    expect(client.getQueryData<Comment[]>(commentsQueryKey("a"))?.map(({ id }) => id)).toEqual(["c1"]);
  });

  it("counts it on every remembered copy of the Post, whose card shows it among its newest two", () => {
    const before = { commentCount: 2, latestComments: [comment("c1", "a"), comment("c2", "a")] };
    remember(client, "discover", [[post("a", before), post("b")]]);
    rememberProfilePosts(client, "ada", [[post("a", before)]]);
    client.setQueryData(postQueryKey("a"), post("a", before));
    commentAdded(client, comment("c3", "a"));
    const copies = copiesOf(client, "a");
    expect(copies).toHaveLength(3);
    for (const copy of copies) {
      expect(copy.commentCount).toBe(3);
      expect(copy.latestComments.map(({ id }) => id)).toEqual(["c2", "c3"]);
    }
    expect(copiesOf(client, "b")[0]?.commentCount).toBe(0);
  });
});

describe("commentDeleted", () => {
  it("takes the Comment out of the remembered Comments and every copy of its Post, counting one fewer", () => {
    const before = { commentCount: 3, latestComments: [comment("c2", "a"), comment("c3", "a")] };
    client.setQueryData(commentsQueryKey("a"), [comment("c1", "a"), comment("c2", "a"), comment("c3", "a")]);
    remember(client, "following", [[post("a", before)]]);
    client.setQueryData(postQueryKey("a"), post("a", before));
    commentDeleted(client, comment("c3", "a"));
    expect(client.getQueryData<Comment[]>(commentsQueryKey("a"))?.map(({ id }) => id)).toEqual(["c1", "c2"]);
    for (const copy of copiesOf(client, "a")) {
      expect(copy.commentCount).toBe(2);
      expect(copy.latestComments.map(({ id }) => id)).toEqual(["c2"]);
    }
  });
});

describe("commentLikeChanged", () => {
  it("gives the Comment its new Likes in its Post's Comments and wherever a card shows it", () => {
    client.setQueryData(commentsQueryKey("a"), [comment("c1", "a"), comment("c2", "a")]);
    remember(client, "discover", [[post("a", { commentCount: 2, latestComments: [comment("c1", "a"), comment("c2", "a")] })]]);
    commentLikeChanged(client, comment("c2", "a"), { likeCount: 1, likedByMe: true });
    const likes = (comments: Comment[] | undefined) => comments?.map(({ id, likeCount, likedByMe }) => ({ id, likeCount, likedByMe }));
    const expected = [
      { id: "c1", likeCount: 0, likedByMe: false },
      { id: "c2", likeCount: 1, likedByMe: true },
    ];
    expect(likes(client.getQueryData<Comment[]>(commentsQueryKey("a")))).toEqual(expected);
    expect(likes(copiesOf(client, "a")[0]?.latestComments)).toEqual(expected);
  });
});

function profile(username: string, overrides: Partial<Profile> = {}): Profile {
  return {
    username,
    displayName: username.toUpperCase(),
    avatarUrl: null,
    bio: "",
    isGuest: false,
    followerCount: 0,
    followingCount: 0,
    relationship: "none",
    ...overrides,
  };
}

function label(username: string): UserLabel {
  return { username, displayName: username.toUpperCase(), avatarUrl: null };
}

function usersPages<U extends UserLabel>(pages: U[][]): InfiniteData<{ users: U[]; nextCursor: string | null }, string | undefined> {
  return {
    pages: pages.map((users, index) => ({ users, nextCursor: index < pages.length - 1 ? `c${index + 1}` : null })),
    pageParams: pages.map((_, index) => (index === 0 ? undefined : `c${index}`)),
  };
}

function pending(username: string): PendingRequest {
  return { user: label(username), createdAt: "2026-12-01T12:00:00.000Z" };
}

function rememberedUsers(client: QueryClient, search: string) {
  return client
    .getQueryData<InfiniteData<PagedUsers>>(usersQueryKey(search))
    ?.pages.map((page) => page.users.map(({ username, relationship }) => `${username}:${relationship}`));
}

function rememberedFollowers(client: QueryClient, username: string) {
  return client
    .getQueryData<InfiniteData<PagedFollowers>>(followersQueryKey(username))
    ?.pages.map((page) => page.users.map((listed) => listed.username));
}

describe("relationshipChanged", () => {
  it("shows the new relationship wherever the User is listed in a remembered Users search", () => {
    const summary = (username: string, relationship: Relationship): UserSummary => ({ ...label(username), relationship });
    client.setQueryData(usersQueryKey(""), usersPages([[summary("al", "none")], [summary("bo", "none")]]));
    client.setQueryData(usersQueryKey("b"), usersPages([[summary("bo", "none")]]));
    client.setQueryData(usersQueryKey("c"), usersPages([[summary("cy", "none")]]));
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "none", after: "requested" });
    expect(rememberedUsers(client, "")).toEqual([["al:none"], ["bo:requested"]]);
    expect(rememberedUsers(client, "b")).toEqual([["bo:requested"]]);
    expect(rememberedUsers(client, "c")).toEqual([["cy:none"]]);
  });

  it("unfollowing drops a follower from their Profile and a Follow from the signed-in User's", () => {
    client.setQueryData(profileQueryKey("bo"), profile("bo", { relationship: "following", followerCount: 3 }));
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followingCount: 5 }));
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "following", after: "none" });
    expect(client.getQueryData(profileQueryKey("bo"))).toMatchObject({ relationship: "none", followerCount: 2 });
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ followingCount: 4 });
  });

  it("sending or cancelling a Follow Request changes only the relationship shown", () => {
    client.setQueryData(profileQueryKey("bo"), profile("bo", { followerCount: 3 }));
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followingCount: 5 }));
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "none", after: "requested" });
    expect(client.getQueryData(profileQueryKey("bo"))).toMatchObject({ relationship: "requested", followerCount: 3 });
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "requested", after: "none" });
    expect(client.getQueryData(profileQueryKey("bo"))).toMatchObject({ relationship: "none", followerCount: 3 });
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ followingCount: 5 });
  });

  it("a Follow Request found accepted counts the new Follow on both Profiles", () => {
    client.setQueryData(profileQueryKey("bo"), profile("bo", { relationship: "requested", followerCount: 3 }));
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followingCount: 5 }));
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "requested", after: "following" });
    expect(client.getQueryData(profileQueryKey("bo"))).toMatchObject({ relationship: "following", followerCount: 4 });
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ followingCount: 6 });
  });

  it("unfollowing takes the signed-in User out of the User's remembered followers; a Follow found accepted heads them", () => {
    client.setQueryData(followersQueryKey("bo"), usersPages([[label("cy"), label("ada")], [label("di")]]));
    client.setQueryData(followersQueryKey("cy"), usersPages([[label("ada")]]));
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "following", after: "none" });
    expect(rememberedFollowers(client, "bo")).toEqual([["cy"], ["di"]]);
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "requested", after: "following" });
    expect(rememberedFollowers(client, "bo")).toEqual([["ada", "cy"], ["di"]]);
    expect(rememberedFollowers(client, "cy")).toEqual([["ada"]]);
  });

  it("a Follow Request sent heads the remembered outgoing Requests; cancelled or found accepted, it leaves them", () => {
      client.setQueryData<FollowRequests>(followRequestsQueryKey, { incoming: [pending("bo")], outgoing: [pending("cy")] });
    const outgoing = () => client.getQueryData<FollowRequests>(followRequestsQueryKey)?.outgoing.map(({ user }) => user.username);
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "none", after: "requested" });
    expect(outgoing()).toEqual(["bo", "cy"]);
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "requested", after: "none" });
    expect(outgoing()).toEqual(["cy"]);
    relationshipChanged(client, { me: label("ada"), user: label("cy"), before: "requested", after: "following" });
    expect(outgoing()).toEqual([]);
    expect(client.getQueryData<FollowRequests>(followRequestsQueryKey)?.incoming).toEqual([pending("bo")]);
  });

  it("unfollowing takes the User's Posts out of the remembered Following Feed", () => {
    const byBo = (id: string) => post(id, { author: { username: "bo", displayName: "Bo", avatarUrl: null } });
    remember(client, "following", [[byBo("b2"), post("a1")], [byBo("b1")]]);
    relationshipChanged(client, { me: label("ada"), user: label("bo"), before: "following", after: "none" });
    expect(remembered(client, "following")).toEqual([["a1"], []]);
  });
});

describe("Follow Requests answered", () => {
  const incoming = () => client.getQueryData<FollowRequests>(followRequestsQueryKey)?.incoming.map(({ user }) => user.username);

  beforeEach(() => {
    client.setQueryData<FollowRequests>(followRequestsQueryKey, { incoming: [pending("bo"), pending("cy")], outgoing: [pending("di")] });
    client.setQueryData(requestCountQueryKey, 2);
  });

  it("accepting one takes it out of the incoming Requests and the badge, and counts the new follower everywhere", () => {
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followerCount: 4 }));
    client.setQueryData(profileQueryKey("bo"), profile("bo", { followingCount: 1 }));
    client.setQueryData(followersQueryKey("ada"), usersPages([[label("cy")]]));
    followRequestAccepted(client, { me: "ada", requester: label("bo") });
    expect(incoming()).toEqual(["cy"]);
    expect(client.getQueryData(requestCountQueryKey)).toBe(1);
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ followerCount: 5 });
    expect(client.getQueryData(profileQueryKey("bo"))).toMatchObject({ followingCount: 2 });
    expect(rememberedFollowers(client, "ada")).toEqual([["bo", "cy"]]);
  });

  it("declining one takes it out of the incoming Requests and the badge, and nothing else", () => {
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followerCount: 4 }));
    followRequestDeclined(client, "cy");
    expect(incoming()).toEqual(["bo"]);
    expect(client.getQueryData(requestCountQueryKey)).toBe(1);
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ followerCount: 4 });
    expect(client.getQueryData<FollowRequests>(followRequestsQueryKey)?.outgoing).toEqual([pending("di")]);
  });

  it("never counts fewer than none waiting", () => {
    client.setQueryData(requestCountQueryKey, 0);
    followRequestDeclined(client, "cy");
    expect(client.getQueryData(requestCountQueryKey)).toBe(0);
  });
});

describe("followerRemoved", () => {
  it("takes the follower out of the signed-in User's remembered followers, and the Follow off both Profiles", () => {
    client.setQueryData(followersQueryKey("ada"), usersPages([[label("bo")], [label("cy")]]));
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followerCount: 2 }));
    client.setQueryData(profileQueryKey("cy"), profile("cy", { followingCount: 3 }));
    followerRemoved(client, { me: "ada", follower: label("cy") });
    expect(rememberedFollowers(client, "ada")).toEqual([["bo"], []]);
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ followerCount: 1 });
    expect(client.getQueryData(profileQueryKey("cy"))).toMatchObject({ followingCount: 2 });
  });
});

describe("profileEdited", () => {
  const edited = profile("ada", { displayName: "Ada L.", bio: "New bio", avatarUrl: "/a.png", relationship: null });

  it("remembers the signed-in User's Profile as edited", () => {
    client.setQueryData(profileQueryKey("ada"), profile("ada", { relationship: null, followerCount: 2 }));
    profileEdited(client, { ...edited, followerCount: 2 });
    expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ displayName: "Ada L.", bio: "New bio", avatarUrl: "/a.png" });
  });

  it("labels their Posts and Comments with the new name and avatar wherever they're remembered, and no one else's", () => {
    const byAda = { username: "ada", displayName: "Ada", avatarUrl: null };
    const byBo = { username: "bo", displayName: "Bo", avatarUrl: null };
    const adaLabel = { username: "ada", displayName: "Ada L.", avatarUrl: "/a.png" };
    remember(client, "following", [[post("a", { author: byAda, latestComments: [comment("c1", "a", { author: byAda })] }), post("b", { author: byBo })]]);
    rememberProfilePosts(client, "ada", [[post("a", { author: byAda })]]);
    client.setQueryData(postQueryKey("b"), post("b", { author: byBo }));
    client.setQueryData(commentsQueryKey("b"), [comment("c2", "b", { author: byAda }), comment("c3", "b", { author: byBo })]);
    profileEdited(client, edited);
    for (const copy of copiesOf(client, "a")) expect(copy.author).toEqual(adaLabel);
    expect(copiesOf(client, "a")[0]?.latestComments[0]?.author).toEqual(adaLabel);
    for (const copy of copiesOf(client, "b")) expect(copy.author).toEqual(byBo);
    expect(client.getQueryData<Comment[]>(commentsQueryKey("b"))?.map(({ author }) => author)).toEqual([adaLabel, byBo]);
  });

  it("labels them with the new name and avatar in every remembered followers list", () => {
    client.setQueryData(followersQueryKey("bo"), usersPages([[label("cy"), label("ada")]]));
    profileEdited(client, edited);
    expect(client.getQueryData<InfiniteData<PagedFollowers>>(followersQueryKey("bo"))?.pages[0]?.users).toEqual([
      label("cy"),
      { username: "ada", displayName: "Ada L.", avatarUrl: "/a.png" },
    ]);
  });
});
