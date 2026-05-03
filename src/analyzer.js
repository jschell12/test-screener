const { spawn } = require('child_process');

class Analyzer {
  _formatProgress(line) {
    let data;
    try {
      data = JSON.parse(line);
    } catch {
      return null;
    }

    if (data.type === 'assistant' && data.message?.content) {
      const texts = data.message.content
        .filter(c => c.type === 'text')
        .map(c => c.text);
      if (texts.length) return { type: 'text', message: texts.join('\n') };
    }

    if (data.type === 'tool_use') {
      const name = data.tool || data.name || '';
      const input = data.input || {};
      if (name === 'Read') return { type: 'tool', message: `Reading ${input.file_path || ''}...` };
      if (name === 'Edit') return { type: 'tool', message: `Editing ${input.file_path || ''}...` };
      if (name === 'Write') return { type: 'tool', message: `Writing ${input.file_path || ''}...` };
      if (name === 'Glob') return { type: 'tool', message: `Searching for ${input.pattern || ''}...` };
      if (name === 'Grep') return { type: 'tool', message: `Searching for "${input.pattern || ''}"...` };
      if (name === 'Bash') return { type: 'tool', message: `Running: ${(input.command || '').slice(0, 80)}...` };
      return { type: 'tool', message: `${name}...` };
    }

    if (data.type === 'result') {
      const usage = data.usage || {};
      return {
        type: 'result',
        result: data.result || '',
        sessionId: data.session_id || null,
        tokens: {
          input: usage.input_tokens || 0,
          output: usage.output_tokens || 0,
        },
      };
    }

    return null;
  }

  _run(args, onProgress) {
    return new Promise((resolve, reject) => {
      const proc = spawn('claude', args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let buffer = '';
      let stderrBuf = '';
      let finalResult = null;

      proc.stderr.on('data', (chunk) => { stderrBuf += chunk.toString(); });

      proc.stdout.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line in buffer

        for (const line of lines) {
          if (!line.trim()) continue;
          const parsed = this._formatProgress(line);
          if (!parsed) continue;

          if (parsed.type === 'result') {
            finalResult = parsed;
          } else if (onProgress) {
            onProgress(parsed);
          }
        }
      });

      proc.on('error', (err) => reject(err));

      proc.on('close', (code) => {
        // Process remaining buffer
        if (buffer.trim()) {
          const parsed = this._formatProgress(buffer.trim());
          if (parsed?.type === 'result') finalResult = parsed;
          else if (parsed && onProgress) onProgress(parsed);
        }

        if (finalResult) {
          resolve({
            analysis: finalResult.result,
            sessionId: finalResult.sessionId,
            tokens: finalResult.tokens,
          });
        } else {
          console.error('[analyzer] stderr:', stderrBuf);
          reject(new Error(`Claude exited with code ${code}: ${stderrBuf.slice(0, 500) || 'no output'}`));
        }
      });

      // Safety timeout
      setTimeout(() => {
        try { proc.kill('SIGTERM'); } catch {}
        reject(new Error('Analysis timed out after 5 minutes'));
      }, 300000);
    });
  }

  async analyze({ description, framePaths, appName, appPath, logs, onProgress }) {
    const frameList = framePaths
      .map((fp, i) => `Frame ${i + 1}: ${fp}`)
      .join('\n');

    const promptParts = [
      `You are a QA engineer examining sequential frames extracted from a screen recording of an Electron application called "${appName}".`,
      `The frames are in chronological order. Read each image file listed below using the Read tool.`,
      ``,
      `Bug description from tester: "${description}"`,
      ``,
      `Frame files to read and analyze:`,
      frameList,
    ];

    if (logs && logs.length) {
      const logLines = logs.slice(-200).map(l => {
        const ts = new Date(l.timestamp).toISOString().slice(11, 23);
        return `[${ts}] [${l.stream}] ${l.line}`;
      }).join('\n');
      promptParts.push(
        ``,
        `Application console logs (most recent ${Math.min(logs.length, 200)} lines):`,
        '```',
        logLines,
        '```',
      );
    }

    promptParts.push(
      ``,
      `The application source code is located at: ${appPath}`,
      ``,
      `1. Read each frame image file and analyze the visual evidence.`,
      `2. Review the application logs for errors, warnings, or stack traces.`,
      `3. Search the codebase to find the relevant source code causing the issue.`,
      `4. Fix the issues you find. Explain what you changed and why.`,
    );

    const prompt = promptParts.join('\n');

    const args = [
      '-p', prompt,
      '--output-format', 'stream-json', '--verbose',
      '--allowedTools', 'Read,Edit,Write,Bash,Glob,Grep',
      '--dangerously-skip-permissions',
    ];
    if (appPath) args.push('--add-dir', appPath);

    return this._run(args, onProgress);
  }

  async followUp({ message, framePaths, sessionId, appPath, onProgress }) {
    const parts = [];

    if (framePaths && framePaths.length) {
      const frameList = framePaths
        .map((fp, i) => `New frame ${i + 1}: ${fp}`)
        .join('\n');
      parts.push(`Here are new frames from a follow-up recording. Read each image file using the Read tool.\n\n${frameList}`);
    }

    parts.push(message);

    const args = [
      '-p', parts.join('\n\n'),
      '--output-format', 'stream-json', '--verbose',
      '--allowedTools', 'Read,Edit,Write,Bash,Glob,Grep',
      '--dangerously-skip-permissions',
      '--resume', sessionId,
    ];
    if (appPath) args.push('--add-dir', appPath);

    return this._run(args, onProgress);
  }
}

module.exports = { Analyzer };
