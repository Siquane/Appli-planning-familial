-- AlterTable
ALTER TABLE "Learner" ADD COLUMN     "holidayAuto" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "LearnerHoliday" (
    "id" TEXT NOT NULL,
    "learnerId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Vacances',
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LearnerHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LearnerHoliday_learnerId_idx" ON "LearnerHoliday"("learnerId");

-- AddForeignKey
ALTER TABLE "LearnerHoliday" ADD CONSTRAINT "LearnerHoliday_learnerId_fkey" FOREIGN KEY ("learnerId") REFERENCES "Learner"("id") ON DELETE CASCADE ON UPDATE CASCADE;

