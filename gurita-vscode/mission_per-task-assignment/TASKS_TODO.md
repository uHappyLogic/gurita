# TASKS TODO

## Pause Execution Button On The Mission Page

A mission's page gains a **Pause execution** button, enabled only while that mission's task run is going (`Execute tasks`, and the task-run part of `Prepare and Execute tasks`) and disabled during the earlier chain and auto-assign steps and when no run is going, so a person can stop a task run from the page once its current task has finished. A click writes the pause request the runner's `loop` was handed as its pause-request file; the button then reads **Cancel pause**, a second click withdraws the request, and the page shows that a pause is pending until the run's terminal closes. It is verified by the `node:test` suite (the button's state per run kind, the request written and removed, the pending state redrawn), and `gurita-vscode/USAGE.md` describes it.

---
