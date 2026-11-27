# TASKS TODO

## Tasks Pane Shows Task Times

The mission window's **Tasks** pane shows how long tasks take: each task in **Completed tasks**, there and in a finished mission's window, shows its time beside its title, such as `12m 34s`, read from its commit's `Gurita-Duration:` trailer through the bundled missions tool's `tasks <path> --with-body --with-trailers`, the trailer paragraph kept out of the drawn bar, which stays as it is drawn today, and a task whose commit carries no such trailer showing no time. The task in flight in **Remaining tasks** shows a live timer ticking each second from the `started` moment the task run reported for it in its session file, held only while that mission's task run goes and gone once the run's terminal closes, every other remaining task showing none. It is verified by extension tests under `gurita-vscode/src/test/` covering the parse of a print with and without the trailer, the completed task's time on both pages, and the timer drawn for the task in flight and removed at the run's end, by `npm test` passing under Node 22, and by `gurita-vscode/USAGE.md` describing both.

---
