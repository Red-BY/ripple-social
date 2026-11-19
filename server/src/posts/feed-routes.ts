import { Router } from "express";
import { FEEDS, listFeed } from "./posts.js";

/** The Following Feed and the Discover Feed, a page at a time. */
export function createFeedsRouter(): Router {
  const router = Router();

  for (const feed of FEEDS) {
    router.get(`/${feed}`, async (req, res) => {
      const result = await listFeed(req.user!.id, feed, req.query.cursor);
      if (!result.ok) {
        res.status(400).json({ error: "That page cursor isn't valid." });
        return;
      }
      res.json(result.page);
    });
  }

  return router;
}
