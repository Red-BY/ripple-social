import bcrypt from "bcryptjs";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { containsBannedText } from "../moderation/moderation.js";

/** Selects what toPublicUser needs. Never includes the password hash. */
export const publicUserFields = {
  id: true,
  username: true,
  displayName: true,
  bio: true,
  isGuest: true,
  avatarImage: { select: { url: true } },
} as const satisfies Prisma.UserSelect;

type SelectedPublicUser = Prisma.UserGetPayload<{ select: typeof publicUserFields }>;

/** The signed-in User as the API exposes them. */
export type PublicUser = Omit<SelectedPublicUser, "avatarImage"> & {
  /** The uploaded avatar; null shows an initials avatar. */
  avatarUrl: string | null;
};

/** The public view of a User selected with publicUserFields. */
export function toPublicUser({ avatarImage, ...user }: SelectedPublicUser): PublicUser {
  return { ...user, avatarUrl: avatarImage?.url ?? null };
}

export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const MIN_PASSWORD_LENGTH = 8;
/** bcrypt ignores everything past 72 bytes, so longer passwords would silently be truncated. */
const MAX_PASSWORD_BYTES = 72;
const BCRYPT_ROUNDS = 10;
// Compared against when the Username doesn't exist, so a miss takes as long as a wrong password.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync("not-a-real-password", BCRYPT_ROUNDS);

export type RegistrationResult =
  | { ok: true; user: PublicUser }
  | { ok: false; reason: "invalid" | "taken"; message: string };

export async function registerUser(username: unknown, password: unknown): Promise<RegistrationResult> {
  if (typeof username !== "string" || !USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      reason: "invalid",
      message: "Username must be 3–20 characters: letters, digits, or underscores.",
    };
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return {
      ok: false,
      reason: "invalid",
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return { ok: false, reason: "invalid", message: "Password is too long." };
  }
  if (containsBannedText(username)) {
    return { ok: false, reason: "invalid", message: "That Username isn't allowed. Please choose another." };
  }

  const usernameLower = username.toLowerCase();
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  try {
    const user = await prisma.user.create({
      data: { username, usernameLower, passwordHash, displayName: username },
      select: publicUserFields,
    });
    return { ok: true, user: toPublicUser(user) };
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, reason: "taken", message: "That Username is already taken." };
    }
    throw error;
  }
}

/** The User with this Username and password, or null if either is wrong. Guests (no password) never match. */
export async function verifyCredentials(username: string, password: string): Promise<PublicUser | null> {
  const found = await prisma.user.findUnique({
    where: { usernameLower: username.toLowerCase() },
    select: { ...publicUserFields, passwordHash: true },
  });
  const matches = await bcrypt.compare(password, found?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!found?.passwordHash || !matches) return null;
  const { passwordHash: _passwordHash, ...user } = found;
  return toPublicUser(user);
}

/** How long a Guest's session lasts, counted from when the Guest was created (ADR-0002). */
export const GUEST_SESSION_MS = 24 * 60 * 60 * 1000;

/**
 * The User a session with this User id is signed in as, or null if the session has ended: the User was
 * deleted, or it is a Guest more than a day old. Guests can't sign in again, so that ends them for good.
 */
export async function findSessionUser(id: string): Promise<PublicUser | null> {
  const found = await prisma.user.findUnique({ where: { id }, select: { ...publicUserFields, createdAt: true } });
  if (!found) return null;
  const { createdAt, ...user } = found;
  if (user.isGuest && Date.now() - createdAt.getTime() > GUEST_SESSION_MS) return null;
  return toPublicUser(user);
}

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
