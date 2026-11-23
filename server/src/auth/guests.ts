import { randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { isUniqueViolation, type PublicUser, publicUserFields, toPublicUser } from "./users.js";

/** How many seeded Users a new Guest Follows, and how many others have asked to follow it. */
const GUEST_FOLLOWS = 5;
const GUEST_INCOMING_REQUESTS = 2;

/**
 * Create a new Guest (ADR-0002): a User with a generated Username and no password, already Following
 * several random seeded Users and with Follow Requests from a couple of others, so every flow is demoable.
 * Only seeded Users: real Users must never gain a Follow or a Follow Request they didn't make themselves.
 */
export async function createGuest(): Promise<PublicUser> {
  // 32 random bits: a few attempts all colliding with registered Users' Usernames would mean something is wrong.
  for (let attempt = 1; ; attempt++) {
    const suffix = randomBytes(4).toString("hex");
    const username = `guest_${suffix}`;
    try {
      return await prisma.$transaction(async (tx) => {
        const guest = await tx.user.create({
          data: { username, usernameLower: username, isGuest: true, displayName: `Guest ${suffix}` },
          select: publicUserFields,
        });
        const picked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "User" WHERE "isSeeded"
          ORDER BY random() LIMIT ${GUEST_FOLLOWS + GUEST_INCOMING_REQUESTS}`;
        const ids = picked.map((user) => user.id);
        await tx.follow.createMany({
          data: ids.slice(0, GUEST_FOLLOWS).map((followeeId) => ({ followerId: guest.id, followeeId })),
        });
        await tx.followRequest.createMany({
          data: ids.slice(GUEST_FOLLOWS).map((requesterId) => ({ requesterId, recipientId: guest.id })),
        });
        return toPublicUser(guest);
      });
    } catch (error) {
      // A registered User may already hold this Username; generate another.
      if (!isUniqueViolation(error) || attempt === 5) throw error;
    }
  }
}
