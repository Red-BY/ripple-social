import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

async function signedInAs(username: string) {
  const agent = request.agent(createApp());
  await agent.post("/api/auth/register").send({ username, password: "analytical" });
  return agent;
}

const usernames = (response: request.Response) =>
  response.body.users.map((user: { username: string }) => user.username);

describe("GET /api/users", () => {
  it("lists the other registered Users by Username, without the current User", async () => {
    await signedInAs("grace");
    await signedInAs("Ada");
    const alan = await signedInAs("alan");

    const response = await alan.get("/api/users");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      users: [
        { username: "Ada", displayName: "Ada", avatarUrl: null, relationship: "none" },
        { username: "grace", displayName: "grace", avatarUrl: null, relationship: "none" },
      ],
      nextCursor: null,
    });
  });

  it("leaves out Guests, whose Profiles stay reachable", async () => {
    await signedInAs("Ada");
    const guest = (await request(createApp()).post("/api/auth/guest")).body.user;
    const alan = await signedInAs("alan");

    const response = await alan.get("/api/users");

    expect(usernames(response)).toEqual(["Ada"]);
    const profile = await alan.get(`/api/users/${guest.username}`);
    expect(profile.status).toBe(200);
    expect(profile.body.profile).toMatchObject({ username: guest.username, isGuest: true });
  });

  it("searches by Username prefix, whatever the letter case", async () => {
    await signedInAs("Ada");
    await signedInAs("adam");
    await signedInAs("Grace_Ada");
    const alan = await signedInAs("alan");

    const response = await alan.get("/api/users").query({ q: "AD" });

    expect(usernames(response)).toEqual(["Ada", "adam"]);
  });

  it("treats an underscore in the search as a literal underscore", async () => {
    await signedInAs("a_b");
    await signedInAs("axb");
    const alan = await signedInAs("alan");

    const response = await alan.get("/api/users").query({ q: "a_" });

    expect(usernames(response)).toEqual(["a_b"]);
  });

  it("pages through the Users 20 at a time", async () => {
    const registered = Array.from({ length: 23 }, (_, i) => `user_${String(i).padStart(2, "0")}`);
    // Registering through the API hashes each password; create these directly to keep the test fast.
    await prisma.user.createMany({
      data: registered.map((username) => ({ username, usernameLower: username, displayName: username })),
    });
    const alan = await signedInAs("alan");

    const first = await alan.get("/api/users").query({ q: "user" });
    const second = await alan.get("/api/users").query({ q: "user", cursor: first.body.nextCursor });

    expect(usernames(first)).toEqual(registered.slice(0, 20));
    expect(usernames(second)).toEqual(registered.slice(20));
    expect(second.body.nextCursor).toBeNull();
  });

  it("rejects a cursor that isn't text", async () => {
    const alan = await signedInAs("alan");

    const response = await alan.get("/api/users?cursor=a&cursor=b");

    expect(response.status).toBe(400);
  });
});
