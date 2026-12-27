import Database from "better-sqlite3";
import { and, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { hash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { cursors, interactions, schema, type Interaction } from "./schema.js";

export type InteractionSource = {
  readonly kind: string;
  readonly sessionId: string;
};

export type Cursor = {
  readonly source: InteractionSource;
  readonly position: number;
  readonly updatedAt: string | null;
};

export type InsertInteraction = Pick<
  Interaction,
  "ordinal" | "content" | "contentType" | "createdAt"
> &
  Partial<Pick<Interaction, "turnId" | "model">>;

function checkPosition(value: number, name: string) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer`);
  }
}

export class InteractionRecall {
  private readonly _db;

  constructor(dbPath: string) {
    this._db = drizzle(new Database(dbPath), { schema });
  }

  migrate(): boolean {
    const changes = () =>
      this._db.get<{ count: number }>(sql`SELECT total_changes() AS count`).count;
    const before = changes();
    migrate(this._db, {
      migrationsFolder: fileURLToPath(
        new URL("../../migrations/interaction-recall", import.meta.url),
      ),
      migrationsTable: "interaction_recall_migrations",
    });
    return changes() > before;
  }

  transaction<T>(work: () => T): T {
    return this._db.transaction(() => work(), { behavior: "immediate" });
  }

  getCursor(source: InteractionSource): Cursor {
    const row = this._db
      .select({ position: cursors.position, updatedAt: cursors.updatedAt })
      .from(cursors)
      .where(and(eq(cursors.source, source.kind), eq(cursors.sessionId, source.sessionId)))
      .get();
    return { source, position: row?.position ?? 0, updatedAt: row?.updatedAt ?? null };
  }

  ingest(batch: {
    cursor: Cursor;
    interactions: readonly InsertInteraction[];
    bytesRead: number;
    transcriptPath?: string;
    cwd?: string;
  }): Cursor {
    const { cursor, bytesRead, transcriptPath, cwd } = batch;
    const { source } = cursor;
    checkPosition(bytesRead, "bytesRead");
    return this.transaction(() => {
      const current = this.getCursor(source);
      if (current.position !== cursor.position || current.updatedAt !== cursor.updatedAt) {
        throw new Error("Stale cursor");
      }
      const position = current.position + bytesRead;
      checkPosition(position, "position");
      const session = { source: source.kind, sessionId: source.sessionId };
      for (const message of batch.interactions) {
        const { ordinal, content, contentType, createdAt, turnId, model } = message;
        checkPosition(ordinal, "ordinal");
        const { changes } = this._db
          .insert(interactions)
          .values({
            ...session,
            ordinal,
            content,
            contentType,
            createdAt,
            turnId,
            model,
            role: contentType === "user" ? "user" : "agent",
            contentHash: hash("sha256", content),
          })
          .onConflictDoNothing({
            target: [interactions.source, interactions.sessionId, interactions.ordinal],
          })
          .run();
        if (!changes) {
          // Replaying the same message is safe. Never skip different text at a reused ordinal.
          const replay = this._db.get(sql`
            SELECT 1 FROM interactions
            WHERE source = ${source.kind} AND session_id = ${source.sessionId}
              AND ordinal = ${ordinal} AND content_type = ${contentType} AND content = ${content}
          `);
          if (!replay) throw new Error(`Conflicting interaction at ordinal ${ordinal}`);
        }
      }

      const updatedAt = new Date().toISOString();
      const values = { position, updatedAt, transcriptPath, cwd };
      this._db
        .insert(cursors)
        .values({ ...session, ...values })
        .onConflictDoUpdate({
          target: [cursors.source, cursors.sessionId],
          set: values,
        })
        .run();
      return { source, position, updatedAt };
    });
  }

  setRecallable({
    source,
    beforeOrdinal,
    exclude = [],
  }: {
    source: InteractionSource;
    beforeOrdinal: number;
    exclude?: readonly Pick<Interaction, "role" | "content">[];
  }) {
    checkPosition(beforeOrdinal, "beforeOrdinal");
    const session = and(
      eq(interactions.source, source.kind),
      eq(interactions.sessionId, source.sessionId),
    );
    this.transaction(() => {
      this._db
        .update(interactions)
        .set({ recallable: sql`${interactions.ordinal} < ${beforeOrdinal}` })
        .where(session)
        .run();

      // Each exclusion consumes one occurrence, even when the same text appears repeatedly.
      for (const { role, content } of exclude) {
        const newest = this._db
          .select({ id: interactions.id })
          .from(interactions)
          .where(
            and(
              session,
              eq(interactions.recallable, true),
              eq(interactions.role, role),
              eq(interactions.contentHash, hash("sha256", content)),
              eq(interactions.content, content),
            ),
          )
          .orderBy(desc(interactions.ordinal))
          .limit(1);
        this._db
          .update(interactions)
          .set({ recallable: false })
          .where(eq(interactions.id, newest))
          .run();
      }
    });
  }
}
