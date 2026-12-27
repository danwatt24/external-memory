#!/usr/bin/env node
import { runCommand } from "./knowledge-graph/cli.js";
import { KnowledgeGraph } from "./knowledge-graph/index.js";

export { runCommand };

if (import.meta.main) {
  const [flag, path, ...args] = process.argv.slice(2);
  if (flag !== "--db" || !path || path.startsWith("--") || !args.length) {
    throw new Error("Usage: xm --db <path> <command> [options]");
  }

  const graph = new KnowledgeGraph(path);
  graph.migrate();
  const { result } = runCommand(graph, args);
  console.log(JSON.stringify(result, null, 2));
}
