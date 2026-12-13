-- Plusieurs rappels par tâche (codes « m10 », « eve », « morning »).
ALTER TABLE "Task" ADD COLUMN     "reminders" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Reprise des anciens réglages : tâche avec rappel = 10 min avant ;
-- rendez-vous = 1 h avant ou la veille.
UPDATE "Task" SET "reminders" = ARRAY['m10']::TEXT[] WHERE "appointmentDate" IS NULL AND "reminder" = true;
UPDATE "Task" SET "reminders" = ARRAY['m60']::TEXT[] WHERE "appointmentDate" IS NOT NULL AND "remind" = 'hour';
UPDATE "Task" SET "reminders" = ARRAY['eve']::TEXT[] WHERE "appointmentDate" IS NOT NULL AND "remind" = 'eve';
