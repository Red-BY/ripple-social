import { Router } from "express";
import {
  acceptFollowRequest,
  cancelFollowRequest,
  countIncomingRequests,
  declineFollowRequest,
  listIncomingRequests,
  listOutgoingRequests,
  removeFollower,
  sendFollowRequest,
  unfollow,
  type FollowRequestResult,
} from "./follows.js";

type Refusal = Extract<FollowRequestResult, { ok: false }>["reason"];

const refusals: Record<Refusal, { status: number; error: string }> = {
  "no-such-user": { status: 404, error: "No User has that Username." },
  self: { status: 400, error: "You can't follow yourself." },
  "already-following": { status: 409, error: "You already follow this User." },
  "already-requested": { status: 409, error: "You've already asked to follow this User." },
};

/** Sending, listing, cancelling, accepting, and declining Follow Requests. */
export function createFollowRequestsRouter(): Router {
  const router = Router();

  router.post("/", async (req, res) => {
    const result = await sendFollowRequest(req.user!.id, req.body?.username);
    if (!result.ok) {
      const { status, error } = refusals[result.reason];
      res.status(status).json({ error });
      return;
    }
    res.status(201).end();
  });

  router.get("/incoming", async (req, res) => {
    res.json({ requests: await listIncomingRequests(req.user!.id) });
  });

  router.get("/incoming/count", async (req, res) => {
    res.json({ count: await countIncomingRequests(req.user!.id) });
  });

  router.get("/outgoing", async (req, res) => {
    res.json({ requests: await listOutgoingRequests(req.user!.id) });
  });

  router.delete("/outgoing/:username", async (req, res) => {
    if (!(await cancelFollowRequest(req.user!.id, req.params.username))) {
      res.status(404).json({ error: "You haven't asked to follow this User." });
      return;
    }
    res.status(204).end();
  });

  router.post("/incoming/:username/accept", async (req, res) => {
    if (!(await acceptFollowRequest(req.user!.id, req.params.username))) {
      res.status(404).json({ error: "That User hasn't asked to follow you." });
      return;
    }
    res.status(204).end();
  });

  router.delete("/incoming/:username", async (req, res) => {
    if (!(await declineFollowRequest(req.user!.id, req.params.username))) {
      res.status(404).json({ error: "That User hasn't asked to follow you." });
      return;
    }
    res.status(204).end();
  });

  return router;
}

/** The Users the current User follows. */
export function createFollowingRouter(): Router {
  const router = Router();

  router.delete("/:username", async (req, res) => {
    if (!(await unfollow(req.user!.id, req.params.username))) {
      res.status(404).json({ error: "You don't follow this User." });
      return;
    }
    res.status(204).end();
  });

  return router;
}

/** The Users who follow the current User. */
export function createFollowersRouter(): Router {
  const router = Router();

  router.delete("/:username", async (req, res) => {
    if (!(await removeFollower(req.user!.id, req.params.username))) {
      res.status(404).json({ error: "That User doesn't follow you." });
      return;
    }
    res.status(204).end();
  });

  return router;
}
