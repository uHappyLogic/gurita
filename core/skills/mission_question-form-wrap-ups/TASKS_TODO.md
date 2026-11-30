# TASKS TODO

## Extension Reference Follows New Mission Approval

Reword in `gurita-vscode/USAGE.md` the "The rows that start a mission" passage and the "one window that opens by itself" sentence so that a **New mission** conversation is said to define the mission itself on approval, its row appearing through the existing re-read (the watcher's burst, or the re-read made once the run's terminal closes) and opened with a click, while the automatic opening stays described as a **Define mission** run's alone. The extension's code stays as it stands, `runStartingRow` in `gurita-vscode/src/pane.ts` still noting the live missions only when the button is `defineMission`, and no release of the extension is made. Verified by the reworded text matching that code and the changed `discuss-mission-goal`, the change touching no file under `gurita-vscode/` but `USAGE.md`, and the extension's `npm test` passing.

---
