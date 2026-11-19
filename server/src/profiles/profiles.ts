import { prisma } from "../lib/prisma.js";
import { containsBannedText } from "../moderation/moderation.js";

/** A User's Profile as any signed-in User sees it. */
export type Profile = {
  username: string;
  displayName: string;
  bio: string;
  isGuest: boolean;
  followerCount: number;
  followingCount: number;
};

/** The Profile of the User with this Username (any letter case), or null if there is none. */
export async function findProfile(username: string): Promise<Profile | null> {
  const user = await prisma.user.findUnique({
    where: { usernameLower: username.toLowerCase() },
    select: {
      username: true,
      displayName: true,
      bio: true,
      isGuest: true,
      _count: { select: { followers: true, following: true } },
    },
  });
  if (!user) return null;
  const { _count, ...fields } = user;
  return { ...fields, followerCount: _count.followers, followingCount: _count.following };
}

// client/src/lib/profiles.ts mirrors these limits.
const MAX_DISPLAY_NAME_LENGTH = 50;
const MAX_BIO_LENGTH = 160;

export type ProfileEditResult = { ok: true; profile: Profile } | { ok: false; message: string };

/** Change the display name and bio of the User with this id, after checking them. */
export async function editProfile(
  userId: string,
  input: { displayName: unknown; bio: unknown },
): Promise<ProfileEditResult> {
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (displayName === "" || displayName.length > MAX_DISPLAY_NAME_LENGTH) {
    return { ok: false, message: `Display name must be 1–${MAX_DISPLAY_NAME_LENGTH} characters.` };
  }
  if (typeof input.bio !== "string") {
    return { ok: false, message: "Bio must be text." };
  }
  if (input.bio.trim().length > MAX_BIO_LENGTH) {
    return { ok: false, message: `Bio must be at most ${MAX_BIO_LENGTH} characters.` };
  }
  const edit = { displayName, bio: input.bio.trim() };

  if (containsBannedText(edit.displayName)) {
    return { ok: false, message: "That display name isn't allowed. Please choose another." };
  }
  if (containsBannedText(edit.bio)) {
    return { ok: false, message: "That bio isn't allowed. Please reword it." };
  }

  const { username } = await prisma.user.update({
    where: { id: userId },
    data: edit,
    select: { username: true },
  });
  return { ok: true, profile: (await findProfile(username))! };
}
