-- Adopt the original transcript schema when the tables already exist.
CREATE TABLE IF NOT EXISTS `cursors` (
	`source` text NOT NULL,
	`session_id` text NOT NULL,
	`transcript_path` text NOT NULL,
	`cwd` text,
	`byte_offset` integer NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`source`, `session_id`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `unique__cursors__source__transcript_path` ON `cursors` (`source`,`transcript_path`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `interactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`ordinal` integer NOT NULL,
	`session_id` text NOT NULL,
	`turn_id` text NOT NULL,
	`model` text NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`content_type` text NOT NULL,
	`content_hash` text NOT NULL,
	`recallable` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `index_interactions__lookup` ON `interactions` (`source`,`session_id`,`role`,`content_hash`,`ordinal`);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `unique_interactions__source__session__ordinal` ON `interactions` (`source`,`session_id`,`ordinal`);