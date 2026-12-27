-- CreateTable
CREATE TABLE "PrideReply" (
    "id" TEXT NOT NULL,
    "shareId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '',
    "text" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "seenAt" TIMESTAMP(3),

    CONSTRAINT "PrideReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PrideReply_shareId_day_accountId_key" ON "PrideReply"("shareId", "day", "accountId");

-- AddForeignKey
ALTER TABLE "PrideReply" ADD CONSTRAINT "PrideReply_shareId_fkey" FOREIGN KEY ("shareId") REFERENCES "PrideShare"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PrideReply" ADD CONSTRAINT "PrideReply_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

