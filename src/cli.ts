#!/usr/bin/env node
import { runRecallCommand } from "./interaction-recall/cli.js";
import { InteractionRecall } from "./interaction-recall/index.js";
import { runCommand } from "./knowledge-graph/cli.js";
import { KnowledgeGraph } from "./knowledge-graph/index.js";

export { runCommand, runRecallCommand };

function main([flag, path, ...args]: string[]) {
  if (flag !== "--db" || !path || path.startsWith("--") || !args.length) {
    throw new Error("Usage: xm --db <path> <command> [options]");
  }

  if (args[0] === "recall" || args[0] === "sessions") {
    const ir = new InteractionRecall(path);
    ir.migrate();
    return runRecallCommand(ir, args).result;
  }

  const graph = new KnowledgeGraph(path);
  graph.migrate();
  return runCommand(graph, args).result;
}

if (import.meta.main) console.log(JSON.stringify(main(process.argv.slice(2)), null, 2));
