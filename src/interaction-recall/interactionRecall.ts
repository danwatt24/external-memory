import Database from "better-sqlite3";
import { and, asc, between, desc, eq, ne, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { hash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { cursors, interactions, schema, type Interaction } from "./schema.js";
import { responseSpan, type ResponseSpan, type SearchResult } from "./spans.js";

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

function checkLimit(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw new RangeError("Limit must be a positive integer");
}

function inSession(source: InteractionSource) {
  return and(eq(interactions.source, source.kind), eq(interactions.sessionId, source.sessionId));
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
    const session = inSession(source);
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

  getSessions(workspace?: string) {
    const lastActivity = sql<string>`coalesce(max(${interactions.createdAt}), ${cursors.updatedAt})`;
    return this._db
      .select({
        source: cursors.source,
        sessionId: cursors.sessionId,
        cwd: cursors.cwd,
        lastActivity,
      })
      .from(cursors)
      .leftJoin(
        interactions,
        and(eq(interactions.source, cursors.source), eq(interactions.sessionId, cursors.sessionId)),
      )
      .where(workspace ? sql`instr(${cursors.cwd}, ${workspace}) > 0` : undefined)
      .groupBy(cursors.source, cursors.sessionId, cursors.cwd, cursors.updatedAt)
      .orderBy(desc(lastActivity), asc(cursors.sessionId), asc(cursors.source))
      .all();
  }

  getResponseSpanByTurn(source: InteractionSource, turnId: string): ResponseSpan | undefined {
    // A prompt can precede ingestion of its answer. Only anchor on a completed turn.
    const answers = this._db
      .select({ id: interactions.id })
      .from(interactions)
      .where(
        and(
          inSession(source),
          eq(interactions.turnId, turnId),
          eq(interactions.contentType, "final_answer"),
        ),
      )
      .limit(2)
      .all();
    if (answers.length > 1) throw new Error(`Multiple final answers for turn: ${turnId}`);
    return answers.length ? this.getResponseSpanById(answers[0].id) : undefined;
  }

  getResponseSpanById(id: number): ResponseSpan {
    const anchor = this._db
      .select({
        kind: interactions.source,
        sessionId: interactions.sessionId,
        ordinal: interactions.ordinal,
      })
      .from(interactions)
      .where(eq(interactions.id, id))
      .get();
    if (!anchor) throw new Error(`Unknown span ID: ${id}`);

    // A final answer closes its own span. An unfinished tail ends at the last imported message.
    const session = inSession(anchor);
    const boundary = and(session, eq(interactions.contentType, "final_answer"));
    const messages = this._db
      .select()
      .from(interactions)
      .where(
        and(
          session,
          sql`ordinal > coalesce((
            select max(ordinal) from interactions where ${boundary} and ordinal < ${anchor.ordinal}
          ), -1)`,
          sql`ordinal <= coalesce((
            select min(ordinal) from interactions where ${boundary} and ordinal >= ${anchor.ordinal}
          ), ${Number.MAX_SAFE_INTEGER})`,
        ),
      )
      .orderBy(asc(interactions.ordinal))
      .all();
    return responseSpan(messages);
  }

  getSessionSpans(
    source: InteractionSource,
    { limit = 5, from, to }: { limit?: number; from?: string; to?: string } = {},
  ): ResponseSpan[] {
    checkLimit(limit);
    const start = from === undefined ? undefined : new Date(from).toISOString();
    const end = to === undefined ? undefined : new Date(to).toISOString();
    if (start && end && start >= end) throw new RangeError("from must be earlier than to");

    // Count only preceding final answers so each closing message stays with its prompts.
    const session = inSession(source);
    const ranges = this._db.all<{ first: number; last: number }>(sql`
      with numbered as (
        select ordinal, created_at,
          count(*) filter (where content_type = 'final_answer') over (
            order by ordinal rows between unbounded preceding and 1 preceding
          ) as span_number
        from interactions where ${session}
      )
      select min(ordinal) as first, max(ordinal) as last
      from numbered group by span_number
      having ${start ? sql`max(julianday(created_at)) >= julianday(${start})` : sql`1`}
         and ${end ? sql`min(julianday(created_at)) < julianday(${end})` : sql`1`}
      order by last desc limit ${limit}
    `);
    return ranges.reverse().map(({ first, last }) =>
      responseSpan(
        this._db
          .select()
          .from(interactions)
          .where(and(session, between(interactions.ordinal, first, last)))
          .orderBy(asc(interactions.ordinal))
          .all(),
      ),
    );
  }

  search(
    query: string,
    {
      activeSource,
      limit = 5,
      sort = "relevance",
    }: { activeSource?: InteractionSource; limit?: number; sort?: "relevance" | "recent" } = {},
  ) {
    checkLimit(limit);
    if (!query.trim()) throw new Error("Missing search query");
    if (sort !== "relevance" && sort !== "recent") throw new Error("Unknown search order");
    const matches = this._db
      .select({
        id: interactions.id,
        role: interactions.role,
        excerpt: sql<string>`snippet(interactions_fts, 0, '[', ']', ' ... ', 32)`,
      })
      .from(interactions)
      .innerJoin(sql`interactions_fts`, eq(interactions.id, sql`interactions_fts.rowid`))
      .where(
        and(
          sql`interactions_fts match ${query}`,
          activeSource &&
            or(
              ne(interactions.source, activeSource.kind),
              ne(interactions.sessionId, activeSource.sessionId),
              eq(interactions.recallable, true),
            ),
        ),
      )
      .orderBy(
        ...(sort === "recent"
          ? [desc(interactions.createdAt), desc(interactions.id)]
          : [sql`interactions_fts.rank`]),
      )
      .limit(limit)
      .all();

    const results: SearchResult[] = [];
    const byMessage = new Map<number, SearchResult>();
    for (const match of matches) {
      let result = byMessage.get(match.id);
      if (!result) {
        const span = this.getResponseSpanById(match.id);
        result = { span, matchedIds: [], excerpts: [] };
        results.push(result);
        for (const message of span.messages) byMessage.set(message.id, result);
      }
      result.matchedIds.push(match.id);
      result.excerpts.push({
        role: match.role === "agent" ? "assistant" : match.role,
        content: match.excerpt,
      });
    }
    return results;
  }
}
