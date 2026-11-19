import { Router } from "express";
import { type LikeResult, likeComment, likePost, unlikeComment, unlikePost } from "./likes.js";

type LikeRouterConfig = {
  /** The route parameter holding the target's id. */
  param: string;
  like: (userId: string, targetId: string) => Promise<LikeResult>;
  unlike: (userId: string, targetId: string) => Promise<LikeResult>;
  notFound: string;
};

/**
 * The signed-in User's Like of one Post or Comment: PUT Likes it (idempotent), DELETE removes the Like.
 * Both answer the target's new LikeState. Mount under /api/posts/:postId/like or /api/comments/:commentId/like.
 */
function createLikeRouter({ param, like, unlike, notFound }: LikeRouterConfig): Router {
  const router = Router({ mergeParams: true });
  // mergeParams exposes the id from the mount path, though Express's types can't see it.
  const targetIdOf = (req: { params: object }) => (req.params as Record<string, string>)[param]!;

  for (const [method, action] of [
    ["put", like],
    ["delete", unlike],
  ] as const) {
    router[method]("/", async (req, res) => {
      const state = await action(req.user!.id, targetIdOf(req));
      if (!state) {
        res.status(404).json({ error: notFound });
        return;
      }
      res.json(state);
    });
  }

  return router;
}

/** The signed-in User's Like of a Post; mount under /api/posts/:postId/like. */
export function createPostLikeRouter(): Router {
  return createLikeRouter({ param: "postId", like: likePost, unlike: unlikePost, notFound: "That Post doesn't exist." });
}

/** The signed-in User's Like of a Comment; mount under /api/comments/:commentId/like. */
export function createCommentLikeRouter(): Router {
  return createLikeRouter({
    param: "commentId",
    like: likeComment,
    unlike: unlikeComment,
    notFound: "That Comment doesn't exist.",
  });
}
