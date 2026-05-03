// ── DOM ──
const appPathInput = document.getElementById('app-path');
const btnBrowse = document.getElementById('btn-browse');
const btnLaunch = document.getElementById('btn-launch');
const btnKill = document.getElementById('btn-kill');
const launchStatus = document.getElementById('launch-status');

const windowSelect = document.getElementById('window-select');
const btnRefreshWindows = document.getElementById('btn-refresh-windows');

const btnRecord = document.getElementById('btn-record');
const btnStop = document.getElementById('btn-stop');
const recordStatus = document.getElementById('record-status');
const durationText = document.getElementById('duration-text');
const segmentsList = document.getElementById('segments-list');

// Bug report DOM
const reportPlaceholder = document.getElementById('report-placeholder');
const reportContent = document.getElementById('report-content');
const reportSegmentName = document.getElementById('report-segment-name');
const reportDescription = document.getElementById('report-description');
const btnAnalyze = document.getElementById('btn-analyze');
const analysisStatus = document.getElementById('analysis-status');
const tokenUsage = document.getElementById('token-usage');
const analysisResult = document.getElementById('analysis-result');

// Follow-up DOM
const followUpPanel = document.getElementById('follow-up-panel');
const attachSegment = document.getElementById('attach-segment');
const followUpMessage = document.getElementById('follow-up-message');
const btnFollowUp = document.getElementById('btn-follow-up');

let durationInterval = null;
let segments = []; // {path, duration, filename, analyzed}
let selectedSegment = null;
let totalTokens = { input: 0, output: 0 };
let activeFilter = 'pending';

// ── Resizable panel divider ──
const panelDivider = document.getElementById('panel-divider');
const panelLeft = document.querySelector('.panel-left');
let isResizing = false;

panelDivider.addEventListener('mousedown', (e) => {
  isResizing = true;
  document.body.style.cursor = 'col-resize';
  document.body.style.userSelect = 'none';
  e.preventDefault();
});

document.addEventListener('mousemove', (e) => {
  if (!isResizing) return;
  const newWidth = Math.max(240, Math.min(e.clientX, 600));
  panelLeft.style.width = newWidth + 'px';
});

document.addEventListener('mouseup', () => {
  if (isResizing) {
    isResizing = false;
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }
});

// ── Load existing recordings from Desktop ──
(async () => {
  const existing = await window.testScreener.scanRecordings();
  for (const rec of existing) {
    segments.push({
      path: rec.path,
      duration: rec.duration,
      filename: rec.filename,
      analyzed: rec.analyzed,
      modified: rec.modified,
    });
  }
  renderSegments();
  updateAttachDropdown();
})();

// ── Analysis Progress ──
window.testScreener.onAnalysisProgress((data) => {
  if (data.type === 'text') {
    analysisResult.textContent += '\n' + data.message;
  } else if (data.type === 'tool') {
    analysisResult.textContent += '\n> ' + data.message;
  }
  analysisResult.scrollTop = analysisResult.scrollHeight;
});

// ── Filters ──
document.querySelectorAll('.filter-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    activeFilter = pill.dataset.filter;
    renderSegments();
  });
});

// ── Browse ──
btnBrowse.addEventListener('click', async () => {
  const dir = await window.testScreener.browse();
  if (dir) appPathInput.value = dir;
});

// ── Launch ──
btnLaunch.addEventListener('click', async () => {
  const targetDir = appPathInput.value.trim();
  if (!targetDir) {
    launchStatus.textContent = 'Enter a path first';
    return;
  }

  btnLaunch.disabled = true;
  launchStatus.textContent = 'Launching...';

  try {
    const result = await window.testScreener.launch(targetDir);
    launchStatus.textContent = `Running (PID ${result.pid})`;
    btnKill.disabled = false;
    populateWindows(result.windows);

    // Auto-start recording
    const windowId = result.windows.length ? result.windows[0].id : null;
    if (windowId) {
      windowSelect.value = windowId;
      btnRecord.disabled = true;
      btnStop.disabled = false;
      const recResult = await window.testScreener.startRecording({ windowId });
      recordStatus.textContent = 'Recording';
      const startTime = Date.now();
      durationInterval = setInterval(() => {
        durationText.textContent = `${((Date.now() - startTime) / 1000).toFixed(1)}s`;
      }, 100);
    }
  } catch (err) {
    launchStatus.textContent = `Error: ${err.message}`;
    btnLaunch.disabled = false;
  }
});

