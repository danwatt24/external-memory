const { app, BrowserWindow, ipcMain, shell } = require("electron");
const { existsSync } = require("node:fs");
const { homedir } = require("node:os");
const { join } = require("node:path");

const path = join(homedir(), ".external-memory", "knowledge.db");
const interactionsPath = join(homedir(), ".external-memory", "interactions.db");
let graph;
let recall;

ipcMain.handle("read-span", async (_, { spanId, source, sessionId, turnId }) => {
  if (spanId != null) {
    if (!Number.isSafeInteger(spanId) || spanId < 1) throw new Error("Invalid span ID");
  } else if (![source, sessionId, turnId].every((id) => typeof id === "string" && id)) {
    throw new Error("Missing source, session ID or turn ID");
  }
  if (!existsSync(interactionsPath)) return null;
  const { InteractionRecall } = await import("external-memory");
  recall ??= new InteractionRecall(interactionsPath);
  const span =
    spanId != null
      ? recall.getResponseSpanById(spanId)
      : recall.getResponseSpanByTurn({ kind: source, sessionId }, turnId);
  if (!span) return { unresolved: true };
  return {
    id: span.id,
    complete: span.complete,
    messages: span.messages.map(({ contentType, content, createdAt }) => ({
      contentType,
      content,
      createdAt,
    })),
  };
});

ipcMain.handle("read-graph", async () => {
  // The host owns database creation and migrations.
  if (!existsSync(path)) return null;
  const { KnowledgeGraph } = await import("external-memory");
  graph ??= new KnowledgeGraph(path);
  return graph.getEntities().map(({ id, name }) => ({
    id,
    name,
    sources: graph.getSources({ entityId: id }),
    topics: graph.getTopics(id).map((topic) => ({
      ...topic,
      sources: graph.getSources({ topicId: topic.id }),
      currentSources:
        topic.currentRevisionId === null
          ? []
          : graph.getSources({ revisionId: topic.currentRevisionId }),
    })),
  }));
});

ipcMain.handle("read-revisions", (_, topicId) => {
  const { currentRevisionId } = graph.getTopic(topicId);
  return graph
    .getRevisions(topicId)
    .reverse()
    .map((revision) => ({
      ...revision,
      current: revision.id === currentRevisionId,
    }));
});

function createWindow() {
  const window = new BrowserWindow({
    width: 1080,
    height: 720,
    minWidth: 780,
    minHeight: 540,
    backgroundColor: "#f8f9fc",
    webPreferences: { preload: join(__dirname, "preload.js") },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.loadFile("index.html");
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
