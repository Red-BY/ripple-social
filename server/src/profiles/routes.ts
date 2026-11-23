import { type RequestHandler, Router } from "express";
import { listFollowers } from "../follows/follows.js";
import type { ImageStore } from "../images/images.js";
import { acceptImageUpload } from "../images/upload.js";
import { listPostsBy } from "../posts/posts.js";
import { replaceAvatar } from "./avatars.js";
import { findProfile, editProfile } from "./profiles.js";
import { listUsers } from "./users-index.js";

export type ProfilesRouterOptions = {
  /** Where avatars are stored, and the storage budget they count toward. */
  images: ImageStore;
};

export function createProfilesRouter({ images }: ProfilesRouterOptions): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const result = await listUsers(req.user!.id, { search: req.query.q, cursor: req.query.cursor });
    if (!result.ok) {
      res.status(400).json({ error: "That page cursor isn't valid." });
      return;
    }
    res.json(result.page);
  });

  router.get("/:username", async (req, res) => {
    const profile = await findProfile(req.params.username, req.user!.id);
    if (!profile) {
      res.status(404).json({ error: "No User has that Username." });
      return;
    }
    res.json({ profile });
  });

  router.patch("/:username", async (req, res) => {
    if (req.params.username.toLowerCase() !== req.user!.username.toLowerCase()) {
      res.status(403).json({ error: "You can only edit your own Profile." });
      return;
    }
    const result = await editProfile(req.user!.id, {
      displayName: req.body?.displayName,
      bio: req.body?.bio,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.message });
      return;
    }
    res.json({ profile: result.profile });
  });

  // Multipart, with the new avatar in the image field. The owner check runs before the upload is read.
  router.put("/:username/avatar", ownAvatarOnly, acceptImageUpload, async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: "Choose an image for your avatar." });
      return;
    }
    const result = await replaceAvatar(images, req.user!.id, req.file.buffer);
    if (!result.ok) {
      res.status(400).json({ error: result.message });
      return;
    }
    res.json({ profile: result.profile });
  });

  router.get("/:username/followers", async (req, res) => {
    const result = await listFollowers(req.params.username, req.query.cursor);
    if (!result.ok) {
      if (result.reason === "no-such-user") res.status(404).json({ error: "No User has that Username." });
      else res.status(400).json({ error: "That page cursor isn't valid." });
      return;
    }
    res.json(result.page);
  });

  router.get("/:username/posts", async (req, res) => {
    const result = await listPostsBy(req.user!.id, req.params.username, req.query.cursor);
    if (!result.ok) {
      if (result.reason === "no-such-user") res.status(404).json({ error: "No User has that Username." });
      else res.status(400).json({ error: "That page cursor isn't valid." });
      return;
    }
    res.json(result.page);
  });

  return router;
}

const ownAvatarOnly: RequestHandler<{ username: string }> = (req, res, next) => {
  if (req.params.username.toLowerCase() === req.user!.username.toLowerCase()) next();
  else res.status(403).json({ error: "You can only change your own avatar." });
};
