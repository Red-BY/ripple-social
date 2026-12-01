import { type QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrivalStaleTime, preloadOpened, preloadPost, preloadProfile } from "./preload";
import { createQueryClient } from "./query-client";
import {
  commentsQueryKey,
  feedQueryKey,
  postQueryKey,
  profilePostsQueryKey,
  profileQuery,
  profileQueryKey,
  relationshipChanged,
} from "./remembered";

/** A stand-in for the API: every request is recorded, and each waits until the test answers it. */
function fakeServer() {
  const requests: { path: string; answer: (status: number, body: unknown) => void }[] = [];
  const made: string[] = [];
  vi.stubGlobal(
    "fetch",
    (url: string) =>
      new Promise<Response>((resolve) => {
        made.push(url.replace(/^\/api/, ""));
        requests.push({
          path: url.replace(/^\/api/, ""),
          answer: (status, body) => resolve(new Response(JSON.stringify(body), { status })),
        });
      }),
  );
  return {
    /** Every request made so far, answered or not. */
    paths: () => [...made],
    /** How many requests to `path` are still waiting for an answer. */
    pending: (path: string) => requests.filter((request) => request.path === path).length,
    /** Answer the oldest unanswered request to `path`. */
    answer(path: string, status: number, body: unknown) {
      const index = requests.findIndex((request) => request.path === path);
      if (index === -1) throw new Error(`No request to ${path}`);
      const [request] = requests.splice(index, 1);
      request!.answer(status, body);
    },
  };
}

const ada = {
  username: "ada",
  displayName: "Ada",
  avatarUrl: null,
  bio: "",
  isGuest: false,
  followerCount: 0,
  followingCount: 0,
  relationship: null,
};

