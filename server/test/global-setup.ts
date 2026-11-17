import { execFileSync } from "node:child_process";
import { testDatabaseUrl } from "./database-url.js";

/** Bring the test database up to the latest committed migration before any test runs. */
export default function setup() {
  execFileSync("prisma", ["migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: "inherit",
  });
}
