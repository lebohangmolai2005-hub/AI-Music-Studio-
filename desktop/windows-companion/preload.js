const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('amhDesktop', {
  getState: () => ipcRenderer.invoke('get-state'),
  chooseMusicDir: () => ipcRenderer.invoke('choose-music-dir'),
  saveConnection: (payload) => ipcRenderer.invoke('save-connection', payload),
  createFolder: (relFolder) => ipcRenderer.invoke('create-folder', relFolder),
  openExplorer: (relFolder) => ipcRenderer.invoke('open-explorer', relFolder),
  listFiles: () => ipcRenderer.invoke('list-files'),
  moveFile: (payload) => ipcRenderer.invoke('move-file', payload),
  renameFile: (payload) => ipcRenderer.invoke('rename-file', payload),
  findDuplicates: () => ipcRenderer.invoke('find-duplicates'),
  exportM3u: (folderName) => ipcRenderer.invoke('export-m3u', folderName),
  createZip: (folderName) => ipcRenderer.invoke('create-zip', folderName),
  pollCommands: () => ipcRenderer.invoke('poll-commands'),
});
