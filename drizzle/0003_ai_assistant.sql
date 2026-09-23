CREATE TABLE `ai_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`api_key` text DEFAULT '' NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`proxy_url` text DEFAULT '' NOT NULL,
	`proxy_enabled` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL
);
