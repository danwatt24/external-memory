# External Memory for Codex

This is my personal Codex setup. It shows how I
use the Knowledge Graph (KG) and Interaction Recall (IR) together. The
example lives in the repository and uses the local build of External Memory.

When I ask why we made a decision, Codex can start with the graph's current
conclusion. If a revision cites a conversation, Codex can follow its span ID
or turn reference into IR to read the original exchange.

To explore those connections visually, run [XM Explorer](../../explorer/README.md).
It reads the same local databases as this example.

## What runs automatically

- **UserPromptSubmit** runs [Luna](src/knowledge/recall.ts) in a separate
  Codex process with hooks disabled. It sends the prompt, working directory,
  current entity and edge conclusions, the previous completed exchange when available,
  and up to four other complete spans from a local full-text search.
  These spans can include other sessions and intermediate assistant commentary.
  Luna works from the supplied data without research tools. It returns a short
  briefing citing entity, edge or span IDs, or reports `no_match`.
  Either outcome can include a suggestion for the primary model to review.
  Suggestions never trigger automatic graph writes.
  The hook also supplies the current exchange's source directly from the
  Codex session and turn IDs. This adds no extra model call beyond Luna.
- **Stop** [reads the transcript](src/processors.ts) from the saved byte
  offset. On first use it reads from the beginning, including earlier turns
  in a resumed session. IR saves messages, the new offset and any changes
  to recall eligibility from compaction together.

The hooks record conversations. Codex uses the knowledge skill to decide
what belongs in the graph. If you only want the graph, follow the
[standalone setup guide](../../docs/agent-setup.md) instead.

## Install

