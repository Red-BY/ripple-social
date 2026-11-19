import { relationshipSelect, toRelationship, type Relationship } from "../follows/relationship.js";
import { prisma } from "../lib/prisma.js";

/** A registered User as the Users index lists them. */
export type UserSummary = { username: string; displayName: string; relationship: Relationship };

/** One page of Users, by Username; pass nextCursor back to get the page after it (null on the last page). */
export type PagedUsers = { users: UserSummary[]; nextCursor: string | null };

export type PagedUsersResult = { ok: true; page: PagedUsers } | { ok: false; reason: "bad-cursor" };

const PAGE_SIZE = 20;

/**
 * Registered Users other than the viewer whose Username starts with the search (any letter case),
 * ordered by Username, one page at a time.
 */
export async function listUsers(viewerId: string, query: { search: unknown; cursor: unknown }): Promise<PagedUsersResult> {
  const { cursor } = query;
  if (cursor !== undefined && typeof cursor !== "string") return { ok: false, reason: "bad-cursor" };
  const after = cursor === undefined ? null : Buffer.from(cursor, "base64url").toString("utf8");
  const prefix = typeof query.search === "string" ? query.search.trim().toLowerCase() : "";

  const users = await prisma.user.findMany({
    where: {
      isGuest: false,
      id: { not: viewerId },
      usernameLower: {
        // Prisma passes startsWith to LIKE unescaped, and "_" (allowed in Usernames) is a LIKE wildcard.
        ...(prefix && { startsWith: prefix.replace(/[\\%_]/g, "\\$&") }),
        // Keyset pagination on the unique lowercased Username.
        ...(after !== null && { gt: after }),
      },
    },
    orderBy: { usernameLower: "asc" },
    take: PAGE_SIZE + 1,
    select: {
      username: true,
      displayName: true,
      usernameLower: true,
      ...relationshipSelect(viewerId),
    },
  });
  const hasMore = users.length > PAGE_SIZE;
  const page = users.slice(0, PAGE_SIZE);
  return {
    ok: true,
    page: {
      users: page.map((user) => ({
        username: user.username,
        displayName: user.displayName,
        relationship: toRelationship(user),
      })),
      nextCursor: hasMore ? Buffer.from(page.at(-1)!.usernameLower).toString("base64url") : null,
    },
  };
}
