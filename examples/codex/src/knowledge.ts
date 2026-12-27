import { runCommand } from "external-memory/cli";
import { openKnowledgeGraph } from "./knowledge/openKnowledgeGraph";

const { graph, backup } = await openKnowledgeGraph();
const { result, changed } = runCommand(graph, process.argv.slice(2));
if (changed) await backup();

console.log(JSON.stringify(result, null, 2));
