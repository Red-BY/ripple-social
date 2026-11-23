import { base, en, Faker } from "@faker-js/faker";
import bcrypt from "bcryptjs";
import type { Prisma } from "../../generated/prisma/client.js";
import { USERNAME_PATTERN } from "../auth/users.js";
import type { ImageKind } from "../images/compress.js";
import { prisma } from "../lib/prisma.js";
import { commentText, imageCaption, postText } from "./phrases.js";

/** Every seeded User's password; README documents it for local testing. */
export const SEED_PASSWORD = "ripple-seed";

const USER_COUNT = 30;
/** Fixed, so every database gets the same seed data. */
const FAKER_SEED = 13;
/** The share of seeded Users with a photo avatar; the rest keep the initials avatar. */
const AVATAR_SHARE = 0.85;
/** How many Posts each seeded User has. */
const POSTS_PER_USER = { min: 1, max: 7 };
/** The share of seeded Posts with an image, and of those, the share with no text. */
const IMAGE_POST_SHARE = 0.25;
const IMAGE_ONLY_SHARE = 0.3;
/** Seeded Posts fall within this many days before `now`, so the Feeds look lived-in. */
const POST_SPAN_DAYS = 28;
const DAY = 24 * 60 * 60 * 1000;
/** How many Comments each seeded Post has, and how many Likes each Post and Comment has. */
const COMMENTS_PER_POST = { min: 0, max: 5 };
const LIKES_PER_POST = { min: 0, max: 12 };
const LIKES_PER_COMMENT = { min: 0, max: 4 };
/** How many other Users each seeded User Follows, and has pending Follow Requests to. */
const FOLLOWS_PER_USER = { min: 3, max: 10 };
const REQUESTS_PER_USER = { min: 0, max: 2 };

/** Serializes seed runs, so two deploys starting together can't both see an empty database. */
const SEED_LOCK_KEY = 0x5eed;

export type SeedOptions = {
  /** The seeded content's timestamps lead up to this moment. */
  now?: Date;
};

/** The rows to insert, generated up front so the writes are a few bulk inserts. */
type SeedRows = {
  images: Prisma.ImageCreateManyInput[];
  users: Prisma.UserCreateManyInput[];
  posts: Prisma.PostCreateManyInput[];
  comments: Prisma.CommentCreateManyInput[];
  postLikes: Prisma.PostLikeCreateManyInput[];
  commentLikes: Prisma.CommentLikeCreateManyInput[];
  follows: Prisma.FollowCreateManyInput[];
  followRequests: Prisma.FollowRequestCreateManyInput[];
};

/**
 * Fill the database with Faker Users and their content, but only when it has no Users at all, so it is
 * safe to run on every deploy. The same fixed Faker seed always produces the same data; timestamps are
 * spread over the weeks before `now`. Returns the seeded Usernames, or none when it did nothing.
 */
