# TASKS TODO

## Task Run Times Each Task

`gurita-vscode/runner.py loop` takes each task's time for display and for its commit, setting no limit and cutting nothing off: it notes the moment it reaches a task, where it records `HEAD`, and counts wall clock from there until the task ends for the run, its headless retry and the person's interactive resume included. It prints the start time beneath the `Task: <title>` line, a line such as `Task took 12m 34s` when the task ends, completed or stopped, and the whole run's time beneath `Tasks completed: N`, sets `GURITA_STARTED` to that moment, whole seconds since the Unix epoch, in the first session, the retry, and the resumed session, so the commit tool writes `Gurita-Duration:`, and adds the same moment as a `started` field to the task's entry in the session file, whose form this changes on purpose. It is verified by new tests under `gurita-vscode/runner_tests/` driven through `runner.main` with the sessions stubbed and the clock replaced, covering the printed lines, the variable in each of the three sessions, and the session file's field, by both pytest runs, and by the runner's docstring, `loop --help`, and the `### The task run` and `### Each task's session` sections of `gurita-vscode/USAGE.md` describing it.

---

## Tasks Pane Shows Task Times

The mission window's **Tasks** pane shows how long tasks take: each task in **Completed tasks**, there and in a finished mission's window, shows its time beside its title, such as `12m 34s`, read from its commit's `Gurita-Duration:` trailer through the bundled missions tool's `tasks <path> --with-body --with-trailers`, the trailer paragraph kept out of the drawn bar, which stays as it is drawn today, and a task whose commit carries no such trailer showing no time. The task in flight in **Remaining tasks** shows a live timer ticking each second from the `started` moment the task run reported for it in its session file, held only while that mission's task run goes and gone once the run's terminal closes, every other remaining task showing none. It is verified by extension tests under `gurita-vscode/src/test/` covering the parse of a print with and without the trailer, the completed task's time on both pages, and the timer drawn for the task in flight and removed at the run's end, by `npm test` passing under Node 22, and by `gurita-vscode/USAGE.md` describing both.

---
