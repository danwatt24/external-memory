import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/interaction-recall/schema.ts",
  out: "./migrations/interaction-recall",
});
