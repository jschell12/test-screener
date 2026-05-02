const { spawn, execSync } = require('child_process');
const path = require('path');
const os = require('os');

class MacOSRecorder {
  constructor() {
    this.process = null;
    this.outputPath = null;
    this.startTime = null;
    this.paused = false;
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
    const ext = 'mov';
    this.outputPath = path.join(outputDir, `recording-${timestamp}.${ext}`);

    const args = ['-v'];
    if (options.audio) args.push('-g');
    if (options.showClicks) args.push('-k');
    if (options.maxDuration) args.push('-V', String(options.maxDuration));
    if (options.windowId) args.push('-l', String(options.windowId));
    args.push(this.outputPath);

    this.process = spawn('screencapture', args);
    this.startTime = Date.now();
    this.paused = false;

    this.process.on('error', (err) => {
      console.error('[screen-recorder:macos] error:', err.message);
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
    this.process.kill('SIGTERM');
    this.process = null;
    const result = { path: this.outputPath, duration };
    this.outputPath = null;
    this.startTime = null;
    return result;
  }

  getStatus() {
    return {
      recording: this.process !== null,
      paused: this.paused,
      duration: this.startTime ? (Date.now() - this.startTime) / 1000 : 0,
      outputPath: this.outputPath,
      backend: 'macos',
    };
  }
}

module.exports = { MacOSRecorder };
