-- Start daily tracking at upgrade. Keep earlier off days out of historical streaks.
INSERT INTO habit_schedules (habit_id, starts_on, weekdays, archived, config)
SELECT s.habit_id, date('now', 'localtime'), '1234560', s.archived, s.config
FROM habit_schedules AS s
WHERE s.starts_on < date('now', 'localtime')
  AND s.archived = 0 AND length(s.weekdays) < 7
  AND json_extract(s.config, '$.kind') = 'avoid'
  AND NOT EXISTS (
    SELECT 1 FROM habit_schedules AS newer
    WHERE newer.habit_id = s.habit_id AND newer.starts_on > s.starts_on
      AND newer.starts_on <= date('now', 'localtime')
  );
--> statement-breakpoint
UPDATE habit_schedules SET weekdays = '1234560'
WHERE starts_on >= date('now', 'localtime') AND length(weekdays) < 7
  AND json_extract(config, '$.kind') = 'avoid';
