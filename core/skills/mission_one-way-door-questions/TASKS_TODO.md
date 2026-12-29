# TASKS TODO

## Marked Cards Carry A One-Way Door Badge

In the Open questions pane of a mission's page (`gurita-vscode/src/webview/page.ts`), give each marked question's card a badge naming it a one-way door and, with it, the reason sentence, an unmarked card showing nothing of the kind. The sequence stays in the question document's order, the counter stays as it is, First, Previous, and Next go through every card, and the pane neither puts the marked cards first by an order of its own nor has a switch that shows only them; the pane's account in `gurita-vscode/USAGE.md` follows in the same change. Verified by `page.test.ts` drawing a marked and an unmarked card and stepping through both, and the extension's unit tests passing.

---

## Side-Bar Row Counts The One-Way Doors

Have the description of a mission's side-bar row in Gurita for VS Code carry the number of marked questions beside the count of open ones, in the same compact form and only while at least one is marked, and have the row's hover text spell that number out, while both Discord texts go on giving the one count. The account of the mission rows in `gurita-vscode/USAGE.md` follows in the same change. Verified by the row's tests (a mission with marked questions, and one with none reading exactly as today), the Discord status tests passing unchanged, and the extension's unit tests passing.

---
