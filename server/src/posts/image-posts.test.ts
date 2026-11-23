import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeImageStorage } from "../../test/fake-image-storage.js";
import { animatedGif, solidImage } from "../../test/images.js";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";

let imageStorage: FakeImageStorage;

beforeEach(async () => {
  await resetDatabase();
  imageStorage = new FakeImageStorage();
});
afterAll(() => prisma.$disconnect());

async function signedInAs(username: string) {
  const agent = request.agent(createApp({ imageStorage }));
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

describe("POST /api/posts with an image", () => {
  it("creates a Post with text and an image, storing the image compressed to WebP", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada
      .post("/api/posts")
      .field("text", "Look at this.")
      .attach("image", await solidImage(3000, 2000, "jpeg"), { filename: "photo.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(201);
    expect(response.body.post).toMatchObject({ text: "Look at this.", image: { url: expect.any(String) } });
    const [stored] = [...imageStorage.files.values()];
    if (!stored) throw new Error("No image was stored.");
    expect(stored.kind).toBe("post");
    const metadata = await sharp(stored.file).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBe(1280);
  });

  it.each([
    ["a landscape photo larger than 1280px", () => solidImage(3000, 2000, "jpeg"), "image/jpeg", { width: 1280, height: 853 }],
    ["a small portrait PNG, kept at its size", () => solidImage(300, 400, "png"), "image/png", { width: 300, height: 400 }],
    ["an animated GIF, measured per frame", () => animatedGif(2000, 1000, 3), "image/gif", { width: 1280, height: 640 }],
  ])("answers the stored image's dimensions for %s, so the client can reserve its space", async (_case, make, contentType, size) => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").attach("image", await make(), { filename: "upload", contentType });

    expect(response.status).toBe(201);
    expect(response.body.post.image).toEqual({ url: expect.any(String), ...size });
    expect((await ada.get(`/api/posts/${response.body.post.id}`)).body.post.image).toEqual(response.body.post.image);
  });

  it("creates a Post that is just an image, with empty text", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada
      .post("/api/posts")
      .attach("image", await solidImage(100, 100, "png"), { filename: "pic.png", contentType: "image/png" });

    expect(response.status).toBe(201);
    expect(response.body.post).toMatchObject({ text: "", image: { url: expect.any(String) } });
    expect((await ada.get(`/api/posts/${response.body.post.id}`)).body.post).toEqual(response.body.post);
  });

  it.each([
    ["an SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml", /JPEG, PNG, WebP, or GIF/],
    ["a PDF", Buffer.from("%PDF-1.4"), "application/pdf", /JPEG, PNG, WebP, or GIF/],
    ["a file that only claims to be a PNG", Buffer.from("not really pixels"), "image/png", /JPEG, PNG, WebP, or GIF/],
    ["larger than 10 MB", Buffer.alloc(10 * 1024 * 1024 + 1), "image/jpeg", /10 MB/],
  ])("rejects %s with 400, storing nothing", async (_case, file, contentType, message) => {
    const ada = await signedInAs("Ada");

    const response = await ada
      .post("/api/posts")
      .field("text", "Hello.")
      .attach("image", file, { filename: "upload", contentType });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(message);
    expect(imageStorage.files.size).toBe(0);
  });

  it("rejects more than one image", async () => {
    const ada = await signedInAs("Ada");
    const image = await solidImage(10, 10, "png");

    const response = await ada
      .post("/api/posts")
      .attach("image", image, { filename: "a.png", contentType: "image/png" })
      .attach("image", image, { filename: "b.png", contentType: "image/png" });

    expect(response.status).toBe(400);
    expect(imageStorage.files.size).toBe(0);
  });

  it.each([
    ["text over 280 characters", "a".repeat(281), /280/],
    ["text that fails the profanity filter", "what the fuck", /isn't allowed/],
  ])("rejects an image with %s before storing the image", async (_case, text, message) => {
    const ada = await signedInAs("Ada");

    const response = await ada
      .post("/api/posts")
      .field("text", text)
      .attach("image", await solidImage(10, 10, "png"), { filename: "a.png", contentType: "image/png" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(message);
    expect(imageStorage.files.size).toBe(0);
  });

  it("records the stored file's provider id, URL, byte size, and kind", async () => {
    const ada = await signedInAs("Ada");

    const { post } = (
      await ada
        .post("/api/posts")
        .attach("image", await solidImage(500, 400, "gif"), { filename: "a.gif", contentType: "image/gif" })
    ).body;

    // No endpoint exposes the byte size (only the storage budget reads it), so check the row itself.
    const { image } = await prisma.post.findUniqueOrThrow({ where: { id: post.id }, select: { image: true } });
    const [entry] = [...imageStorage.files.entries()];
    if (!entry) throw new Error("No image was stored.");
    const [providerId, stored] = entry;
    expect(image).toMatchObject({ providerId, url: post.image.url, bytes: stored.file.byteLength, kind: "post" });
  });
});

describe("POST /api/posts without an image", () => {
  it.each([
    ["blank text", { text: "   " }],
    ["no text", {}],
  ])("rejects %s, since a Post needs text, an image, or both", async (_case, body) => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").send(body);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/an image/);
  });

  it("answers image: null for a text Post", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/posts").send({ text: "Words only." });

    expect(response.body.post.image).toBeNull();
  });
});

describe("DELETE /api/posts/:postId with an image", () => {
  async function postWithImage(agent: request.Agent) {
    const response = await agent
      .post("/api/posts")
      .attach("image", await solidImage(10, 10, "png"), { filename: "a.png", contentType: "image/png" });
    expect(response.status).toBe(201);
    return response.body.post;
  }

  it("deletes the Post's image from storage", async () => {
    const ada = await signedInAs("Ada");
    const post = await postWithImage(ada);
    expect(imageStorage.files.size).toBe(1);

    const response = await ada.delete(`/api/posts/${post.id}`);

    expect(response.status).toBe(204);
    expect(imageStorage.files.size).toBe(0);
  });

  it("still deletes the Post when storage can't delete the image, logging the failure", async () => {
    const ada = await signedInAs("Ada");
    const post = await postWithImage(ada);
    imageStorage.failRemovals = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await ada.delete(`/api/posts/${post.id}`);

    expect(response.status).toBe(204);
    expect((await ada.get(`/api/posts/${post.id}`)).status).toBe(404);
    expect(logged).toHaveBeenCalledWith(expect.stringMatching(/Couldn't delete stored image/), expect.any(Error));
    logged.mockRestore();
  });

  it("leaves the image alone when someone else tries to delete the Post", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const post = await postWithImage(ada);

    const response = await grace.delete(`/api/posts/${post.id}`);

    expect(response.status).toBe(403);
    expect(imageStorage.files.size).toBe(1);
  });
});
