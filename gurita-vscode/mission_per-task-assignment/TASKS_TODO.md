# TASKS TODO

## Pause Execution Row Shows Its Explanation

On a mission page (`gurita-vscode/src/webview/page.ts`), the **Pause execution** row shows a one-line explanation to the button's right at every step, drawn like a recipe's description, saying what a pause does and that the task in flight is never interrupted, because today the button explains itself only in its hover text; while a pause is pending the existing pending line stands in its place, and the hover texts stay as they are. It is verified by the page tests (the line is present while no run is going and while a task run is going, and replaced by the pending line while a pause is pending) and by `gurita-vscode/USAGE.md` naming it in `### Pausing the task run` and in the page-layout text, with the mission-page screenshots re-recorded if they show the row.

---
