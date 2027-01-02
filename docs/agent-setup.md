# Set up External Memory for an agent

Set up only the modules the user requests. For the Knowledge Graph (KG),
follow steps 1–4. For Interaction Recall (IR), use the host's adapter or
follow the [ingestion guide](interaction-recall.md#ingestion). The CLI can
search conversations, but recording them requires a host integration.
Verify the requested setup in step 5.

## 1. Check what already exists

Identify the host agent, its supported skill locations and the requested
scope. Check for an installed `knowledge` skill, a configured command and
an existing graph. Follow symlinks to understand which package owns them.

If an expected database is missing or two configurations conflict, resolve
that with the user before opening either path. Even a read can create or
migrate a database. Before using a 0.4 CLI with a 0.3 graph, follow the
[upgrade guide](usage.md#upgrading-from-03) and check that all clients
sharing that database support edges.

Check the host's instructions and write permissions for the graph and any
automatic backups. A rule such as “do not modify files during discussions”
can also block SQLite writes. If that conflicts with the user's intent,
propose an exception limited to routine graph writes and automatic
backups. Preserve restrictions on project edits and the skill's confirmation
rules. Get the user's approval before changing host instructions.

If the host supplies a command and database, keep its backup policy. Reuse
the installed skill or register the bundled skill with that command as in
step 3, then go to step 4. Reuse a working standalone setup the same way.

## 2. Prepare the standalone CLI

Reuse a working installation if available. Check `node --version` and
`npm --version`. The CLI requires Node.js 22.18+ on the 22.x line or 24.2+.
For a new install, choose a persistent user-owned directory such as
`~/.local/share/external-memory`.

```sh
npm install --prefix "$HOME/.local/share/external-memory" external-memory
"$HOME/.local/share/external-memory/node_modules/.bin/xm" --db :memory: entities
```

Expect `[]`. This checks the CLI, SQLite and migrations without creating
personal data. The package root is `node_modules/external-memory` under that
prefix. If the user prefers a source checkout, follow the
[build instructions](development.md#build-and-test) and use
`node "/absolute/path/to/checkout/dist/cli.js"` instead.

## 3. Connect the skill to the graph

For standalone use, honor the user's preferred database path. For a new
personal graph, suggest `~/.external-memory/knowledge.db`. Expand it to an
absolute path and create its parent directory. Keep data outside repositories,
package directories and temporary caches.

Install [the bundled skill](../skills/knowledge/SKILL.md) from the package
root using the host's supported mechanism. For a host that loads skills, copy
`skills/knowledge/` into its user skills directory. Preserve existing skills
and local edits. In a **new installed copy**, replace the command selection
instructions under `Choose the command` with the actual command prefix for
this machine. Keep the recovery guidance and the rest of the skill intact.
For example, adapt these paths and quoting to the user's environment.

```sh
"/absolute/path/to/node_modules/.bin/xm" --db "/absolute/path/to/knowledge.db"
```

The skill uses `knowledge` as shorthand for that prefix. If the host has no
skill support, give the user the command and skill path for manual use.
Explain any host restrictions or reload needed for discovery.

## 4. Offer persistent instructions

If the host supports persistent instructions such as `AGENTS.md`, offer to
add the following guidance for the requested scope. Skip anything already
covered and get the user's approval before editing.

> Use the knowledge skill to check the graph before relying on assumptions
> about prior context. Skip lookups for self-contained tasks.
>
> Use the skill to preserve lasting preferences, decisions and their rationale,
> corrections, and changes in understanding, even when no code changes.
> Follow the skill's confirmation rules. Skip routine updates, one-off choices,
> and duplicates.
>
> If a lookup misses something or the user repeats context, consider whether
> saving it would prevent the same gap next time.

## 5. Verify and report

Run the checks that apply to this setup. Use temporary databases for
synthetic records and keep test data out of the user's databases.

### Knowledge Graph

- [ ] From outside the installation directory, run the configured command
      with `entities`. This creates a new graph if needed and applies
      migrations. Check the file path and run it again to verify the result.
- [ ] Confirm the host discovers the `knowledge` skill if it supports skills.
- [ ] In a temporary graph, connect two entities with an edge. Revise the
      edge twice. Verify both endpoints find the same directed edge and
      its first revision remains accessible after the second becomes current.
- [ ] If automatic backups are configured, verify a qualifying write creates
      a snapshot. The standalone CLI does not create backups automatically.

### Interaction Recall

- [ ] Trigger capture through the host and confirm the adapter records the
      exchange in source order. If using hooks, check that they are enabled
      and approved where required.
- [ ] Check that the cursor advances by the bytes consumed. Repeat capture
      without new input and verify the cursor stays put and no messages repeat.
- [ ] Search for a distinctive phrase in a new message. With its session
      active, it should match only after the host marks it
      [eligible](interaction-recall.md#eligibility). With a different session
      active, IR can match it even before that change.
- [ ] Open the matching span and compare it with the original exchange.
      [Full spans](interaction-recall.md#retrieval) can include ineligible
      messages around a match.

### Host integration

- [ ] After restarting the host, open a session in a different working
      directory and verify the agent can reach the same databases.
- [ ] Check where the host reports a failed command or hook.
- [ ] If the graph cites conversations, follow a revision's source back to
      the original exchange in IR.

Report the configured commands, database and skill locations, which checks
passed or failed, and anything still unverified. If a restart, approval or
host event is pending, explain how to finish that check.
