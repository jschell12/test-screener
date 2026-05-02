# test-screener

Container app for launching and screen-recording any Electron app. Point it at an Electron app directory, launch it, and record its window — with zero code changes to the target app.

## How it works

1. **Launch** — spawns the target Electron app as a child process
2. **Detect** — automatically finds the target's window via macOS `CGWindowListCopyWindowInfo`
3. **Record** — captures the window using `screencapture -v -l <windowId>`
4. **Save** — outputs `.mov` files to `~/Desktop`

The target app runs completely unmodified. test-screener records it externally.

## Requirements

- macOS (uses native `screencapture`)
- Node.js
- Screen Recording permission (System Settings → Privacy & Security → Screen Recording)

## Setup

```bash
make install
```

## Usage

```bash
make up
```

1. Click **Browse** and select an Electron app directory (e.g. your app with a `package.json`)
2. Click **Launch** — the target app opens and its window is auto-detected
3. Select the window from the dropdown
4. Click **Record** to start, **Stop** to save

To kill the running instance:

```bash
make down
```

## Project structure

```
main.js              # Main process: IPC for launch, record, kill
preload.js           # contextBridge → window.testScreener
index.html           # Control panel UI
renderer.js          # UI logic
src/
  app-launcher.js    # Spawns target app, detects its window
  recorder-macos.js  # screencapture backend
```
