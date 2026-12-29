# One-way door questions

## Goal

Mark the one-way doors among a mission's open questions, as described in `ideas/one-way-door-questions/idea.md`: the questions whose answer will be hard to reverse, so that a user facing many open questions sees which of them matter most without reading them all, can attend to those alone, and can have the others answered by their recommendation. The asking of questions is not dropped: a user who wants to go through every question can still do so as today.

## Relevant starting state

### The idea behind the goal

`ideas/one-way-door-questions/idea.md` is the idea the goal names. It was handed over as this mission, only its goal section going over, and it stands untouched until this mission's finish commit removes it. Under **Ways already chosen** it fixes seven things: the mark is made in the recommendation pass and is stripped and picked again together with a pick; it is binary and carries one sentence naming what cannot be undone; one-way is defined for a mission, as an answer many other decisions build on, one taking relatively much time or resources, or one that leaves the repository (a released format, stored data, a public name); in doubt a question is marked; a middle path answers every two-way door by its recommendation and leaves the one-way doors to the user; the extension can show the marked questions first; and reversibility alone decides the mark at first. Under **Decisions to be made during delivery** it leaves four entries to this mission: Showing the mark, Answering by mark, Keeping the mark, and Judging the mark. Under **What must stay** it holds that a user who wants to go through all the questions can do so as today.

### The question document

A mission's `open_questions.xml` holds one `<open-question id="Short Title">` block per question and is written only by `core/tools/open_questions.py`, once the definition tool has created it empty. A block holds one `<question>`, any number of `<alternative id>` elements (each its what-it-is text, `<advantage>`, and `<drawback>`), `<applied-principle>` elements, `<depends-on question option/>` elements, and at most one `<recommendation option>` whose text is a one-line rationale. Every write renders the whole document anew in one canonical child order, which the tool's module docstring states. The parser knows exactly these elements and attributes: a document holding any other child element or attribute is refused with one `Error:` line by every subcommand, the reads included. No element or attribute sets one question apart from another by importance, and nothing in a block says how hard its answer is to reverse.

### The tool's subcommands

The tool has nine subcommands: `list` (with the filters `--without-alternatives` and `--without-recommendation` and the line shape `--with-question`), `locate`, `lift`, `add`, `strip`, `embed`, `remove`, `walk`, and `sort`. `embed --recommendation` slices its fragment from the first `<applied-principle`, `<depends-on`, or `<recommendation` line through the last `</recommendation>` line, takes exactly one `<recommendation>`, refuses any element of another kind, and refuses a block already carrying a pick. `lift` prints `<option> — <rationale>`, the line every recommendation answer's commit takes as its body and every reader splits at the spaced em dash. `walk` prints the blocks carrying a pick in dependency order, and `sort`, the only subcommand that reorders, puts them first in that order and the blocks without a pick last. `tests/` pins each subcommand in a module of its own and the canonical format against golden fixtures (`tests/test_format.py`, `tests/fixtures/`).

### What clears a pick

`strip --recommendation` deletes a block's `<recommendation>`, `<depends-on>`, and `<applied-principle>` children and keeps its alternatives, and a bare `strip` deletes the alternatives too. A pick is cleared in this way from four places: by `remove` as an answer is recorded, for every dependent whose `<depends-on>` assumed another option than the recorded one and for every block a hand answer names as undermined, transitively; by `modify-mission-goal`, for the picks a new goal undermines; by the starting-state refresh, for the picks a changed fact undermines; and by a person, as the escape hatch ahead of a re-run. The next run of the recommendation pass picks again for a cleared block, over the same alternative set.

### The recommendation pass

`core/skills/recommend-all-open-questions/SKILL.md` runs inline, dispatches no agent, and stops while any block lacks alternatives. It picks only for the blocks carrying no `<recommendation>`, never picking again for a standing one, and holds them all in view as one judgment under `core/shared/recommend-procedure.md`, which `discuss-open-question` follows too for its one question and which holds no markup. It renders each pick as `<applied-principle>`, `<depends-on>`, and `<recommendation>` elements, and one fixed shell call embeds every block, lifts each accepted one, commits under `Recommendation-annotation: <path>` with one lifted line per question as the body, sorts, and commits the reorder under `Question-ordering: <path>`; refused blocks get one joint re-send. The procedure weighs the project's principle store, `answer_decision_principles.md` at the root, as advice. Neither the skill nor the procedure defines a one-way door or judges how reversible an answer is.

