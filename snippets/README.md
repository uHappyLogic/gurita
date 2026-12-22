## Purpose

This node is for maintainers of `snippets/`. The folder holds one document, `GURITA_USAGE.md`, the hand-use document of headless chains: command lines a maintainer copies into a terminal to run the plugin's skills one invocation after another under Claude Code or Antigravity. Its `###` recipe blocks stand under `## Recipes`, a block whose chain runs a workflow step with a `Stage:` line naming it, and one with several variants with one `####` sub-heading per variant, and the rest (slash commands for interactive use, the Antigravity install, the model listing, a one-line listing of every mission, the live ones first and the finished ones newest first) stands under `## Manual use`. No tool reads the file: the VS Code extension ships its own recipe file, `gurita-vscode/shipped_recipes.md`, in which each chain is shipped once rather than once per harness.

## Rules

- → `notes/skill-invocation.md` — How each line is written and which other files carry the same lines. Read it before changing a line or when a skill's Usage fence changes.
- → `notes/answer-recording.md` — The split on the first `.` followed by whitespace. Read it before changing a line that passes a Short Title and text.

## Pointers

- → `snippets/GURITA_USAGE.md#recipes` — The recipe blocks and the Antigravity flag and model mapping. Read it before adding or changing a chain.
