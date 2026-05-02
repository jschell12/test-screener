const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { MacOSRecorder } = require('./recorder-macos');

class AppLauncher {
  constructor() {
    this.childProcess = null;
    this.targetDir = null;
  }

  /**
   * Launch a target Electron app and detect its window.
   * @param {string} targetDir - Path to the target app directory
   * @returns {Promise<{pid: number, windows: Array}>}
   */
  async launch(targetDir) {
    if (this.childProcess) {
      throw new Error('An app is already running. Kill it first.');
    }

    const abs = path.resolve(targetDir);
    const pkg = path.join(abs, 'package.json');
    if (!fs.existsSync(pkg)) {
      throw new Error(`No package.json found in ${abs}`);
    }

    // Snapshot windows before launch
    const beforeWindows = new Set(
      MacOSRecorder.listWindows().map((w) => w.id),
    );

    // Determine how to launch: use npx electron if it's an Electron app
    const pkgJson = JSON.parse(fs.readFileSync(pkg, 'utf8'));
    const hasElectron =
      pkgJson.devDependencies?.electron || pkgJson.dependencies?.electron;
    const startScript = pkgJson.scripts?.start;

    let cmd, args;
    if (hasElectron) {
      cmd = 'npx';
      args = ['electron', '.'];
    } else if (startScript) {
      cmd = 'npm';
      args = ['start'];
    } else {
      throw new Error('Cannot determine how to launch this app (no electron dep or start script)');
    }

    this.childProcess = spawn(cmd, args, {
      cwd: abs,
      stdio: 'ignore',
      detached: false,
      env: { ...process.env },
    });

    this.targetDir = abs;

    this.childProcess.on('error', (err) => {
      console.error('[app-launcher] spawn error:', err.message);
      this.childProcess = null;
    });

    this.childProcess.on('exit', () => {
      this.childProcess = null;
    });

    // Poll for new windows (up to 10 seconds)
    const newWindows = await this._waitForNewWindows(beforeWindows, 10000);

    return {
      pid: this.childProcess?.pid,
      windows: newWindows,
    };
  }

  async _waitForNewWindows(beforeIds, timeoutMs) {
    const start = Date.now();
    const pollInterval = 500;

    while (Date.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, pollInterval));
      const currentWindows = MacOSRecorder.listWindows();
      const newWindows = currentWindows.filter((w) => !beforeIds.has(w.id));
      if (newWindows.length > 0) {
        return newWindows;
      }
    }
    return [];
  }

  /**
   * Refresh the window list (useful if target app opens more windows).
   */
  listWindows() {
    return MacOSRecorder.listWindows();
  }

  /**
   * Kill the spawned app.
   */
  kill() {
    if (!this.childProcess) return false;
    try {
      this.childProcess.kill('SIGTERM');
    } catch {}
    this.childProcess = null;
    this.targetDir = null;
    return true;
  }

  isRunning() {
    return this.childProcess !== null;
  }

  getInfo() {
    return {
      running: this.isRunning(),
      pid: this.childProcess?.pid || null,
      targetDir: this.targetDir,
    };
  }
}

module.exports = { AppLauncher };
