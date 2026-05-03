const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class BugReport {
  static create({ description, appName, appPath, recordingPath, duration }) {
    const report = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      description,
      appName,
      appPath,
      recordingPath,
      duration,
      framesDir: null,
      analysis: null,
      sessionId: null,
    };

    const reportPath = BugReport._reportPath(recordingPath);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    return { ...report, reportPath };
  }

  static get(recordingPath) {
    const reportPath = BugReport._reportPath(recordingPath);
    if (!fs.existsSync(reportPath)) return null;
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    return { ...report, reportPath };
  }

  static update(recordingPath, updates) {
    const reportPath = BugReport._reportPath(recordingPath);
    if (!fs.existsSync(reportPath)) throw new Error('Report not found');
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    Object.assign(report, updates);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    return { ...report, reportPath };
  }

  static list(directory) {
    if (!fs.existsSync(directory)) return [];
    return fs.readdirSync(directory)
      .filter(f => f.endsWith('.report.json'))
      .map(f => {
        const reportPath = path.join(directory, f);
        const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
        return { ...report, reportPath };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  static _reportPath(recordingPath) {
    const dir = path.dirname(recordingPath);
    const basename = path.basename(recordingPath, path.extname(recordingPath));
    return path.join(dir, `${basename}.report.json`);
  }
}

module.exports = { BugReport };
