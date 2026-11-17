import "dotenv/config";

/**
 * The database the integration tests run against. Refuses to fall back to
 * DATABASE_URL so a test run can never wipe development data.
 */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is not set; copy it from server/.env.example into server/.env",
    );
  }
  if (url === process.env.DATABASE_URL) {
    throw new Error("TEST_DATABASE_URL must point at a different database than DATABASE_URL");
  }
  return url;
}
