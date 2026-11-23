import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function signedInAs(username: string, app = createApp()) {
  const agent = request.agent(app);
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

describe("POST /api/posts", () => {
  it("creates a text Post by the signed-in User", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").send({ text: "Hello, Ripple." });

    expect(response.status).toBe(201);
    expect(response.body.post).toEqual({
      id: expect.any(String),
      text: "Hello, Ripple.",
      image: null,
      imageRemovedAt: null,
      createdAt: expect.any(String),
      author: { username: "Ada", displayName: "Ada", avatarUrl: null },
      likeCount: 0,
      likedByMe: false,
      commentCount: 0,
      latestComments: [],
    });
  });

  it("trims surrounding whitespace and accepts exactly 280 characters", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").send({ text: `  ${"a".repeat(280)}  ` });

    expect(response.status).toBe(201);
    expect(response.body.post.text).toBe("a".repeat(280));
  });

  it.each([
    ["blank", { text: "   " }],
    ["missing", {}],
    ["not text", { text: 42 }],
    ["longer than 280 characters", { text: "a".repeat(281) }],
  ])("rejects text that is %s", async (_case, body) => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").send(body);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/280/);
  });

  it("rejects text that fails the profanity filter", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").send({ text: "what the fuck" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/isn't allowed/);
  });
});

describe("GET /api/posts/:postId", () => {
  it("shows any signed-in User another User's Post", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const { post } = (await ada.post("/api/posts").send({ text: "Hello, Ripple." })).body;

    const response = await grace.get(`/api/posts/${post.id}`);

    expect(response.status).toBe(200);
    expect(response.body.post).toEqual(post);
  });

  it.each([
    ["no Post has", "6f1c3d2e-0000-4000-8000-000000000000"],
    ["is not even a Post id", "nonsense"],
  ])("answers 404 for an id that %s", async (_case, id) => {
    const grace = await signedInAs("Grace");

    const response = await grace.get(`/api/posts/${id}`);

    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/posts/:postId", () => {
  it("lets the author delete their Post", async () => {
    const ada = await signedInAs("Ada");
    const { post } = (await ada.post("/api/posts").send({ text: "Oops." })).body;

    const response = await ada.delete(`/api/posts/${post.id}`);

    expect(response.status).toBe(204);
    expect((await ada.get(`/api/posts/${post.id}`)).status).toBe(404);
  });

  it("refuses to let anyone else delete a Post", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const { post } = (await ada.post("/api/posts").send({ text: "Mine." })).body;

    const response = await grace.delete(`/api/posts/${post.id}`);

    expect(response.status).toBe(403);
    expect((await grace.get(`/api/posts/${post.id}`)).body.post).toEqual(post);
  });

  it("answers 404 for a Post that doesn't exist", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.delete("/api/posts/6f1c3d2e-0000-4000-8000-000000000000");

    expect(response.status).toBe(404);
  });
});

describe("editing a Post", () => {
  it.each(["patch", "put"] as const)("is impossible: %s has no endpoint", async (method) => {
    const ada = await signedInAs("Ada");
    const { post } = (await ada.post("/api/posts").send({ text: "Final." })).body;

    const response = await ada[method](`/api/posts/${post.id}`).send({ text: "Edited." });

    expect(response.status).toBe(404);
    expect((await ada.get(`/api/posts/${post.id}`)).body.post.text).toBe("Final.");
  });
});

describe("GET /api/users/:username/posts", () => {
  async function post(agent: request.Agent, text: string) {
    const response = await agent.post("/api/posts").send({ text });
    expect(response.status).toBe(201);
    return response.body.post;
  }

  it("lists only that User's Posts, newest first", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await post(ada, "First.");
    await post(grace, "Not Ada's.");
    await post(ada, "Second.");

    const response = await grace.get("/api/users/ada/posts");

    expect(response.status).toBe(200);
    expect(response.body.posts.map((p: { text: string }) => p.text)).toEqual(["Second.", "First."]);
    expect(response.body.nextCursor).toBeNull();
  });

  it("pages through 20 at a time without repeating Posts made in between", async () => {
    const ada = await signedInAs("Ada");
    for (let i = 1; i <= 25; i++) await post(ada, `Post ${i}`);

    const first = await ada.get("/api/users/Ada/posts");
    await post(ada, "Posted while reading.");
    const second = await ada.get("/api/users/Ada/posts").query({ cursor: first.body.nextCursor });

    const texts = (page: request.Response) => page.body.posts.map((p: { text: string }) => p.text);
    expect(texts(first)).toEqual(Array.from({ length: 20 }, (_, i) => `Post ${25 - i}`));
    expect(first.body.nextCursor).toEqual(expect.any(String));
    expect(texts(second)).toEqual(["Post 5", "Post 4", "Post 3", "Post 2", "Post 1"]);
    expect(second.body.nextCursor).toBeNull();
  });

  it("neither skips nor repeats Posts made in the same instant", async () => {
    const ada = await signedInAs("Ada");
    const { id: authorId } = await prisma.user.findUniqueOrThrow({ where: { usernameLower: "ada" } });
    // Only direct inserts can share a timestamp exactly.
    const createdAt = new Date("2026-01-01T00:00:00Z");
    await prisma.post.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({ authorId, text: `Post ${i}`, createdAt })),
    });

    const first = await ada.get("/api/users/Ada/posts");
    const second = await ada.get("/api/users/Ada/posts").query({ cursor: first.body.nextCursor });

    const ids = [...first.body.posts, ...second.body.posts].map((p: { id: string }) => p.id);
    expect(ids).toHaveLength(30);
    expect(new Set(ids).size).toBe(30);
  });

  it("answers 404 for a Username no User has", async () => {
    const grace = await signedInAs("Grace");

    const response = await grace.get("/api/users/nobody/posts");

    expect(response.status).toBe(404);
  });

  it("answers 400 for a cursor it didn't issue", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.get("/api/users/Ada/posts").query({ cursor: "garbage" });

    expect(response.status).toBe(400);
  });
});

describe("the content rate limit", () => {
  it("refuses a User's Posts beyond the limit with 429, without affecting other Users", async () => {
    const app = createApp({ contentRateLimitPerWindow: 2 });
    const ada = await signedInAs("Ada", app);
    const grace = await signedInAs("Grace", app);
    await ada.post("/api/posts").send({ text: "One." });
    await ada.post("/api/posts").send({ text: "Two." });

    const refused = await ada.post("/api/posts").send({ text: "Three." });
    const others = await grace.post("/api/posts").send({ text: "Mine." });

    expect(refused.status).toBe(429);
    expect(refused.body.error).toMatch(/wait/i);
    expect(others.status).toBe(201);
  });
});