// ── Kill ──
btnKill.addEventListener('click', async () => {
  await window.testScreener.kill();
  launchStatus.textContent = 'Stopped';
  btnLaunch.disabled = false;
  btnKill.disabled = true;
  windowSelect.innerHTML = '<option value="">No windows</option>';
});

// ── Windows ──
function populateWindows(windows) {
  windowSelect.innerHTML = '';
  if (!windows.length) {
    windowSelect.innerHTML = '<option value="">No windows detected</option>';
    return;
  }
  for (const w of windows) {
    const opt = document.createElement('option');
    opt.value = w.id;
    opt.textContent = `${w.name}${w.title ? ' — ' + w.title : ''} (id: ${w.id})`;
    windowSelect.appendChild(opt);
  }
}

btnRefreshWindows.addEventListener('click', async () => {
  const windows = await window.testScreener.listWindows();
  populateWindows(windows);
});

// ── Segments ──
function addSegment(path, duration) {
  const filename = path.split('/').pop();
  // Don't add duplicates
  if (segments.some(s => s.path === path)) return;
  const seg = { path, duration, filename, analyzed: false, modified: Date.now() };
  segments.unshift(seg); // newest first
  renderSegments();
  updateAttachDropdown();
}

function renderSegments() {
  segmentsList.innerHTML = '';
  const filtered = segments.filter(seg => {
    if (activeFilter === 'pending') return !seg.analyzed;
    if (activeFilter === 'analyzed') return seg.analyzed;
    return true;
  });

  for (const seg of filtered) {
    const row = document.createElement('div');
    row.className = 'segment-row' + (selectedSegment === seg ? ' selected' : '');

    const dot = document.createElement('span');
    dot.className = 'segment-dot ' + (seg.analyzed ? 'analyzed' : 'pending');

    const name = document.createElement('span');
    name.className = 'segment-name';
    name.textContent = `${seg.filename} (${seg.duration.toFixed(1)}s)`;

    const actions = document.createElement('span');
    actions.className = 'segment-actions';

    const playBtn = document.createElement('button');
    playBtn.className = 'segment-btn';
    playBtn.textContent = '▶';
    playBtn.title = 'Play';
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.testScreener.playRecording(seg.path);
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'segment-btn delete';
    deleteBtn.textContent = '✕';
    deleteBtn.title = 'Delete';
    deleteBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.testScreener.deleteRecording(seg.path);
      segments = segments.filter(s => s !== seg);
      if (selectedSegment === seg) {
        selectedSegment = null;
        reportPlaceholder.style.display = 'block';
        reportContent.style.display = 'none';
      }
      renderSegments();
      updateAttachDropdown();
    });

    actions.appendChild(playBtn);
    actions.appendChild(deleteBtn);

    row.appendChild(dot);
    row.appendChild(name);
    row.appendChild(actions);
    row.addEventListener('click', () => selectSegment(seg));
    segmentsList.appendChild(row);
  }
}

function updateAttachDropdown() {
  attachSegment.innerHTML = '<option value="">No recording attached</option>';
  for (const seg of segments.filter(s => !s.analyzed)) {
    const opt = document.createElement('option');
    opt.value = seg.path;
    opt.textContent = seg.filename;
    attachSegment.appendChild(opt);
  }
}

function selectSegment(seg) {
  selectedSegment = seg;
  renderSegments();

  if (!seg) {
    reportPlaceholder.style.display = 'block';
    reportContent.style.display = 'none';
    return;
  }

  reportPlaceholder.style.display = 'none';
  reportContent.style.display = 'block';
  reportSegmentName.textContent = seg.filename;
  reportDescription.value = '';
  analysisResult.textContent = '';
  analysisStatus.textContent = '';
  tokenUsage.textContent = '';
  followUpPanel.style.display = 'none';
  totalTokens = { input: 0, output: 0 };

  window.testScreener.getReport(seg.path).then(report => {
    if (report) {
      reportDescription.value = report.description || '';
      if (report.analysis) {
        analysisResult.textContent = report.analysis;
        if (report.sessionId) {
          followUpPanel.style.display = 'block';
        }
      }
    }
  });
}

