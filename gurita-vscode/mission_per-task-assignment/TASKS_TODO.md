# TASKS TODO

## Task Run Reports Each Task's Session

The extension learns nothing of a task's session today, since `gurita-vscode/runner.py loop` only prints `Task session id: <id>` in its terminal once the session has ended, so the task run takes the path of a file from the extension, as it takes `--pause-file`, and writes each task's title, harness, and session id there as soon as the id is known: on Claude Code when the runner chooses the UUID, on Antigravity and Codex when the print's first event names it. The extension reads that file while the run goes and keeps the latest session per mission path and task title in the workspace's storage (`workspaceState`), surviving the run's end and a window reload, a task started again after a stopped run keeping only its newest session, with nothing written into the project's tree and no commit trailer added. It is verified by new runner tests under `gurita-vscode/runner_tests/` driven through `runner.main` and extension tests under `src/test/`, and by `gurita-vscode/USAGE.md` describing the flag and the store.

---

## See Thinking Window For Claude Code Sessions

In a mission window's Tasks pane, a remaining task for which the extension remembers a session (the task in flight of a task run, or one whose run stopped) and a completed task with a remembered session each get a **See thinking** button, a task with no remembered session, or whose transcript file does not stand on this machine, getting none; the sessions are those the task `Task Run Reports Each Task's Session` has the extension remember. The button opens a window of its own in the editor area that draws the whole Claude Code session in order, read from its transcript `~/.claude/projects/<project>/<session-id>.jsonl`, the model's thinking, its messages, and its tool calls with shortened results, drawn readably with the extension's text renderer and redrawn by itself whenever the transcript file changes, so an ongoing task's window follows its session live. It is verified by extension tests under `src/test/` over a sample transcript in Claude Code's real form, a test that a change to the file redraws the window, and page tests for which tasks get the button, and by `gurita-vscode/USAGE.md` describing the button and the window.

---
