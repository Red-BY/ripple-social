import { type RequestHandler, Router } from "express";
import { createComment, deleteComment, listComments } from "./comments.js";

export type PostCommentsRouterOptions = {
  /** Shared with the Post routes; see createContentRateLimit. */
  contentRateLimit: RequestHandler;
};

/** A Post's Comments; mount under /api/posts/:postId/comments. */
export function createPostCommentsRouter({ contentRateLimit }: PostCommentsRouterOptions): Router {
  const router = Router({ mergeParams: true });
  // mergeParams exposes :postId from the mount path, though Express's types can't see it.
  const postIdOf = (req: { params: object }) => (req.params as { postId: string }).postId;

  router.post("/", contentRateLimit, async (req, res) => {
    const result = await createComment(req.user!.id, postIdOf(req), { text: req.body?.text });
    if (!result.ok) {
      if (result.reason === "no-such-post") res.status(404).json({ error: "That Post doesn't exist." });
      else res.status(400).json({ error: result.message });
      return;
    }
    res.status(201).json({ comment: result.comment });
  });

  router.get("/", async (req, res) => {
    const comments = await listComments(req.user!.id, postIdOf(req));
    if (!comments) {
      res.status(404).json({ error: "That Post doesn't exist." });
      return;
    }
    res.json({ comments });
  });

  return router;
}

/** A single Comment, by id; mount under /api/comments. */
export function createCommentsRouter(): Router {
  const router = Router();

  // No PATCH or PUT: Comments are never edited.
  router.delete("/:commentId", async (req, res) => {
    const result = await deleteComment(req.user!.id, req.params.commentId);
    if (!result.ok) {
      if (result.reason === "not-found") res.status(404).json({ error: "That Comment doesn't exist." });
      else res.status(403).json({ error: "You can only delete your own Comments." });
      return;
    }
    res.status(204).end();
  });

  return router;
}
