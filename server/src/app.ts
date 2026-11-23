import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import { createCommentsRouter, createPostCommentsRouter } from "./comments/routes.js";
import { createCommentLikeRouter, createPostLikeRouter } from "./likes/routes.js";
import { createFollowersRouter, createFollowingRouter, createFollowRequestsRouter } from "./follows/routes.js";
import { createPassport } from "./auth/passport.js";
import { requireUser } from "./auth/require-user.js";
import { createAuthRouter } from "./auth/routes.js";
import { createSessionMiddleware } from "./auth/session.js";
import { createCloudinaryStorage } from "./images/cloudinary-storage.js";
import type { ImageStorage } from "./images/image-storage.js";
import { readStorageBudget } from "./images/storage-budget.js";
import { prisma } from "./lib/prisma.js";
import { createContentRateLimit } from "./moderation/content-rate-limit.js";
import { createFeedsRouter } from "./posts/feed-routes.js";
import { createPostsRouter } from "./posts/routes.js";
import { createProfilesRouter } from "./profiles/routes.js";

export type AppOptions = {
  /** See AuthRouterOptions.rateLimitPerWindow. */
  authRateLimitPerWindow?: number;
  /** See AuthRouterOptions.guestRateLimitPerWindow. */
  guestRateLimitPerWindow?: number;
  /** Posts + Comments each User may create per 10 minutes. */
  contentRateLimitPerWindow?: number;
  /** The built client (client/dist). When set, Express serves it and answers non-API routes with its index.html. */
  clientDistDir?: string;
  /** Where uploaded images are stored; Cloudinary unless given (tests pass a fake). */
  imageStorage?: ImageStorage;
  /** Bytes all stored images may take in total; IMAGE_STORAGE_BUDGET_MB (default 5 GB) unless given. */
  imageStorageBudgetBytes?: number;
};

export function createApp({
  authRateLimitPerWindow = 20,
  guestRateLimitPerWindow = 10,
  contentRateLimitPerWindow = 30,
  clientDistDir,
  imageStorage = createCloudinaryStorage(),
  imageStorageBudgetBytes = readStorageBudget(process.env.IMAGE_STORAGE_BUDGET_MB),
}: AppOptions = {}): Express {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET is not set; copy it from server/.env.example into server/.env");
  }
  const isProduction = process.env.NODE_ENV === "production";

  const app = express();
  // Behind Render's proxy: needed for secure cookies and per-IP rate limiting.
  if (isProduction) app.set("trust proxy", 1);

  // Public on purpose, despite the sign-in gate: the host's health check calls it signed out.
  app.get("/api/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ ok: true });
    } catch (error) {
      console.error("Health check failed: database unreachable", error);
      res.status(503).json({ ok: false });
    }
  });

  app.use(express.json());
  app.use(createSessionMiddleware({ secret: sessionSecret, secure: isProduction }));

  const passport = createPassport();
  app.use(passport.session());

  app.use("/api/auth", createAuthRouter(passport, {
    rateLimitPerWindow: authRateLimitPerWindow,
    guestRateLimitPerWindow,
  }));
  // Every API route registered below this line requires a signed-in User.
  app.use("/api", requireUser);
  const images = { storage: imageStorage, budgetBytes: imageStorageBudgetBytes };
  app.use("/api/users", createProfilesRouter({ images }));
  app.use("/api/follow-requests", createFollowRequestsRouter());
  app.use("/api/following", createFollowingRouter());
  app.use("/api/followers", createFollowersRouter());
  const contentRateLimit = createContentRateLimit(contentRateLimitPerWindow);
  app.use("/api/posts/:postId/comments", createPostCommentsRouter({ contentRateLimit }));
  app.use("/api/posts/:postId/like", createPostLikeRouter());
  app.use("/api/posts", createPostsRouter({ contentRateLimit, images }));
  app.use("/api/comments/:commentId/like", createCommentLikeRouter());
  app.use("/api/comments", createCommentsRouter());
  app.use("/api/feeds", createFeedsRouter());

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found." });
  });
  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    // Client-side routing: any other GET is a page the React app renders.
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(clientDistDir, "index.html"));
    });
  }
  app.use(handleUnexpectedError);

  return app;
}

const handleUnexpectedError: ErrorRequestHandler = (error, _req, res, _next) => {
  // Body-parser errors (malformed JSON) carry a 4xx status; anything else is our fault.
  const status = typeof error?.status === "number" && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  res.status(status).json({ error: status === 500 ? "Something went wrong." : "Bad request." });
};
