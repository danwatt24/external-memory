---
name: knowledge
description: Consult the knowledge graph before relying on prior context. Preserve durable decisions, reasoning and corrections as the conversation evolves.
---

# Knowledge for Codex

Resolve this skill directory through symlinks. Read and follow the
[shared knowledge skill](../../../../skills/knowledge/SKILL.md), including
its confirmation rules. For its “Choose the command” step, use this
example's package root, two directories above **this** file.

Replace `knowledge` in the shared examples with the following command,
substituting the absolute path to the example.

```sh
npm --silent --prefix "/absolute/path/to/examples/codex" run knowledge --
```

This command uses `~/.external-memory/knowledge.db` and takes snapshots
after migrations and writes. Check the path before opening an existing
graph. Even a read can create or migrate the database.

The prompt hook supplies `Current exchange source` even on `no_match`.
When citing this exchange, copy its complete JSON into `--source` on the
knowledge command. After `Stop`, the recall skill can open the turn.
