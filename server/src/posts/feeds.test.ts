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

async function post(agent: Agent, text: string) {
  await agent.post("/api/posts").send({ text });
}

/** `follower` asks to follow `followee`, who accepts. */
async function follow(follower: Agent, followerName: string, followee: Agent, followeeName: string) {
  await follower.post("/api/follow-requests").send({ username: followeeName });
  await followee.post(`/api/follow-requests/incoming/${followerName}/accept`);
}

const texts = (page: request.Response) => page.body.posts.map((p: { text: string }) => p.text);

describe("GET /api/feeds/following", () => {
  it("shows the viewer's own Posts and those of Users they Follow, newest first", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const alan = await signedInAs("Alan");
    await follow(ada, "Ada", grace, "Grace");
    await post(grace, "Grace one.");
    await post(alan, "Alan, not Followed.");
    await post(ada, "Ada's own.");
    await post(grace, "Grace two.");

    const response = await ada.get("/api/feeds/following");

    expect(response.status).toBe(200);
    expect(texts(response)).toEqual(["Grace two.", "Ada's own.", "Grace one."]);
    expect(response.body.nextCursor).toBeNull();
  });
});

describe("GET /api/feeds/discover", () => {
  it("shows Posts by Users the viewer doesn't Follow, never the viewer's own, newest first", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    const alan = await signedInAs("Alan");
    const linus = await signedInAs("Linus");
    await follow(ada, "Ada", grace, "Grace");
    // Alan Follows Ada, not the other way round: Alan's Posts still belong in Ada's Discover Feed.
    await follow(alan, "Alan", ada, "Ada");
    await post(alan, "Alan one.");
    await post(grace, "Grace, Followed.");
    await post(ada, "Ada's own.");
    await post(linus, "Linus one.");

    const response = await ada.get("/api/feeds/discover");

    expect(response.status).toBe(200);
    expect(texts(response)).toEqual(["Linus one.", "Alan one."]);
    expect(response.body.nextCursor).toBeNull();
  });

  it("drops a User's Posts once the viewer Follows them", async () => {
    const ada = await signedInAs("Ada");
    const grace = await signedInAs("Grace");
    await post(grace, "Grace one.");
    expect(texts(await ada.get("/api/feeds/discover"))).toEqual(["Grace one."]);

    await follow(ada, "Ada", grace, "Grace");

    expect(texts(await ada.get("/api/feeds/discover"))).toEqual([]);
    expect(texts(await ada.get("/api/feeds/following"))).toEqual(["Grace one."]);
  });
});

describe("Feed pagination", () => {
  it.each(["following", "discover"])(
    "pages the %s Feed 20 at a time without repeating Posts made mid-scroll",
    async (feed) => {
      const ada = await signedInAs("Ada");
      const grace = await signedInAs("Grace");
      if (feed === "following") await follow(ada, "Ada", grace, "Grace");
      for (let i = 1; i <= 25; i++) await post(grace, `Post ${i}`);

      const first = await ada.get(`/api/feeds/${feed}`);
      await post(grace, "Posted while scrolling.");
      const second = await ada.get(`/api/feeds/${feed}`).query({ cursor: first.body.nextCursor });

      expect(texts(first)).toEqual(Array.from({ length: 20 }, (_, i) => `Post ${25 - i}`));
      expect(texts(second)).toEqual(["Post 5", "Post 4", "Post 3", "Post 2", "Post 1"]);
      expect(second.body.nextCursor).toBeNull();
    },
  );

  it("answers 400 for a cursor it didn't issue", async () => {
    const ada = await signedInAs("Ada");

    const response = await ada.get("/api/feeds/discover").query({ cursor: "garbage" });

    expect(response.status).toBe(400);
  });

  it("is only for signed-in Users", async () => {
    const response = await request(createApp()).get("/api/feeds/discover");

    expect(response.status).toBe(401);
  });
});
