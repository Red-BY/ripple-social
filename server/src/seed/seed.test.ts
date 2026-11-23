import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";
import { containsBannedText } from "../moderation/moderation.js";
import { SEED_PASSWORD, seedDatabase } from "./seed.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const NOW = new Date("2026-11-20T12:00:00Z");
const WEEK = 7 * 24 * 60 * 60 * 1000;

async function signedInAs(username: string) {
  const agent = request.agent(createApp());
  const response = await agent.post("/api/auth/login").send({ username, password: SEED_PASSWORD });
  expect(response.status).toBe(200);
  return agent;
}

/** Every Post by these Users, as the agent sees them. */
async function allPosts(agent: request.Agent, usernames: string[]) {
  const posts = [];
  for (const username of usernames) {
    let cursor: string | null = null;
    do {
      const response: request.Response = await agent
        .get(`/api/users/${username}/posts`)
        .query(cursor ? { cursor } : {});
      expect(response.status).toBe(200);
      posts.push(...response.body.posts);
      cursor = response.body.nextCursor;
    } while (cursor);
  }
  return posts;
}

describe("seedDatabase", () => {
  it("creates about 30 Users who sign in with the seed password", async () => {
    const usernames = await seedDatabase({ now: NOW });

    expect(usernames.length).toBeGreaterThanOrEqual(25);
    expect(usernames.length).toBeLessThanOrEqual(35);
    for (const username of usernames) await signedInAs(username);
  });

  it("gives Users Faker Profiles with external stock-photo avatars, not stored uploads", async () => {
    const usernames = await seedDatabase({ now: NOW });
    const agent = await signedInAs(usernames[0]!);

    const profiles = await Promise.all(
      usernames.map(async (username) => (await agent.get(`/api/users/${username}`)).body.profile),
    );
    for (const profile of profiles) {
      expect(profile.username).toMatch(/^[A-Za-z0-9_]{3,20}$/);
      expect(profile.displayName).not.toBe(profile.username);
      expect(profile.displayName.length).toBeLessThanOrEqual(50);
      expect(profile.bio.length).toBeLessThanOrEqual(160);
      expect(profile.isGuest).toBe(false);
      for (const text of [profile.username, profile.displayName, profile.bio]) expect(containsBannedText(text)).toBe(false);
    }
    const avatarUrls = profiles.map((profile) => profile.avatarUrl).filter(Boolean);
    // Most have a photo; a few keep the initials avatar.
    expect(avatarUrls.length).toBeGreaterThan(usernames.length / 2);
    expect(avatarUrls.length).toBeLessThan(usernames.length);
    for (const url of avatarUrls) expect(url).toMatch(/^https:\/\/cdn\.jsdelivr\.net\//);
    expect(new Set(avatarUrls).size).toBe(avatarUrls.length);
  });

  it("gives Users Posts spread over recent weeks, some with external stock-photo images", async () => {
    const usernames = await seedDatabase({ now: NOW });
    const posts = await allPosts(await signedInAs(usernames[0]!), usernames);

    expect(posts.length).toBeGreaterThanOrEqual(usernames.length * 2);
    const times = posts.map((post) => Date.parse(post.createdAt));
    expect(Math.max(...times)).toBeLessThanOrEqual(NOW.getTime());
    expect(Math.min(...times)).toBeGreaterThanOrEqual(NOW.getTime() - 5 * WEEK);
    // Spread out, not bunched together, so Feeds look natural.
    expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(2 * WEEK);

    for (const post of posts) {
      expect(post.text.length).toBeLessThanOrEqual(280);
      expect(post.text !== "" || post.image !== null).toBe(true);
      expect(containsBannedText(post.text)).toBe(false);
    }
    const withImages = posts.filter((post) => post.image);
    expect(withImages.length).toBeGreaterThan(posts.length / 10);
    expect(withImages.length).toBeLessThan(posts.length / 2);
    expect(withImages.some((post) => post.text === "")).toBe(true);
    for (const post of withImages) expect(post.image.url).toMatch(/^https:\/\/picsum\.photos\//);
  });

  it("gives stock-photo Post images the dimensions they are fetched at, so they load without layout shift", async () => {
    const usernames = await seedDatabase({ now: NOW });
    const posts = await allPosts(await signedInAs(usernames[0]!), usernames);

    const images = posts.flatMap((post) => (post.image ? [post.image] : []));
    expect(images.length).toBeGreaterThan(0);
    for (const image of images) {
      // Picsum URLs end in /width/height.
      const [, width, height] = image.url.match(/\/(\d+)\/(\d+)(?:\?|$)/) ?? [];
      expect({ width: image.width, height: image.height }).toEqual({ width: Number(width), height: Number(height) });
    }
  });

  it("adds Comments after each Post and Likes on Posts and Comments", async () => {
    const usernames = await seedDatabase({ now: NOW });
    const agent = await signedInAs(usernames[0]!);
    const posts = await allPosts(agent, usernames);

    expect(posts.filter((post) => post.commentCount > 0).length).toBeGreaterThan(posts.length / 2);
    expect(posts.filter((post) => post.likeCount > 0).length).toBeGreaterThan(posts.length / 2);
    expect(posts.some((post) => post.likedByMe)).toBe(true);

    const comments = [];
    for (const post of posts.filter((post) => post.commentCount > 0)) {
      const response = await agent.get(`/api/posts/${post.id}/comments`);
      expect(response.body.comments).toHaveLength(post.commentCount);
      for (const comment of response.body.comments) {
        expect(Date.parse(comment.createdAt)).toBeGreaterThan(Date.parse(post.createdAt));
        expect(Date.parse(comment.createdAt)).toBeLessThanOrEqual(NOW.getTime());
        expect(comment.text.length).toBeLessThanOrEqual(280);
        expect(containsBannedText(comment.text)).toBe(false);
      }
      comments.push(...response.body.comments);
    }
    expect(comments.filter((comment) => comment.likeCount > 0).length).toBeGreaterThan(comments.length / 4);
  });

  it("links Users with Follows and pending Follow Requests", async () => {
    const usernames = await seedDatabase({ now: NOW });

    let usersWithIncoming = 0;
    for (const username of usernames) {
      const agent = await signedInAs(username);
      const profile = (await agent.get(`/api/users/${username}`)).body.profile;
      expect(profile.followingCount).toBeGreaterThan(0);

      const feed = (await agent.get("/api/feeds/following")).body.posts;
      expect(feed.some((post: { author: { username: string } }) => post.author.username !== username)).toBe(true);

      const outgoing = (await agent.get("/api/follow-requests/outgoing")).body.requests;
      for (const { user } of outgoing) {
        expect(user.username).not.toBe(username);
        // A pending Follow Request never sits beside a Follow of the same User.
        expect((await agent.get(`/api/users/${user.username}`)).body.profile.relationship).toBe("requested");
      }
      const incoming = (await agent.get("/api/follow-requests/incoming")).body.requests;
      if (incoming.length > 0) usersWithIncoming++;
    }
    expect(usersWithIncoming).toBeGreaterThan(usernames.length / 3);
  });

  it("is deterministic: the same Users and content every time", async () => {
    const seedAndRead = async () => {
      const usernames = await seedDatabase({ now: NOW });
      const posts = await allPosts(await signedInAs(usernames[0]!), usernames.slice(0, 5));
      const content = posts.map(({ text, image, createdAt, likeCount, commentCount, latestComments }) => ({
        text,
        image,
        createdAt,
        likeCount,
        commentCount,
        comments: latestComments.map((comment: { text: string; author: { username: string } }) => [
          comment.text,
          comment.author.username,
        ]),
      }));
      return { usernames, content };
    };
    const first = await seedAndRead();
    await resetDatabase();
    expect(await seedAndRead()).toEqual(first);
  });

  it("does nothing when any User exists, so it is safe on every deploy", async () => {
    const ada = request.agent(createApp());
    await ada.post("/api/auth/register").send({ username: "Ada", password: "analytical" });

    expect(await seedDatabase({ now: NOW })).toEqual([]);
    expect((await ada.get("/api/users")).body.users).toEqual([]);
  });

  it("seeds only once when run twice", async () => {
    const first = await seedDatabase({ now: NOW });
    expect(await seedDatabase({ now: NOW })).toEqual([]);

    const agent = await signedInAs(first[0]!);
    expect((await agent.get(`/api/users/${first[1]}`)).status).toBe(200);
  });
});
