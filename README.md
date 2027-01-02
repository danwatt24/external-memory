# External Memory

[![npm version](https://badge.fury.io/js/external-memory.svg)](https://www.npmjs.com/package/external-memory)

External Memory (XM) is a lightweight SQLite library and CLI for keeping
track of what you currently understand and revisiting how you got there.

- **Knowledge Graph (KG)** preserves current conclusions, the reasoning
  behind them, and the sources that informed each revision.
- **Interaction Recall (IR)** searches recorded conversations and reconstructs
  the exchanges around matching messages.

Use either module independently or connect them by citing a conversation
as a source for a conclusion. Both store data locally.

![XM Explorer timeline showing External Memory superseding Codex-LTM as the graph evolves](https://raw.githubusercontent.com/danwatt24/external-memory/v0.4.0/assets/explorer.gif)

## Set up the knowledge graph with an agent

Open this repository or the installed package in an agent that can read
files and run local commands. Give it this prompt.

> Read [AGENTS.md](AGENTS.md) and set up External Memory for this agent.
> Reuse my existing setup if I have one. Otherwise, install the knowledge
> skill and create a local graph outside the project. Verify it works and
> tell me where my data lives.

You'll need Node.js and npm. No plugin, MCP server, or hosted account is required.
To record conversations, your application or agent must also
[supply messages to Interaction Recall](docs/interaction-recall.md#ingestion).

## Try the library

These examples use the 0.4 API. If npm still lists 0.3.x, [build and pack
this checkout](docs/development.md#package-for-a-consumer) to try them.
See the [upgrade guide](docs/usage.md#upgrading-from-03) before opening an existing graph.

```sh
npm install external-memory
```

Try an in-memory graph, or use the [`xm` CLI](docs/usage.md#command-line).

```ts
import { KnowledgeGraph } from "external-memory";

const db = new KnowledgeGraph(":memory:");
db.migrate();

const project = db.createEntity("External Memory");

db.addRevision({
  entityId: project.id,
  content: "Conversation summaries can omit decisions we need later.",
  conclusion: "External Memory preserves decisions across conversations.",
});

console.log(db.getEntity(project.id)?.conclusion);
```

If you've already recorded conversations, use the
[`xm` CLI](docs/interaction-recall.md#command-line) to find the original
discussion. Pass a returned `spanId` to `--span` to read the exchange.

```sh
xm --db ./interactions.db recall "conversation summaries"
xm --db ./interactions.db recall --span 42
```

## Examples

- [Codex](https://github.com/danwatt24/external-memory/tree/main/examples/codex) — My personal setup uses hooks and skills to capture conversations automatically, recall relevant knowledge, and revisit the discussions behind decisions.
- [XM Explorer](https://github.com/danwatt24/external-memory/tree/main/explorer) — Replay the graph’s history, trace a conclusion through its revisions, see which revisions share a source, and read the original conversations in a local Electron app.

## Documentation

- [Agent setup](docs/agent-setup.md) — Connect the bundled skill to a new or existing graph.
- [Concepts](docs/concepts.md) — How entities, edges, revisions, and sources fit together.
- [Usage](docs/usage.md) — Use the library or CLI, migrate a database, and take backups.
- [Interaction recall](docs/interaction-recall.md) — Ingest messages, search transcripts, and reconstruct exchanges.
- [Development](docs/development.md) — Build, test, package, and author migrations.
- [Changelog](CHANGELOG.md) — Release highlights and upcoming changes.
