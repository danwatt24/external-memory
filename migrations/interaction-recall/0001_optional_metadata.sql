CREATE TABLE `__new_cursors` (
	`source` text NOT NULL,
	`session_id` text NOT NULL,
	`transcript_path` text,
	`cwd` text,
	`byte_offset` integer NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`source`, `session_id`)
);
--> statement-breakpoint
INSERT INTO `__new_cursors`("source", "session_id", "transcript_path", "cwd", "byte_offset", "updated_at") SELECT "source", "session_id", "transcript_path", "cwd", "byte_offset", "updated_at" FROM `cursors`;--> statement-breakpoint
DROP TABLE `cursors`;--> statement-breakpoint
ALTER TABLE `__new_cursors` RENAME TO `cursors`;--> statement-breakpoint
CREATE TABLE `__new_interactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`ordinal` integer NOT NULL,
	`session_id` text NOT NULL,
	`turn_id` text,
	`model` text,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`content_type` text NOT NULL,
	`content_hash` text NOT NULL,
	`recallable` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_interactions`("id", "source", "ordinal", "session_id", "turn_id", "model", "role", "content", "content_type", "content_hash", "recallable", "created_at") SELECT "id", "source", "ordinal", "session_id", "turn_id", "model", "role", "content", "content_type", "content_hash", "recallable", "created_at" FROM `interactions`;--> statement-breakpoint
DROP TABLE `interactions`;--> statement-breakpoint
ALTER TABLE `__new_interactions` RENAME TO `interactions`;--> statement-breakpoint
CREATE INDEX `index_interactions__lookup` ON `interactions` (`source`,`session_id`,`role`,`content_hash`,`ordinal`);--> statement-breakpoint
CREATE UNIQUE INDEX `unique_interactions__source__session__ordinal` ON `interactions` (`source`,`session_id`,`ordinal`);
--> statement-breakpoint
-- Rebuilding interactions removes the old insert trigger. Preserve existing FTS row IDs.
CREATE VIRTUAL TABLE IF NOT EXISTS interactions_fts USING fts5(content);
--> statement-breakpoint
INSERT INTO interactions_fts (rowid, content)
SELECT id, content FROM interactions
WHERE content_type IN ('user', 'final_answer')
  AND NOT EXISTS (SELECT 1 FROM interactions_fts WHERE rowid = interactions.id);
--> statement-breakpoint
CREATE TRIGGER interactions_fts_insert AFTER INSERT ON interactions
WHEN new.content_type IN ('user', 'final_answer')
BEGIN
  INSERT INTO interactions_fts (rowid, content) VALUES (new.id, new.content);
END;
