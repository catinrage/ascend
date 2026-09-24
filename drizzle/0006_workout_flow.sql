ALTER TABLE `workout_session_exercises` ADD `continued_from_id` text;--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `warmup_started_at` integer;--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `warmup_ended_at` integer;--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `satisfaction` integer;--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `reflection` text;