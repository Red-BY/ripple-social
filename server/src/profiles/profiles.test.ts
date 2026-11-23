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

describe("GET /api/users/:username", () => {
  it("shows any signed-in User another User's Profile", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await grace.get("/api/users/Ada");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      profile: {
        username: "Ada",
        displayName: "Ada",
        avatarUrl: null,
        bio: "",
        isGuest: false,
        followerCount: 0,
        followingCount: 0,
        relationship: "none",
      },
    });
  });

  it("shows how the viewer stands towards the User: requested, following, or null on their own Profile", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await signedInAs("Alan");
    await grace.post("/api/follow-requests").send({ username: "Alan" });
    await follow("Grace", "Ada");

    expect((await grace.get("/api/users/Alan")).body.profile.relationship).toBe("requested");
    expect((await grace.get("/api/users/Ada")).body.profile.relationship).toBe("following");
    expect((await ada.get("/api/users/Ada")).body.profile.relationship).toBeNull();
  });

  it("answers 404 for a Username no User has", async () => {
    const grace = await signedInAs("Grace");

    const response = await grace.get("/api/users/nobody");

    expect(response.status).toBe(404);
  });

  it("finds the Profile whatever the letter case of the Username", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await grace.get("/api/users/aDA");

    expect(response.body.profile).toMatchObject({ username: "Ada" });
  });

  it("counts the User's followers and the Users they follow", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await signedInAs("Alan");
    // Set up directly: quicker than a request and an accept per Follow.
    await follow("Grace", "Ada");
    await follow("Alan", "Ada");
    await follow("Ada", "Alan");

    const response = await grace.get("/api/users/Ada");

    expect(response.body.profile).toMatchObject({ followerCount: 2, followingCount: 1 });
  });
});

describe("PATCH /api/users/:username", () => {
  it("lets the owner change their display name and bio", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada
      .patch("/api/users/Ada")
      .send({ displayName: "Ada Lovelace", bio: "First programmer." });

    expect(response.status).toBe(200);
    expect(response.body.profile).toMatchObject({ displayName: "Ada Lovelace", bio: "First programmer." });
    expect((await ada.get("/api/users/Ada")).body.profile).toMatchObject({
      displayName: "Ada Lovelace",
      bio: "First programmer.",
    });
  });

  it("refuses to let anyone else change a Profile", async () => {
    await signedInAs("Ada");
    const grace = await signedInAs("Grace");

    const response = await grace.patch("/api/users/Ada").send({ displayName: "Hacked", bio: "Hacked" });

    expect(response.status).toBe(403);
    expect((await grace.get("/api/users/Ada")).body.profile).toMatchObject({ displayName: "Ada", bio: "" });
    expect((await grace.get("/api/users/Grace")).body.profile).toMatchObject({ displayName: "Grace", bio: "" });
  });

  it.each([
    ["display name", { displayName: "shit lord", bio: "" }],
    ["bio", { displayName: "Ada", bio: "what the fuck" }],
  ])("rejects a %s that fails the profanity filter", async (field, edit) => {
    const ada = await signedInAs("Ada");

    const response = await ada.patch("/api/users/Ada").send(edit);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(new RegExp(field, "i"));
    expect((await ada.get("/api/users/Ada")).body.profile).toMatchObject({ displayName: "Ada", bio: "" });
  });

  it.each([
    ["display name", "blank", { displayName: "   ", bio: "" }],
    ["display name", "longer than 50 characters", { displayName: "a".repeat(51), bio: "" }],
    ["display name", "missing", { bio: "" }],
    ["bio", "longer than 160 characters", { displayName: "Ada", bio: "a".repeat(161) }],
    ["bio", "not text", { displayName: "Ada", bio: 42 }],
  ])("rejects a %s that is %s", async (field, _case, edit) => {
    const ada = await signedInAs("Ada");

    const response = await ada.patch("/api/users/Ada").send(edit);

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(new RegExp(field, "i"));
  });

  it("trims surrounding whitespace and allows an empty bio", async () => {
    const ada = await signedInAs("Ada");
    await ada.patch("/api/users/Ada").send({ displayName: "Ada", bio: "Old bio" });

    const response = await ada.patch("/api/users/Ada").send({ displayName: "  Ada Lovelace  ", bio: "  " });

    expect(response.body.profile).toMatchObject({ displayName: "Ada Lovelace", bio: "" });
  });
});

async function follow(followerUsername: string, followeeUsername: string) {
  const byUsername = (username: string) =>
    prisma.user.findUniqueOrThrow({ where: { usernameLower: username.toLowerCase() } });
  const [follower, followee] = await Promise.all([byUsername(followerUsername), byUsername(followeeUsername)]);
  await prisma.follow.create({ data: { followerId: follower.id, followeeId: followee.id } });
}
