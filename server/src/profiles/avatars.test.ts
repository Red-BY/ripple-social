import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeImageStorage } from "../../test/fake-image-storage.js";
import { solidImage } from "../../test/images.js";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { compressImage } from "../images/compress.js";
import { prisma } from "../lib/prisma.js";

let imageStorage: FakeImageStorage;
let upload: Buffer;

beforeEach(async () => {
  await resetDatabase();
  imageStorage = new FakeImageStorage();
  upload = await solidImage(600, 300, "jpeg");
});
afterAll(() => prisma.$disconnect());

async function signedInAs(username: string, imageStorageBudgetBytes = 1024 * 1024 * 1024) {
  const agent = request.agent(createApp({ imageStorage, imageStorageBudgetBytes }));
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

function uploadAvatar(agent: request.Agent, username: string, file = upload) {
  return agent.put(`/api/users/${username}/avatar`).attach("image", file, { filename: "me.jpg", contentType: "image/jpeg" });
}

/** The provider id the fake storage gave the file served at this URL. */
function providerIdOf(url: string): string {
  return url.replace("https://images.test/", "").replace(/\.webp$/, "");
}

describe("PUT /api/users/:username/avatar", () => {
  it("stores the upload as a 400×400 WebP avatar and shows it on the Profile", async () => {
    const ada = await signedInAs("Ada");

    const response = await uploadAvatar(ada, "Ada");

    expect(response.status).toBe(200);
    expect(response.body.profile).toMatchObject({ username: "Ada", avatarUrl: expect.any(String) });
    const stored = imageStorage.files.get(providerIdOf(response.body.profile.avatarUrl))!;
    expect(stored.kind).toBe("avatar");
    const metadata = await sharp(stored.file).metadata();
    expect([metadata.format, metadata.width, metadata.height]).toEqual(["webp", 400, 400]);
    expect((await ada.get("/api/users/Ada")).body.profile.avatarUrl).toBe(response.body.profile.avatarUrl);
  });

  it("shows the new avatar on the signed-in User", async () => {
    const ada = await signedInAs("Ada");

    const response = await uploadAvatar(ada, "Ada");

    expect((await ada.get("/api/auth/me")).body.user.avatarUrl).toBe(response.body.profile.avatarUrl);
  });

  it("replaces the previous avatar and deletes its image", async () => {
    const ada = await signedInAs("Ada");
    const first = (await uploadAvatar(ada, "Ada")).body.profile.avatarUrl;

    const response = await uploadAvatar(ada, "Ada", await solidImage(300, 300, "png"));

    expect(response.status).toBe(200);
    const second = response.body.profile.avatarUrl;
    expect(second).not.toBe(first);
    expect([...imageStorage.files.keys()]).toEqual([providerIdOf(second)]);
    expect(await prisma.image.count()).toBe(1);
  });

  it("still replaces the avatar when the old image can't be deleted, logging the failure", async () => {
    const ada = await signedInAs("Ada");
    const first = (await uploadAvatar(ada, "Ada")).body.profile.avatarUrl;
    imageStorage.failRemovals = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await uploadAvatar(ada, "Ada");

    expect(response.status).toBe(200);
    expect(response.body.profile.avatarUrl).not.toBe(first);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining(providerIdOf(first)), expect.any(Error));
    expect(await prisma.image.count()).toBe(1);
    logged.mockRestore();
  });

  it("keeps the current avatar when the upload isn't an image we accept", async () => {
    const ada = await signedInAs("Ada");
    const first = (await uploadAvatar(ada, "Ada")).body.profile.avatarUrl;

    const response = await uploadAvatar(ada, "Ada", Buffer.from("not pixels"));

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/JPEG, PNG, WebP, or GIF/);
    expect((await ada.get("/api/users/Ada")).body.profile.avatarUrl).toBe(first);
    expect(imageStorage.files.size).toBe(1);
  });

  it("answers 400 when no image is attached", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.put("/api/users/Ada/avatar").field("text", "hello");

    expect(response.status).toBe(400);
  });

  it("refuses to change another User's avatar", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await uploadAvatar(grace, "Ada");

    expect(response.status).toBe(403);
    expect((await grace.get("/api/users/Ada")).body.profile.avatarUrl).toBeNull();
    expect(imageStorage.files.size).toBe(0);
  });
});

