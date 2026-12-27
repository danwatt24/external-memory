import { InteractionRecall } from "external-memory";
import { ensureStorageDirectory, storage } from "./utils";

export function openInteractionRecall() {
  ensureStorageDirectory();
  const ir = new InteractionRecall(storage.interactions);
  ir.migrate();
  return ir;
}

export function codexSource(sessionId: string) {
  return { kind: "codex", sessionId };
}
