const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('testScreener', {
  // Launcher
  browse: () => ipcRenderer.invoke('launcher:browse'),
  launch: (targetDir) => ipcRenderer.invoke('launcher:launch', targetDir),
  kill: () => ipcRenderer.invoke('launcher:kill'),
  getInfo: () => ipcRenderer.invoke('launcher:info'),
  listWindows: () => ipcRenderer.invoke('launcher:list-windows'),
  getLogs: (since) => ipcRenderer.invoke('launcher:logs', since),

  // Recorder
  startRecording: (opts) => ipcRenderer.invoke('recorder:start', opts),
  stopRecording: () => ipcRenderer.invoke('recorder:stop'),
  getStatus: () => ipcRenderer.invoke('recorder:status'),
  playRecording: (filePath) => ipcRenderer.invoke('recorder:play', filePath),
  deleteRecording: (filePath) => ipcRenderer.invoke('recorder:delete', filePath),
  scanRecordings: (directory) => ipcRenderer.invoke('recorder:scan', directory),

  // Bug Reports
  saveReport: (data) => ipcRenderer.invoke('report:save', data),
  getReport: (recordingPath) => ipcRenderer.invoke('report:get', recordingPath),
  analyzeReport: (recordingPath) => ipcRenderer.invoke('report:analyze', recordingPath),
  followUpReport: (data) => ipcRenderer.invoke('report:follow-up', data),
  checkFfmpeg: () => ipcRenderer.invoke('report:check-ffmpeg'),
  onAnalysisProgress: (cb) => ipcRenderer.on('analysis:progress', (_e, data) => cb(data)),
});
