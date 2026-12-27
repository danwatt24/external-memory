import { createReadStream, mkdirSync } from "node:fs";
import { appendFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import readline from "node:readline";

const storageDirectory = join(homedir(), ".external-memory");

export const storage = {
  knowledge: join(storageDirectory, "knowledge.db"),
  interactions: join(storageDirectory, "interactions.db"),
  backups: join(storageDirectory, "backups"),
  log: join(storageDirectory, "debug.jsonl"),
} as const;

export function ensureStorageDirectory() {
  mkdirSync(storageDirectory, { recursive: true, mode: 0o700 });
}

export async function readJsonlFromOffset<T>(
  filePath: string,
  startOffset: number,
  cb: (line: T) => void,
) {
  const stream = createReadStream(filePath, {
    start: startOffset,
    encoding: "utf8",
  });

  const lines = readline.createInterface({
    input: stream,
    crlfDelay: Infinity,
  });

  for await (const line of lines) {
    if (line.trim()) {
      cb(JSON.parse(line) as T);
    }
  }

  return stream.bytesRead;
}

export async function logger(log: unknown) {
  if (log instanceof Error) {
    log = {
      name: log.name,
      message: log.message,
      stack: log.stack,
    };
  }
  const entry = JSON.stringify({
    timestamp: new Date().toISOString(),
    event: log,
  });
  ensureStorageDirectory();
  await appendFile(storage.log, `${entry}\n`, "utf8");
}
