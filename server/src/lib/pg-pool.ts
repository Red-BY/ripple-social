import "dotenv/config";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

/** A plain pg pool for libraries that need one (the session store); app queries go through Prisma. */
export const pgPool = new pg.Pool({ connectionString });
