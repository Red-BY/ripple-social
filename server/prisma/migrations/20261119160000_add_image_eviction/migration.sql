-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "imageRemovedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Image_kind_createdAt_id_idx" ON "Image"("kind", "createdAt", "id");
