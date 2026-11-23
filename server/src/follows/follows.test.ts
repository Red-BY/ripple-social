import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

type Agent = ReturnType<typeof request.agent>;

async function signedInAs(username: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

/** How `viewer` stands towards `username`, as the Users index shows it. */
async function relationship(viewer: Agent, username: string) {
  const response = await viewer.get("/api/users").query({ q: username });
  return response.body.users.find((user: { username: string }) => user.username === username)?.relationship;
}

describe("POST /api/follow-requests", () => {
  it("sends a Follow Request, which the Users index then shows as requested", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await grace.post("/api/follow-requests").send({ username: "ada" });

    expect(response.status).toBe(201);
    expect(await relationship(grace, "Ada")).toBe("requested");
  });

  it("refuses a request to yourself", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.post("/api/follow-requests").send({ username: "Ada" });

    expect(response.status).toBe(400);
  });

  it("refuses a second request while one is pending", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });

    const response = await grace.post("/api/follow-requests").send({ username: "Ada" });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/already asked/i);
  });

  it("answers 404 for a Username no User has", async () => {
    const grace = await signedInAs("Grace");

    const response = await grace.post("/api/follow-requests").send({ username: "nobody" });

    expect(response.status).toBe(404);
  });
});

describe("GET /api/follow-requests/incoming", () => {
  it("lists the requests others sent the current User, newest first, with a count for the navigation", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const alan = await signedInAs("Alan");
    await grace.post("/api/follow-requests").send({ username: "Ada" });
    await alan.post("/api/follow-requests").send({ username: "Ada" });
    await ada.post("/api/follow-requests").send({ username: "Alan" });

    const list = await ada.get("/api/follow-requests/incoming");
    const count = await ada.get("/api/follow-requests/incoming/count");

    expect(list.status).toBe(200);
    expect(list.body.requests).toEqual([
      { user: { username: "Alan", displayName: "Alan", avatarUrl: null }, createdAt: expect.any(String) },
      { user: { username: "Grace", displayName: "Grace", avatarUrl: null }, createdAt: expect.any(String) },
    ]);
    expect(count.body).toEqual({ count: 2 });
  });
});

describe("GET /api/follow-requests/outgoing", () => {
  it("lists the requests the current User sent, newest first", async () => {
    await signedInAs("Ada");
    await signedInAs("Alan");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });
    await grace.post("/api/follow-requests").send({ username: "Alan" });

    const response = await grace.get("/api/follow-requests/outgoing");

    expect(response.body.requests).toEqual([
      { user: { username: "Alan", displayName: "Alan", avatarUrl: null }, createdAt: expect.any(String) },
      { user: { username: "Ada", displayName: "Ada", avatarUrl: null }, createdAt: expect.any(String) },
    ]);
  });
});

describe("DELETE /api/follow-requests/outgoing/:username", () => {
  it("lets the requester cancel their request", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });

    const response = await grace.delete("/api/follow-requests/outgoing/ada");

    expect(response.status).toBe(204);
    expect(await relationship(grace, "Ada")).toBe("none");
    expect((await ada.get("/api/follow-requests/incoming/count")).body).toEqual({ count: 0 });
  });

  it("answers 404 when there is no request to cancel", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await grace.delete("/api/follow-requests/outgoing/Ada");

    expect(response.status).toBe(404);
  });
});

describe("POST /api/follow-requests/incoming/:username/accept", () => {
  it("turns the request into a Follow, reflected in the index and both Profiles' counts", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });

    const response = await ada.post("/api/follow-requests/incoming/grace/accept");

    expect(response.status).toBe(204);
    expect(await relationship(grace, "Ada")).toBe("following");
    expect((await ada.get("/api/follow-requests/incoming")).body.requests).toEqual([]);
    expect((await grace.get("/api/users/Ada")).body.profile).toMatchObject({ followerCount: 1, followingCount: 0 });
    expect((await grace.get("/api/users/Grace")).body.profile).toMatchObject({ followerCount: 0, followingCount: 1 });
  });

  it("answers 404 when that User hasn't asked to follow you", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    // Grace asked to follow Alan, not Ada: Ada can't accept it.
    await signedInAs("Alan");
    await grace.post("/api/follow-requests").send({ username: "Alan" });

    const response = await ada.post("/api/follow-requests/incoming/Grace/accept");

    expect(response.status).toBe(404);
    expect(await relationship(grace, "Ada")).toBe("none");
  });

  it("then refuses a new request from the follower", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });
    await ada.post("/api/follow-requests/incoming/Grace/accept");

    const response = await grace.post("/api/follow-requests").send({ username: "Ada" });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/already follow/i);
    expect(await relationship(grace, "Ada")).toBe("following");
  });
});

