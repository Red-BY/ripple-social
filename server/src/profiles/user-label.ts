import type { Prisma } from "../../generated/prisma/client.js";

/** How a User is labelled wherever they appear beside content or in a list: name and avatar. */
export type UserLabel = {
  username: string;
  displayName: string;
  /** The uploaded avatar; null shows an initials avatar. */
  avatarUrl: string | null;
};

/** Selects what toUserLabel needs. */
export const userLabelSelect = {
  username: true,
  displayName: true,
  avatarImage: { select: { url: true } },
} as const satisfies Prisma.UserSelect;

type SelectedUserLabel = Prisma.UserGetPayload<{ select: typeof userLabelSelect }>;

/** The label of a User selected with userLabelSelect. */
export function toUserLabel({ username, displayName, avatarImage }: SelectedUserLabel): UserLabel {
  return { username, displayName, avatarUrl: avatarImage?.url ?? null };
}
