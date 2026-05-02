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
const outputPath = document.getElementById('output-path');

let durationInterval = null;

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

    // Populate windows
    populateWindows(result.windows);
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
    outputPath.textContent = result.outputPath;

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

  const result = await window.testScreener.stopRecording();
  btnRecord.disabled = false;
  btnStop.disabled = true;

  if (result) {
    recordStatus.textContent = 'Stopped';
    outputPath.textContent = `Saved: ${result.path} (${result.duration.toFixed(1)}s)`;
  } else {
    recordStatus.textContent = 'No recording';
  }
});
