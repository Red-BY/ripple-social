import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";
import { seedDatabase } from "../seed/seed.js";
import { GUEST_SESSION_MS } from "./users.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("POST /api/auth/guest", () => {
  it("creates a new Guest with a generated Username and signs it in", async () => {
    const agent = request.agent(createApp());

    const response = await agent.post("/api/auth/guest");

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({ isGuest: true });
    expect(response.body.user.username).toMatch(/^[A-Za-z0-9_]{3,20}$/);
    expect((await agent.get("/api/auth/me")).body).toEqual(response.body);
  });

  it("gives each visitor their own Guest", async () => {
    const app = createApp();

    const first = await request(app).post("/api/auth/guest");
    const second = await request(app).post("/api/auth/guest");

    expect(first.body.user.id).not.toBe(second.body.user.id);
    expect(first.body.user.username).not.toBe(second.body.user.username);
  });

  it("Follows several seeded Users and has a couple of incoming Follow Requests from others", async () => {
    const seeded = await seedDatabase();
    // People who registered themselves must never be signed up to Follow Guests or be Followed by one.
    const realUsers = await createRegisteredUsers(20);
    const app = createApp();
    await request(app).post("/api/auth/guest");
    const agent = request.agent(app);

    const guest = (await agent.post("/api/auth/guest")).body.user;

    const relationshipTo = async (username: string) =>
      (await agent.get(`/api/users/${username}`)).body.profile.relationship;
    const followees: string[] = [];
    for (const username of seeded) if ((await relationshipTo(username)) === "following") followees.push(username);
    const requesters = (await agent.get("/api/follow-requests/incoming")).body.requests.map(
      (pending: { user: { username: string } }) => pending.user.username,
    );
    expect(followees).toHaveLength(5);
    expect(requesters).toHaveLength(2);
    for (const username of requesters) expect(seeded).toContain(username);
    expect(requesters.filter((username: string) => followees.includes(username))).toEqual([]);
    // Every Follow is of a seeded User: none of a real User, the other Guest, or itself.
    expect((await agent.get(`/api/users/${guest.username}`)).body.profile.followingCount).toBe(5);
    for (const username of realUsers) expect(await relationshipTo(username)).toBe("none");
  });

  it("refuses an IP that has already created its allowance of Guests this hour", async () => {
    const app = createApp({ guestRateLimitPerWindow: 2 });
    await request(app).post("/api/auth/guest");
    await request(app).post("/api/auth/guest");

    const response = await request(app).post("/api/auth/guest");

    expect(response.status).toBe(429);
    expect(response.body.error).toMatch(/too many/i);
  });

  it("still creates a Guest when there are no seeded Users to wire it to", async () => {
    const response = await request(createApp()).post("/api/auth/guest");

    expect(response.status).toBe(201);
  });
});

describe("a Guest's session", () => {
  it("ends 24 hours after the Guest was created, and cannot be resumed", async () => {
    const agent = request.agent(createApp());
    const guest = (await agent.post("/api/auth/guest")).body.user;
    expect((await agent.get("/api/auth/me")).status).toBe(200);

    await prisma.user.update({ where: { id: guest.id }, data: { createdAt: new Date(Date.now() - (DAY + 60_000)) } });

    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("leaves the Guest and its content in place once it ends", async () => {
    const app = createApp();
    const agent = request.agent(app);
    const guest = (await agent.post("/api/auth/guest")).body.user;
    const { post } = (await agent.post("/api/posts").send({ text: "Hello from a Guest." })).body;
    await prisma.user.update({ where: { id: guest.id }, data: { createdAt: new Date(Date.now() - 2 * DAY) } });
    const ada = request.agent(app);
    await ada.post("/api/auth/register").send({ username: "Ada", password: "analytical" });

    expect((await agent.get("/api/auth/me")).status).toBe(401);
    expect((await ada.get(`/api/users/${guest.username}`)).status).toBe(200);
    expect((await ada.get(`/api/posts/${post.id}`)).status).toBe(200);
  });

  it("lasts until 24 hours after the Guest was created", async () => {
    const agent = request.agent(createApp());
    const guest = (await agent.post("/api/auth/guest")).body.user;

    await prisma.user.update({ where: { id: guest.id }, data: { createdAt: new Date(Date.now() - (DAY - 60_000)) } });

    expect((await agent.get("/api/auth/me")).status).toBe(200);
  });

  it("is kept in a cookie that expires after 24 hours", async () => {
    const response = await request(createApp()).post("/api/auth/guest");

    const [cookie] = response.get("Set-Cookie") ?? [];
    const expires = new Date(/Expires=([^;]+)/.exec(cookie ?? "")?.[1] ?? NaN).getTime();
    expect(Math.abs(expires - (Date.now() + DAY))).toBeLessThan(60_000);
  });

  it("cannot be started again by signing in with the Guest's Username", async () => {
    const guest = (await request(createApp()).post("/api/auth/guest")).body.user;

    const response = await request(createApp()).post("/api/auth/login").send({ username: guest.username, password: "" });
    const withSomePassword = await request(createApp())
      .post("/api/auth/login")
      .send({ username: guest.username, password: "anything1" });

    expect(response.status).not.toBe(200);
    expect(withSomePassword.status).toBe(401);
  });
});

describe("a Guest's content", () => {
  it("cannot include links in a Post", async () => {
    const guest = request.agent(createApp());
    await guest.post("/api/auth/guest");

    const response = await guest.post("/api/posts").send({ text: "Free prizes at example.com" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/link/i);
  });

  it("cannot include links in a Comment", async () => {
    const app = createApp();
    const guest = request.agent(app);
    await guest.post("/api/auth/guest");
    const { post } = (await guest.post("/api/posts").send({ text: "Hello from a Guest." })).body;

    const response = await guest.post(`/api/posts/${post.id}/comments`).send({ text: "see https://example.org" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/link/i);
  });

  it("is otherwise posted as usual, while registered Users may include links", async () => {
    const app = createApp();
    const guest = request.agent(app);
    await guest.post("/api/auth/guest");
    const ada = request.agent(app);
    await ada.post("/api/auth/register").send({ username: "Ada", password: "analytical" });

    expect((await guest.post("/api/posts").send({ text: "Hello from a Guest." })).status).toBe(201);
    expect((await ada.post("/api/posts").send({ text: "My site: example.com" })).status).toBe(201);
  });
});

const DAY = GUEST_SESSION_MS;

/** Registered Users who signed up themselves, rather than being seeded. */
async function createRegisteredUsers(count: number): Promise<string[]> {
  const usernames = Array.from({ length: count }, (_, index) => `real_user${index}`);
  await prisma.user.createMany({
    data: usernames.map((username) => ({
      username,
      usernameLower: username,
      passwordHash: "not-used-here",
      displayName: username,
    })),
  });
  return usernames;
}
