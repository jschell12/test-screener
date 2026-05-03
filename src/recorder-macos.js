const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

class MacOSRecorder {
  constructor() {
    this.process = null;
    this.outputPath = null;
    this.startTime = null;
  }

  static isAvailable() {
    return process.platform === 'darwin';
  }

  static listWindows() {
    if (!MacOSRecorder.isAvailable()) return [];
    try {
      const output = execSync(`swift -e '
import CoreGraphics
let windows = CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID) as? [[String: Any]] ?? []
for w in windows {
  guard let name = w["kCGWindowOwnerName"] as? String,
        let id = w["kCGWindowNumber"] as? Int,
        let layer = w["kCGWindowLayer"] as? Int,
        layer == 0 else { continue }
  let title = w["kCGWindowName"] as? String ?? ""
  print("\\(id)\\t\\(name)\\t\\(title)")
}
'`, { encoding: 'utf8', timeout: 5000 });
      return output
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const [id, name, title] = line.split('\t');
          return { id: parseInt(id, 10), name, title: title || '', type: 'window' };
        });
    } catch {
      return [];
    }
  }

  start(options = {}) {
    if (this.process) throw new Error('Already recording');
    if (!MacOSRecorder.isAvailable()) throw new Error('macOS backend not available');

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const outputDir = options.outputDir || path.join(os.homedir(), 'Desktop');
    this.outputPath = path.join(outputDir, `recording-${timestamp}.mov`);

    const args = ['-v', '-l', String(options.windowId), this.outputPath];

    this.process = spawn('screencapture', args);
    this.startTime = Date.now();

    this.process.on('error', (err) => {
      console.error('[recorder] error:', err.message);
      this.process = null;
    });

    this.process.on('exit', () => {
      this.process = null;
    });

    return { outputPath: this.outputPath };
  }

  stop() {
    if (!this.process) return null;
    const duration = (Date.now() - this.startTime) / 1000;
    const outputPath = this.outputPath;

    return new Promise((resolve) => {
      const proc = this.process;
      this.process = null;
      this.outputPath = null;
      this.startTime = null;

      proc.on('exit', () => {
        setTimeout(() => {
          const fileExists = fs.existsSync(outputPath) &&
            fs.statSync(outputPath).size > 0;
          resolve(fileExists ? { path: outputPath, duration } : null);
        }, 500);
      });

      // SIGINT tells screencapture to finalize the file
      proc.kill('SIGINT');

      // Safety timeout
      setTimeout(() => {
        try { proc.kill('SIGKILL'); } catch {}
        const fileExists = fs.existsSync(outputPath) &&
          fs.statSync(outputPath).size > 0;
        resolve(fileExists ? { path: outputPath, duration } : null);
      }, 5000);
    });
  }

  getStatus() {
    return {
      recording: this.process !== null,
      duration: this.startTime ? (Date.now() - this.startTime) / 1000 : 0,
      outputPath: this.outputPath,
      backend: 'ffmpeg-avfoundation',
    };
  }
}

module.exports = { MacOSRecorder };
