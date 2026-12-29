## Purpose

This node is for maintainers of `.claude/`, this repository's own Claude Code project directory. Two things are tracked here. `settings.json` holds the project settings, enabling the plugin `gurita@gurita` from the directory marketplace under `.claude-plugin/` (read `.claude-plugin/README.md` before changing how this repository installs its own plugin) and the `skill-creator` plugin. `skills/` holds the maintainer-only skills: `release-plugin/SKILL.md`, which cuts a plugin release, and `release-vscode-extension/SKILL.md`, which cuts a release of the VS Code extension. Each skill's `SKILL.md` is the one place its procedure is documented, opening with `name` and `description` frontmatter. `settings.local.json`, a machine's own settings, is never committed.

## Rules

- → `notes/releases.md` — The two release skills, how they stay apart, and how a release is resumed. Read it before a release or before changing a maintainer skill.
- → `notes/knowledge-tree.md` — Which skill keeps the knowledge tree. Read it before adding a skill, test, or CI step that reads the tree.
- **A release commit is made only on a pushed commit CI passed on.** Both release skills stop before writing anything unless the `drift-gate` run of `main` at that commit succeeded, waiting for one still running; neither pushes that commit itself. Reason: the release commit spends the version, since a failure found after it is pushed can be fixed only under the next number: 0.5.0 and 1.0.0 of the extension were tagged and never published because tests passing on the maintainer's machine failed on Linux. Retired forms: releasing from commits never pushed before the release.

## Commands

- `/release-plugin X.Y.Z` — release the plugin at that version, after every pre-flight and version gate passes.
- `/release-vscode-extension X.Y.Z` — release the extension at that version by pushing its tag.
- `/knowledge-tree:optimize-knowledge-tree` — restructure the whole knowledge tree and check its form, typed by a person now and then in a session on a powerful model.
