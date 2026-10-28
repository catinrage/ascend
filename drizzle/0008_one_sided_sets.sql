ALTER TABLE `exercises` ADD `unilateral` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `workout_sets` ADD `weight_left_g` integer;--> statement-breakpoint
ALTER TABLE `workout_sets` ADD `weight_right_g` integer;--> statement-breakpoint
ALTER TABLE `workout_sets` ADD `duration_left_seconds` integer;--> statement-breakpoint
ALTER TABLE `workout_sets` ADD `duration_right_seconds` integer;--> statement-breakpoint
UPDATE `exercises` SET `unilateral` = 1 WHERE `name` LIKE '%one-arm%' OR `name` LIKE '%one arm%' OR `name` LIKE '%single-arm%' OR `name` LIKE '%single arm%' OR `name` LIKE '%one-leg%' OR `name` LIKE '%one leg%' OR `name` LIKE '%single-leg%' OR `name` LIKE '%single leg%' OR `name` LIKE '%concentration curl%' OR `name` LIKE '%side plank%' OR `name` LIKE '%split squat%' OR `name` LIKE '%side bend%';
