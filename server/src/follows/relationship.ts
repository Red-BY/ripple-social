/** How the current User stands towards another User: no link, a pending Follow Request, or a Follow. */
export type Relationship = "none" | "requested" | "following";

/**
 * Prisma select fragment for a User row: at most one row each, saying whether the viewer
 * follows that User and whether they have asked to. Read the result with toRelationship.
 */
export function relationshipSelect(viewerId: string) {
  return {
    followers: { where: { followerId: viewerId }, select: { createdAt: true } },
    incomingFollowRequests: { where: { requesterId: viewerId }, select: { createdAt: true } },
  } as const;
}

/** The Relationship a User row selected with relationshipSelect describes. */
export function toRelationship(row: { followers: unknown[]; incomingFollowRequests: unknown[] }): Relationship {
  if (row.followers.length) return "following";
  return row.incomingFollowRequests.length ? "requested" : "none";
}
