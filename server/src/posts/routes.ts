import { type RequestHandler, Router } from "express";
import { createPost, deletePost, findPost } from "./posts.js";

export type PostsRouterOptions = {
  /** Shared with the Comment routes; see createContentRateLimit. */
  contentRateLimit: RequestHandler;
};

export function createPostsRouter({ contentRateLimit }: PostsRouterOptions): Router {
  const router = Router();

  router.post("/", contentRateLimit, async (req, res) => {
    const result = await createPost(req.user!.id, { text: req.body?.text });
    if (!result.ok) {
      res.status(400).json({ error: result.message });
      return;
    }
    res.status(201).json({ post: result.post });
  });

  router.get("/:postId", async (req, res) => {
    const post = await findPost(req.user!.id, req.params.postId);
    if (!post) {
      res.status(404).json({ error: "That Post doesn't exist." });
      return;
    }
    res.json({ post });
  });

  // No PATCH or PUT: Posts are never edited.
  router.delete("/:postId", async (req, res) => {
    const result = await deletePost(req.user!.id, req.params.postId);
    if (!result.ok) {
      if (result.reason === "not-found") res.status(404).json({ error: "That Post doesn't exist." });
      else res.status(403).json({ error: "You can only delete your own Posts." });
      return;
    }
    res.status(204).end();
  });

  return router;
}
