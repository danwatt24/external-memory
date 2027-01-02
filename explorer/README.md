# XM Explorer

XM Explorer is a read-only Electron app for exploring a local knowledge
graph. Start with an entity or edge's current conclusion, follow its revisions, and
open the conversations that informed them.

## Run the explorer

The explorer runs from a checkout of External Memory. It reads the same
files as the [Codex example](../examples/codex/README.md).

- `~/.external-memory/knowledge.db` supplies the graph.
- `~/.external-memory/interactions.db` is optional. It supplies the messages
  behind conversation citations.

The explorer doesn't create or migrate either database. If you need a
graph, start with the [agent setup guide](../docs/agent-setup.md) and use
the path above.

From the repository root, use [Node.js and npm](../docs/development.md#build-and-test)
to build XM and start the app.

```sh
npm ci
npm run build
npm --prefix explorer ci
npm --prefix explorer start
```

On subsequent launches, run just `npm --prefix explorer start`. Rebuild
XM with `npm run build` after changing the library.

## Follow a conclusion back to its source

1. Select an entity or a directed edge. Edges without labels show their IDs. The details panel shows the current
   conclusion. Use **Older** and **Newer** to move along the revision chain,
   or open **Revision history** to browse the full list.
2. Select a revision to reveal its sources. Click a blue paperclip to
   inspect a reference. If other revisions cite the same source, follow
   their links to see how they used it. A purple **cites** arrow points
   from a revision to the local revision it references. Select either
   end to explore that revision on its entity or edge.
3. Open a conversation source to read the exchange. **Show commentary**
   includes intermediate assistant messages. If the turn is still in
   progress, reopen the source after the final answer has been recorded.

To start from the evidence instead, select **Shared sources**. This view
groups revisions that cite the same source kind and locator. Select a
revision and choose **Show in graph** to return to its entity or edge.

Use **Refresh graph** to pick up changes made while the explorer is open.

## Timeline

The timeline below the graph opens at **Latest**. Press **Play** to replay
from the beginning. Pause, change speed, or reverse direction at any point.
Drag the slider or step one timestamp at a time to inspect a change.

New entities and edges rearrange the map. A revision highlights its owner
in place. Gray entities and dashed red edges are inactive. Selecting a record
pauses playback so you can step through its history. Resuming playback
returns to the overview.

The timeline uses recorded history. Migrated destinations appear when the
original topic was created. Earlier revisions can lack conclusions. Direct
source attachments have no timestamps, so their lists reflect today's records.
