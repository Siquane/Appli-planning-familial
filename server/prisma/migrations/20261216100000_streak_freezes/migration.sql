-- Gels de série : un gel offert pour commencer, jusqu'à 2 en réserve.
ALTER TABLE "Learner" ADD COLUMN     "frozenDays" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "streakFreezes" INTEGER NOT NULL DEFAULT 1;