These commands assume a POSIX shell, npm, a
[supported Node.js version](../../docs/development.md#build-and-test)
and a signed-in Codex CLI. The prompt hook uses `gpt-6-luna`. Check that
your account can use it before enabling that hook.

**Already using local memory?** Check existing hooks, skills and
[data files](#storage-and-recovery) first. If migrating from `codex-ltm`,
pause the old hooks and close other writers. Copy both closed databases and
`backups/` into `~/.external-memory/` before the first read. Keep the
originals until you verify the new setup. Stop if the destination already
contains data you need to reconcile. Even reads can create or migrate databases.

### 1. Build the checkout

From the root of the External Memory repository, run the following in one shell.

```sh
npm ci
npm run build
example="$PWD/examples/codex"
npm --prefix "$example" ci
npm --prefix "$example" run typecheck
```

Keep the checkout in place. The example links to the root via `file:../..`.
Rebuild at the root after changing XM's library or CLI.

Check that the commands work from outside the checkout.

```sh
cd "$HOME"
npm --silent --prefix "$example" run knowledge -- entities
npm --silent --prefix "$example" run sessions
```

On a fresh installation, expect `[]` and `{"sessions":[]}`.

### 2. Link the skills

Link the three [user skills](https://developers.openai.com/codex/skills/)
from the example. Check existing entries before replacing any links.

```sh
mkdir -p "$HOME/.agents/skills"
for skill in knowledge recall knowledge-recovery; do
  target="$HOME/.agents/skills/$skill"
  if [ -e "$target" ] || [ -L "$target" ]; then
    echo "Already exists, check $target"
  else
    ln -s "$example/skills/$skill" "$target"
  fi
done
```

Link the skill directories as shown. Codex can skip a symlinked `SKILL.md`
file. The example's [knowledge skill](skills/knowledge/SKILL.md) uses XM's
shared guidance with this adapter's database and backup policy.
For guidance on when to use the graph, see the optional
[persistent instructions](../../docs/agent-setup.md#4-offer-persistent-instructions).

### 3. Register the hooks

Print the absolute path with `echo "$example"`. Replace both occurrences
of `/absolute/path/to/examples/codex` below with that path. Merge these
entries into `$CODEX_HOME/hooks.json` (normally `~/.codex/hooks.json`).
Register each event once and preserve unrelated hooks.

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "npm --silent --prefix \"/absolute/path/to/examples/codex\" run hook",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "npm --silent --prefix \"/absolute/path/to/examples/codex\" run hook",
            "timeout": 30
          }
        ]
      }
    ]
  }
}
```

These [user hooks](https://developers.openai.com/codex/hooks/) apply across
projects. Review and trust the commands using `/hooks` in the CLI or
**Settings > Hooks** in the app. Restart Codex if the hooks or skills
haven't appeared.

### 4. Verify a conversation

Open a new Codex session and check that all three skills are available.
Ask Codex to reply with a distinctive phrase such as `violet lighthouse`.
After the reply completes, run these commands in the same shell as before.

```sh
npm --silent --prefix "$example" run sessions
npm --silent --prefix "$example" run recall -- --include-active "violet lighthouse"
```

Look for the session and a matching exchange. To read the full exchange,
replace `42` with its `spanId`. For a graph source that identifies a Codex
turn, use its `sessionId` and `turnId` instead.

```sh
npm --silent --prefix "$example" run recall -- --span 42
npm --silent --prefix "$example" run recall -- --session "<sessionId>" --turn "<turnId>"
```

During an exchange, Codex can cite the hook's `Current exchange source`
immediately by passing it to the knowledge command as
`--source '{"kind":"conversation","locator":{"source":"codex","sessionId":"…","turnId":"…"}}'`.
After `Stop` ingests the answer, the same reference opens the full span
without another graph write.

In an active thread, ordinary search skips messages still in context.
`--include-active` also lets you search from a terminal outside Codex.

Check `~/.external-memory/debug.jsonl` for a `memory.recalled` event with
`operation` set to `knowledge`. Both `relevant` and `no_match` indicate
successful execution. An empty graph can still yield a relevant interaction.
Compare `previousSpanId` and `suppliedSpanIds` with `result.spanIds` to see
which exchanges Luna received and which it cited.

## Storage and recovery

The [adapter](src/utils.ts) keeps its files under `~/.external-memory/`.

- Keep `knowledge.db` and `interactions.db` together. Replaying transcripts
  can change the interaction IDs referenced by graph revisions.
- The [graph wrapper](src/knowledge/openKnowledgeGraph.ts) snapshots
  `knowledge.db` after applied migrations and successful graph writes.
  It keeps the latest ten snapshots in `backups/`. Back up `interactions.db`
  separately. If a snapshot fails, check whether the write committed before retrying.
- Treat `debug.jsonl` as private. It can contain prompts and responses.

See [knowledge](skills/knowledge/SKILL.md) for graph updates,
[recall](skills/recall/SKILL.md) for transcript queries and
[knowledge recovery](skills/knowledge-recovery/SKILL.md) for restoration.

## Troubleshooting

### A hook fails or leaves no log entry

If a hook reports a failure, check the log. The next `Stop` can catch up
from the last saved offset as long as the transcript is intact. If no log
entry appears, verify the hook path and working directory. After a workspace
rename, a thread can retain the old directory. Fully quit and reopen Codex,
then retry in the same thread.

### Graph writes need approval or recall reports `Could not log recall`

If the Codex sandbox blocks writes to `~/.external-memory`, you can add
the directory to the [writable roots](https://developers.openai.com/codex/config-reference/)
in `~/.codex/config.toml`. This grants **all sandboxed commands** across
projects using this configuration write access to both databases, backups
and logs.

Use your absolute path and merge it with any existing roots. Keep
`sandbox_mode` at the top level and leave your approval policy unchanged.

```toml
sandbox_mode = "workspace-write"

[sandbox_workspace_write]
writable_roots = ["/Users/yourname/.external-memory"]
```

If the directory is missing from the active writable roots, select
**Custom (config.toml)** in the permissions menu below the chat composer.
Ask Codex to create and remove a temporary file in `~/.external-memory`
and repeat the [recall search](#4-verify-a-conversation) inside the sandbox.
Check `debug.jsonl` for a new `memory.recalled` event with `operation` set to
`search`. Recall can return results even when logging fails.
