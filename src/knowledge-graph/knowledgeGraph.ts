import Database from "better-sqlite3";
import { asc, eq, getTableColumns, or, sql } from "drizzle-orm";
import { BetterSQLiteSession, drizzle } from "drizzle-orm/better-sqlite3";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { SQLiteSyncDialect } from "drizzle-orm/sqlite-core";
import { fileURLToPath } from "node:url";
import {
  type InsertSource,
  type RevisionOwner,
  schema,
  type Source,
  type SourceOwner,
} from "./schema.js";

const { entities, edges, revisions, sources } = schema;
const current = {
  conclusion: revisions.conclusion,
  label: revisions.label,
  active: revisions.active,
};
const unrevised = { conclusion: null, label: null, active: null };

function ownerColumn(owner: RevisionOwner) {
  if ((owner.entityId !== undefined) === (owner.edgeId !== undefined))
    throw new TypeError("Specify exactly one entityId or edgeId");
  return owner.entityId !== undefined
    ? eq(revisions.entityId, owner.entityId)
    : eq(revisions.edgeId, owner.edgeId);
}

export class KnowledgeGraph {
  private readonly _db;

  constructor(dbPath: string) {
    const sqlite = new Database(dbPath);
    sqlite.pragma("foreign_keys = ON");
    this._db = drizzle(sqlite, { schema });
  }

  migrate(): boolean {
    // Drizzle inserts a history row for each applied migration, including schema-only changes.
    const changes = () =>
      this._db.get<{ count: number }>(sql`SELECT total_changes() AS count`).count;
    const before = changes();
    const config = {
      migrationsFolder: fileURLToPath(new URL("../../migrations/knowledge-graph", import.meta.url)),
      migrationsTable: "knowledge_graph_migrations",
    };
    const migrations = readMigrationFiles(config);
    // If history was lost, let Drizzle record 0001 without repeating its ALTERs.
    const upgraded = this._db.get(sql`
      SELECT 1 FROM pragma_table_info('topics') WHERE name = 'current_revision_id'
        AND EXISTS (SELECT 1 FROM pragma_table_info('revisions') WHERE name = 'conclusion')
        AND NOT EXISTS (SELECT 1 FROM pragma_table_info('topics') WHERE name = 'conclusion')
    `);
    const hasEdges = this._db.get(sql`
      SELECT 1 FROM pragma_table_info('edges') WHERE name = 'to_entity_id'
        AND EXISTS (SELECT 1 FROM pragma_table_info('revisions') WHERE name = 'edge_id')
        AND EXISTS (SELECT 1 FROM pragma_table_info('entities') WHERE name = 'current_revision_id')
    `);
    if (hasEdges) {
      // Restore missing history without recreating the legacy topic tables.
      for (const migration of migrations.slice(0, 4)) migration.sql = [];
    } else if (upgraded) migrations[1].sql = [];

    const dialect = new SQLiteSyncDialect();
    const session = new BetterSQLiteSession(this._db.$client, dialect, undefined);
    dialect.migrate(migrations, session, config);
    return changes() > before;
  }

  async backup(destination: string) {
    await this._db.$client.backup(destination);
  }

  createEntity(name: string) {
    const now = new Date().toISOString();
    const entity = this._db
      .insert(entities)
      .values({ name, createdAt: now, updatedAt: now })
      .returning()
      .get();
    return { ...entity, ...unrevised };
  }

  private selectEntities() {
    return this._db
      .select({ ...getTableColumns(entities), ...current })
      .from(entities)
      .leftJoin(revisions, eq(entities.currentRevisionId, revisions.id));
  }

  getEntities() {
    return this.selectEntities().orderBy(asc(entities.id)).all();
  }

  getEntity(id: number) {
    return this.selectEntities().where(eq(entities.id, id)).get();
  }

  createEdge(fromEntityId: number, toEntityId: number) {
    const now = new Date().toISOString();
    const edge = this._db
      .insert(edges)
      .values({ fromEntityId, toEntityId, createdAt: now, updatedAt: now })
      .returning()
      .get();
    return { ...edge, ...unrevised };
  }

  private selectEdges() {
    return this._db
      .select({ ...getTableColumns(edges), ...current })
      .from(edges)
      .leftJoin(revisions, eq(edges.currentRevisionId, revisions.id));
  }

  getEdges(entityId?: number) {
    return this.selectEdges()
      .where(
        entityId === undefined
          ? undefined
          : or(eq(edges.fromEntityId, entityId), eq(edges.toEntityId, entityId)),
      )
      .orderBy(asc(edges.id))
      .all();
  }

  getEdge(id: number) {
    return this.selectEdges().where(eq(edges.id, id)).get();
  }

  addSource(source: InsertSource) {
    return this._db.insert(sources).values(source).returning().get();
  }

  getSources({ entityId, edgeId, revisionId }: SourceOwner) {
    const query = this._db.select().from(sources).orderBy(asc(sources.kind), asc(sources.id));
    if (entityId !== undefined) return query.where(eq(sources.entityId, entityId)).all();
    if (edgeId !== undefined) return query.where(eq(sources.edgeId, edgeId)).all();
    return query.where(eq(sources.revisionId, revisionId)).all();
  }

  addRevision(
    update: RevisionOwner & {
      active?: boolean;
      label?: string | null;
      content: string;
      conclusion: string;
      sources?: Pick<Source, "kind" | "locator">[];
    },
  ) {
    if (typeof update.conclusion !== "string")
      throw new TypeError("A revision requires a conclusion");

    return this._db.transaction((tx) => {
      const subject = update.entityId !== undefined ? entities : edges;
      const id = update.entityId ?? update.edgeId;
      const owner = tx
        .select({ currentRevisionId: subject.currentRevisionId, ...current })
        .from(subject)
        .leftJoin(revisions, eq(subject.currentRevisionId, revisions.id))
        .where(eq(subject.id, id))
        .get();
      if (!owner) throw new Error("Unknown revision owner");
      const now = new Date().toISOString();
      const revision = tx
        .insert(revisions)
        .values({
          entityId: update.entityId,
          edgeId: update.edgeId,
          active: update.active ?? owner.active ?? true,
          label: update.label === undefined ? owner.label : update.label,
          content: update.content,
          conclusion: update.conclusion,
          previousRevisionId: owner.currentRevisionId,
          createdAt: now,
        })
        .returning()
        .get();

      if (update.sources?.length) {
        tx.insert(sources)
          .values(
            update.sources.map((source) => ({
              revisionId: revision.id,
              kind: source.kind,
              locator: source.locator,
            })),
          )
          .run();
      }

      tx.update(subject)
        .set({ currentRevisionId: revision.id, updatedAt: now })
        .where(eq(subject.id, id))
        .run();
      return revision;
    });
  }

  getRevisions(owner: RevisionOwner) {
    const filter = ownerColumn(owner);
    const history = this._db
      .select()
      .from(revisions)
      .where(filter)
      .orderBy(asc(revisions.id))
      .all();
    const revisionSources = this._db
      .select({
        revisionId: sources.revisionId,
        kind: sources.kind,
        locator: sources.locator,
      })
      .from(sources)
      .innerJoin(revisions, eq(sources.revisionId, revisions.id))
      .where(filter)
      .orderBy(asc(sources.kind), asc(sources.id))
      .all();

    return history.map((revision) => ({
      ...revision,
      sources: revisionSources
        .filter((source) => source.revisionId === revision.id)
        .map(({ kind, locator }) => ({ kind, locator })),
    }));
  }
}