let client: QueryClient;
let server: ReturnType<typeof fakeServer>;
beforeEach(() => {
  client = createQueryClient();
  server = fakeServer();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("preloadProfile", () => {
  it("loads the Profile's header and the first page of its Posts into the remembered store", async () => {
    preloadProfile(client, "ada");
    expect(server.paths()).toEqual(["/users/ada", "/users/ada/posts"]);
    server.answer("/users/ada", 200, { profile: ada });
    server.answer("/users/ada/posts", 200, { posts: [], nextCursor: null });
    await vi.waitFor(() => expect(client.getQueryData(profileQueryKey("ada"))).toEqual(ada));
    await vi.waitFor(() => expect(client.getQueryData(profilePostsQueryKey("ada"))).toMatchObject({ pages: [{ posts: [] }] }));
  });

  it("starts nothing for a Profile that's remembered (hovering doesn't refresh it) or already loading", () => {
    client.setQueryData(profileQueryKey("ada"), ada);
    client.setQueryData(profilePostsQueryKey("ada"), { pages: [{ posts: [], nextCursor: null }], pageParams: [undefined] });
    preloadProfile(client, "ada");
    preloadProfile(client, "bo");
    preloadProfile(client, "bo");
    expect(server.paths()).toEqual(["/users/bo", "/users/bo/posts"]);
  });
});

const card = {
  id: "p1",
  text: "Hello",
  image: null,
  imageRemovedAt: null,
  createdAt: "2026-12-01T12:00:00.000Z",
  author: { username: "ada", displayName: "Ada", avatarUrl: null },
  commentCount: 0,
  latestComments: [],
  likeCount: 0,
  likedByMe: false,
};

describe("preloadPost", () => {
  it("loads only the Comments of a Post a card lists, since the card's copy shows the Post", async () => {
    client.setQueryData(feedQueryKey("discover"), { pages: [{ posts: [card], nextCursor: null }], pageParams: [undefined] });
    preloadPost(client, "p1");
    expect(server.paths()).toEqual(["/posts/p1/comments"]);
    server.answer("/posts/p1/comments", 200, { comments: [] });
    await vi.waitFor(() => expect(client.getQueryData(commentsQueryKey("p1"))).toEqual([]));
  });

  it("loads the Post too when no card lists it", async () => {
    preloadPost(client, "p1");
    expect(server.paths()).toEqual(["/posts/p1/comments", "/posts/p1"]);
    server.answer("/posts/p1", 200, { post: card });
    await vi.waitFor(() => expect(client.getQueryData(postQueryKey("p1"))).toEqual(card));
  });

  it("starts nothing for a Post whose page is remembered", () => {
    client.setQueryData(postQueryKey("p1"), card);
    client.setQueryData(commentsQueryKey("p1"), []);
    preloadPost(client, "p1");
    expect(server.paths()).toEqual([]);
  });
});

describe("arriving at a preloaded page", () => {
  /** Open the Profile's header as its page does: from the preload, if that's still fresh enough to be the arrival's. */
  function openProfile() {
    const page = new QueryObserver(client, { ...profileQuery("ada"), staleTime: arrivalStaleTime(client, profileQueryKey("ada")) });
    const unsubscribe = page.subscribe(() => {});
    preloadOpened(client, profileQueryKey("ada"));
    return { page, unsubscribe };
  }

  async function preloadAda() {
    preloadProfile(client, "ada");
    server.answer("/users/ada", 200, { profile: ada });
    await vi.waitFor(() => expect(client.getQueryData(profileQueryKey("ada"))).toEqual(ada));
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T12:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for a preload still running, making no second request", async () => {
    preloadProfile(client, "ada");
    const { page, unsubscribe } = openProfile();
    expect(page.getCurrentResult().status).toBe("pending");
    server.answer("/users/ada", 200, { profile: ada });
    await vi.waitFor(() => expect(page.getCurrentResult().data).toEqual(ada));
    expect(server.paths().filter((path) => path === "/users/ada")).toHaveLength(1);
    unsubscribe();
  });

  it("uses a preload that finished less than 30 seconds ago without refreshing it", async () => {
    await preloadAda();
    vi.setSystemTime(new Date("2026-12-01T12:00:29.000Z"));
    const { page, unsubscribe } = openProfile();
    expect(page.getCurrentResult()).toMatchObject({ data: ada, fetchStatus: "idle" });
    expect(server.paths().filter((path) => path === "/users/ada")).toHaveLength(1);
    unsubscribe();
  });

  it("refreshes a preload older than that quietly, as any return does", async () => {
    await preloadAda();
    vi.setSystemTime(new Date("2026-12-01T12:00:31.000Z"));
    const { page, unsubscribe } = openProfile();
    expect(page.getCurrentResult()).toMatchObject({ data: ada, fetchStatus: "fetching" });
    unsubscribe();
  });

  it("refreshes on a return, even within 30 seconds of the preload", async () => {
    await preloadAda();
    openProfile().unsubscribe();
    const { page, unsubscribe } = openProfile();
    expect(page.getCurrentResult()).toMatchObject({ data: ada, fetchStatus: "fetching" });
    unsubscribe();
  });

  it("drops a failed preload silently, so the page runs the normal first load", async () => {
    preloadProfile(client, "ada");
    server.answer("/users/ada", 500, { error: "Down" });
    await vi.waitFor(() => expect(client.getQueryState(profileQueryKey("ada"))?.fetchStatus).toBe("idle"));
    const { page, unsubscribe } = openProfile();
    expect(page.getCurrentResult()).toMatchObject({ status: "pending", error: null, fetchStatus: "fetching" });
    server.answer("/users/ada", 500, { error: "Down" });
    await vi.waitFor(() => expect(page.getCurrentResult().status).toBe("error"));
    unsubscribe();
  });

  it("starts a preload again when the User's own action lands while it's running, since it may predate the action", async () => {
    preloadProfile(client, "ada");
    relationshipChanged(client, { me: { username: "me", displayName: "Me", avatarUrl: null }, user: ada, before: "none", after: "following" });
    // The server as it was when the preload started, then as it is after the action.
    server.answer("/users/ada", 200, { profile: ada });
    await vi.waitFor(() => expect(server.pending("/users/ada")).toBeGreaterThan(0));
    while (server.pending("/users/ada") > 0) {
      server.answer("/users/ada", 200, { profile: { ...ada, relationship: "following", followerCount: 1 } });
    }
    await vi.waitFor(() => expect(client.getQueryData(profileQueryKey("ada"))).toMatchObject({ relationship: "following" }));
  });

  it("shows the User's own actions taken before the page was ever opened", async () => {
    await preloadAda();
    relationshipChanged(client, { me: { username: "me", displayName: "Me", avatarUrl: null }, user: ada, before: "none", after: "following" });
    const { page, unsubscribe } = openProfile();
    expect(page.getCurrentResult().data).toMatchObject({ relationship: "following", followerCount: 1 });
    unsubscribe();
  });
});
