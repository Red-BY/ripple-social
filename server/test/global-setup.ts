import { execFileSync } from "node:child_process";
import { testDatabaseUrl } from "./database-url.js";

/** Bring the test database up to the latest committed migration before any test runs. */
export default function setup() {
  const url = testDatabaseUrl();
  execFileSync("prisma", ["migrate", "deploy"], {
    // prisma.config.ts prefers DATABASE_URL_UNPOOLED, so pin both to the test database.
    env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: url },
    stdio: "inherit",
  });
}
