const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  play: () => ipcRenderer.invoke("play"),
  addAccount: () => ipcRenderer.invoke("add-account"),
  logout: () => ipcRenderer.invoke("logout"),
  getAccount: () => ipcRenderer.invoke("get-account"),
  getSettings: () => ipcRenderer.invoke("get-settings"),
  saveSetting: (key, value) => ipcRenderer.invoke("save-setting", key, value),
  getMods: () => ipcRenderer.invoke("get-mods"),
  toggleMod: (modName, enabled) => ipcRenderer.invoke("toggle-mod", modName, enabled),
  openModsFolder: () => ipcRenderer.invoke("open-mods-folder"),
  browseFile: () => ipcRenderer.invoke("browse-file"),
  connectToServer: (address) => ipcRenderer.invoke("connect-to-server", address),
  onGameLog: (callback) => ipcRenderer.on('game-log', (event, log) => callback(log))
});