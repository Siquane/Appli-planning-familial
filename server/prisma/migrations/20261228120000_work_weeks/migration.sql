-- CreateTable
CREATE TABLE "WorkWeek" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "week" TEXT NOT NULL,
    "changes" JSONB NOT NULL,
    "taskIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkWeek_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkWeek_accountId_week_key" ON "WorkWeek"("accountId", "week");

-- AddForeignKey
ALTER TABLE "WorkWeek" ADD CONSTRAINT "WorkWeek_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

