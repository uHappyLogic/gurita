# TASKS TODO

## Training Run Assignment in Settings

The extension gains a third extension-owned run beside `assign` and `guideline`: a new `RunKey` for the training with its own entry under `runAssignments` in `~/.gurita/variants.json`, kept per user for every project and picked in the Settings window's Auto-assign and guideline runs section from the same harness, model, and effort lists, Claude Desktop never offered. While unset it falls back to the default task assignment, or the shipped Claude Code, `opus`, `high`, as the two existing runs do. It is verified by the extension's unit tests passing under Node 22 for the store entry, the fallback, and the third set of dropdowns, with `gurita-vscode/USAGE.md` describing the third run.

---

## Training Run Started by the Extension

The extension gains the run that starts a training the way the guideline run is started: one interactive line in a terminal of its own through `runner.py chain`, composed by `composeLine` from the training run's three values and naming the installed skill, `/gurita:train-principle-store` or its `$gurita:` form on Codex, with no prompt of the extension's own. Only one training run goes at a time, and a listener is told when its terminal closes so the Settings window can redraw. It is verified by the extension's unit tests passing under Node 22 for the composed line on each harness and for the single-run note, with `gurita-vscode/USAGE.md` describing the run and its line.

---

## Answer Decision Principles Settings Section

The Settings window gains a section headed **Answer decision principles** that says on a fixed line whether `answer_decision_principles.md` stands or is absent, prints the count of new missions read by running the bundled missions tool's new-since-last-training query with `python3` from the project root, with no git read of its own, and draws one control that always reads **Train the principles** and starts the training run. The control is drawn disabled while no folder is open, while a training run is going, or while the count is zero, when one neutral fixed line naming no last training says no finished mission is new to train from, and it is enabled once the count reaches one, with or without a store standing. The count is re-read at exactly every ready message of the window, the Refresh command, and the close of a training run's terminal, and the section is verified by the extension's unit tests passing under Node 22 for each drawn state and each refresh moment, with `gurita-vscode/USAGE.md` describing the section.

---

## Remove the Capture Principles Button

The finished mission window's **Capture principles** action, its shipped recipe `capture-mission-principle-updates` in `gurita-vscode/shipped_recipes.md` and `BUTTON_RECIPES.capturePrinciples`, and `captureButton` are removed, so that window becomes a read-only view and the Settings section is the training's only entry point in the extension. It is verified by the extension's unit tests passing under Node 22 with the button's tests removed or rewritten, `gurita-vscode/USAGE.md` no longer describing the button, and a search finding the old skill name nowhere under `gurita-vscode/` outside its released changelog entries and this mission's directory.

---

## User Pages for Project-Wide Training

`docs/workflow.md`'s answer-principle-learning loop, `docs/skill-reference.md`'s entry for the skill, and `docs/design-claims.md` claim 5 are rewritten for the training over several missions at once: what `train-principle-store` reads, how accepted recommendations and overrides weigh, where the author is consulted, and the `Principle-training: answer_decision_principles.md` commit it leaves, as user content only. It is verified by the skill-reference heading spelling the invocation as the skill's Usage fence does, every link between the pages and from the root `README.md` still resolving, and a search finding the old skill name in no tracked file outside released changelog entries and this mission's directory.

---
