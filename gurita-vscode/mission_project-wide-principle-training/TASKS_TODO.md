# TASKS TODO

## Answers Query in the Missions Tool

`core/tools/missions.py` gains an `answers PATH` query, taking a root or one mission's path as `missions` does, that joins each `Manual-answer:`, `Alternative-answer:`, and `Recommendation-answer:` commit to its mission by the discovery pattern read with `open_questions.xml`, live and finished alike, and prints per answer, in the order the answers were recorded, the hash, date, mission, marker, and Short Title, the body with trailers dropped, and the question block the commit removed, verbatim and unparsed. A training reads every answer through this one fixed call, the missions tool staying the one reader of git and no second discovery pattern or fallback read being added for answers made under a `milestones/` directory. It is verified by a test module of its own passing under both pytest runs, with the tools' node updated for the new query and the host trees rebuilt so the drift gate passes.

---

## New Missions Since Last Training Query

`core/tools/missions.py` gains a new query that finds the last training itself, the latest commit whose whole subject is exactly `Principle-training: answer_decision_principles.md`, and prints the finished missions whose `Mission-finish: <path>` commit comes after it, one per line and newest first as `missions .` lists them, the count being its line count. While no such commit exists every finished mission in the record is printed, no `Principle-capture:` commit and no other commit touching the store passing for a training, and a live mission is never printed whatever answers it holds. The Settings section's count and the training itself both read this one query, and it is verified by a test module of its own passing under both pytest runs, with the tools' node updated and the host trees rebuilt so the drift gate passes.

---

## Per-Mission Answer Digest Agent

A third dispatched agent under `core/agents/` condenses one finished mission's answer set for the training: it reads that mission's answers in full through the missions tool's `answers` query, making no git read of its own, reads the current store, and returns a fixed-shape digest of candidate principles with their evidence, support and contradictions for existing store entries, overrides and their reasons, and the directions its answers pull in. It marks each accepted recommendation early or later by one hard cut, the early share being the first 25% of the mission's answer commits under any marker taken as one sequence in commit order across all its review rounds, the count rounded up, and it invents no reason for an override recorded without one, carrying it as evidence from what its removed block holds. The digest's shape is informed by reading the reference project `/Users/lucask/workspace/bottom_up_kingdom/` strictly read only, any trial running in a throwaway clone outside it, and the work is verified by the agents' node stating the new prompt and return contract, the host trees rebuilt with the drift gate passing, and the host suite's agent-dispatch run passing on each host.

---

## Train Principle Store Skill Replacing Capture

The skill directory `core/skills/capture-mission-principle-updates` is renamed `train-principle-store` and its text rewritten as the training, with no one-mission form and no alias kept: it reads the missions new since the last training from the missions tool's query, dispatches the digest agent once per such mission whatever the run's size, merges the digests with the current store as one body of principles in which any entry may change, consults the author once for each direction on which the answers split and on nothing else, and writes the changed store under the one canonical header paragraph that names no skill, agent, or procedure. An early acceptance yields a new principle only where its reasoning recurs across several, a later acceptance and an override without a reason count as evidence only, no reason is asked for, and the store has no ceiling on its entry count; after review rounds over the written file the skill runs the query again, digesting each mission finished meanwhile until a check finds none, and then commits the one file under `Principle-training: answer_decision_principles.md` on acceptance or restores its own snapshot on an explicit rejection. Every mention of the old skill name and its `Principle-capture:` subject as a live form is rewritten across `core/`, its nodes, `tests/fixed_console_lines.tsv`, `CONTRIBUTING.md`, the drafts under `ideas/`, and the store's own header, verified by both pytest runs passing, the host trees rebuilt with the drift gate passing, and a search finding the old name in none of those places.

---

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
