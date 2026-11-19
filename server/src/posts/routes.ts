import { type RequestHandler, Router } from "express";
import type { ImageStorage } from "../images/image-storage.js";
import { acceptImageUpload } from "../images/upload.js";
import { createPost, deletePost, findPost } from "./posts.js";

export type PostsRouterOptions = {
  /** Shared with the Comment routes; see createContentRateLimit. */
  contentRateLimit: RequestHandler;
  /** Where Post images are stored. */
  imageStorage: ImageStorage;
};

export function createPostsRouter({ contentRateLimit, imageStorage }: PostsRouterOptions): Router {
  const router = Router();

  // JSON for a text-only Post; multipart (text and image fields) when it has an image.
  router.post("/", contentRateLimit, acceptImageUpload, async (req, res) => {
    const result = await createPost(imageStorage, req.user!.id, { text: req.body?.text, image: req.file?.buffer });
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
    const result = await deletePost(imageStorage, req.user!.id, req.params.postId);
    if (!result.ok) {
      if (result.reason === "not-found") res.status(404).json({ error: "That Post doesn't exist." });
      else res.status(403).json({ error: "You can only delete your own Posts." });
      return;
    }
    res.status(204).end();
  });

  return router;
}
