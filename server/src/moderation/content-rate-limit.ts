import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";

/**
 * Limits how many Posts and Comments each User creates per 10 minutes.
 * Create one per app and put it on every route that creates a Post or a Comment, so they share one allowance.
 * Must run after requireUser.
 */
export function createContentRateLimit(limitPerWindow: number): RequestHandler {
  return rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: limitPerWindow,
    keyGenerator: (req) => req.user!.id,
    // Every attempt counts, rejected ones too. skipFailedRequests would also refund a request whose client
    // hangs up before the response, though its Post still gets created, which would bypass the limit.
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "You're posting too fast. Please wait a few minutes and try again." },
  });
}
