import { prisma } from "../lib/prisma.js";
import { toUserLabel, type UserLabel, userLabelSelect } from "../profiles/user-label.js";

function findUserId(username: string) {
  return prisma.user.findUnique({ where: { usernameLower: username.toLowerCase() }, select: { id: true } });
}

export type FollowRequestResult =
  | { ok: true }
  | { ok: false; reason: "no-such-user" | "self" | "already-following" | "already-requested" };

/** Ask, as the User with this id, to follow the User with this Username. */
export async function sendFollowRequest(requesterId: string, username: unknown): Promise<FollowRequestResult> {
  const recipient = typeof username === "string" ? await findUserId(username) : null;
  if (!recipient) return { ok: false, reason: "no-such-user" };
  if (recipient.id === requesterId) return { ok: false, reason: "self" };
  // One statement, so a request can't slip in beside a Follow created by a concurrent accept.
  const created = await prisma.$executeRaw`
    INSERT INTO "FollowRequest" ("requesterId", "recipientId")
    SELECT ${requesterId}, ${recipient.id}
    WHERE NOT EXISTS (
      SELECT 1 FROM "Follow" WHERE "followerId" = ${requesterId} AND "followeeId" = ${recipient.id}
    )
    ON CONFLICT DO NOTHING`;
  if (created === 0) {
    const follows = await prisma.follow.count({ where: { followerId: requesterId, followeeId: recipient.id } });
    return { ok: false, reason: follows ? "already-following" : "already-requested" };
  }
  return { ok: true };
}

/** A pending Follow Request, seen from one side: `user` is the other User in it. */
export type PendingRequest = { user: UserLabel; createdAt: Date };

const otherUser = { select: userLabelSelect } as const;

/** The pending requests others sent the User with this id, newest first. */
export async function listIncomingRequests(recipientId: string): Promise<PendingRequest[]> {
  const requests = await prisma.followRequest.findMany({
    where: { recipientId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, requester: otherUser },
  });
  return requests.map(({ requester, createdAt }) => ({ user: toUserLabel(requester), createdAt }));
}

/** How many pending requests others sent the User with this id. */
export function countIncomingRequests(recipientId: string): Promise<number> {
  return prisma.followRequest.count({ where: { recipientId } });
}

/** The pending requests the User with this id sent, newest first. */
export async function listOutgoingRequests(requesterId: string): Promise<PendingRequest[]> {
  const requests = await prisma.followRequest.findMany({
    where: { requesterId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, recipient: otherUser },
  });
  return requests.map(({ recipient, createdAt }) => ({ user: toUserLabel(recipient), createdAt }));
}

/** Withdraw the request the User with this id sent to the User with this Username; false if there was none. */
export async function cancelFollowRequest(requesterId: string, username: string): Promise<boolean> {
  const { count } = await prisma.followRequest.deleteMany({
    where: { requesterId, recipient: { usernameLower: username.toLowerCase() } },
  });
  return count === 1;
}

/** Accept, as the User with this id, the request from the User with this Username; false if there was none. */
export async function acceptFollowRequest(recipientId: string, username: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const requester = await tx.user.findUnique({
      where: { usernameLower: username.toLowerCase() },
      select: { id: true },
    });
    if (!requester) return false;
    // Deleting first claims the request, so two concurrent accepts can't both go on to create the Follow.
    const { count } = await tx.followRequest.deleteMany({ where: { requesterId: requester.id, recipientId } });
    if (count === 0) return false;
    // skipDuplicates: a Follow that somehow already exists is the outcome wanted, not an error.
    await tx.follow.createMany({ data: { followerId: requester.id, followeeId: recipientId }, skipDuplicates: true });
    return true;
  });
}

/** Decline, as the User with this id, the request from the User with this Username; false if there was none. */
export async function declineFollowRequest(recipientId: string, username: string): Promise<boolean> {
  // Deleting the request is the whole of declining: the requester isn't told, and may ask again.
  const { count } = await prisma.followRequest.deleteMany({
    where: { recipientId, requester: { usernameLower: username.toLowerCase() } },
  });
  return count === 1;
}

/** End, as the User with this id, their Follow of the User with this Username; false if there was none. */
export async function unfollow(followerId: string, username: string): Promise<boolean> {
  const { count } = await prisma.follow.deleteMany({
    where: { followerId, followee: { usernameLower: username.toLowerCase() } },
  });
  return count === 1;
}
