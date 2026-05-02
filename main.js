const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const { AppLauncher } = require('./src/app-launcher');
const { MacOSRecorder } = require('./src/recorder-macos');

let controlPanel;
const launcher = new AppLauncher();
const recorder = new MacOSRecorder();

function createControlPanel() {
  controlPanel = new BrowserWindow({
    width: 480,
    height: 580,
    title: 'Test Screener',
    alwaysOnTop: true,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  controlPanel.loadFile('index.html');
}

app.whenReady().then(() => {
  // ── Launcher IPC ──

  ipcMain.handle('launcher:browse', async () => {
    const result = await dialog.showOpenDialog(controlPanel, {
      properties: ['openDirectory'],
      title: 'Select Electron App Directory',
    });
    if (result.canceled || !result.filePaths.length) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('launcher:launch', async (_e, targetDir) => {
    return launcher.launch(targetDir);
  });

  ipcMain.handle('launcher:kill', () => {
    return launcher.kill();
  });

  ipcMain.handle('launcher:info', () => {
    return launcher.getInfo();
  });

  ipcMain.handle('launcher:list-windows', () => {
    return launcher.listWindows();
  });

  // ── Recorder IPC ──

  ipcMain.handle('recorder:start', (_e, opts) => {
    return recorder.start(opts);
  });

  ipcMain.handle('recorder:stop', () => {
    return recorder.stop();
  });

  ipcMain.handle('recorder:status', () => {
    return recorder.getStatus();
  });

  createControlPanel();
});

app.on('window-all-closed', () => {
  launcher.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createControlPanel();
});
