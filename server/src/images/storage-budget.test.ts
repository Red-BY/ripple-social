import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeImageStorage } from "../../test/fake-image-storage.js";
import { solidImage } from "../../test/images.js";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";
import { compressImage } from "./compress.js";

let imageStorage: FakeImageStorage;
/** Every test uploads this image, so each one stores the same number of bytes. */
let upload: Buffer;
let storedBytes: number;

beforeEach(async () => {
  await resetDatabase();
  imageStorage = new FakeImageStorage();
  upload = await solidImage(300, 200, "png");
  storedBytes = (await compressImage(upload, "post")).byteLength;
});
afterAll(() => prisma.$disconnect());

/** A signed-in agent on an app whose image storage budget holds this many of the test image. */
async function signedInAs(username: string, budgetInImages: number) {
  const agent = request.agent(createApp({ imageStorage, imageStorageBudgetBytes: budgetInImages * storedBytes }));
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

async function postImage(agent: request.Agent, text = "") {
  const response = await agent
    .post("/api/posts")
    .field("text", text)
    .attach("image", upload, { filename: "a.png", contentType: "image/png" });
  expect(response.status).toBe(201);
  return response.body.post;
}

describe("the image storage budget", () => {
  it("evicts the oldest Post image when an upload wouldn't fit, keeping the Post's text", async () => {
    const ada = await signedInAs("Ada", 2);
    const oldest = await postImage(ada, "First.");
    const middle = await postImage(ada, "Second.");

    const newest = await postImage(ada, "Third.");

    const evicted = (await ada.get(`/api/posts/${oldest.id}`)).body.post;
    expect(evicted).toMatchObject({ text: "First.", image: null, imageRemovedAt: expect.any(String) });
    expect((await ada.get(`/api/posts/${middle.id}`)).body.post).toMatchObject({ image: middle.image, imageRemovedAt: null });
    expect(newest).toMatchObject({ image: { url: expect.any(String) }, imageRemovedAt: null });
    expect(imageStorage.files.size).toBe(2);
    expect([...imageStorage.files.keys()].some((providerId) => oldest.image.url.includes(providerId))).toBe(false);
  });

  it("never evicts an avatar, even when it is the oldest image", async () => {
    const ada = await signedInAs("Ada", 2);
    // Recorded directly, older than the Post image; avatars.test.ts covers the upload endpoint.
    const avatar = await prisma.image.create({
      data: { providerId: "avatar/1", url: "https://images.test/avatar/1.webp", bytes: storedBytes, kind: "avatar" },
    });
    const older = await postImage(ada);

    await postImage(ada);

    expect(await prisma.image.findUnique({ where: { id: avatar.id } })).not.toBeNull();
    expect((await ada.get(`/api/posts/${older.id}`)).body.post).toMatchObject({ image: null, imageRemovedAt: expect.any(String) });
  });

  it("never evicts a Post image that takes no storage, such as a seeded stock photo", async () => {
    const ada = await signedInAs("Ada", 1);
    // Older than every uploaded image, as seeded Post images are; seed.test.ts covers seeding itself.
    const external = await prisma.image.create({
      data: { providerId: "seed/post/1", url: "https://picsum.photos/seed/a/800/600", bytes: 0, kind: "post" },
    });
    const seededPost = await prisma.post.create({
      data: { authorId: (await prisma.user.findFirstOrThrow()).id, text: "", imageId: external.id },
    });
    const older = await postImage(ada);

    await postImage(ada);

    expect((await ada.get(`/api/posts/${seededPost.id}`)).body.post).toMatchObject({
      image: { url: external.url },
      imageRemovedAt: null,
    });
    expect((await ada.get(`/api/posts/${older.id}`)).body.post).toMatchObject({ image: null, imageRemovedAt: expect.any(String) });
  });

  it("refuses an upload that wouldn't fit even with every Post image evicted, evicting nothing", async () => {
    const ada = await signedInAs("Ada", 2);
    const post = await postImage(ada);
    await prisma.image.create({
      data: { providerId: "avatar/1", url: "https://images.test/avatar/1.webp", bytes: storedBytes + 1, kind: "avatar" },
    });

    const response = await ada
      .post("/api/posts")
      .field("text", "One more.")
      .attach("image", upload, { filename: "a.png", contentType: "image/png" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/no room for new images/);
    expect((await ada.get(`/api/posts/${post.id}`)).body.post).toMatchObject({ image: post.image, imageRemovedAt: null });
    expect(imageStorage.files.size).toBe(1);
  });

  it("evicts as many of the oldest Post images as it takes, and evicted Posts keep their Comments and Likes", async () => {
    const ada = await signedInAs("Ada", 3);
    const grace = await signedInAs("Grace", 3);
    const first = await postImage(ada, "First.");
    const second = await postImage(grace);
    const third = await postImage(ada, "Third.");
    await grace.post(`/api/posts/${first.id}/comments`).send({ text: "Nice one." });
    await grace.put(`/api/posts/${first.id}/like`);
    // An avatar pushes usage over the budget, so the next upload needs two Post images' worth of room.
    await prisma.image.create({
      data: { providerId: "avatar/1", url: "https://images.test/avatar/1.webp", bytes: storedBytes, kind: "avatar" },
    });

    await postImage(ada);

    expect((await ada.get(`/api/posts/${first.id}`)).body.post).toMatchObject({
      text: "First.",
      image: null,
      imageRemovedAt: expect.any(String),
      commentCount: 1,
      likeCount: 1,
    });
    // An image-only Post stays, showing only that its image was removed.
    expect((await ada.get(`/api/posts/${second.id}`)).body.post).toMatchObject({
      text: "",
      image: null,
      imageRemovedAt: expect.any(String),
    });
    expect((await ada.get(`/api/posts/${third.id}`)).body.post).toMatchObject({ image: third.image, imageRemovedAt: null });
  });

  it("evicts nothing when the new image can't be stored", async () => {
    const ada = await signedInAs("Ada", 1);
    const post = await postImage(ada);
    imageStorage.failSaves = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await ada
      .post("/api/posts")
      .attach("image", upload, { filename: "a.png", contentType: "image/png" });

    expect(response.status).toBe(500);
    expect((await ada.get(`/api/posts/${post.id}`)).body.post).toMatchObject({ image: post.image, imageRemovedAt: null });
    expect(imageStorage.files.size).toBe(1);
    logged.mockRestore();
  });
});
