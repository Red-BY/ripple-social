import express, { type Express } from "express";
import { prisma } from "./lib/prisma.js";

export function createApp(): Express {
  const app = express();

  app.get("/api/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ ok: true });
    } catch (error) {
      console.error("Health check failed: database unreachable", error);
      res.status(503).json({ ok: false });
    }
  });

  return app;
}
