# TASKS TODO

## Task Run Reports Each Task's Session

The extension learns nothing of a task's session today, since `gurita-vscode/runner.py loop` only prints `Task session id: <id>` in its terminal once the session has ended, so the task run takes the path of a file from the extension, as it takes `--pause-file`, and writes each task's title, harness, and session id there as soon as the id is known: on Claude Code when the runner chooses the UUID, on Antigravity and Codex when the print's first event names it. The extension reads that file while the run goes and keeps the latest session per mission path and task title in the workspace's storage (`workspaceState`), surviving the run's end and a window reload, a task started again after a stopped run keeping only its newest session, with nothing written into the project's tree and no commit trailer added. It is verified by new runner tests under `gurita-vscode/runner_tests/` driven through `runner.main` and extension tests under `src/test/`, and by `gurita-vscode/USAGE.md` describing the flag and the store.

---
