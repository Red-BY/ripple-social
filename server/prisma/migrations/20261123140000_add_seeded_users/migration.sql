-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isSeeded" BOOLEAN NOT NULL DEFAULT false;

-- Backfill Users seeded before this column existed. The seed hashes its one password once and gives that
-- hash to every seeded User; bcrypt salts each hash, so no two Users who registered themselves share one.
UPDATE "User" SET "isSeeded" = true
WHERE "passwordHash" IN (
  SELECT "passwordHash" FROM "User" WHERE "passwordHash" IS NOT NULL GROUP BY "passwordHash" HAVING count(*) > 1
);
