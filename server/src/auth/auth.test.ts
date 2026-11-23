import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDatabase } from "../../test/reset-database.js";
import { createApp } from "../app.js";
import { prisma } from "../lib/prisma.js";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("POST /api/auth/register", () => {
  it("creates a User, signs them in, and never returns the password", async () => {
    const agent = request.agent(createApp());

    const registered = await agent
      .post("/api/auth/register")
      .send({ username: "Ada_Lovelace", password: "analytical" });

    expect(registered.status).toBe(201);
    expect(registered.body).toEqual({
      user: {
        id: expect.any(String),
        username: "Ada_Lovelace",
        displayName: "Ada_Lovelace",
        bio: "",
        isGuest: false,
        avatarUrl: null,
      },
    });
    expect(JSON.stringify(registered.body)).not.toContain("analytical");

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body).toEqual(registered.body);
  });

  it.each([
    ["too short", "ab"],
    ["too long", "a".repeat(21)],
    ["with disallowed characters", "ada lovelace"],
  ])("rejects a Username that is %s", async (_case, username) => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .send({ username, password: "analytical" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/username/i);
  });

  it("rejects a password shorter than 8 characters", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .send({ username: "ada", password: "1234567" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/password/i);
  });

  it("rejects a password longer than bcrypt can hash (72 bytes)", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .send({ username: "ada", password: "a".repeat(73) });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/password/i);
  });

  it("rejects a Username that fails the profanity filter", async () => {
    const response = await request(createApp())
      .post("/api/auth/register")
      .send({ username: "sh1t_lord", password: "analytical" });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/username/i);
  });

  it("rejects a Username already taken in any letter case", async () => {
    const app = createApp();
    await request(app).post("/api/auth/register").send({ username: "ada", password: "analytical" });

    const response = await request(app)
      .post("/api/auth/register")
      .send({ username: "ADA", password: "different1" });

    expect(response.status).toBe(409);
    expect(response.body.error).toMatch(/taken/i);
  });
});

describe("POST /api/auth/login", () => {
  it("signs in with the Username in any letter case and the right password", async () => {
    await request(createApp()).post("/api/auth/register").send({ username: "Ada", password: "analytical" });
    const agent = request.agent(createApp());

    const response = await agent.post("/api/auth/login").send({ username: "aDA", password: "analytical" });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ username: "Ada" });
    expect(JSON.stringify(response.body)).not.toContain("analytical");
    expect((await agent.get("/api/auth/me")).body.user).toMatchObject({ username: "Ada" });
  });

  it.each([
    ["wrong password", "Ada", "not-the-one"],
    ["unknown Username", "Grace", "analytical"],
  ])("refuses a %s with the same message", async (_case, username, password) => {
    await request(createApp()).post("/api/auth/register").send({ username: "Ada", password: "analytical" });
    const agent = request.agent(createApp());

    const response = await agent.post("/api/auth/login").send({ username, password });

    expect(response.status).toBe(401);
    expect(response.body.error).toBe("Incorrect Username or password.");
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });
});

describe("POST /api/auth/logout", () => {
  it("signs the User out", async () => {
    const agent = request.agent(createApp());
    await agent.post("/api/auth/register").send({ username: "Ada", password: "analytical" });

    const response = await agent.post("/api/auth/logout");

    expect(response.status).toBe(204);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("ends the session for good, so its old cookie no longer signs in", async () => {
    const agent = request.agent(createApp());
    const registered = await agent.post("/api/auth/register").send({ username: "Ada", password: "analytical" });
    const oldCookie = registered.headers["set-cookie"]!;

    await agent.post("/api/auth/logout");

    const replayed = await request(createApp()).get("/api/auth/me").set("Cookie", oldCookie);
    expect(replayed.status).toBe(401);
  });
});

describe("the sign-in gate", () => {
  it("answers API requests from a signed-out visitor with 401", async () => {
    const response = await request(createApp()).get("/api/users");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: "Not signed in." });
  });

  it("lets a signed-in User through to the API", async () => {
    const agent = request.agent(createApp());
    await agent.post("/api/auth/register").send({ username: "Ada", password: "analytical" });

    const response = await agent.get("/api/no-such-endpoint");

    expect(response.status).toBe(404);
  });
});

describe("rate limiting", () => {
  it("limits sign-in and register attempts per IP", async () => {
    const app = createApp({ authRateLimitPerWindow: 3 });
    await request(app).post("/api/auth/register").send({ username: "Ada", password: "analytical" });
    await request(app).post("/api/auth/login").send({ username: "Ada", password: "wrong-one" });
    await request(app).post("/api/auth/login").send({ username: "Ada", password: "wrong-two" });

    const signIn = await request(app).post("/api/auth/login").send({ username: "Ada", password: "analytical" });
    const register = await request(app).post("/api/auth/register").send({ username: "Grace", password: "compiler" });

    expect(signIn.status).toBe(429);
    expect(register.status).toBe(429);
    expect(signIn.body.error).toMatch(/too many/i);
  });
});
