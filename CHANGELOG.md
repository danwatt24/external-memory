# Changelog

## 0.3.0 — 2026-12-30

### Added

- Cite an exchange before its final answer is stored. Once ingestion completes,
  use `getResponseSpanByTurn(source, turnId)` or
  `xm --db <path> recall --source <kind> --session <id> --turn <id>` to read it.
  Existing span ID citations still work.
- Added checks to the agent setup guide for verifying Knowledge Graph and
  Interaction Recall independently.

## 0.2.1 — 2026-12-26

### Changed

- The agent setup guide now offers to save instructions for consulting
  and maintaining the graph across sessions.
- Expanded npm keywords to help people find the package.

## 0.2.0 — 2026-12-26

### Added

- Introduced Interaction Recall as a separate SQLite module. Ingest ordered
  messages, track progress with transactional cursors, and control which
  messages are eligible for recall.
- Search conversations, list sessions, and reconstruct exchanges through
  the library or the `recall` and `sessions` commands in `xm`.
- Added guidance for diagnosing blocked graph writes and backup failures.

## 0.1.1 — 2026-12-25

### Changed

- Updated package links to point to the renamed `external-memory` repository.

## 0.1.0 — 2026-12-25

### Added

- Released the SQLite Knowledge Graph library and `xm` CLI. Topics point to
  their current conclusion while revisions preserve earlier reasoning.
  Entities, topics, and revisions can each cite multiple sources.
- Included database migrations, explicit backups, and a knowledge skill
  for agents.
