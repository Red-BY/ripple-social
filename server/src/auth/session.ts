import connectPgSimple from "connect-pg-simple";
import type { RequestHandler } from "express";
import session from "express-session";
import { pgPool } from "../lib/pg-pool.js";

export const SESSION_COOKIE_NAME = "ripple.sid";

const PgSessionStore = connectPgSimple(session);

/** Cookie sessions stored in Postgres (the `session` table, created by a Prisma migration). */
export function createSessionMiddleware({ secret, secure }: { secret: string; secure: boolean }): RequestHandler {
  return session({
    name: SESSION_COOKIE_NAME,
    store: new PgSessionStore({ pool: pgPool, tableName: "session" }),
    secret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    },
  });
}
