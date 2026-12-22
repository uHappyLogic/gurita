## Purpose

This node is for maintainers of `docs/`. The folder holds four pages written for the plugin's users: the workflow, the skill reference, the headless chains, and the design claims. The root `README.md` and `CONTRIBUTING.md` link the pages and some of their heading anchors, and the pages link one another, so a renamed heading breaks a link somewhere else. This file is the one document in the folder not written for users.

## Rules

- → `notes/user-pages.md` — What a page may say and which source each mechanic is left to. Read it before editing a page.
- → `notes/skill-invocation.md` — The form of a chain line, which `docs/ways-of-using.md` keeps in step with the hand-use chains. Read it before changing a chain line.
- → `CONTRIBUTING.md#development` — The build loop and both test runs, for a maintainer changing anything a page describes.

## Pointers

- → `docs/workflow.md` — The ideation stage, the six phases of a mission, how the skills commit, and the answer-principle-learning loop. Read it before an edit that changes the stage, a phase, its order, or a commit subject.
- → `docs/skill-reference.md` — One entry per skill and one for the alternatives subagent, each heading spelling the skill's invocation as its Usage fence does. Read it before changing a skill's invocation, stops, or commit.
- → `docs/skill-reference.md#fixed-console-lines` — The user-facing description of the fixed first lines. Follow it when a skill's report lines change; the lines themselves live in the data file.
- → `docs/ways-of-using.md` — The headless chains and their per-host flags. Every chain line follows the Usage fence of the skill it invokes, so read it when a skill's arguments change.
- → `docs/design-claims.md` — The nineteen claims in Simplified Technical English, each with its design and one metric. Read it when a change could make a claim false.
