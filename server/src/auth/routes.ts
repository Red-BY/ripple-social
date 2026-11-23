import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { PassportInstance } from "./passport.js";
import { requireUser } from "./require-user.js";
import { SESSION_COOKIE_NAME } from "./session.js";
import { createGuest } from "./guests.js";
import { GUEST_SESSION_MS, registerUser } from "./users.js";

export type AuthRouterOptions = {
  /** Sign-in + register attempts allowed per IP per 15 minutes. */
  rateLimitPerWindow: number;
  /** Guests each IP may create per hour. */
  guestRateLimitPerWindow: number;
};

export function createAuthRouter(passport: PassportInstance, { rateLimitPerWindow, guestRateLimitPerWindow }: AuthRouterOptions): Router {
  const router = Router();

  const limitPerIp = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: rateLimitPerWindow,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many attempts. Please wait a few minutes and try again." },
  });

  // Guest creation is unauthenticated and writes to the database (ADR-0002), so it gets its own, stricter limit.
  const limitGuestsPerIp = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: guestRateLimitPerWindow,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many guest sign-ins from your network. Please try again later." },
  });

  router.post("/register", limitPerIp, async (req, res, next) => {
    const result = await registerUser(req.body?.username, req.body?.password);
    if (!result.ok) {
      res.status(result.reason === "taken" ? 409 : 400).json({ error: result.message });
      return;
    }
    req.login(result.user, (error) => {
      if (error) return next(error);
      res.status(201).json({ user: result.user });
    });
  });

  router.post("/guest", limitGuestsPerIp, async (req, res, next) => {
    const user = await createGuest();
    req.login(user, (error) => {
      if (error) return next(error);
      // findSessionUser enforces the limit; this just lets the browser drop the cookie when it's over.
      req.session.cookie.maxAge = GUEST_SESSION_MS;
      res.status(201).json({ user });
    });
  });

  router.post("/login", limitPerIp, (req, res, next) => {
    passport.authenticate("local", (error: unknown, user: Express.User | false) => {
      if (error) return next(error);
      if (!user) {
        // Same message for unknown Username and wrong password, so sign-in can't probe for Usernames.
        res.status(401).json({ error: "Incorrect Username or password." });
        return;
      }
      req.login(user, (loginError) => {
        if (loginError) return next(loginError);
        res.json({ user });
      });
    })(req, res, next);
  });

  router.post("/logout", (req, res, next) => {
    req.logout((logoutError) => {
      if (logoutError) return next(logoutError);
      // logout() swaps in a fresh empty session; drop it too so no session row or cookie lingers.
      req.session.destroy((destroyError) => {
        if (destroyError) return next(destroyError);
        res.clearCookie(SESSION_COOKIE_NAME).status(204).end();
      });
    });
  });

  router.get("/me", requireUser, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