### The paths that answer a question

Three skills record one answer each under a subject of its own: `answer-open-question` a typed answer (`Manual-answer:`), `answer-open-question-with-alternative` a named alternative (`Alternative-answer:`), and `answer-open-question-with-recommendation` the block's pick (`Recommendation-answer:`); `discuss-open-question` talks one question through and hands over to the first. The answer sweep, `answer-all-open-questions-with-recommendation`, records the pick of every block carrying one, in `walk` order, one `Recommendation-answer:` commit each, judging no pick; it takes no Short Title and has no way to leave a standing pick unrecorded. `derive-tasks` and `finish-mission` each stop while the tool's `list` prints any block, so a mission with a question left open derives no task. The order `docs/workflow.md` gives is hand answers first, then a re-run of the recommendation pass for the picks those answers cleared, then the sweep for the rest. All 25 answers of `gurita-vscode/mission_visual-nodes-for-the-queue/` were recorded as `Recommendation-answer:`.

### The chains that run the passes

The same headless chain lines stand in three files: `snippets/GURITA_USAGE.md` for hand use, `docs/ways-of-using.md` for users, and `gurita-vscode/shipped_recipes.md`, which the extension ships. In the shipped recipes, Review requirements ends on the recommendation pass, and Approve picks and review again, Derive tasks, and Derive and complete tasks each open with the answer sweep, so each records every standing pick before it does anything else. No tool or test reads `snippets/GURITA_USAGE.md`: a changed or new invocation is carried by hand into it, the user page of chains, the extension's `USAGE.md`, and the shipped recipes (`notes/skill-invocation.md`). The shipped recipes hold no recipe for `answer-open-question-with-recommendation`, which only the hand-use file carries.

### The extension's read of the document

`gurita-vscode/src/questions.ts` parses the question document in process, as strictly as the tool: a block holding an element or attribute it does not know makes the whole document `unparsable`. A mission's page then draws a notice in the place of its question view, `src/workflow.ts` chooses no step, and the queue holds an action that records on a question (`src/queueSubject.ts`). `gurita-vscode/runner.py` reads the document with the standard library for blocks holding no `<alternative>` alone and passes over every other element. The extension is versioned and released apart from the plugin (`gurita-vscode/package.json` at 1.0.1, `VERSION` at 3.0.0), and its harness check compares an installed plugin copy with the version it was packaged with, faulting only an older one.

### The extension's question views

The Open questions pane of a mission's page (`gurita-vscode/src/webview/page.ts`) shows one fully opened card at a time, in the document's order, under a position counter such as `3 / 12` with First, Previous, and Next. A card holds the Short Title, the Discuss and Answer buttons, the question text, the alternatives, the picked one first with a `Recommended` badge and the pick's rationale, each with its Answer with this alternative button, then the dependencies and the principles applied. Nothing filters or reorders the cards, no card carries a mark of its own, and no button records one question's pick. The side-bar row shows the count of open questions and counts as waiting on the user once every open question carries a pick, and the Discord bridge posts the same count and that the recommendations stand to be approved. `gurita-vscode/USAGE.md` describes each of these views in full.

### The extension's steps and queue

`gurita-vscode/src/workflow.ts` chooses a mission's next step from three facts of the question document: a review round while any question lacks alternatives or a pick, derive tasks once every open question carries a pick, and execute tasks or finish only when no question is open. A page lists the recipes of that step, told by each recipe's `Stage:` line. The queue fixes its flow by the recipes' names (`src/queueSeries.ts`), and when a round of Approve picks and review again ends leaving no open question, it passes over the rounds waiting directly behind it. So the step, the recipes offered, and the queue tell only whether questions are open and whether each carries a pick.

### Earlier copies and the record of answers

