import { api } from "./api";
import type { Relationship } from "./follows";

/** A registered User as the Users index lists them. */
export type UserSummary = { username: string; displayName: string; relationship: Relationship };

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
