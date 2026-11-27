# TASKS TODO

## Runner Pauses Between Tasks On Request

`gurita-vscode/runner.py loop` takes the path of a pause-request file on its command line and checks it each time it is about to start a task, after the current task has fully ended, its headless retry and its interactive resume included, so a person can stop a task run without interrupting the task in flight; a request withdrawn before that check counts for nothing, and a run with no task remaining finishes as it does today. When the file stands, the run ends there on an ending line of its own that names the pause, with the count of tasks completed, and under `--close-when-finished` a paused run exits without waiting for a keypress, as a finished run does. It is verified by new tests under `gurita-vscode/runner_tests/` driven through `runner.main` with stubbed sessions, and the task-run section of `gurita-vscode/USAGE.md` describes it.

---
