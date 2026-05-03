const { app, BrowserWindow, ipcMain, dialog, nativeImage, shell } = require('electron');
const path = require('path');
const { AppLauncher } = require('./src/app-launcher');
const { MacOSRecorder } = require('./src/recorder-macos');
const { BugReport } = require('./src/bug-report');
const { FrameExtractor } = require('./src/frame-extractor');
const { Analyzer } = require('./src/analyzer');

let controlPanel;
const launcher = new AppLauncher();
const recorder = new MacOSRecorder();
const analyzer = new Analyzer();

function createControlPanel() {
  controlPanel = new BrowserWindow({
    width: 960,
    height: 700,
    title: 'Test Screener',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    alwaysOnTop: false,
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

  ipcMain.handle('launcher:logs', (_e, since) => {
    return launcher.getLogs(since);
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

  // ── Bug Report IPC ──

  ipcMain.handle('report:save', (_e, data) => {
    return BugReport.create(data);
  });

  ipcMain.handle('report:get', (_e, recordingPath) => {
    return BugReport.get(recordingPath);
  });

  ipcMain.handle('report:analyze', async (_e, recordingPath) => {
    const report = BugReport.get(recordingPath);
    if (!report) throw new Error('No report found for this recording');

    const fs = require('fs');
    if (!fs.existsSync(recordingPath)) {
      throw new Error('Recording file not found. The recording may have been too short. Try recording for at least 2-3 seconds.');
    }

    const { frames, framesDir } = await FrameExtractor.extract(recordingPath);
    BugReport.update(recordingPath, { framesDir });

    const sendProgress = (data) => {
      if (controlPanel && !controlPanel.isDestroyed()) {
        controlPanel.webContents.send('analysis:progress', data);
      }
    };

    const logs = launcher.getLogs();

    const result = await analyzer.analyze({
      description: report.description,
      framePaths: frames,
      appName: report.appName,
      appPath: report.appPath,
      logs,
      onProgress: sendProgress,
    });

    BugReport.update(recordingPath, { analysis: result.analysis, sessionId: result.sessionId });
    return result;
  });

  ipcMain.handle('report:follow-up', async (_e, { recordingPath, message, attachRecordingPath }) => {
    const report = BugReport.get(recordingPath);
    if (!report || !report.sessionId) throw new Error('No active analysis session to follow up on');

    let framePaths = [];
    if (attachRecordingPath) {
      const fs = require('fs');
      if (fs.existsSync(attachRecordingPath)) {
        const { frames } = await FrameExtractor.extract(attachRecordingPath);
        framePaths = frames;
      }
    }

    const sendProgress = (data) => {
      if (controlPanel && !controlPanel.isDestroyed()) {
        controlPanel.webContents.send('analysis:progress', data);
      }
    };

    const result = await analyzer.followUp({
      message,
      framePaths,
      sessionId: report.sessionId,
      appPath: report.appPath,
      onProgress: sendProgress,
    });

    // Append follow-up to analysis
    const updatedAnalysis = (report.analysis || '') + '\n\n---\n\n**Follow-up:** ' + message + '\n\n' + result.analysis;
    BugReport.update(recordingPath, { analysis: updatedAnalysis, sessionId: result.sessionId });
    return result;
  });

  ipcMain.handle('recorder:play', (_e, filePath) => {
    return shell.openPath(filePath);
  });

  ipcMain.handle('recorder:delete', (_e, filePath) => {
    const fs = require('fs');
    const path = require('path');
    // Delete .mov
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    // Delete .report.json
    const dir = path.dirname(filePath);
    const basename = path.basename(filePath, path.extname(filePath));
    const reportPath = path.join(dir, `${basename}.report.json`);
    if (fs.existsSync(reportPath)) fs.unlinkSync(reportPath);
    // Delete frames directory
    const framesDir = path.join(dir, `${basename}-frames`);
    if (fs.existsSync(framesDir)) {
      fs.rmSync(framesDir, { recursive: true });
    }
    return true;
  });

  ipcMain.handle('recorder:scan', (_e, directory) => {
    const fs = require('fs');
    const path = require('path');
    const dir = directory || path.join(require('os').homedir(), 'Desktop');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir)
      .filter(f => f.endsWith('.mov'))
      .map(f => {
        const filePath = path.join(dir, f);
        const stat = fs.statSync(filePath);
        const reportPath = path.join(dir, `${path.basename(f, '.mov')}.report.json`);
        const hasReport = fs.existsSync(reportPath);
        let analyzed = false;
        if (hasReport) {
          try {
            const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
            analyzed = !!report.analysis;
          } catch {}
        }
        return {
          path: filePath,
          filename: f,
          duration: 0,
          size: stat.size,
          modified: stat.mtimeMs,
          analyzed,
        };
      })
      .sort((a, b) => b.modified - a.modified);
  });

  ipcMain.handle('report:check-ffmpeg', () => {
    return FrameExtractor.isAvailable();
  });

  if (process.platform === 'darwin' && app.dock) {
    const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png'));
    if (!icon.isEmpty()) {
      app.dock.setIcon(icon);
    }
  }

  createControlPanel();
});

app.on('window-all-closed', () => {
  launcher.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createControlPanel();
});
