import { api } from "./api";
import type { Relationship } from "./follows";

/** How a User is labelled beside their content or in a list, as the API returns it. */
export type UserLabel = {
  username: string;
  displayName: string;
  /** The uploaded avatar; null shows an initials avatar. */
  avatarUrl: string | null;
};

/** A registered User as the Users index lists them. */
export type UserSummary = UserLabel & { relationship: Relationship };

/** One page of Users, by Username; nextCursor fetches the page after it and is null on the last page. */
export type PagedUsers = { users: UserSummary[]; nextCursor: string | null };

/** One page of the other registered Users whose Username starts with `search`; omit the cursor for the first page. */
export async function fetchUsers(search: string, cursor?: string): Promise<PagedUsers> {
  const query = new URLSearchParams();
  if (search) query.set("q", search);
  if (cursor) query.set("cursor", cursor);
  const queryString = query.toString();
  return api<PagedUsers>(`/users${queryString ? `?${queryString}` : ""}`);
}
