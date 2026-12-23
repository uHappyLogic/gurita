## Purpose

This folder holds the TypeScript of the VS Code extension: the extension host code, the pages' scripts under `webview/`, the Discord bridge in `discord*.ts`, and the unit tests under `test/`.

## Rules

- → `notes/extension.md` — The package, Node through nvm, and where the build and the use of the extension are told. Read it before changing a dependency, the build, or what the extension does.
- → `notes/discord-bridge.md` — What the bridge keeps and how it is tested. Read it before changing a `discord*.ts` or its tests.
- → `notes/idea-skills.md` — The form of an idea's document, which `ideaDocument.ts` parses and changes with. Read it before changing that parser.
- **What is lost of the stored queue only holds work back.** `queue.ts` reads the queue from `workspaceState` so that a value not in form never lets an action start early: a row with one bad action is passed over whole, a wait naming an action the queue does not hold is kept and goes on holding, a pause not in form reads as paused, and ids are never used again. A field or state added to an action is added to its reader too, which drops every field it does not know and passes over a row holding a state it does not know. Reason: a queued action starts by itself, on the strength of what stands before it. Retired forms: none recorded.
- **A waiting action never stands ahead of a started one, and every change that can close a circle of waits is checked for one.** `queueChanges.ts` refuses a move ahead of an action that is not waiting, and its circle check counts on that: it takes a started action to wait for nothing more, and looks only for a circle through the one action changed. A further way to change the queue that sets a wait or changes an order goes through `changeWait` or `moveAction`, or makes the same check itself. A wait on a removed action stays, naming nothing, until the user changes it. Reason: rows waiting for each other never start again, and nothing tells the user why. Retired forms: none recorded.
- **Whether an action holds others is worked out from the states alone, and is kept nowhere.** `queueDue.ts` gives an action as due only once each action ahead of it in its row and the one it waits for counts as done (`countsAsDone` in `queue.ts`), so a stopped action holds what stands behind it, on through further waits, with no mark on the held ones, and so does a wait on a removed action. A state added to `ACTION_STATES` holds until `countsAsDone` names it. A further reason to keep an action back, such as a held scope, only takes actions out of what `dueActions` gives and never adds one. Reason: a mark for held actions would have to be cleared through every row when the user sets a stopped action going, and one left over would hold a row for good. Retired forms: none recorded.

## Commands

- `(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm ci && npm test)` — install dependencies and run the unit tests.
- `(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm run package)` — build `gurita-vscode/dist/gurita-vscode.vsix`.
