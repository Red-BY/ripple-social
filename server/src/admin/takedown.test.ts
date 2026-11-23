import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { FakeImageStorage } from "../../test/fake-image-storage.js";
import { solidImage } from "../../test/images.js";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";
import { adminDelete } from "./takedown.js";

let imageStorage: FakeImageStorage;

beforeEach(async () => {
  await resetDatabase();
  imageStorage = new FakeImageStorage();
});
afterAll(() => prisma.$disconnect());

type Agent = ReturnType<typeof request.agent>;

async function signedInAs(username: string) {
  const agent = request.agent(createApp({ imageStorage }));
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

async function postWithImage(agent: Agent, text: string): Promise<string> {
  const response = await agent
    .post("/api/posts")
    .field("text", text)
    .attach("image", await solidImage(100, 100, "png"), { filename: "pic.png", contentType: "image/png" });
  return response.body.post.id;
}

async function comment(agent: Agent, postId: string, text: string): Promise<string> {
  const response = await agent.post(`/api/posts/${postId}/comments`).send({ text });
  return response.body.comment.id;
}

describe("adminDelete post <id>", () => {
  it("deletes the Post, its Comments and Likes, and its stored image", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const postId = await postWithImage(ada, "Abusive");
    await comment(grace, postId, "Reported.");
    await grace.post(`/api/posts/${postId}/like`);
    const keptId = await postWithImage(ada, "Fine");

    const result = await adminDelete(imageStorage, ["post", postId]);

    expect(result.ok).toBe(true);
    expect((await grace.get(`/api/posts/${postId}`)).status).toBe(404);
    expect((await grace.get(`/api/posts/${keptId}`)).status).toBe(200);
    expect(imageStorage.files.size).toBe(1);
  });

  it("reports a Post that doesn't exist", async () => {
    const result = await adminDelete(imageStorage, ["post", "no-such-post"]);

    expect(result).toEqual({ ok: false, message: expect.stringMatching(/no post/i) });
  });
});

describe("adminDelete comment <id>", () => {
  it("deletes the Comment, leaving its Post and other Comments", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const postId = (await ada.post("/api/posts").send({ text: "Hello" })).body.post.id;
    const abusiveId = await comment(grace, postId, "Abusive");
    await comment(ada, postId, "Fine");

    const result = await adminDelete(imageStorage, ["comment", abusiveId]);

    expect(result.ok).toBe(true);
    const comments = (await ada.get(`/api/posts/${postId}/comments`)).body.comments;
    expect(comments.map((c: { text: string }) => c.text)).toEqual(["Fine"]);
  });

  it("reports a Comment that doesn't exist", async () => {
    const result = await adminDelete(imageStorage, ["comment", "no-such-comment"]);

    expect(result).toEqual({ ok: false, message: expect.stringMatching(/no comment/i) });
  });
});

describe("adminDelete user <username>", () => {
  it("deletes the User and everything they made, including their stored images, and signs them out", async () => {
    const ada = await signedInAs("Ada");
    const spammer = await signedInAs("Spammer");
    await spammer
      .put("/api/users/Spammer/avatar")
      .attach("image", await solidImage(100, 100, "png"), { filename: "me.png", contentType: "image/png" });
    await postWithImage(spammer, "Spam");
    const adaPostId = await postWithImage(ada, "Mine");
    await comment(spammer, adaPostId, "Spam");
    await spammer.post(`/api/posts/${adaPostId}/like`);
    await spammer.post("/api/follow-requests").send({ username: "Ada" });

    const result = await adminDelete(imageStorage, ["user", "spammer"]);

    expect(result.ok).toBe(true);
    expect((await ada.get("/api/users/Spammer")).status).toBe(404);
    expect((await ada.get(`/api/posts/${adaPostId}`)).body.post).toMatchObject({
      text: "Mine",
      commentCount: 0,
      likeCount: 0,
    });
    expect((await ada.get("/api/follow-requests/incoming/count")).body).toEqual({ count: 0 });
    // Only Ada's Post image is left.
    expect(imageStorage.files.size).toBe(1);
    expect((await spammer.get("/api/auth/me")).status).toBe(401);
  });

  it("reports a Username no User has", async () => {
    const result = await adminDelete(imageStorage, ["user", "nobody"]);

    expect(result).toEqual({ ok: false, message: expect.stringMatching(/no user/i) });
  });
});

describe("adminDelete with bad arguments", () => {
  it.each([[[]], [["post"]], [["profile", "Ada"]], [["post", "a", "b"]]])("shows the usage for %j", async (args) => {
    const result = await adminDelete(imageStorage, args);

    expect(result).toEqual({ ok: false, message: expect.stringMatching(/usage: pnpm admin:delete/i) });
  });
});