The plugin answers to its current forms only and ships no migration: no skill or tool converts an existing project's files, and a project upgrading finishes its live work with the copy that work was started under (`notes/mission-record.md`). Missions older than the question document get no compatibility, a question skill stopping on the tool's `Error:` line (`notes/question-document.md`). The missions tool's `answers` query prints, beneath each answer commit, the question block that commit removed, verbatim and unparsed, and the digest agent (`core/agents/digest-mission-answers.md`) reads those blocks for `train-principle-store`, naming the elements it expects in them.

### What a change owes

Skills, procedures, and tools are authored once under `core/` and rendered into three host trees under `hosts/` by `scripts/build_hosts.py`, the rebuilt trees committed with the change and checked for drift by `--check`. A tool change is pinned in `tests/` and run under both the pinned interpreter and Python 3.9; every fixed console line has its row in `tests/fixed_console_lines.tsv`, and the fixed shell calls of the sweep and other skills are extracted from a rendered host tree and run by tests such as `tests/test_sweep_batched_call.py`. The rules on the question document, the two annotating passes, and answer recording stand in `notes/question-document.md`, `notes/alternatives-and-picks.md`, and `notes/answer-recording.md`. The user pages under `docs/` follow a skill's behaviour, among them the nineteen design claims, and the extension has unit tests of its own (`gurita-vscode/src/test/questions.test.ts`, `page.test.ts`, `workflow.test.ts`), run through nvm on Node 22. The host suite `host_tests/` is owed only for a change to `core/agents/*.md`, a host definition, the build, or the suite itself.

### Record and work in flight

No finished mission in the record marked or ranked open questions. Three bear on the ground: `mission_mechanical-issues/` (2026-11-25) made `add` and `embed --alternatives` refuse unsafe new Short Titles and alternative ids; `gurita-vscode/mission_project-wide-principle-training/` (2026-12-22) added the `answers` query and the digest agent, and has accepted recommendations teach the principle store, weighed by how early in a mission they were accepted; and `core/skills/mission_ideation-stage/` (2026-12-15) brought in ideas and has a mission's finish commit remove the idea its goal names. The missions tool lists no live mission whose scope overlaps this one's, `core/skills/`. `gurita-vscode/mission_visual-nodes-for-the-queue/` is started in `gurita-vscode/`, outside that scope, with 21 tasks remaining that turn the queue's window into a canvas of nodes. It decided that a flow branches on one condition only, whether the mission or idea holds an open question once the run before the branch has ended as done, and that the rounds behind a review round leaving no open question go on being skipped.

## Decisions

### Answering with one-way doors marked

No new path for recording picks is built: no skill and no flag that records the unmarked picks and leaves the marked questions open is added, now or later. The user answers the marked questions by hand, runs the recommendation pass again for the picks those answers cleared, and then runs the answer sweep, which records every pick still standing, marked or not, as it does today. This is the order `docs/workflow.md` already gives; the mark adds to it only which questions to answer by hand, and no answering skill changes.

### Picks that assume a one-way door

No rule is made for a pick that assumes the answer to an open one-way door. The one-way doors are answered before the sweep runs, and a hand answer clears the picks it undermines as it does today, so the sweep holds no pick back and records in the order the document is kept in.

### The chains that record picks

Approve picks and review again, Derive tasks, and Derive and complete tasks keep opening with the answer sweep and recording every standing pick, and no chain that leaves the marked questions open is added to `snippets/GURITA_USAGE.md`, `docs/ways-of-using.md`, or the extension's shipped recipes.

### Order of the question document

The mark changes the order the question document is kept in, as far as the dependencies allow. The front of the document holds the marked questions together with every unmarked question they depend on, directly or through others, each one after those it depends on; the remaining questions with a pick follow in dependency order, and those without a pick stay last. The tool's `walk` and `sort` share this rule, so the answer sweep records in the order the document shows.

### What the mark judges

A question is judged by its recommended answer alone. It is marked when recording that pick would be hard to undo, which includes a pick that does little now but closes off another alternative for good, and doubt about the pick still marks the question. An alternative that was not picked never marks the question, however hard to reverse it would be itself. An unmarked question thus means exactly that its recorded answer can be gone back on.

### Who sets the mark

The recommendation pass is the only thing that puts a mark on a question or leaves it off, and this mission builds no way to change a mark by hand. A user who disagrees acts on the question instead: answers an unmarked one by hand before its pick is recorded, records the pick of a marked one with `answer-open-question-with-recommendation`, or clears the pick and runs the pass again.