export async function seedDatabase({ now = new Date() }: SeedOptions = {}): Promise<string[]> {
  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);
  const rows = generateRows(passwordHash, now);

  // Bulk inserts over a remote connection (Neon, during a deploy) can outlast the default 5 s timeout.
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${SEED_LOCK_KEY})`;
    if ((await tx.user.count()) > 0) return [];
    await tx.image.createMany({ data: rows.images });
    await tx.user.createMany({ data: rows.users });
    await tx.post.createMany({ data: rows.posts });
    await tx.comment.createMany({ data: rows.comments });
    await tx.postLike.createMany({ data: rows.postLikes });
    await tx.commentLike.createMany({ data: rows.commentLikes });
    await tx.follow.createMany({ data: rows.follows });
    await tx.followRequest.createMany({ data: rows.followRequests });
    return rows.users.map((user) => user.username);
  }, { timeout: 60_000 });
}

function generateRows(passwordHash: string, now: Date): SeedRows {
  const faker = new Faker({ locale: [en, base], seed: FAKER_SEED });
  faker.setDefaultRefDate(now);
  const rows: SeedRows = {
    images: [],
    users: [],
    posts: [],
    comments: [],
    postLikes: [],
    commentLikes: [],
    follows: [],
    followRequests: [],
  };
  const postsSince = new Date(now.getTime() - POST_SPAN_DAYS * DAY);
  /** A moment strictly after `since` and no later than `now`, for a reaction to something posted at `since`. */
  const after = (since: Date) => faker.date.between({ from: Math.min(since.getTime() + 1000, now.getTime()), to: now });

  const takenUsernames = new Set<string>();
  const takenPortraits = new Set<string>();
  for (let index = 0; index < USER_COUNT; index++) {
    const sex = faker.person.sexType();
    const firstName = faker.person.firstName(sex);
    const lastName = faker.person.lastName();
    const username = uniqueUsername(faker.internet.username({ firstName, lastName }), takenUsernames);
    // Joined before any seeded Post, so every Post is younger than its author.
    const joinedAt = faker.date.past({ years: 1, refDate: postsSince });

    let avatarImageId: string | null = null;
    if (faker.datatype.boolean(AVATAR_SHARE)) {
      let url: string;
      do url = faker.image.personPortrait({ sex, size: 512 });
      while (takenPortraits.has(url));
      takenPortraits.add(url);
      avatarImageId = faker.string.uuid();
      rows.images.push(externalImage(avatarImageId, url, "avatar", joinedAt, { width: 512, height: 512 }));
    }

    const userId = faker.string.uuid();
    rows.users.push({
      id: userId,
      username,
      usernameLower: username.toLowerCase(),
      passwordHash,
      isSeeded: true,
      displayName: `${firstName} ${lastName}`,
      bio: faker.datatype.boolean(0.8) ? faker.person.bio() : "",
      avatarImageId,
      createdAt: joinedAt,
    });

    const postCount = faker.number.int(POSTS_PER_USER);
    for (let post = 0; post < postCount; post++) {
      const createdAt = faker.date.between({ from: postsSince, to: now });
      let imageId: string | null = null;
      let text: string;
      if (faker.datatype.boolean(IMAGE_POST_SHARE)) {
        imageId = faker.string.uuid();
        const [width, height] = faker.helpers.arrayElement([[1200, 800], [800, 1000], [1000, 1000]]);
        rows.images.push(
          externalImage(
            imageId,
            faker.image.urlPicsumPhotos({ width, height, grayscale: false, blur: 0 }),
            "post",
            createdAt,
            { width, height },
          ),
        );
        text = faker.datatype.boolean(IMAGE_ONLY_SHARE) ? "" : imageCaption(faker);
      } else {
        text = postText(faker);
      }
      rows.posts.push({ id: faker.string.uuid(), authorId: userId, text, imageId, createdAt });
    }
  }

  // Once every User exists, anyone may Comment on and Like any Post, as on Ripple itself.
  const userIds = rows.users.map((user) => user.id!);
  for (const post of rows.posts) {
    const postedAt = post.createdAt as Date;
    for (const userId of faker.helpers.arrayElements(userIds, faker.number.int(LIKES_PER_POST))) {
      rows.postLikes.push({ postId: post.id!, userId, createdAt: after(postedAt) });
    }
    for (let comment = faker.number.int(COMMENTS_PER_POST); comment > 0; comment--) {
      const commentId = faker.string.uuid();
      const commentedAt = after(postedAt);
      rows.comments.push({
        id: commentId,
        postId: post.id!,
        authorId: faker.helpers.arrayElement(userIds),
        text: commentText(faker),
        createdAt: commentedAt,
      });
      for (const userId of faker.helpers.arrayElements(userIds, faker.number.int(LIKES_PER_COMMENT))) {
        rows.commentLikes.push({ commentId, userId, createdAt: after(commentedAt) });
      }
    }
  }

  // Each User Follows a few others and has asked to follow a few more, never anyone they already Follow.
  const joinedAt = new Map(rows.users.map((user) => [user.id!, user.createdAt as Date]));
  const laterJoinDate = (a: string, b: string) =>
    new Date(Math.max(joinedAt.get(a)!.getTime(), joinedAt.get(b)!.getTime()));
  for (const followerId of userIds) {
    const others = userIds.filter((id) => id !== followerId);
    const followCount = faker.number.int(FOLLOWS_PER_USER);
    const picked = faker.helpers.arrayElements(others, followCount + faker.number.int(REQUESTS_PER_USER));
    for (const followeeId of picked.slice(0, followCount)) {
      rows.follows.push({ followerId, followeeId, createdAt: after(laterJoinDate(followerId, followeeId)) });
    }
    for (const recipientId of picked.slice(followCount)) {
      rows.followRequests.push({ requesterId: followerId, recipientId, createdAt: after(postsSince) });
    }
  }
  return rows;
}

/**
 * An Image row for a stock photo served from elsewhere (PRD S3): it takes no room in image storage, so
 * it records 0 bytes, and its "seed/" provider id matches no stored file, so deleting it removes nothing.
 */
function externalImage(
  id: string,
  url: string,
  kind: ImageKind,
  createdAt: Date,
  size: { width: number; height: number },
): Prisma.ImageCreateManyInput {
  return { id, providerId: `seed/${kind}/${id}`, url, bytes: 0, kind, createdAt, ...size };
}

/** Fit Faker's username to the Username rules, unique case-insensitively. */
function uniqueUsername(candidate: string, taken: Set<string>): string {
  // Room for a numeric suffix within the 20-character limit.
  const base = candidate.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 17).padEnd(3, "_");
  let username = base;
  for (let suffix = 2; taken.has(username.toLowerCase()); suffix++) username = `${base}${suffix}`;
  if (!USERNAME_PATTERN.test(username)) throw new Error(`Seed Username ${username} breaks the Username rules.`);
  taken.add(username.toLowerCase());
  return username;
}
