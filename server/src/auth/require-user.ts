import type { RequestHandler } from "express";

/** Refuses the request with 401 unless a User is signed in. */
export const requireUser: RequestHandler = (req, res, next) => {
  if (!req.user) {
    res.status(401).json({ error: "Not signed in." });
    return;
  }
  next();
};