### Re-judging a standing mark

A standing mark is never judged again while its pick stands. The mark, or its absence, is made with the pick, cleared by whatever clears the pick, and made again by the next run of the recommendation pass; no change elsewhere touches it. A stale mark is righted by the present escape hatch, `strip --recommendation` and a re-run of the pass, which picks and judges that question afresh.

### Name of the mark

A marked question is called a one-way door, and an unmarked one a two-way door, in every place a user meets the mark: what the skills print, the user pages, and the extension. The user pages say once what the term means; elsewhere it stands without an explanation.

### Marked count beside the page

In Gurita for VS Code the description of a mission's side-bar row carries the number of marked questions beside the count of open ones, in the same compact form and only while at least one is marked, and the hover text spells it out. Both Discord texts go on giving the one count.

### The mark and principle training

The principle training passes over the mark in this mission: an accepted recommendation is weighed by its place alone, early in the first quarter of its mission's answers and later otherwise, and the mark has no effect on any weight, so the digest agent, its fixed call, and the table of weights stay as they are. The answers query goes on printing the mark with the rest of the block, so a later mission can still take it into account once finished missions carry marks.

### The mark in a discussion

When the block of the question under discussion carries a mark, `discuss-open-question` shows it with its reason, labelled as the recommendation pass's. It forms no judgment of its own on whether the question is a one-way door, and for a block without a mark, or one the pass has not reached, it says nothing on the matter.

### Where the definition stands

The definition of a one-way door is the plugin's, the same for every project, and stands in the text of `core/skills/recommend-all-open-questions/SKILL.md`, the skill that makes the mark. The shared pick procedure `core/shared/recommend-procedure.md` stays as it is and says nothing of one-way doors, and no file of the project holds or changes any part of the definition.

### Record of a two-way door

Only a one-way door leaves a trace in its block: a block judged a two-way door carries no record of that judgment. A two-way door is any block that carries a pick and no mark, so a pick made without a judgment, by an earlier copy of the plugin for instance, counts as a two-way door too and is recorded unread like every other unmarked pick.

### The queue and one-way doors

This mission changes nothing in the queue of Gurita for VS Code. The queue goes on telling only whether an open question is left, starts each action in its turn whatever the marks say, and passes over rounds only once no question is open. Whether a queued chain records a marked question's pick follows from the lines of its recipe alone. A later mission may take the queue up once the canvas of `gurita-vscode/mission_visual-nodes-for-the-queue/` is finished.

### The mark without the extension

Outside the extension, the mark and its reason stand in the question's block of `open_questions.xml` and nowhere else. No skill's print changes, and no report, list filter, or other new thing is added for them: the recommendation pass goes on printing its one fixed line and naming no question, and the review pass goes on listing the open questions by Short Title alone. A user without the extension opens the question document, or asks `discuss-in-mission-context`, which reads the whole document today, which questions are marked and why.

### Marked cards in the pane

In the Open questions pane of a mission's page, each marked question's card carries a badge naming the mark and, with it, the reason sentence. The sequence stays in the question document's order, the counter stays as it is, and First, Previous, and Next go through every card. The pane offers no way of going through the marked cards alone: it neither puts them first by an order of its own nor has a switch that shows only them.

### Form of the mark and earlier copies

The mark is a child element of the question's block, a sibling of the recommendation and at most one per block, whose text is the one sentence naming what cannot be undone; its presence is the mark. The open-question tool and the extension each learn this one element and stay as strict as today toward any other element or attribute. An earlier copy of the plugin or of the extension need not read a document holding the element: it may refuse the document, with the `Error:` line or the notice it gives today.

### The step with one-way doors open

In Gurita for VS Code the step choice and the recipe list never read the mark. Once every open question carries a pick, the diagram fills Derive tasks, the page lists Approve picks and review again, Derive tasks, and Derive and complete tasks, and Derive tasks is the primary button, whether or not a question is marked. This is meant for good, not as a postponement: the mark is information for the reader of the questions and steers nothing on the page's Actions list.

## Out of Scope