describe("avatars and the image storage budget", () => {
  let avatarBytes: number;
  let postImage: Buffer;
  let postBytes: number;

  beforeEach(async () => {
    avatarBytes = (await compressImage(upload, "avatar")).byteLength;
    postImage = await solidImage(300, 200, "png");
    postBytes = (await compressImage(postImage, "post")).byteLength;
  });

  async function postWithImage(agent: request.Agent) {
    const response = await agent.post("/api/posts").attach("image", postImage, { filename: "a.png", contentType: "image/png" });
    expect(response.status).toBe(201);
    return response.body.post;
  }

  it("never evicts an avatar to make room for a Post image", async () => {
    const ada = await signedInAs("Ada", postBytes + avatarBytes);
    const post = await postWithImage(ada);
    await uploadAvatar(ada, "Ada");
    // The budget is exactly full, and the avatar is the newer image.

    await postWithImage(ada);

    expect((await ada.get(`/api/posts/${post.id}`)).body.post).toMatchObject({ image: null, imageRemovedAt: expect.any(String) });
    expect((await ada.get("/api/users/Ada")).body.profile.avatarUrl).toEqual(expect.any(String));
  });

  it("makes room for a new avatar by evicting Post images", async () => {
    const ada = await signedInAs("Ada", postBytes + avatarBytes - 1);
    const post = await postWithImage(ada);

    const response = await uploadAvatar(ada, "Ada");

    expect(response.status).toBe(200);
    expect((await ada.get(`/api/posts/${post.id}`)).body.post).toMatchObject({ image: null, imageRemovedAt: expect.any(String) });
    expect([...imageStorage.files.keys()]).toEqual([providerIdOf(response.body.profile.avatarUrl)]);
  });

  it("frees the old avatar's space for its replacement, evicting no Post image", async () => {
    const ada = await signedInAs("Ada", postBytes + avatarBytes);
    await uploadAvatar(ada, "Ada");
    const post = await postWithImage(ada);

    const response = await uploadAvatar(ada, "Ada");

    expect(response.status).toBe(200);
    expect((await ada.get(`/api/posts/${post.id}`)).body.post).toMatchObject({ image: post.image, imageRemovedAt: null });
  });

  it("refuses an avatar that wouldn't fit even with every Post image evicted, keeping the old one", async () => {
    const ada = await signedInAs("Ada", avatarBytes + 1);
    const grace = await signedInAs("Grace", avatarBytes + 1);
    const first = (await uploadAvatar(ada, "Ada")).body.profile.avatarUrl;

    const response = await uploadAvatar(grace, "Grace");

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/no room for new images/);
    expect((await grace.get("/api/users/Grace")).body.profile.avatarUrl).toBeNull();
    expect((await ada.get("/api/users/Ada")).body.profile.avatarUrl).toBe(first);
    expect([...imageStorage.files.keys()]).toEqual([providerIdOf(first)]);
  });
});

describe("where avatars show", () => {
  it("gives every place a User appears their avatar URL, or null without one", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const avatarUrl = (await uploadAvatar(ada, "Ada")).body.profile.avatarUrl;
    const post = (await ada.post("/api/posts").send({ text: "Hello." })).body.post;
    await ada.post(`/api/posts/${post.id}/comments`).send({ text: "Me again." });
    await ada.post("/api/follow-requests").send({ username: "Grace" });

    expect(post.author).toEqual({ username: "Ada", displayName: "Ada", avatarUrl });
    const seen = (await grace.get(`/api/posts/${post.id}`)).body.post;
    expect(seen.author.avatarUrl).toBe(avatarUrl);
    expect(seen.latestComments[0].author.avatarUrl).toBe(avatarUrl);
    expect((await grace.get(`/api/posts/${post.id}/comments`)).body.comments[0].author.avatarUrl).toBe(avatarUrl);
    expect((await grace.get("/api/users")).body.users).toEqual([expect.objectContaining({ username: "Ada", avatarUrl })]);
    expect((await ada.get("/api/users")).body.users).toEqual([expect.objectContaining({ username: "Grace", avatarUrl: null })]);
    expect((await grace.get("/api/follow-requests/incoming")).body.requests[0].user.avatarUrl).toBe(avatarUrl);
    expect((await ada.get("/api/follow-requests/outgoing")).body.requests[0].user.avatarUrl).toBeNull();
  });
});
