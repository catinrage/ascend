ALTER TABLE `app_settings` ADD `exercise_library_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `category` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `equipment_category` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `level` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `mechanic` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `force` text;--> statement-breakpoint
ALTER TABLE `exercises` ADD `library_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_library_id_unique` ON `exercises` (`library_id`);