describe("DELETE /api/follow-requests/incoming/:username", () => {
  it("declines the request without creating a Follow, and the requester may ask again", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });

    const response = await ada.delete("/api/follow-requests/incoming/Grace");

    expect(response.status).toBe(204);
    expect(await relationship(grace, "Ada")).toBe("none");
    expect((await grace.get("/api/follow-requests/outgoing")).body.requests).toEqual([]);
    expect((await grace.post("/api/follow-requests").send({ username: "Ada" })).status).toBe(201);
  });

  it("answers 404 when that User hasn't asked to follow you", async () => {
    const ada = await signedInAs("Ada");
    await signedInAs("Grace");

    const response = await ada.delete("/api/follow-requests/incoming/Grace");

    expect(response.status).toBe(404);
  });
});

describe("DELETE /api/following/:username", () => {
  it("lets a follower unfollow", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await grace.post("/api/follow-requests").send({ username: "Ada" });
    await ada.post("/api/follow-requests/incoming/Grace/accept");

    const response = await grace.delete("/api/following/ada");

    expect(response.status).toBe(204);
    expect(await relationship(grace, "Ada")).toBe("none");
    expect((await grace.get("/api/users/Ada")).body.profile).toMatchObject({ followerCount: 0 });
  });

  it("answers 404 when the current User doesn't follow that User", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await grace.delete("/api/following/Ada");

    expect(response.status).toBe(404);
  });
});

/** `follower` asks to follow `followee`, who accepts. */
async function follow(follower: Agent, followee: Agent, followerName: string, followeeName: string) {
  await follower.post("/api/follow-requests").send({ username: followeeName });
  await followee.post(`/api/follow-requests/incoming/${followerName}/accept`);
}

describe("DELETE /api/followers/:username", () => {
  it("lets a followee remove a follower, who may then ask again", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await follow(grace, ada, "Grace", "Ada");

    const response = await ada.delete("/api/followers/grace");

    expect(response.status).toBe(204);
    expect(await relationship(grace, "Ada")).toBe("none");
    expect((await grace.get("/api/users/Ada")).body.profile).toMatchObject({ followerCount: 0 });
    expect((await grace.post("/api/follow-requests").send({ username: "Ada" })).status).toBe(201);
  });

  it("answers 404 when that User doesn't follow the current User", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    // Ada follows Grace, not the other way round: Ada has no follower to remove.
    await follow(ada, grace, "Ada", "Grace");

    const response = await ada.delete("/api/followers/Grace");

    expect(response.status).toBe(404);
    expect(await relationship(ada, "Grace")).toBe("following");
  });
});

describe("GET /api/users/:username/followers", () => {
  it("lists a User's followers, most recent Follow first, to any signed-in User", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const alan = await signedInAs("Alan");
    await follow(grace, ada, "Grace", "Ada");
    await follow(alan, ada, "Alan", "Ada");

    const response = await grace.get("/api/users/ada/followers");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      users: [
        { username: "Alan", displayName: "Alan", avatarUrl: null },
        { username: "Grace", displayName: "Grace", avatarUrl: null },
      ],
      nextCursor: null,
    });
  });

  it("pages through the followers 20 at a time", async () => {
    await signedInAs("Ada");
    const ada = await prisma.user.findUniqueOrThrow({ where: { usernameLower: "ada" } });
    const followers = Array.from({ length: 23 }, (_, i) => `follower_${String(i).padStart(2, "0")}`);
    // Registering through the API hashes each password; create these directly to keep the test fast.
    await prisma.user.createMany({
      data: followers.map((username) => ({ username, usernameLower: username, displayName: username })),
    });
    const ids = await prisma.user.findMany({ where: { usernameLower: { in: followers } }, select: { id: true, username: true } });
    // follower_00 followed first, follower_22 last.
    await prisma.follow.createMany({
      data: ids.map(({ id, username }) => ({
        followerId: id,
        followeeId: ada.id,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, Number(username.slice(-2)))),
      })),
    });
    const grace = await signedInAs("Grace");

    const first = await grace.get("/api/users/Ada/followers");
    const second = await grace.get("/api/users/Ada/followers").query({ cursor: first.body.nextCursor });

    const usernames = (response: { body: { users: { username: string }[] } }) =>
      response.body.users.map((user) => user.username);
    const newestFirst = followers.toReversed();
    expect(usernames(first)).toEqual(newestFirst.slice(0, 20));
    expect(usernames(second)).toEqual(newestFirst.slice(20));
    expect(second.body.nextCursor).toBeNull();
  });

  it("answers 404 for a Username no User has, and 400 for a bad cursor", async () => {
    const ada = await signedInAs("Ada");

    expect((await ada.get("/api/users/nobody/followers")).status).toBe(404);
    expect((await ada.get("/api/users/Ada/followers").query({ cursor: "nonsense" })).status).toBe(400);
  });
});
