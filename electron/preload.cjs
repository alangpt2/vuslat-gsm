const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vsApp', {
  desktop: true,
  minimize: () => ipcRenderer.invoke('win:minimize'),
  toggleMax: () => ipcRenderer.invoke('win:toggleMax'),
  close: () => ipcRenderer.invoke('win:close'),
  isMax: () => ipcRenderer.invoke('win:isMax'),
  info: () => ipcRenderer.invoke('app:info'),
  openDataDir: () => ipcRenderer.invoke('app:openDataDir'),
  onMaxChange: (cb) => ipcRenderer.on('win:max', (_e, v) => cb(v)),
});
