import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeImageStorage } from "../../test/fake-image-storage.js";
import { solidImage } from "../../test/images.js";
import { resetDatabase } from "../../test/reset-database.js";
import { prisma } from "../lib/prisma.js";
import { compressImage } from "./compress.js";
import { type ImageStore, storeAvatar, storePostImage } from "./images.js";

let storage: FakeImageStorage;
let images: ImageStore;
let upload: Buffer;
let authorId: string;

beforeEach(async () => {
  await resetDatabase();
  storage = new FakeImageStorage();
  images = { storage, budgetBytes: 1024 * 1024 * 1024 };
  upload = await solidImage(300, 200, "png");
  authorId = (await prisma.user.create({ data: { username: "Ada", usernameLower: "ada", displayName: "Ada" } })).id;
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => prisma.$disconnect());

/** Store the upload as a new Post image by Ada, answering the new Post's id. */
function postImage(store = images) {
  return storePostImage(store, upload, async (tx, image) => {
    const post = await tx.post.create({ data: { author: { connect: { id: authorId } }, text: "", image: { create: image } } });
    return post.id;
  });
}

describe("storePostImage", () => {
  it("discards the new file when the caller's write fails, so nothing is committed", async () => {
    const failure = new Error("The Post couldn't be written.");

    const storing = storePostImage(images, upload, async (tx, image) => {
      await tx.post.create({ data: { author: { connect: { id: authorId } }, text: "", image: { create: image } } });
      throw failure;
    });

    await expect(storing).rejects.toBe(failure);
    expect(storage.files.size).toBe(0);
    expect(await prisma.image.count()).toBe(0);
    expect(await prisma.post.count()).toBe(0);
  });

  it("only logs a failure to discard the file of an evicted image", async () => {
    const storedBytes = (await compressImage(upload, "post")).byteLength;
    const roomForOne = { storage, budgetBytes: storedBytes };
    const first = await postImage(roomForOne);
    storage.failRemovals = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const second = await postImage(roomForOne);

    expect(second).toMatchObject({ ok: true });
    expect(logged).toHaveBeenCalledOnce();
    expect(await prisma.post.findUnique({ where: { id: first.ok ? first.value : "" } })).toMatchObject({
      imageId: null,
      imageRemovedAt: expect.any(Date),
    });
  });

  it("only logs a failure to discard the new file when nothing is committed", async () => {
    storage.failRemovals = true;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("The Post couldn't be written.");

    const storing = storePostImage(images, upload, async () => {
      throw failure;
    });

    await expect(storing).rejects.toBe(failure);
    expect(logged).toHaveBeenCalledOnce();
  });

  it("refuses an image there's no room for, even with every Post image evicted, keeping no file", async () => {
    const tooSmall = { storage, budgetBytes: 1 };
    let wrote = false;

    const result = await storePostImage(tooSmall, upload, async () => {
      wrote = true;
    });

    expect(result).toEqual({ ok: false, message: "There's no room for new images right now." });
    expect(wrote).toBe(false);
    expect(storage.files.size).toBe(0);
  });

  it("refuses an upload that isn't an image we accept, storing nothing", async () => {
    const result = await storePostImage(images, Buffer.from("not an image"), async () => {});

    expect(result).toMatchObject({ ok: false, message: expect.any(String) });
    expect(storage.files.size).toBe(0);
  });
});

describe("storeAvatar", () => {
  it("makes the image the User's avatar and discards the file of the avatar it replaces", async () => {
    const first = await storeAvatar(images, authorId, upload);
    const [firstFile] = storage.files.keys();

    const second = await storeAvatar(images, authorId, upload);

    expect(first).toMatchObject({ ok: true });
    expect(second).toMatchObject({ ok: true });
    const [secondFile] = storage.files.keys();
    expect(storage.files.size).toBe(1);
    expect(secondFile).not.toBe(firstFile);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: authorId }, select: { avatarImage: true } });
    expect(user.avatarImage).toMatchObject({ providerId: secondFile, kind: "avatar" });
    expect(await prisma.image.count()).toBe(1);
  });

  it("takes turns with concurrent avatar replacements and Post images by the same User, orphaning no file", async () => {
    const results = await Promise.all([
      ...Array.from({ length: 4 }, () => storeAvatar(images, authorId, upload)),
      ...Array.from({ length: 4 }, () => postImage()),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    const rows = await prisma.image.findMany({ select: { providerId: true, kind: true } });
    expect(rows.filter((row) => row.kind === "avatar")).toHaveLength(1);
    expect(rows.filter((row) => row.kind === "post")).toHaveLength(4);
    expect([...storage.files.keys()].sort()).toEqual(rows.map((row) => row.providerId).sort());
  });
});
