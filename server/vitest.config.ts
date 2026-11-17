import { defineConfig } from "vitest/config";
import { testDatabaseUrl } from "./test/database-url.js";

export default defineConfig({
  test: {
    environment: "node",
    // Integration tests share one database, so run files one at a time.
    fileParallelism: false,
    globalSetup: ["./test/global-setup.ts"],
    env: { DATABASE_URL: testDatabaseUrl(), SESSION_SECRET: "test-session-secret" },
  },
});
