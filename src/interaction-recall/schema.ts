import { index, integer, primaryKey, sqliteTable, text, unique } from "drizzle-orm/sqlite-core";

export const interactions = sqliteTable(
  "interactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source").notNull(),
    ordinal: integer("ordinal").notNull(),
    sessionId: text("session_id").notNull(),
    turnId: text("turn_id"),
    model: text("model"),
    role: text("role", { enum: ["user", "agent", "unknown"] }).notNull(),
    content: text("content").notNull(),
    contentType: text("content_type", {
      enum: ["user", "commentary", "final_answer"],
    }).notNull(),
    contentHash: text("content_hash").notNull(),
    recallable: integer("recallable", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    unique("unique_interactions__source__session__ordinal").on(
      table.source,
      table.sessionId,
      table.ordinal,
    ),
    index("index_interactions__lookup").on(
      table.source,
      table.sessionId,
      table.role,
      table.contentHash,
      table.ordinal,
    ),
  ],
);

export type Interaction = typeof interactions.$inferSelect;

export const cursors = sqliteTable(
  "cursors",
  {
    source: text("source").notNull(),
    sessionId: text("session_id").notNull(),
    transcriptPath: text("transcript_path"),
    cwd: text("cwd"),
    position: integer("byte_offset").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.sessionId] })],
);

export const schema = {
  interactions,
  cursors,
};
