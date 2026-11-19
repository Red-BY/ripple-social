import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function signedInAs(username: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

async function postBy(agent: request.Agent, text = "A Post.") {
  const response = await agent.post("/api/posts").send({ text });
  expect(response.status).toBe(201);
  return response.body.post as { id: string };
}

async function commentOn(agent: request.Agent, postId: string, text = "A Comment.") {
  const response = await agent.post(`/api/posts/${postId}/comments`).send({ text });
  expect(response.status).toBe(201);
  return response.body.comment as { id: string };
}

const NO_SUCH_ID = "6f1c3d2e-0000-4000-8000-000000000000";

describe("PUT /api/posts/:postId/like", () => {
  it("Likes the Post for the signed-in User", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);

    const response = await grace.put(`/api/posts/${post.id}/like`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ likeCount: 1, likedByMe: true });
  });

  it("is idempotent: Liking twice still counts one Like", async () => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);

    await ada.put(`/api/posts/${post.id}/like`);
    const response = await ada.put(`/api/posts/${post.id}/like`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ likeCount: 1, likedByMe: true });
  });

  it("answers 404 for a Post that doesn't exist", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.put(`/api/posts/${NO_SUCH_ID}/like`);

    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/posts/:postId/like", () => {
  it("removes only the signed-in User's Like", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    await ada.put(`/api/posts/${post.id}/like`);
    await grace.put(`/api/posts/${post.id}/like`);

    const response = await grace.delete(`/api/posts/${post.id}/like`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ likeCount: 1, likedByMe: false });
  });

  it("succeeds when there was no Like to remove", async () => {
    const ada = await signedInAs("Ada");
    const post = await postBy(ada);

    const response = await ada.delete(`/api/posts/${post.id}/like`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ likeCount: 0, likedByMe: false });
  });

  it("answers 404 for a Post that doesn't exist", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.delete(`/api/posts/${NO_SUCH_ID}/like`);

    expect(response.status).toBe(404);
  });
});

describe("PUT and DELETE /api/comments/:commentId/like", () => {
  it("Likes a Comment once however often it's Liked, and removes the Like", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const comment = await commentOn(ada, post.id);

    await grace.put(`/api/comments/${comment.id}/like`);
    const liked = await grace.put(`/api/comments/${comment.id}/like`);
    const unliked = await grace.delete(`/api/comments/${comment.id}/like`);

    expect(liked.status).toBe(200);
    expect(liked.body).toEqual({ likeCount: 1, likedByMe: true });
    expect(unliked.status).toBe(200);
    expect(unliked.body).toEqual({ likeCount: 0, likedByMe: false });
  });

  it("answers 404 for a Comment that doesn't exist", async () => {
    const ada = await signedInAs("Ada");

    expect((await ada.put(`/api/comments/${NO_SUCH_ID}/like`)).status).toBe(404);
    expect((await ada.delete(`/api/comments/${NO_SUCH_ID}/like`)).status).toBe(404);
  });
});

describe("Like counts and likedByMe", () => {
  it("show on every Post and Comment the API returns, from each viewer's side", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const comment = await commentOn(ada, post.id);
    await grace.put(`/api/posts/${post.id}/like`);
    await grace.put(`/api/comments/${comment.id}/like`);

    // Grace Liked both; Ada didn't. Ada's own Post shows in her Following Feed, Grace's Discover Feed.
    const seenBy = async (viewer: request.Agent, feed: "following" | "discover") => [
      (await viewer.get(`/api/posts/${post.id}`)).body.post,
      (await viewer.get("/api/users/Ada/posts")).body.posts[0],
      (await viewer.get(`/api/feeds/${feed}`)).body.posts[0],
    ];
    for (const [posts, likedByMe] of [
      [await seenBy(grace, "discover"), true],
      [await seenBy(ada, "following"), false],
    ] as const) {
      for (const listed of posts) {
        expect(listed).toMatchObject({ id: post.id, likeCount: 1, likedByMe });
        expect(listed.latestComments[0]).toMatchObject({ id: comment.id, likeCount: 1, likedByMe });
      }
    }
    for (const [viewer, likedByMe] of [
      [grace, true],
      [ada, false],
    ] as const) {
      const [listed] = (await viewer.get(`/api/posts/${post.id}/comments`)).body.comments;
      expect(listed).toMatchObject({ id: comment.id, likeCount: 1, likedByMe });
    }
  });

  it("start at zero on a new Post and a new Comment", async () => {
    const ada = await signedInAs("Ada");

    const post = (await ada.post("/api/posts").send({ text: "Fresh." })).body.post;
    const comment = (await ada.post(`/api/posts/${post.id}/comments`).send({ text: "Fresh." })).body.comment;

    expect(post).toMatchObject({ likeCount: 0, likedByMe: false });
    expect(comment).toMatchObject({ likeCount: 0, likedByMe: false });
  });
});

describe("deleting a Liked Post or Comment", () => {
  it("deletes its Likes with it", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postBy(ada);
    const comment = await commentOn(ada, post.id);
    const otherComment = await commentOn(ada, post.id, "Another.");
    await grace.put(`/api/posts/${post.id}/like`);
    await grace.put(`/api/comments/${comment.id}/like`);
    await grace.put(`/api/comments/${otherComment.id}/like`);

    // The foreign keys would refuse these deletes if the Likes didn't cascade.
    expect((await ada.delete(`/api/comments/${comment.id}`)).status).toBe(204);
    expect((await ada.delete(`/api/posts/${post.id}`)).status).toBe(204);

    expect((await grace.put(`/api/posts/${post.id}/like`)).status).toBe(404);
    expect((await grace.put(`/api/comments/${otherComment.id}/like`)).status).toBe(404);
  });
});
