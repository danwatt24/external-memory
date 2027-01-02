# Using External Memory

Choose the library for programmatic access, the [CLI](#command-line) for
shell commands, or [agent setup](agent-setup.md) to connect an agent.

## Installation

These examples require 0.4.x. For an unpublished version, [pack the
checkout](development.md#package-for-a-consumer) and install the resulting
archive instead of running the registry install below.

Use Node.js 22.18+ on the 22.x line or 24.2+. In your project, run

```sh
npm install external-memory
```

The package exports ES modules and TypeScript declarations. The examples
below use a fresh database to [record External Memory's purpose](concepts.md)
without changing an existing graph.

## Library

### Revise an entity and connect it to another

Pass a database path in an existing directory to persist the graph, or use
`:memory:` for an isolated example. Call `migrate()` before using the library.

```ts
import { KnowledgeGraph } from "external-memory";

const db = new KnowledgeGraph(":memory:");
db.migrate();

const project = db.createEntity("External Memory");
const first = db.addRevision({
  entityId: project.id,
  content: "Conversation summaries can omit decisions we need later.",
  conclusion: "External Memory preserves decisions across conversations.",
});

const second = db.addRevision({
  entityId: project.id,
  content: "A decision alone doesn't explain why we changed our minds.",
  conclusion: "External Memory preserves decisions and the reasoning behind them across conversations.",
  sources: [{ kind: "commit", locator: { repo: "danwatt24/external-memory", sha: "e120409" } }],
});

const graph = db.createEntity("Knowledge Graph");
const edge = db.createEdge(project.id, graph.id);
db.addRevision({
  edgeId: edge.id,
  label: "contains",
  content: "The graph keeps a history of revisions.",
  conclusion: "External Memory uses the Knowledge Graph to preserve how decisions evolved.",
});

console.log(db.getEntity(project.id)?.conclusion);
console.log(db.getEdge(edge.id)?.label);
console.log(db.getRevisions({ entityId: project.id }));
```

New entities and edges start with no current revision. Each `addRevision()`
requires a conclusion and exactly one owner. In one transaction it inserts
the revision and its sources, then updates the owner's pointer and timestamp.
Here, `second.previousRevisionId` equals `first.id`.

The first revision defaults to `active: true` with a null label. Later revisions
inherit both fields unless you supply new values. Use `label: null` to clear
a label. Setting `active: false` preserves history and leaves other records
unchanged. Reads include inactive records.

| Read | Result |
| --- | --- |
| `db.getEntities()` | All entities in ascending ID order. |
| `db.getEdges()` | All directed edges in ascending ID order. |
| `db.getEdges(project.id)` | Incoming and outgoing edges. Check `fromEntityId` and `toEntityId` for direction. |
| `db.getEntity(id)` or `db.getEdge(id)` | The record with its current conclusion, or `undefined` for an unknown ID. |
| `db.getRevisions({ edgeId: edge.id })` | Edge history in ascending ID order, including conclusions and sources. |

### Attach and follow sources

Continue with the same graph. Set exactly one of `entityId`, `edgeId`, or
`revisionId`. You choose the `kind` and supply a JSON-serializable `locator`.

```ts
db.addSource({
  entityId: project.id,
  kind: "repository",
  locator: { url: "https://github.com/danwatt24/external-memory" },
});
db.addSource({ edgeId: edge.id, kind: "file", locator: { path: "README.md" } });

const files = db.getSources({ edgeId: edge.id });
const evidence = db.getSources({ revisionId: second.id });
```

`files` contains only the README. `evidence` contains the commit
supplied with the second revision. `getSources()` returns direct references
ordered by kind then ID, including each source's ID and owner columns.
The sources nested in `getRevisions()` contain only `kind` and `locator`.

## Command line

For the `xm` command on your PATH, run `npm install --global external-memory`.
For a project install, use `./node_modules/.bin/xm` in place of `xm` below.
From a built checkout, use `node dist/cli.js`.

Supply `--db` first. The CLI opens and migrates the database before running
the command, so even a read can create or modify a file. Results go to
stdout as JSON. The standalone CLI takes no backups.

Start with a new file in a scratch directory. Use the returned IDs on an
existing graph.

```sh
xm --db ./example.db create-entity --name "External Memory"
xm --db ./example.db revise --entity 1 \
  --content "Conversation summaries can omit decisions we need later." \
  --conclusion "External Memory preserves decisions across conversations."
xm --db ./example.db create-entity --name "Knowledge Graph"
xm --db ./example.db create-edge --from 1 --to 2
xm --db ./example.db revise --edge 1 --label "contains" \
  --content "The graph keeps a history of revisions." \
  --conclusion "External Memory uses the Knowledge Graph to preserve how decisions evolved."
xm --db ./example.db edges --entity 1
xm --db ./example.db revisions --edge 1
```

Use `--active false` or `--active true` on a revision to change status.
Pass `--label ""` to clear the label.

See the [knowledge skill](../skills/knowledge/SKILL.md) for the full command
set, including `add-source`, `sources`, and repeated `--source` and `--span` flags.

### Run commands from a host application

Import `runCommand` from `external-memory/cli` to supply your own graph and
backup policy. Pass the command arguments without `--db`. This example
snapshots the database after a migration and after each successful write.

```ts
import { KnowledgeGraph } from "external-memory";
import { runCommand } from "external-memory/cli";

const graph = new KnowledgeGraph("./knowledge.db");
const snapshot = "./knowledge-backup.db";
if (graph.migrate()) await graph.backup(snapshot);

const { result, changed } = runCommand(graph, process.argv.slice(2));
if (changed) await graph.backup(snapshot);
console.log(JSON.stringify(result, null, 2));
```

`changed` is true for a successful write and false for a read. Errors propagate
to the caller. To use this host with the skill, expose a `knowledge` npm script
and link the host's `skills/knowledge/SKILL.md` to the packaged skill file.
Install the host's skill directory so the agent can find the script.

## Migrations

`db.migrate()` returns `true` if it applied any migrations and `false` if the
graph was already current. The library resolves the packaged migrations
relative to itself, independent of the working directory.

### Upgrading from 0.3

1. Stop writes and use the old library to [back up](#backups) the graph
   before opening it with 0.4. Even a CLI read runs migrations.
2. Update all clients that share the file, including agent skills and scripts.
   The 0.3 client expects a topics table that the migration removes.
3. Call `db.migrate()` or run `xm --db ./knowledge.db edges` with the new
   version. Check a familiar edge and its revisions. To go back to 0.3,
   use the pre-upgrade snapshot with the old client.

Each topic becomes a directed edge from its original entity to a new entity
named after the topic. Equal names stay separate. The old topic ID becomes
the **edge ID**. Read `toEntityId` to find the new entity. The edge keeps
the topic's current revision pointer, history and direct sources. Existing
entity, source and revision IDs stay the same. Stored locators are unchanged.

| 0.3 | 0.4 |
| --- | --- |
| `createTopic(id, name)` | `createEdge(id, destination.id)` after choosing or creating the destination entity |
| `getTopic(id)` | `getEdge(id)` |
| `getTopics(id)` | `getEdges(id).filter(edge => edge.fromEntityId === id)` for outgoing edges |
| `getRevisions(id)` | `getRevisions({ edgeId: id })` |
| `topicId` on revisions and sources | `edgeId` |
| `create-topic` | `create-entity` if needed, then `create-edge --from 1 --to 2` |
| `topics`, `topic`, `--topic` | `edges`, `edge`, `--edge` |

### Older graphs

When upgrading a graph that stored conclusions on topics, each conclusion
moves to that topic's highest-ID revision. Earlier conclusions remain
`null` because the previous schema only retained the latest one. A topic
with a conclusion but no revision stops the migration to preserve the data.
Existing revision source links and locators survive the move to the shared
sources table. The old span-based source schema is unsupported.

## Backups

```ts
await db.backup("./knowledge-backup.db");
```

A snapshot includes the entire SQLite database and its migration history.
Use a separate destination file in an existing directory. Reusing a path
replaces the previous snapshot. Await the backup before making changes you
want to exclude.

The caller controls timing, retention, and error handling. If a backup fails
after a write, the write is already committed. Check the graph before retrying.
