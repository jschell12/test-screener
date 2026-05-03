const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

class FrameExtractor {
  static isAvailable() {
    try {
      execSync('which ffmpeg', { encoding: 'utf8' });
      return true;
    } catch {
      return false;
    }
  }

  static async extract(movPath, options = {}) {
    if (!FrameExtractor.isAvailable()) {
      throw new Error('ffmpeg is not installed. Run: brew install ffmpeg');
    }

    if (!fs.existsSync(movPath)) {
      throw new Error(`Recording not found: ${movPath}`);
    }

    const maxFrames = options.maxFrames || 20;
    const sceneThreshold = options.sceneThreshold || 0.3;

    // Create frames directory next to the recording
    const basename = path.basename(movPath, path.extname(movPath));
    const framesDir = path.join(path.dirname(movPath), `${basename}-frames`);
    fs.mkdirSync(framesDir, { recursive: true });

    // Try scene detection first
    execSync(
      `ffmpeg -y -i "${movPath}" -vf "select='gt(scene,${sceneThreshold})'" -fps_mode passthrough "${framesDir}/frame_%03d.png"`,
      { encoding: 'utf8', timeout: 30000, stdio: 'pipe' }
    );

    let frames = fs.readdirSync(framesDir)
      .filter(f => f.endsWith('.png'))
      .sort();

    // Fall back to 1fps if scene detection found too few frames
    if (frames.length < 3) {
      for (const f of frames) fs.unlinkSync(path.join(framesDir, f));
      execSync(
        `ffmpeg -y -i "${movPath}" -vf "fps=1" "${framesDir}/frame_%03d.png"`,
        { encoding: 'utf8', timeout: 30000, stdio: 'pipe' }
      );
      frames = fs.readdirSync(framesDir)
        .filter(f => f.endsWith('.png'))
        .sort();
    }

    // Cap at maxFrames — keep evenly spaced subset
    if (frames.length > maxFrames) {
      const step = frames.length / maxFrames;
      const kept = [];
      for (let i = 0; i < maxFrames; i++) {
        kept.push(frames[Math.floor(i * step)]);
      }
      for (const f of frames) {
        if (!kept.includes(f)) fs.unlinkSync(path.join(framesDir, f));
      }
      frames = kept;
    }

    return {
      framesDir,
      frames: frames.map(f => path.join(framesDir, f)),
      count: frames.length,
    };
  }
}

module.exports = { FrameExtractor };
