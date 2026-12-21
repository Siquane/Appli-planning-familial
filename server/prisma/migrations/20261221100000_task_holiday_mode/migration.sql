-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "holidayMode" TEXT NOT NULL DEFAULT 'auto',
ADD COLUMN     "holidayTime" TEXT;
