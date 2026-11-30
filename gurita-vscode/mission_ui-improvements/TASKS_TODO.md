# TASKS TODO

## Give The Buttons A Hierarchy

Give the push buttons a hierarchy in place of their one look (draft entry 26): on a mission page exactly one button is primary, the first recipe in the page's list order (the shipped file's order, then the project's recipes, then your own) that declares the step the diagram fills, and none when no listed recipe declares it or the diagram fills no block. Every other push button that is not destructive is secondary, on the mission page and in the Settings window, which has no primary button at all, and the destructive ones (`Delete`, `Reset`) are styled apart, the small `×` remove control on each model and effort chip under **Models and efforts** keeping its own unfilled look. Verified by page and settings tests pinning each button's rank at each filled step, with `npm test` passing and `gurita-vscode/USAGE.md` following, its statement that every push button has one look reversed.

---

## Re-Record The Screenshots And The Demo

Re-record `gurita-vscode/media/sidebar-view.png`, `mission-page.png`, `settings-window.png`, and `demo.gif` together by running `gurita-vscode/scripts/capture_demo.js`, never by hand, adjusting the script and `scripts/demo_claude.py` wherever the reworked UI and the renamed recipes need it, so the listing shows the extension as this mission leaves it. Verified by the script ending with every step succeeded and the four files written, the stills showing the reworked side-bar view, mission page, and Settings window, and `gurita-vscode/README.md` and `BUILDING.md` describing what is recorded.

---

## Delete The Carried-Out UI Improvements Draft

Delete `ideas/vscode_gurita_ui_improvements.md` once each of its 26 entries is confirmed carried out against the mission's completed tasks and the extension as it stands, its text standing in git history as the node `ideas/README.md` rules for a carried-out draft. Verified by the file gone from the tree and `uv run pytest tests/test_knowledge_tree.py` passing.

---
