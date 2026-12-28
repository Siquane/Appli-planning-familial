-- DropIndex
DROP INDEX "PrideReply_shareId_day_accountId_key";

-- AlterTable
ALTER TABLE "PrideReply" ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'proud';

-- CreateIndex
CREATE UNIQUE INDEX "PrideReply_shareId_day_kind_accountId_key" ON "PrideReply"("shareId", "day", "kind", "accountId");
