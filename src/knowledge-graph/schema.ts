import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

const identity = {
  id: integer("id").primaryKey({ autoIncrement: true }),
  currentRevisionId: integer("current_revision_id").references((): AnySQLiteColumn => revisions.id),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
};

export const entities = sqliteTable("entities", {
  ...identity,
  name: text("name").notNull(),
});

export const edges = sqliteTable("edges", {
  ...identity,
  fromEntityId: integer("from_entity_id")
    .notNull()
    .references(() => entities.id),
  toEntityId: integer("to_entity_id")
    .notNull()
    .references(() => entities.id),
});

export const revisions = sqliteTable(
  "revisions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entityId: integer("entity_id").references(() => entities.id),
    edgeId: integer("edge_id").references(() => edges.id),
    content: text("content").notNull(),
    conclusion: text("conclusion"),
    label: text("label"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    previousRevisionId: integer("previous_revision_id").references(
      (): AnySQLiteColumn => revisions.id,
    ),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    check(
      "revisions_one_owner",
      sql`(${table.entityId} IS NOT NULL) + (${table.edgeId} IS NOT NULL) = 1`,
    ),
    check("revisions_active", sql`${table.active} IN (0, 1)`),
  ],
);

export const sources = sqliteTable(
  "sources",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entityId: integer("entity_id").references(() => entities.id),
    edgeId: integer("edge_id").references(() => edges.id),
    revisionId: integer("revision_id").references(() => revisions.id),
    kind: text("kind").notNull(),
    locator: text("locator", { mode: "json" }).notNull(),
  },
  (table) => [
    check(
      "sources_one_owner",
      sql`(${table.entityId} IS NOT NULL) + (${table.edgeId} IS NOT NULL) + (${table.revisionId} IS NOT NULL) = 1`,
    ),
    index("sources_entity_kind_idx").on(table.entityId, table.kind),
    index("sources_edge_kind_idx").on(table.edgeId, table.kind),
    index("sources_revision_kind_idx").on(table.revisionId, table.kind),
  ],
);

export type RevisionOwner =
  { entityId: number; edgeId?: never } | { edgeId: number; entityId?: never };
export type SourceOwner =
  | (RevisionOwner & { revisionId?: never })
  | { revisionId: number; entityId?: never; edgeId?: never };

export type Revision = typeof revisions.$inferSelect;
type Current = Pick<Revision, "conclusion" | "label"> & { active: boolean | null };
export type Entity = typeof entities.$inferSelect & Current;
export type Edge = typeof edges.$inferSelect & Current;
export type Source = typeof sources.$inferSelect;
export type InsertEntity = typeof entities.$inferInsert;
export type InsertEdge = typeof edges.$inferInsert;
export type InsertRevision = RevisionOwner & typeof revisions.$inferInsert & { conclusion: string };
export type InsertSource = SourceOwner & Pick<Source, "kind" | "locator">;

export const schema = { entities, edges, revisions, sources };
