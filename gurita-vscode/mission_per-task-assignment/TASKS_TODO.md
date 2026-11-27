# TASKS TODO

## Runner Pauses Between Tasks On Request

`gurita-vscode/runner.py loop` takes the path of a pause-request file on its command line and checks it each time it is about to start a task, after the current task has fully ended, its headless retry and its interactive resume included, so a person can stop a task run without interrupting the task in flight; a request withdrawn before that check counts for nothing, and a run with no task remaining finishes as it does today. When the file stands, the run ends there on an ending line of its own that names the pause, with the count of tasks completed, and under `--close-when-finished` a paused run exits without waiting for a keypress, as a finished run does. It is verified by new tests under `gurita-vscode/runner_tests/` driven through `runner.main` with stubbed sessions, and the task-run section of `gurita-vscode/USAGE.md` describes it.

---

## Pause Execution Button On The Mission Page

A mission's page gains a **Pause execution** button, enabled only while that mission's task run is going (`Execute tasks`, and the task-run part of `Prepare and Execute tasks`) and disabled during the earlier chain and auto-assign steps and when no run is going, so a person can stop a task run from the page once its current task has finished. A click writes the pause request the runner's `loop` was handed as its pause-request file; the button then reads **Cancel pause**, a second click withdraws the request, and the page shows that a pause is pending until the run's terminal closes. It is verified by the `node:test` suite (the button's state per run kind, the request written and removed, the pending state redrawn), and `gurita-vscode/USAGE.md` describes it.

---
