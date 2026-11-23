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

async function postBy(agent: request.Agent, text = "A Post.") {
  const response = await agent.post("/api/posts").send({ text });
  expect(response.status).toBe(201);
  return response.body.post as { id: string };
}

async function commentOn(agent: request.Agent, postId: string, text: string) {
  const response = await agent.post(`/api/posts/${postId}/comments`).send({ text });
  expect(response.status).toBe(201);
  return response.body.comment as { id: string; text: string };
}

const NO_SUCH_ID = "6f1c3d2e-0000-4000-8000-000000000000";

describe("POST /api/posts/:postId/comments", () => {
  it("creates a Comment by the signed-in User on any Post", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);

    const response = await grace.post(`/api/posts/${post.id}/comments`).send({ text: "  Nice one.  " });

    expect(response.status).toBe(201);
    expect(response.body.comment).toEqual({
      id: expect.any(String),
      postId: post.id,
      text: "Nice one.",
      createdAt: expect.any(String),
      author: { username: "Grace", displayName: "Grace", avatarUrl: null },
      likeCount: 0,
      likedByMe: false,
    });
  });

  it("answers 404 for a Post that doesn't exist", async () => {
    const grace = await signedInAs("Grace");

    const response = await grace.post(`/api/posts/${NO_SUCH_ID}/comments`).send({ text: "Hello?" });

    expect(response.status).toBe(404);
  });

  it.each([
    ["blank", { text: "   " }],
    ["missing", {}],
    ["not text", { text: 42 }],
    ["longer than 280 characters", { text: "a".repeat(281) }],
  ])("rejects text that is %s", async (_case, body) => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);

    const response = await ada.post(`/api/posts/${post.id}/comments`).send(body);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/280/);
  });

  it("accepts exactly 280 characters", async () => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);

    const comment = await commentOn(ada, post.id, "a".repeat(280));

    expect(comment.text).toBe("a".repeat(280));
  });

  it("rejects text that fails the profanity filter", async () => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);

    const response = await ada.post(`/api/posts/${post.id}/comments`).send({ text: "what the fuck" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/isn't allowed/);
  });

  it("shares the content rate limit with Posts", async () => {
    const app = createApp({ contentRateLimitPerWindow: 2 });
    const ada = await signedInAs("Ada", app);
    const post = await postBy(ada);
    await commentOn(ada, post.id, "One.");

    const refusedComment = await ada.post(`/api/posts/${post.id}/comments`).send({ text: "Two." });
    const refusedPost = await ada.post("/api/posts").send({ text: "Another." });

    expect(refusedComment.status).toBe(429);
    expect(refusedPost.status).toBe(429);
  });
});

describe("GET /api/posts/:postId/comments", () => {
  it("lists all of a Post's Comments, oldest first", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const other = await postBy(ada, "Another Post.");
    for (let i = 1; i <= 25; i++) await commentOn(i % 2 ? grace : ada, post.id, `Comment ${i}`);
    await commentOn(grace, other.id, "Not on this Post.");

    const response = await grace.get(`/api/posts/${post.id}/comments`);

    expect(response.status).toBe(200);
    expect(response.body.comments.map((c: { text: string }) => c.text)).toEqual(
      Array.from({ length: 25 }, (_, i) => `Comment ${i + 1}`),
    );
    expect(response.body.comments[0].author).toEqual({ username: "Grace", displayName: "Grace", avatarUrl: null });
  });

  it("answers 404 for a Post that doesn't exist", async () => {
    const grace = await signedInAs("Grace");

    const response = await grace.get(`/api/posts/${NO_SUCH_ID}/comments`);

    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/comments/:commentId", () => {
  it("lets the author delete their Comment", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const comment = await commentOn(grace, post.id, "Oops.");
    await commentOn(grace, post.id, "Keep this.");

    const response = await grace.delete(`/api/comments/${comment.id}`);

    expect(response.status).toBe(204);
    const { comments } = (await grace.get(`/api/posts/${post.id}/comments`)).body;
    expect(comments.map((c: { text: string }) => c.text)).toEqual(["Keep this."]);
  });

  it("refuses to let anyone else delete a Comment, even the Post's author", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const comment = await commentOn(grace, post.id, "Mine.");

    const response = await ada.delete(`/api/comments/${comment.id}`);

    expect(response.status).toBe(403);
    expect((await ada.get(`/api/posts/${post.id}/comments`)).body.comments).toHaveLength(1);
  });

  it.each([
    ["no Comment has", NO_SUCH_ID],
    ["is not even a Comment id", "nonsense"],
  ])("answers 404 for an id that %s", async (_case, id) => {
    const ada = await signedInAs("Ada");

    const response = await ada.delete(`/api/comments/${id}`);

    expect(response.status).toBe(404);
  });
});

describe("editing a Comment", () => {
  it.each(["patch", "put"] as const)("is impossible: %s has no endpoint", async (method) => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);
    const comment = await commentOn(ada, post.id, "Final.");

    const response = await ada[method](`/api/comments/${comment.id}`).send({ text: "Edited." });

    expect(response.status).toBe(404);
    expect((await ada.get(`/api/posts/${post.id}/comments`)).body.comments[0].text).toBe("Final.");
  });
});

describe("deleting a Post", () => {
  it("deletes its Comments", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const comment = await commentOn(grace, post.id, "Gone with the Post.");

    expect((await ada.delete(`/api/posts/${post.id}`)).status).toBe(204);

    expect((await grace.get(`/api/posts/${post.id}/comments`)).status).toBe(404);
    expect((await grace.delete(`/api/comments/${comment.id}`)).status).toBe(404);
  });
});

describe("Posts as cards", () => {
  it("carry their comment count and latest 2 Comments, oldest of the two first, on every Post listing", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    for (const text of ["First.", "Second.", "Third."]) await commentOn(grace, post.id, text);

    const listings = [
      (await grace.get(`/api/posts/${post.id}`)).body.post,
      (await grace.get("/api/users/Ada/posts")).body.posts[0],
      (await grace.get("/api/feeds/discover")).body.posts[0],
      (await ada.get("/api/feeds/following")).body.posts[0],
    ];

    for (const listed of listings) {
      expect(listed.commentCount).toBe(3);
      expect(listed.latestComments.map((c: { text: string }) => c.text)).toEqual(["Second.", "Third."]);
      expect(listed.latestComments[0].author).toEqual({ username: "Grace", displayName: "Grace", avatarUrl: null });
    }
  });

  it("show none on a Post without Comments", async () => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);

    const { body } = await ada.get(`/api/posts/${post.id}`);

    expect(body.post).toMatchObject({ commentCount: 0, latestComments: [] });
  });
});