function showTokens(tokens) {
  totalTokens.input += tokens.input;
  totalTokens.output += tokens.output;
  const fmt = n => n.toLocaleString();
  tokenUsage.textContent = `Tokens: ${fmt(tokens.input)} in / ${fmt(tokens.output)} out (total: ${fmt(totalTokens.input)} in / ${fmt(totalTokens.output)} out)`;
}

// ── Analyze ──
btnAnalyze.addEventListener('click', async () => {
  if (!selectedSegment) return;

  const description = reportDescription.value.trim();
  if (!description) {
    analysisStatus.textContent = 'Enter a description first';
    return;
  }

  const appPath = appPathInput.value.trim();
  const appName = windowSelect.options[windowSelect.selectedIndex]?.textContent || 'Unknown';

  await window.testScreener.saveReport({
    description,
    appName,
    appPath,
    recordingPath: selectedSegment.path,
    duration: selectedSegment.duration,
  });

  btnAnalyze.disabled = true;
  analysisStatus.textContent = 'Extracting frames and analyzing...';
  analysisResult.textContent = '';
  tokenUsage.textContent = '';
  totalTokens = { input: 0, output: 0 };

  try {
    const result = await window.testScreener.analyzeReport(selectedSegment.path);
    analysisResult.textContent += '\n\n' + result.analysis;
    analysisStatus.textContent = 'Analysis complete';
    showTokens(result.tokens);
    followUpPanel.style.display = 'block';
    followUpMessage.value = '';

    // Mark as analyzed
    selectedSegment.analyzed = true;
    renderSegments();
  } catch (err) {
    analysisStatus.textContent = `Error: ${err.message}`;
  } finally {
    btnAnalyze.disabled = false;
  }
});

// ── Follow Up ──
btnFollowUp.addEventListener('click', async () => {
  if (!selectedSegment) return;

  const message = followUpMessage.value.trim();
  if (!message) {
    analysisStatus.textContent = 'Enter a follow-up message';
    return;
  }

  btnFollowUp.disabled = true;
  analysisStatus.textContent = 'Sending follow-up...';

  try {
    const result = await window.testScreener.followUpReport({
      recordingPath: selectedSegment.path,
      message,
      attachRecordingPath: attachSegment.value || null,
    });

    analysisResult.textContent += '\n\n---\n\nYou: ' + message + '\n\nClaude: ' + result.analysis;
    analysisResult.scrollTop = analysisResult.scrollHeight;
    analysisStatus.textContent = 'Follow-up complete';
    showTokens(result.tokens);

    // Mark attached recording as analyzed
    const attachedPath = attachSegment.value;
    if (attachedPath) {
      const attachedSeg = segments.find(s => s.path === attachedPath);
      if (attachedSeg) {
        attachedSeg.analyzed = true;
        renderSegments();
        updateAttachDropdown();
      }
    }

    followUpMessage.value = '';
    attachSegment.value = '';
  } catch (err) {
    analysisStatus.textContent = `Error: ${err.message}`;
  } finally {
    btnFollowUp.disabled = false;
  }
});

// ── Record ──
btnRecord.addEventListener('click', async () => {
  const windowId = parseInt(windowSelect.value, 10);
  if (!windowId) {
    recordStatus.textContent = 'Select a window first';
    return;
  }

  btnRecord.disabled = true;
  btnStop.disabled = false;

  try {
    const result = await window.testScreener.startRecording({ windowId });
    recordStatus.textContent = 'Recording';

    const startTime = Date.now();
    durationInterval = setInterval(() => {
      durationText.textContent = `${((Date.now() - startTime) / 1000).toFixed(1)}s`;
    }, 100);
  } catch (err) {
    recordStatus.textContent = `Error: ${err.message}`;
    btnRecord.disabled = false;
    btnStop.disabled = true;
  }
});

// ── Stop ──
btnStop.addEventListener('click', async () => {
  clearInterval(durationInterval);
  recordStatus.textContent = 'Saving...';

  const result = await window.testScreener.stopRecording();
  btnRecord.disabled = false;
  btnStop.disabled = true;

  if (result) {
    recordStatus.textContent = 'Idle';
    durationText.textContent = '0.0s';
    addSegment(result.path, result.duration);
  } else {
    recordStatus.textContent = 'Failed — try longer';
  }
});
