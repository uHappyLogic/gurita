# TASKS TODO

## Remove the Capture Principles Button

The finished mission window's **Capture principles** action, its shipped recipe `capture-mission-principle-updates` in `gurita-vscode/shipped_recipes.md` and `BUTTON_RECIPES.capturePrinciples`, and `captureButton` are removed, so that window becomes a read-only view and the Settings section is the training's only entry point in the extension. It is verified by the extension's unit tests passing under Node 22 with the button's tests removed or rewritten, `gurita-vscode/USAGE.md` no longer describing the button, and a search finding the old skill name nowhere under `gurita-vscode/` outside its released changelog entries and this mission's directory.

---

## User Pages for Project-Wide Training

`docs/workflow.md`'s answer-principle-learning loop, `docs/skill-reference.md`'s entry for the skill, and `docs/design-claims.md` claim 5 are rewritten for the training over several missions at once: what `train-principle-store` reads, how accepted recommendations and overrides weigh, where the author is consulted, and the `Principle-training: answer_decision_principles.md` commit it leaves, as user content only. It is verified by the skill-reference heading spelling the invocation as the skill's Usage fence does, every link between the pages and from the root `README.md` still resolving, and a search finding the old skill name in no tracked file outside released changelog entries and this mission's directory.

---
