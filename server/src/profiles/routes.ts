import { Router } from "express";
import { findProfile, editProfile } from "./profiles.js";

export function createProfilesRouter(): Router {
  const router = Router();

  router.get("/:username", async (req, res) => {
    const profile = await findProfile(req.params.username);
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

  return router;
}
