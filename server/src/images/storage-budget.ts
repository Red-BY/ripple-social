import type { Prisma } from "../../generated/prisma/client.js";

const BYTES_PER_MB = 1024 * 1024;

/** Even with every Post image evicted, a new file of this size wouldn't fit within the budget. */
export class StorageFullError extends Error {
  constructor() {
    // Only avatars filling the budget can cause this.
    super("There's no room for new images right now.");
  }
}

/** Serializes budget checks, so concurrent uploads see each other's Image rows and never pick the same Post images. */
const BUDGET_LOCK_KEY = 0x1a6e5;

/**
 * Lock the storage budget until the transaction ends. Every transaction that writes or deletes Image rows takes it
 * before anything else, so they all lock in the same order and take turns.
 */
export async function lockStorageBudget(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${BUDGET_LOCK_KEY})`;
}

/**
 * Make room for a new image of this many bytes within the storage budget (ADR-0003), inside a transaction that
 * holds lockStorageBudget and then writes the new Image row: if the stored images plus the new one would exceed
 * the budget, evict the oldest Post images, by any author, until it fits (skipping any that take no storage). An
 * evicted Post keeps everything else and records when it lost its image. Avatars count toward the budget but are
 * never evicted.
 *
 * Returns the provider ids of the evicted files, for the caller to delete once the transaction commits.
 * Throws StorageFullError, evicting nothing, if even removing every Post image wouldn't be enough.
 */
export async function makeRoomFor(tx: Prisma.TransactionClient, bytes: number, budgetBytes: number): Promise<string[]> {
  const [usage] = await tx.$queryRaw<[{ used: bigint }]>`SELECT COALESCE(SUM(bytes), 0)::bigint AS used FROM "Image"`;
  const excess = Number(usage.used) + bytes - budgetBytes;
  if (excess <= 0) return [];

  // The oldest Post images, each with the bytes freed by evicting it and every older one, up to and
  // including the first whose eviction covers the excess. Images that take no storage (seed data's
  // stock photos) would free nothing, so they are never evicted.
  const toEvict = await tx.$queryRaw<{ id: string; providerId: string; freed: bigint }[]>`
    SELECT id, "providerId", freed FROM (
      SELECT id, "providerId", bytes, SUM(bytes) OVER (ORDER BY "createdAt", id) AS freed
      FROM "Image" WHERE kind = 'post' AND bytes > 0
    ) oldest_first
    WHERE freed - bytes < ${excess}
    ORDER BY freed`;
  if (Number(toEvict.at(-1)?.freed ?? 0) < excess) throw new StorageFullError();

  const ids = toEvict.map((image) => image.id);
  await tx.post.updateMany({ where: { imageId: { in: ids } }, data: { imageId: null, imageRemovedAt: new Date() } });
  await tx.image.deleteMany({ where: { id: { in: ids } } });
  return toEvict.map((image) => image.providerId);
}

/** The storage budget when IMAGE_STORAGE_BUDGET_MB isn't set: ~5 GB, well inside Cloudinary's free plan (ADR-0003). */
const DEFAULT_BUDGET_MB = 5 * 1024;

/** The storage budget in bytes from IMAGE_STORAGE_BUDGET_MB's value: a whole number of megabytes, or the default when unset. */
export function readStorageBudget(megabytes: string | undefined): number {
  if (!megabytes) return DEFAULT_BUDGET_MB * BYTES_PER_MB;
  if (!/^[1-9]\d*$/.test(megabytes)) {
    throw new Error(`IMAGE_STORAGE_BUDGET_MB must be a whole number of megabytes, not ${JSON.stringify(megabytes)}`);
  }
  return Number(megabytes) * BYTES_PER_MB;
}
