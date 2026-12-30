# Interaction recall

`InteractionRecall` stores ordered messages in its own SQLite database.
The adapter reads the source, identifies messages and decides when older
messages become eligible for recall. IR handles full-text search, session
discovery, and reconstruction of response spans.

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

## Retrieval

A response span starts at the beginning of a session or immediately after
the preceding final answer. It can include multiple prompts and commentary.
The next final answer closes the span. A span without one has `complete: false`.
Messages follow source order, even if they arrived out of order.

```ts
const hits = ir.search("decide", { activeSource: source });
const sessions = ir.getSessions();
const recent = ir.getSessionSpans(source, { limit: 2 });
const span = ir.getResponseSpanById(recent[0].id);
```

- `search` accepts SQLite FTS5 queries. It ranks user messages and final
  answers by relevance, or by time with `sort: "recent"`. It selects up
  to `limit` matching messages (default 5) before grouping them by span.
  Each result has the full `span`, `matchedIds`, and highlighted `excerpts`.
- `activeSource` restricts matches in that source and session to recallable
  messages. Other sessions remain searchable. Omit it to search everything.
  Eligibility applies to matches only. Expanding a span returns its full
  context, which can include ineligible messages.
- `getSessions(workspace?)` lists sessions by most recent activity. The
  optional filter matches a case-sensitive substring of the latest `cwd`.
  Use the returned `source` string as `kind` alongside `sessionId`.
- `getSessionSpans` returns the latest `limit` spans (default 5), oldest
  first. Optional `from` (inclusive) and `to` (exclusive) timestamps select
  whole overlapping spans. Date-only values mean midnight UTC.
- `getResponseSpanById` accepts any interaction ID in the span. The returned
  span ID is the last message's ID. An earlier ID still resolves after an
  unfinished span gains a final answer.
- `getResponseSpanByTurn(source, turnId)` looks up a completed span within
  one source and session. It returns `undefined` until a final answer with
  that turn ID has been ingested and throws if several answers match.
  This lets an adapter cite an exchange before it has a local span ID.

## Command line

Point `xm` at the interaction database. Like graph commands, these commands
open and migrate the supplied database, even for reads.

```sh
xm --db ./interactions.db sessions --workspace Example
xm --db ./interactions.db recall "apples OR pears" --sort recent
xm --db ./interactions.db recall "apples" --source editor --active-session one
xm --db ./interactions.db recall --span 42 --detail raw
xm --db ./interactions.db recall --source editor --session one --turn turn-7
xm --db ./interactions.db recall --source editor --session one --from 2026-01-01 --limit 10
```

Standalone search includes every session by default. Supply `--source`
and `--active-session` together to apply eligibility. Use `--session`
with `--source` to read one session directly.

Search defaults to `--detail preview` with bracketed matches. Session
previews show message prefixes. Direct reads default to `conversation`,
which omits commentary. Use `raw` to include it. Span and turn reads accept
only `conversation` and `raw`. The CLI reports an error if a turn has no
completed span.

Hosts can import `runRecallCommand` from `external-memory/cli` and call
`runRecallCommand(ir, ["recall", "decide"], source)`. The optional third
argument supplies the active session for search and the default source
kind for session reads. Pass `--include-active` to search everything.
Print `result` for CLI output. The separate `matches` array gives hosts
span and matching message IDs for diagnostics.
