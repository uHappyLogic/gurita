# TASKS TODO

## Re-Record The Screenshots And Demo

Re-record `media/sidebar-view.png`, `media/mission-page.png`, `media/settings-window.png`, and `media/demo.gif` by running `gurita-vscode/scripts/capture_demo.js`, never by hand, since the mission page and the Settings window they show have changed, first updating the script wherever it waits on or clicks something the mission removed or renamed. Verified by the script ending with all four files written and by the two window stills showing the mission page's row of mission-wide actions and the Settings window as they now stand.

---

## Remove The Carried-Out Draft

Remove `ideas/per-task-assignment.md`, now carried out, its text standing in git history, and take it out of `ideas/README.md`, whose purpose names it and whose pointer line leads to it, so that the node speaks only of the drafts that remain. Verified by the file being gone, by a search of the tracked tree finding no pointer or link left to it, and by `uv run pytest tests/test_knowledge_tree.py` passing.

---

## Remove The Repository Rule File

Remove this repository's `task_line_rules.txt` from the root, the last thing standing only for the rule file, left until the end of the list so that a looped run of this mission's own tasks under the installed extension kept its assignments: nothing in the extension, its runner, or any run reads it or converts it. Verified by a search of the tracked tree finding no reference to the file and by both pytest runs and `npm test` passing.

---
