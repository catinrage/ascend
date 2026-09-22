CREATE TABLE `app_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`pin_hash` text NOT NULL,
	`weight_unit` text DEFAULT 'kg' NOT NULL,
	`measurement_unit` text DEFAULT 'metric' NOT NULL,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`theme` text DEFAULT 'dark' NOT NULL,
	`auto_lock_minutes` integer DEFAULT 15 NOT NULL,
	`auto_start_rest_timer` integer DEFAULT 1 NOT NULL,
	`timer_sound` integer DEFAULT 1 NOT NULL,
	`timer_vibration` integer DEFAULT 1 NOT NULL,
	`wake_lock_during_workout` integer DEFAULT 1 NOT NULL,
	`default_rest_seconds` integer DEFAULT 90 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_sessions_token_hash_unique` ON `app_sessions` (`token_hash`);--> statement-breakpoint
CREATE TABLE `pin_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`attempted_at` integer NOT NULL,
	`success` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `body_measurements` (
	`id` text PRIMARY KEY NOT NULL,
	`measured_at` integer NOT NULL,
	`type` text NOT NULL,
	`custom_name` text,
	`value_mm` integer NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `body_phases` (
	`id` text PRIMARY KEY NOT NULL,
	`phase` text NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer,
	`start_weight_g` integer,
	`target_weight_g` integer,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `body_weight_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`measured_at` integer NOT NULL,
	`weight_g` integer NOT NULL,
	`condition` text,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `progress_photos` (
	`id` text PRIMARY KEY NOT NULL,
	`captured_at` integer NOT NULL,
	`type` text DEFAULT 'front' NOT NULL,
	`file_path` text NOT NULL,
	`body_weight_g` integer,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `bars` (
	`id` text PRIMARY KEY NOT NULL,
	`equipment_id` text,
	`name` text NOT NULL,
	`weight_g` integer NOT NULL,
	`notes` text,
	`active` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`equipment_id`) REFERENCES `equipment`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `equipment` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'other' NOT NULL,
	`base_weight_g` integer DEFAULT 0 NOT NULL,
	`gym_label` text,
	`notes` text,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `plate_inventory` (
	`id` text PRIMARY KEY NOT NULL,
	`weight_g` integer NOT NULL,
	`available_count` integer DEFAULT 2 NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plate_inventory_weight_g_unique` ON `plate_inventory` (`weight_g`);--> statement-breakpoint
CREATE TABLE `exercise_muscles` (
	`exercise_id` text NOT NULL,
	`muscle_id` text NOT NULL,
	`role` text DEFAULT 'primary' NOT NULL,
	`contribution` real DEFAULT 1 NOT NULL,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`muscle_id`) REFERENCES `muscles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `exercise_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`name` text NOT NULL,
	`equipment_id` text,
	`notes` text,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`alternative_name` text,
	`description` text,
	`instructions` text,
	`personal_cues` text,
	`load_type` text DEFAULT 'machine_stack' NOT NULL,
	`default_rest_seconds` integer DEFAULT 90 NOT NULL,
	`default_equipment_id` text,
	`default_bar_id` text,
	`notes` text,
	`active` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_name_unique` ON `exercises` (`name`);--> statement-breakpoint
CREATE TABLE `muscles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `muscles_name_unique` ON `muscles` (`name`);--> statement-breakpoint
CREATE TABLE `goals` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`exercise_id` text,
	`measurement_type` text,
	`start_value` integer,
	`target_value` integer NOT NULL,
	`unit` text DEFAULT 'kg' NOT NULL,
	`starts_at` integer,
	`target_at` integer,
	`completed_at` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `plan_schedule_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`original_date` integer NOT NULL,
	`new_date` integer,
	`plan_day_id` text,
	`status` text DEFAULT 'moved' NOT NULL,
	`notes` text,
	FOREIGN KEY (`plan_id`) REFERENCES `training_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `plan_schedule_slots` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`plan_day_id` text NOT NULL,
	`weekday` integer NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `training_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plan_day_id`) REFERENCES `training_plan_days`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `planned_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_day_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`exercise_variant_id` text,
	`position` integer NOT NULL,
	`rest_seconds` integer,
	`notes` text,
	`superset_group` text,
	`target_rir` integer,
	`target_rpe_x10` integer,
	`target_tempo` text,
	`is_amrap` integer DEFAULT 0 NOT NULL,
	`is_failure` integer DEFAULT 0 NOT NULL,
	`is_unilateral` integer DEFAULT 0 NOT NULL,
	`is_corrective` integer DEFAULT 0 NOT NULL,
	`is_drop_set` integer DEFAULT 0 NOT NULL,
	`alternatives_json` text,
	FOREIGN KEY (`plan_day_id`) REFERENCES `training_plan_days`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `planned_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`planned_exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`type` text DEFAULT 'working' NOT NULL,
	`min_reps` integer,
	`max_reps` integer,
	`target_weight_g` integer,
	`target_duration_seconds` integer,
	`rir` integer,
	`rpe_x10` integer,
	`notes` text,
	FOREIGN KEY (`planned_exercise_id`) REFERENCES `planned_exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `training_plan_days` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`name` text NOT NULL,
	`title` text,
	`position` integer NOT NULL,
	`description` text,
	`notes` text,
	FOREIGN KEY (`plan_id`) REFERENCES `training_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `training_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`schedule_mode` text DEFAULT 'sequential' NOT NULL,
	`starts_at` integer,
	`ends_at` integer,
	`coach_notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_session_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`planned_exercise_id` text,
	`exercise_id` text NOT NULL,
	`exercise_variant_id` text,
	`position` integer NOT NULL,
	`started_at` integer,
	`ended_at` integer,
	`substituted_for_exercise_id` text,
	`pain_level` text,
	`notes` text,
	`is_skipped` integer DEFAULT 0 NOT NULL,
	`skip_reason` text,
	FOREIGN KEY (`session_id`) REFERENCES `workout_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `workout_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`training_plan_id` text,
	`training_plan_day_id` text,
	`scheduled_date` integer,
	`arrived_at` integer,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`left_at` integer,
	`body_weight_g` integer,
	`energy_before` integer,
	`energy_after` integer,
	`difficulty` integer,
	`sleep_hours` real,
	`soreness` integer,
	`motivation` integer,
	`pain_level` text,
	`notes` text,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`session_exercise_id` text NOT NULL,
	`planned_set_id` text,
	`position` integer NOT NULL,
	`type` text DEFAULT 'working' NOT NULL,
	`status` text DEFAULT 'completed' NOT NULL,
	`reps` integer,
	`reps_left` integer,
	`reps_right` integer,
	`load_type` text DEFAULT 'machine_stack' NOT NULL,
	`display_weight_g` integer,
	`normalized_external_weight_g` integer,
	`bar_id` text,
	`bar_weight_g_snapshot` integer,
	`body_weight_g_snapshot` integer,
	`added_weight_g` integer,
	`assistance_weight_g` integer,
	`equipment_id` text,
	`equipment_name_snapshot` text,
	`plate_configuration_json` text,
	`load_details_json` text,
	`rir` integer,
	`rpe_x10` integer,
	`is_failure` integer DEFAULT 0 NOT NULL,
	`partial_reps` integer,
	`target_rest_seconds` integer,
	`started_at` integer,
	`completed_at` integer,
	`notes` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `foods` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`serving_description` text,
	`kcal_per_100g` integer DEFAULT 0 NOT NULL,
	`protein_per_100g_x10` integer DEFAULT 0 NOT NULL,
	`carbs_per_100g_x10` integer DEFAULT 0 NOT NULL,
	`fat_per_100g_x10` integer DEFAULT 0 NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `nutrition_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`consumed_at` integer NOT NULL,
	`food_id` text,
	`amount_g` integer,
	`calories` integer NOT NULL,
	`protein_x10` integer DEFAULT 0 NOT NULL,
	`carbs_x10` integer DEFAULT 0 NOT NULL,
	`fat_x10` integer DEFAULT 0 NOT NULL,
	`water_ml` integer,
	`meal` text,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `nutrition_targets` (
	`id` text PRIMARY KEY NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer,
	`calories` integer,
	`protein_x10` integer,
	`carbs_x10` integer,
	`fat_x10` integer,
	`water_ml` integer
);
--> statement-breakpoint
CREATE TABLE `saved_meal_items` (
	`id` text PRIMARY KEY NOT NULL,
	`saved_meal_id` text NOT NULL,
	`food_id` text,
	`amount_g` integer NOT NULL,
	`notes` text,
	FOREIGN KEY (`saved_meal_id`) REFERENCES `saved_meals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `saved_meals` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
