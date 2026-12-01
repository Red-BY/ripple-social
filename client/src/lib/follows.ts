import { api } from "./api";
import { followersPath } from "./profiles";
import type { UserLabel } from "./users";

/** How the signed-in User stands towards another User: no link, a pending Follow Request, or a Follow. */
export type Relationship = "none" | "requested" | "following";

/** A pending Follow Request, seen from one side: `user` is the other User in it. */
export type PendingRequest = {
  user: UserLabel;
  /** ISO 8601. */
  createdAt: string;
};

const usernameSegment = (username: string) => encodeURIComponent(username);

/** Ask to follow this User; afterwards the relationship is "requested". */
export async function sendFollowRequest(username: string): Promise<void> {
  await api("/follow-requests", { method: "POST", body: { username } });
}

/** Withdraw the pending request to this User. */
export async function cancelFollowRequest(username: string): Promise<void> {
  await api(`/follow-requests/outgoing/${usernameSegment(username)}`, { method: "DELETE" });
}

/** Accept this User's request to follow the signed-in User. */
export async function acceptFollowRequest(username: string): Promise<void> {
  await api(`/follow-requests/incoming/${usernameSegment(username)}/accept`, { method: "POST" });
}

/** Decline this User's request; they aren't told and may ask again. */
export async function declineFollowRequest(username: string): Promise<void> {
  await api(`/follow-requests/incoming/${usernameSegment(username)}`, { method: "DELETE" });
}

/** End the signed-in User's Follow of this User. */
export async function unfollow(username: string): Promise<void> {
  await api(`/following/${usernameSegment(username)}`, { method: "DELETE" });
}

/** Pending requests others sent the signed-in User, newest first. */
export async function fetchIncomingRequests(): Promise<PendingRequest[]> {
  const { requests } = await api<{ requests: PendingRequest[] }>("/follow-requests/incoming");
  return requests;
}

/** Pending requests the signed-in User sent, newest first. */
export async function fetchOutgoingRequests(): Promise<PendingRequest[]> {
  const { requests } = await api<{ requests: PendingRequest[] }>("/follow-requests/outgoing");
  return requests;
}

/** The signed-in User's pending Follow Requests, both ways, each newest first. */
export type FollowRequests = { incoming: PendingRequest[]; outgoing: PendingRequest[] };

/** The signed-in User's pending Follow Requests, incoming and outgoing, fetched in parallel. */
export async function fetchFollowRequests(): Promise<FollowRequests> {
  const [incoming, outgoing] = await Promise.all([fetchIncomingRequests(), fetchOutgoingRequests()]);
  return { incoming, outgoing };
}

/** How many requests are waiting on the signed-in User; the navigation badge shows it. */
export async function fetchIncomingRequestCount(): Promise<number> {
  const { count } = await api<{ count: number }>("/follow-requests/incoming/count");
  return count;
}

/** Remove this User from the signed-in User's followers; they aren't told and may ask again. */
export async function removeFollower(username: string): Promise<void> {
  await api(`/followers/${usernameSegment(username)}`, { method: "DELETE" });
}

/** One page of a User's followers, most recent Follow first; nextCursor fetches the next page and is null on the last. */
export type PagedFollowers = { users: UserLabel[]; nextCursor: string | null };

/** One page of this User's followers; omit the cursor for the first page. */
export async function fetchFollowers(username: string, cursor?: string): Promise<PagedFollowers> {
  const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
  return api<PagedFollowers>(`${followersPath(username)}${query}`);
}
