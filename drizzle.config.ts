import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/knowledge-graph/schema.ts",
  out: "./migrations/knowledge-graph",
  dbCredentials: {
    url: "./knowledge.db",
  },
});
