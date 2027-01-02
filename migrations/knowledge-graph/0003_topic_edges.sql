-- One destination per topic. Identical names do not establish shared identity.
CREATE TEMP TABLE topic_destinations AS
SELECT id AS topic_id,
       coalesce((SELECT seq FROM sqlite_sequence WHERE name = 'entities'), 0)
         + row_number() OVER (ORDER BY id) AS entity_id
FROM topics;
--> statement-breakpoint
INSERT INTO entities (id, name, created_at, updated_at)
SELECT d.entity_id, t.name, t.created_at, t.updated_at
FROM topics t JOIN topic_destinations d ON d.topic_id = t.id;
--> statement-breakpoint
-- Rebuild the cycle with foreign keys enabled. SQLite redirects the old
-- topic pointers and source references to the renamed revisions table.
ALTER TABLE revisions RENAME TO old_revisions;
--> statement-breakpoint
CREATE TABLE edges (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  from_entity_id integer NOT NULL REFERENCES entities(id),
  to_entity_id integer NOT NULL REFERENCES entities(id),
  current_revision_id integer REFERENCES revisions(id),
  created_at text NOT NULL,
  updated_at text NOT NULL
);
--> statement-breakpoint
CREATE TABLE revisions (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  entity_id integer REFERENCES entities(id),
  edge_id integer REFERENCES edges(id),
  content text NOT NULL,
  conclusion text,
  label text,
  active integer NOT NULL DEFAULT 1 CONSTRAINT revisions_active CHECK (active IN (0, 1)),
  previous_revision_id integer REFERENCES revisions(id),
  created_at text NOT NULL,
  CONSTRAINT revisions_one_owner CHECK ((entity_id IS NOT NULL) + (edge_id IS NOT NULL) = 1)
);
--> statement-breakpoint
ALTER TABLE entities ADD current_revision_id integer REFERENCES revisions(id);
--> statement-breakpoint
INSERT INTO edges (id, from_entity_id, to_entity_id, created_at, updated_at)
SELECT t.id, t.entity_id, d.entity_id, t.created_at, t.updated_at
FROM topics t JOIN topic_destinations d ON d.topic_id = t.id;
--> statement-breakpoint
DROP TABLE topic_destinations;
--> statement-breakpoint
INSERT INTO revisions (id, edge_id, content, conclusion, previous_revision_id, created_at)
SELECT id, topic_id, content, conclusion, previous_revision_id, created_at FROM old_revisions;
--> statement-breakpoint
-- Keep the actual pointer even when a later revision exists.
UPDATE edges SET current_revision_id = topics.current_revision_id
FROM topics WHERE edges.id = topics.id;
--> statement-breakpoint
CREATE TABLE new_sources (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  entity_id integer REFERENCES entities(id),
  edge_id integer REFERENCES edges(id),
  revision_id integer REFERENCES revisions(id),
  kind text NOT NULL,
  locator text NOT NULL,
  CONSTRAINT sources_one_owner CHECK (
    (entity_id IS NOT NULL) + (edge_id IS NOT NULL) + (revision_id IS NOT NULL) = 1
  )
);
--> statement-breakpoint
INSERT INTO new_sources (id, entity_id, edge_id, revision_id, kind, locator)
SELECT id, entity_id, topic_id, revision_id, kind, locator FROM sources;
--> statement-breakpoint
DROP TABLE sources;
--> statement-breakpoint
ALTER TABLE new_sources RENAME TO sources;
--> statement-breakpoint
CREATE INDEX sources_entity_kind_idx ON sources (entity_id, kind);
--> statement-breakpoint
CREATE INDEX sources_edge_kind_idx ON sources (edge_id, kind);
--> statement-breakpoint
CREATE INDEX sources_revision_kind_idx ON sources (revision_id, kind);
--> statement-breakpoint
-- Release the old circular references only after copying both sides.
UPDATE topics SET current_revision_id = NULL;
--> statement-breakpoint
DROP TABLE old_revisions;
--> statement-breakpoint
DROP TABLE topics;
