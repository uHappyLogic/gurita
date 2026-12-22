## Purpose

This folder holds the TypeScript of the VS Code extension: the extension host code, the pages' scripts under `webview/`, the Discord bridge in `discord*.ts`, and the unit tests under `test/`.

## Rules

- → `notes/extension.md` — The package, Node through nvm, and where the build and the use of the extension are told. Read it before changing a dependency, the build, or what the extension does.
- → `notes/discord-bridge.md` — What the bridge keeps and how it is tested. Read it before changing a `discord*.ts` or its tests.
- → `notes/idea-skills.md` — The form of an idea's document, which `ideaDocument.ts` parses and changes with. Read it before changing that parser.

## Commands

- `(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm ci && npm test)` — install dependencies and run the unit tests.
- `(source "$HOME/.nvm/nvm.sh" && nvm use 22 && cd gurita-vscode && npm run package)` — build `gurita-vscode/dist/gurita-vscode.vsix`.
