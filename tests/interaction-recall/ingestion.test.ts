import Database from "better-sqlite3";
import { hash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { InteractionRecall, type InsertInteraction } from "../../src/index.js";

const source = { kind: "example", sessionId: "one" };
const message: InsertInteraction = {
  ordinal: 1,
  contentType: "user",
  content: "Hello",
  createdAt: "2026-01-02T03:04:05Z",
};

function database() {
  const directory = mkdtempSync(join(tmpdir(), "xm-ir-"));
  const path = join(directory, "interactions.db");
  const sql = new Database(path);
  onTestFinished(() => {
    sql.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return { ir: new InteractionRecall(path), sql, path };
}

it("advances by consumed input, including skipped records, and rejects stale cursors", () => {
  const { ir, path, sql } = database();
  expect(ir.migrate()).toBe(true);
  const other = new InteractionRecall(path);
  expect(other.migrate()).toBe(false);
  const cursor = ir.getCursor(source);
  expect(cursor).toEqual({ source, position: 0, updatedAt: null });
  const next = ir.ingest({ cursor, interactions: [], bytesRead: 120 });
  expect(next).toEqual({ source, position: 120, updatedAt: expect.any(String) });
  expect(other.getCursor(source)).toEqual(next);
  expect(() => other.ingest({ cursor, interactions: [message], bytesRead: 2 })).toThrow(/stale/i);
  expect(sql.prepare("SELECT * FROM interactions").all()).toEqual([]);

  const end = ir.ingest({ cursor: next, interactions: [message], bytesRead: 32 });
  expect(end.position).toBe(152);
  expect(other.getCursor({ sessionId: source.sessionId, kind: source.kind })).toEqual(end);
  expect(sql.prepare("SELECT * FROM interactions").get()).toMatchObject({
    role: "user",
    recallable: 0,
    content_hash: hash("sha256", message.content),
    model: null,
    turn_id: null,
  });
});

it("keeps the original anchor on replay and rejects conflicting messages", () => {
  const { ir, sql } = database();
  ir.migrate();
  const first = ir.ingest({ cursor: ir.getCursor(source), interactions: [message], bytesRead: 8 });
  const cursor = ir.ingest({ cursor: first, interactions: [message], bytesRead: 3 });
  expect(sql.prepare("SELECT id FROM interactions").all()).toEqual([{ id: 1 }]);
  expect(() =>
    ir.ingest({ cursor, interactions: [{ ...message, content: "Changed" }], bytesRead: 10 }),
  ).toThrow(/conflicting/i);
  expect(ir.getCursor(source)).toEqual(cursor);
});

it("rolls back failed batches and grouped ingestion, cursor and eligibility changes", () => {
  const { ir, sql } = database();
  ir.migrate();
  const cursor = ir.ingest({ cursor: ir.getCursor(source), interactions: [message], bytesRead: 5 });
  const second = { ...message, ordinal: 2 };
  expect(() =>
    ir.ingest({ cursor, interactions: [second, { ...message, ordinal: -1 }], bytesRead: 7 }),
  ).toThrow(/ordinal/);
  expect(() => ir.ingest({ cursor, interactions: [], bytesRead: -1 })).toThrow(/bytesRead/);
  expect(() =>
    ir.transaction(() => {
      ir.ingest({ cursor, interactions: [second], bytesRead: 7 });
      ir.setRecallable({ source, beforeOrdinal: 3 });
      throw new Error("abort");
    }),
  ).toThrow("abort");
  expect(ir.getCursor(source)).toEqual(cursor);
  expect(sql.prepare("SELECT ordinal, recallable FROM interactions").all()).toEqual([
    { ordinal: 1, recallable: 0 },
  ]);
  expect(sql.prepare("SELECT count(*) FROM interactions_fts").pluck().get()).toBe(1);
});

it("recomputes eligibility by session and consumes one newest match per exclusion", () => {
  const { ir, sql } = database();
  ir.migrate();
  for (const identity of [source, { ...source, kind: "other" }, { ...source, sessionId: "two" }]) {
    ir.ingest({ cursor: ir.getCursor(identity), interactions: [message], bytesRead: 10 });
  }
  ir.transaction(() => {
    ir.ingest({
      cursor: ir.getCursor(source),
      interactions: [
        { ...message, ordinal: 8 },
        { ...message, ordinal: 3 },
        { ...message, ordinal: 5, contentType: "final_answer" },
        { ...message, ordinal: 9 },
      ],
      bytesRead: 50,
    });
    const exclude = { role: "user", content: message.content } as const;
    ir.setRecallable({ source, beforeOrdinal: 9, exclude: [exclude, exclude] });
  });
  const eligible = () =>
    sql.prepare("SELECT ordinal FROM interactions WHERE recallable ORDER BY ordinal").pluck().all();
  expect(eligible()).toEqual([1, 5]);
  ir.setRecallable({ source, beforeOrdinal: 9 });
  expect(eligible()).toEqual([1, 3, 5, 8]);
  ir.setRecallable({ source, beforeOrdinal: 3 });
  expect(eligible()).toEqual([1]);
});

it("adopts existing transcript rows, cursor metadata, and search anchors on a disposable database", () => {
  const { ir, sql } = database();
  sql.exec(
    readFileSync(
      new URL("../../migrations/interaction-recall/0000_initial.sql", import.meta.url),
      "utf8",
    ),
  );
  sql.exec(`
    CREATE VIRTUAL TABLE interactions_fts USING fts5(content);
    CREATE TRIGGER interactions_fts_insert AFTER INSERT ON interactions
    WHEN new.content_type IN ('user', 'final_answer') BEGIN
      INSERT INTO interactions_fts (rowid, content) VALUES (new.id, new.content);
    END;
    INSERT INTO interactions VALUES
      (42, 'codex', 1, 'one', 't1', 'model', 'user', 'Hello', 'user', 'original', 1, 'created');
    INSERT INTO cursors VALUES ('codex', 'one', 'session.jsonl', 'old', 200, 'updated');
  `);
  const previous = sql.prepare("SELECT * FROM interactions").get();
  expect(ir.migrate()).toBe(true);
  expect(ir.migrate()).toBe(false);
  expect(sql.prepare("SELECT * FROM interactions").all()).toEqual([previous]);
  const cursor = ir.getCursor({ kind: "codex", sessionId: "one" });
  expect(cursor).toMatchObject({ position: 200, updatedAt: "updated" });
  ir.ingest({
    cursor,
    bytesRead: 50,
    cwd: "new",
    interactions: [
      { ...message, ordinal: 2, contentType: "commentary" },
      { ...message, ordinal: 3, contentType: "final_answer" },
    ],
  });
  expect(sql.prepare("SELECT * FROM cursors").get()).toMatchObject({
    transcript_path: "session.jsonl",
    cwd: "new",
    byte_offset: 250,
  });
  expect(
    sql
      .prepare(
        "SELECT rowid FROM interactions_fts WHERE interactions_fts MATCH 'Hello' ORDER BY rowid",
      )
      .pluck()
      .all(),
  ).toEqual([42, 44]);
});
