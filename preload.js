const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('testScreener', {
  // Launcher
  browse: () => ipcRenderer.invoke('launcher:browse'),
  launch: (targetDir) => ipcRenderer.invoke('launcher:launch', targetDir),
  kill: () => ipcRenderer.invoke('launcher:kill'),
  getInfo: () => ipcRenderer.invoke('launcher:info'),
  listWindows: () => ipcRenderer.invoke('launcher:list-windows'),

  // Recorder
  startRecording: (opts) => ipcRenderer.invoke('recorder:start', opts),
  stopRecording: () => ipcRenderer.invoke('recorder:stop'),
  getStatus: () => ipcRenderer.invoke('recorder:status'),
});
