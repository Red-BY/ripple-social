-- DropIndex
DROP INDEX "Follow_followeeId_idx";

-- CreateIndex
CREATE INDEX "Follow_followeeId_createdAt_followerId_idx" ON "Follow"("followeeId", "createdAt" DESC, "followerId" DESC);
