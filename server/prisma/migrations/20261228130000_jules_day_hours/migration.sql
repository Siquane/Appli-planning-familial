-- One-off, asked by the family: the timetable Jules already scanned becomes one
-- slot per day (start of the first lesson → end of the last), like a new scan.
--
-- Only touches the lessons saved together by a scan (5 weekly « cours » or more
-- within 2 seconds): what was typed by hand, activities, homework, one-off slots
-- and what comes from Passerelle stay as they are. If there isn't exactly one
-- Jules with a scanned timetable, nothing changes.
DO $$
DECLARE
  who TEXT;
BEGIN
  CREATE TEMP TABLE scanned ON COMMIT DROP AS
  SELECT e."id", e."learnerId", e."weekday", e."start", e."end", e."passerelleTaskId", l."userId",
         CASE l."level" WHEN 'primaire' THEN 'École' WHEN 'college' THEN 'Collège' WHEN 'lycee' THEN 'Lycée' ELSE 'Cours' END AS title,
         FIRST_VALUE(e."id") OVER (PARTITION BY e."learnerId", e."weekday" ORDER BY e."start", e."id") AS keep,
         MAX(e."end") OVER (PARTITION BY e."learnerId", e."weekday") AS day_end
  FROM "StudyEvent" e
  JOIN "Learner" l ON l."id" = e."learnerId"
  WHERE LOWER(TRIM(l."name")) = 'jules'
    AND e."source" = 'cervelle' AND e."kind" = 'cours' AND e."weekday" IS NOT NULL
    AND (
      SELECT COUNT(*) FROM "StudyEvent" o
      WHERE o."learnerId" = e."learnerId" AND o."source" = 'cervelle' AND o."weekday" IS NOT NULL
        AND o."createdAt" BETWEEN e."createdAt" - INTERVAL '2 seconds' AND e."createdAt" + INTERVAL '2 seconds'
    ) >= 5;

  IF (SELECT COUNT(DISTINCT "learnerId") FROM scanned) <> 1 THEN
    RETURN;
  END IF;
  SELECT "learnerId" INTO who FROM scanned LIMIT 1;

  -- The copies « Synchroniser » made in the family planning follow.
  DELETE FROM "Task" t USING scanned s
  WHERE t."id" = s."passerelleTaskId" AND t."userId" = s."userId" AND s."id" <> s.keep;
  UPDATE "Task" t
  SET "title" = s.title, "notes" = 'Depuis Cervelle',
      "duration" = LEAST(960, GREATEST(5, EXTRACT(EPOCH FROM (s.day_end::time - s."start"::time))::int / 60))
  FROM scanned s
  WHERE t."id" = s."passerelleTaskId" AND t."userId" = s."userId" AND s."id" = s.keep;

  DELETE FROM "StudyEvent" e USING scanned s WHERE e."id" = s."id" AND s."id" <> s.keep;
  UPDATE "StudyEvent" e SET "title" = s.title, "end" = s.day_end, "room" = ''
  FROM scanned s WHERE e."id" = s."id" AND s."id" = s.keep AND e."learnerId" = who;
END $$;
