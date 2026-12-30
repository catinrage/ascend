CREATE TABLE `habit_checkins` (
	`habit_id` text NOT NULL,
	`day` text NOT NULL,
	PRIMARY KEY(`habit_id`, `day`),
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `habit_schedules` (
	`habit_id` text NOT NULL,
	`starts_on` text NOT NULL,
	`weekdays` text NOT NULL,
	`archived` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`habit_id`, `starts_on`),
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `habits` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
