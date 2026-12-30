const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("xm", {
  readGraph: () => ipcRenderer.invoke("read-graph"),
  readRevisions: (topicId) => ipcRenderer.invoke("read-revisions", topicId),
  readSpan: (id) => ipcRenderer.invoke("read-span", id),
});
