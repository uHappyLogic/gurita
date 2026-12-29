# TASKS TODO

## Alternatives Keep Their Height Beneath One-Way Doors

In the question view of the extension's mission page (`fitQuestion` and `drawCard` in `gurita-vscode/src/webview/page.ts`), the height reserved above the alternatives counts only the longest question text and not the `One-way door` slot beneath it, so the first alternative moves when stepping between marked and unmarked cards or between marks with reasons of different lengths. Reserve on every card the height of the tallest question text together with its own one-way-door slot, over all the mission's open questions at the window's current width and measured again on every redraw and resize as today, so that an unmarked card shows only blank space there, a mission with no marked question looks as it does now, and the `No pick yet` and stray-pick slots stay as they are. Verified by page tests stepping through marked and unmarked cards with reasons of different lengths, at several widths and after the question set changes, by a rendered page in which the first alternative keeps its place, and by the accounts in `gurita-vscode/USAGE.md` and `gurita-vscode/src/README.md` telling it so.

---
