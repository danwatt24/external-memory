# Interaction recall

`InteractionRecall` stores ordered messages in its own SQLite database.
The adapter reads the source, identifies messages and decides when older
messages become eligible for recall. This library API covers ingestion
and eligibility. Search and span retrieval still live in the consumer.

```ts
import { InteractionRecall } from "external-memory";

const ir = new InteractionRecall(":memory:");
ir.migrate();

const source = { kind: "example", sessionId: "session-1" };
const cursor = ir.getCursor(source);
const input = "What did we decide?\n";

ir.transaction(() => {
  ir.ingest({
    cursor,
    bytesRead: Buffer.byteLength(input),
    interactions: [
      {
        ordinal: 1,
        contentType: "user",
        content: input.trimEnd(),
        createdAt: new Date().toISOString(),
      },
    ],
  });
  ir.setRecallable({ source, beforeOrdinal: 2 });
});
```

## Ingestion

Read from `cursor.position`, initially zero with `updatedAt: null`. Count all
consumed bytes, including skipped records. An empty batch can still advance
the cursor. `ingest` returns the updated cursor and rejects a stale one.
Optional `cwd` and `transcriptPath` describe the session. Changing either
leaves the source identity intact.

Use the original record ordinal, even when there are gaps. Replaying the
same content and type at an existing ordinal keeps the original message ID.
Conflicting content or type aborts the batch. `turnId` and `model` are
optional. IR derives the role from `contentType` (`user` for user messages,
`agent` for `commentary` and `final_answer`) and computes the content hash.

## Eligibility

New messages start ineligible. `setRecallable` recomputes eligibility for
one source and session. Only ordinals strictly below the boundary qualify.
For each entry in `exclude`, IR keeps the newest matching occurrence
ineligible. Repeat an entry to exclude multiple occurrences.

```ts
ir.setRecallable({
  source,
  beforeOrdinal: 20,
  exclude: [{ role: "user", content: "What did we decide?" }],
});
```

Each operation is atomic. Use a synchronous `transaction` callback when
ingestion and eligibility should commit together. Finish asynchronous
input reads before opening the transaction. Throwing rolls back the group.
