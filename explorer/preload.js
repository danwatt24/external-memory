const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("xm", {
  readGraph: () => ipcRenderer.invoke("read-graph"),
  readSpan: (locator) => ipcRenderer.invoke("read-span", locator),
});
