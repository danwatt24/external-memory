import { KnowledgeGraph } from "external-memory";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { ensureStorageDirectory, storage } from "../utils";

export async function openKnowledgeGraph() {
  ensureStorageDirectory();
  const graph = new KnowledgeGraph(storage.knowledge);

  async function backup() {
    const directory = storage.backups;
    await mkdir(directory, { recursive: true });
    await graph.backup(join(directory, `knowledge-${Date.now()}-${randomUUID()}.db`));

    const snapshots = (await readdir(directory))
      .filter((name) => /^knowledge-\d{13}-[\da-f-]{36}\.db$/.test(name))
      .sort();
    for (const name of snapshots.slice(0, -10)) {
      await rm(join(directory, name), { force: true });
    }
  }

  if (graph.migrate()) await backup();
  return { graph, backup };
}
