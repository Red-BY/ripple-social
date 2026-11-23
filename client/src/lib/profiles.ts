import { api } from "./api";
import type { Relationship } from "./follows";
import type { UserLabel } from "./users";

/** A User's Profile, as GET /api/users/:username returns it. */
export type Profile = UserLabel & {
  bio: string;
  isGuest: boolean;
  followerCount: number;
  followingCount: number;
  /** How the signed-in User stands towards this User; null on their own Profile. */
  relationship: Relationship | null;
};

/** Mirrors the limits in server/src/profiles/profiles.ts, so the form can stop overlong input before sending it. */
export const MAX_DISPLAY_NAME_LENGTH = 50;
export const MAX_BIO_LENGTH = 160;

/** The page showing this User's Profile; the API serves the same path under /api. */
export function profilePath(username: string): string {
  return `/users/${encodeURIComponent(username)}`;
}

/** The page listing this User's followers. */
export function followersPath(username: string): string {
  return `${profilePath(username)}/followers`;
}

export async function fetchProfile(username: string): Promise<Profile> {
  const { profile } = await api<{ profile: Profile }>(profilePath(username));
  return profile;
}

export async function editProfile(username: string, edit: { displayName: string; bio: string }): Promise<Profile> {
  const { profile } = await api<{ profile: Profile }>(profilePath(username), {
    method: "PATCH",
    body: edit,
  });
  return profile;
}

/** Replace this User's avatar with the image file; the server crops it to a 400×400 square. */
export async function uploadAvatar(username: string, image: File): Promise<Profile> {
  const form = new FormData();
  form.append("image", image);
  const { profile } = await api<{ profile: Profile }>(`${profilePath(username)}/avatar`, { method: "PUT", body: form });
  return profile;
}
