# TASKS TODO

## Task Run Reports Each Task's Session

The extension learns nothing of a task's session today, since `gurita-vscode/runner.py loop` only prints `Task session id: <id>` in its terminal once the session has ended, so the task run takes the path of a file from the extension, as it takes `--pause-file`, and writes each task's title, harness, and session id there as soon as the id is known: on Claude Code when the runner chooses the UUID, on Antigravity and Codex when the print's first event names it. The extension reads that file while the run goes and keeps the latest session per mission path and task title in the workspace's storage (`workspaceState`), surviving the run's end and a window reload, a task started again after a stopped run keeping only its newest session, with nothing written into the project's tree and no commit trailer added. It is verified by new runner tests under `gurita-vscode/runner_tests/` driven through `runner.main` and extension tests under `src/test/`, and by `gurita-vscode/USAGE.md` describing the flag and the store.

---

## See Thinking Window For Claude Code Sessions

In a mission window's Tasks pane, a remaining task for which the extension remembers a session (the task in flight of a task run, or one whose run stopped) and a completed task with a remembered session each get a **See thinking** button, a task with no remembered session, or whose transcript file does not stand on this machine, getting none; the sessions are those the task `Task Run Reports Each Task's Session` has the extension remember. The button opens a window of its own in the editor area that draws the whole Claude Code session in order, read from its transcript `~/.claude/projects/<project>/<session-id>.jsonl`, the model's thinking, its messages, and its tool calls with shortened results, drawn readably with the extension's text renderer and redrawn by itself whenever the transcript file changes, so an ongoing task's window follows its session live. It is verified by extension tests under `src/test/` over a sample transcript in Claude Code's real form, a test that a change to the file redraws the window, and page tests for which tasks get the button, and by `gurita-vscode/USAGE.md` describing the button and the window.

---

## Codex Sessions In The See Thinking Window

A task whose remembered session ran on Codex gets the same **See thinking** button and window the task `See Thinking Window For Claude Code Sessions` gives a Claude Code one, read from Codex's own rollout file, `~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<thread_id>.jsonl`, found by the remembered `thread_id`, and a task whose rollout file does not stand on this machine gets no button. The window draws the session's messages, its tool calls with shortened results, and whatever reasoning text the file holds in the clear, the reasoning items Codex stores encrypted left out, in the window's one common form, redrawn as the file changes. It is verified by extension tests under `src/test/` over a sample rollout in Codex's real form, taken from a real `codex` session on this machine, and by `gurita-vscode/USAGE.md` saying what a Codex session shows.

---

## Antigravity Sessions In The See Thinking Window

Antigravity keeps a conversation as a SQLite database of undocumented binary blobs (`~/.gemini/antigravity-cli/conversations/<id>.db`), so an Antigravity task's session is read from the `stream-json` print the runner already tees: the task run keeps each Antigravity task's print, its one headless retry included, in a directory the extension names outside the project, where today it goes to a run-local file removed once the session ends, so it outlives the session and the run. A task whose remembered session ran on Antigravity then gets the same **See thinking** button and window the tasks `Task Run Reports Each Task's Session` and `See Thinking Window For Claude Code Sessions` give the other harnesses, drawn from the kept print's events in the window's one common form and redrawn as the file grows, the window saying that an interactive resume of the task, which is not teed, does not appear. It is verified by runner tests under `gurita-vscode/runner_tests/` that the print outlives the session, extension tests under `src/test/` over sample events in `agy`'s real `stream-json` form, and `gurita-vscode/USAGE.md` describing where the print is kept and what an Antigravity session shows.

---
