CREATE TABLE `habit_preferences` (
	`id` text PRIMARY KEY NOT NULL,
	`settings` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `habit_checkins` ADD `entry` text;--> statement-breakpoint
ALTER TABLE `habit_schedules` ADD `config` text;--> statement-breakpoint
ALTER TABLE `habits` ADD `position` integer DEFAULT 0 NOT NULL;