import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { prisma } from "./lib/prisma.js";

describe("serving the built client", () => {
  let clientDistDir: string;

  beforeAll(() => {
    clientDistDir = fs.mkdtempSync(path.join(os.tmpdir(), "ripple-client-dist-"));
    fs.writeFileSync(path.join(clientDistDir, "index.html"), "<!doctype html><title>Ripple</title>");
  });

  afterAll(async () => {
    fs.rmSync(clientDistDir, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it("answers a client-side route with index.html", async () => {
    const response = await request(createApp({ clientDistDir })).get("/users/alice");

    expect(response.status).toBe(200);
    expect(response.type).toBe("text/html");
    expect(response.text).toContain("<title>Ripple</title>");
  });

  it("serves the client's built assets", async () => {
    fs.mkdirSync(path.join(clientDistDir, "assets"), { recursive: true });
    fs.writeFileSync(path.join(clientDistDir, "assets", "app.js"), "console.log('ripple');");

    const response = await request(createApp({ clientDistDir })).get("/assets/app.js");

    expect(response.status).toBe(200);
    expect(response.type).toBe("text/javascript");
    expect(response.text).toBe("console.log('ripple');");
  });

  it("answers unknown API routes from the API (signed-out JSON 401), not with index.html", async () => {
    const response = await request(createApp({ clientDistDir })).get("/api/no-such-route");

    expect(response.status).toBe(401);
    expect(response.type).toBe("application/json");
  });
});
