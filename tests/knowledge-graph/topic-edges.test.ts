import Database from "better-sqlite3";
import { BetterSQLiteSession } from "drizzle-orm/better-sqlite3";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const folder = new URL("../../migrations/knowledge-graph/", import.meta.url);
const config = {
  migrationsFolder: fileURLToPath(folder),
  migrationsTable: "knowledge_graph_migrations",
};
const migrations = readMigrationFiles(config);
const previous = migrations.slice(0, 3);

function fixture() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  const dialect = new SQLiteSyncDialect();
  const session = new BetterSQLiteSession(db, dialect, undefined);
  const migrate = () => dialect.migrate(migrations, session, config);
  return { db, migrate, session, dialect };
}

it("initializes a fresh edge graph in one migration run and skips reruns", () => {
  const { db, migrate } = fixture();
  migrate();
  migrate();
  expect(db.prepare("SELECT * FROM knowledge_graph_migrations").all()).toHaveLength(4);
  expect(db.prepare("SELECT * FROM edges").all()).toEqual([]);
  expect(db.pragma("foreign_key_check")).toEqual([]);
  db.close();
});

it("converts 0.3 topics without merging names or changing revision or source identities", () => {
  const { db, migrate, session, dialect } = fixture();
  dialect.migrate(previous, session, config);
  db.exec(`
    INSERT INTO entities VALUES (3,'Dan','a','b'), (42,'Sarah','c','d');
    INSERT INTO topics (id,entity_id,name,created_at,updated_at) VALUES
      (3,3,'Preferences','e','f'), (10,42,'Preferences','g','h');
    INSERT INTO revisions (id,topic_id,content,previous_revision_id,created_at,conclusion) VALUES
      (7,3,'First',NULL,'i',NULL), (8,3,'Second',7,'j','Current'), (11,3,'Third',8,'k','Later');
    UPDATE topics SET current_revision_id=8 WHERE id=3;
    INSERT INTO sources VALUES
      (4,3,NULL,NULL,'file','"README.md"'),
      (6,NULL,10,NULL,'file','"notes.md"'),
      (9,NULL,NULL,8,'conversation','{"spanId":12}');
  `);
  const rows = (sql: string) => db.prepare(sql).raw().all();
  const sources = rows(
    "SELECT id,entity_id,topic_id,revision_id,kind,locator FROM sources ORDER BY id",
  );
  const revisions = rows(
    "SELECT id,topic_id,content,previous_revision_id,created_at,conclusion FROM revisions ORDER BY id",
  );
  migrate();
  migrate();
  expect(db.pragma("table_info(topics)")).toEqual([]);
  expect(
    rows("SELECT id,name,created_at,updated_at,current_revision_id FROM entities ORDER BY id"),
  ).toEqual([
    [3, "Dan", "a", "b", null],
    [42, "Sarah", "c", "d", null],
    [43, "Preferences", "e", "f", null],
    [44, "Preferences", "g", "h", null],
  ]);
  expect(rows("SELECT * FROM edges ORDER BY id")).toEqual([
    [3, 3, 43, 8, "e", "f"],
    [10, 42, 44, null, "g", "h"],
  ]);
  expect(
    rows("SELECT id,entity_id,edge_id,revision_id,kind,locator FROM sources ORDER BY id"),
  ).toEqual(sources);
  expect(
    rows(
      "SELECT id,edge_id,content,previous_revision_id,created_at,conclusion FROM revisions ORDER BY id",
    ),
  ).toEqual(revisions);
  expect(rows("SELECT DISTINCT entity_id,active FROM revisions")).toEqual([[null, 1]]);
  db.exec(`
    INSERT INTO revisions (entity_id,content,conclusion,active,created_at) VALUES (3,'Change','Archived',0,'l');
    UPDATE entities SET current_revision_id=last_insert_rowid() WHERE id=3;
  `);
  expect(() => db.exec("UPDATE revisions SET edge_id=3 WHERE entity_id=3")).toThrow(
    "revisions_one_owner",
  );
  expect(() => db.exec("UPDATE sources SET edge_id=3 WHERE id=9")).toThrow("sources_one_owner");
  expect(db.pragma("foreign_key_check")).toEqual([]);
  db.close();
});

it("rolls back the conversion if a new index name is already taken", () => {
  const { db, migrate, session, dialect } = fixture();
  dialect.migrate(previous, session, config);
  db.exec(`
    INSERT INTO entities VALUES (1,'Project','a','b');
    INSERT INTO topics (id,entity_id,name,created_at,updated_at) VALUES (2,1,'Usage','c','d');
    INSERT INTO sources VALUES (1,NULL,2,NULL,'file','"README.md"');
    CREATE INDEX sources_edge_kind_idx ON entities(name);
  `);
  expect(migrate).toThrow();
  expect(db.prepare("SELECT name FROM entities").all()).toEqual([{ name: "Project" }]);
  expect(db.prepare("SELECT topic_id FROM sources").get()).toEqual({ topic_id: 2 });
  expect(db.pragma("table_info(edges)")).toEqual([]);
  expect(db.prepare("SELECT * FROM knowledge_graph_migrations").all()).toHaveLength(3);
  db.exec("DROP INDEX sources_edge_kind_idx");
  migrate();
  expect(db.prepare("SELECT edge_id FROM sources").get()).toEqual({ edge_id: 2 });
  db.close();
});
