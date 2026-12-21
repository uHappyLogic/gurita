# Project-wide principle training

## Goal

Bring the training of the recommendation guideline, the principle store `answer_decision_principles.md`, towards the way the task assignment guideline is kept, as described in `ideas/project-wide-principle-training/idea.md`. Where the store today learns from one named mission at a time, a training takes multiple missions into account at once, and the recommendations the author accepted in them, so that the store builds the author's full mindset. Gurita for VS Code's Settings window gains a section that prints how many new missions have passed since the store was last trained and does the training on one click, the author being consulted on the direction in which the store changes. The Gurita plugin is changed in whatever way is necessary to enable that to its full potential.

## Relevant starting state

### Principle store

`answer_decision_principles.md` stands at the project root, 7.6 KB holding a header paragraph and nine `### <Short Title>` entries, each a keep/eliminate directive with an optional one-line `*Origin:*`, and no status field or record of which missions it has learned from. Its header still names a `recommend-open-question` agent, which no longer exists: the recommendation pass picks inline. It is read whole by `core/shared/recommend-procedure.md`, the pick half of `/discuss-open-question` and `/recommend-all-open-questions`, which weighs a bearing principle as advice and cites it as an `<applied-principle>` child of the block, and by `/review-mission-idea`. `/init-mission-base-workflow` copies an older `milestones/` store to the root, and `tests/test_define_scope.py` and `tests/test_missions_live.py` name the root path.

### Per-mission capture skill

`core/skills/capture-mission-principle-updates/SKILL.md` is the store's sole writer. It takes one positional mission path, not `--mission`, live or finished, and walks that mission's `Manual-answer:`, `Alternative-answer:`, and `Recommendation-answer:` commits through a path-scoped log on its `open_questions.xml`. Each answer is classed `non-override`, `agrees`, or `overrides`. New principles come only from overrides with a reason (the author is asked for a missing one, offered a best guess, with blanket accept or skip choices) and from manual answers carrying reasoning. Agreeing answers are evidence only: an `<applied-principle>` they carry shields that entry from pruning or narrowing, and an accepted rationale contradicting an entry flags it for a narrow, generalize, replace, or delete ladder. It writes one whole-store rewrite in place, interactively, for the author to review with `git diff`, and on one confirmation commits it under `Principle-capture: <path>` with one body line per change, or restores its own snapshot. Its repeat guard greps that subject for the one path. The suite pins only its eight rows in `tests/fixed_console_lines.tsv`.

### Training history

This project has two `Principle-capture:` commits, both from 2026-09-27, under the retired subjects `Principle-capture: milestone_30_two-pass-recommendation-sweep` and `Principle-capture: milestone_31_inline-answer-sweep`, which have no trailing slash. Between them they added five entries and revised one, and no capture has run since. `/finish-mission` never invokes the capture. Nothing records which missions a store change was learned from except those commits' subjects.

### Answer commits

Every recorded answer is one commit on its mission's `open_questions.xml` and `requirements.md`. Its subject is `<Marker>: <Short Title>`. Its body is the lifted "`<option>` — `<rationale>`", the lifted "`<id>` — `<what-it-is>`", or the author's own text. Its removed lines hold the whole block as the author saw it, including its alternatives, `<applied-principle>` citations, and `<recommendation>`. A recommendation accepted one at a time with `/answer-open-question-with-recommendation` and one accepted by the sweep `/answer-all-open-questions-with-recommendation` commit with the same subject and body, so the log does not tell them apart. The extension's question card no longer carries an **Answer with recommendation** button: picks are accepted together through `Approve picks and review again`. Counted by subject, this history holds 1,230 `Recommendation-answer:`, 73 `Alternative-answer:`, and 35 `Manual-answer:` commits, the earliest from 2026-07-02.

### Question order

`core/tools/open_questions.py` keeps blocks in document order. `add` appends a block. `sort`, which the recommendation pass runs under `Question-ordering:`, moves the recommended blocks first in `walk` order: a block named by a `<depends-on>` tag comes before the block naming it, and ties stay in document order. The blocks with no recommendation follow. No step orders questions by impact, and "most-significant-first ranking" is a retired form of the recommendation pass in `core/skills/README.md`. The sweep records answers one commit each in `walk` order, and the extension's question view shows one card at a time with a position counter. A block's place among its siblings when it was answered can be read only from `open_questions.xml` at the parent of its answer commit.

### Missions tool and the finished-mission record

`core/tools/missions.py`, which the extension bundles, reads finished work from commits. `missions .` lists every mission, live and finished, with the finished ones newest first by finish date, and the extension's Finished missions row reads exactly that print (`src/finishedMissions.ts`). The record of finished missions starts at the first `Mission-finish:` commit, on 2026-11-18. It now holds 20 finished missions, and work finished earlier under milestone forms is not finished to the tool. `summary` and `show` give a finished mission's summary and `requirements.md`. No query reads `Principle-capture:` commits or a mission's answer commits.

### Settings window's Task assignment guideline section

The Settings window (`src/settingsWindow.ts`, page `src/webview/settings.ts`) has seven bordered, collapsible sections, each opening on one fixed line saying what it holds. Its **Task assignment guideline** section says whether `task_assignment_guideline.md` stands in the project root and draws one control, **Write the guideline** or **Update the guideline**. The control is disabled while no folder is open or while a guideline run is going, and the section shows no count. The section and every mission window are redrawn when the run's terminal closes. **Auto-assign and guideline runs** holds each extension-owned run's harness, model, and effort, kept per user in `~/.gurita/variants.json` under `runAssignments` (`src/runAssignments.ts`), which has entries for `assign` and `guideline` only. A run with no entry falls back to the default task assignment, and Claude Desktop is never offered.

### Guideline run

`src/guidelineRun.ts` starts one interactive line in a terminal of its own as `python3 runner.py chain [--close-when-finished] -- LINE`, its write (first write or update) judged from whether the file stands, with no git read at start. It keeps an in-memory note so only one run goes at a time. The line is composed by `composeLine` from the guideline run's three values and the extension-owned prompt `guideline_prompt.md`, filled by `src/guidelinePrompt.ts` with the write and the bundled missions tool's path. `scripts/bundle.js` copies that prompt, `assign_prompt.md`, `shipped_recipes.md`, and `core/tools/missions.py` into `bundled/`. The session learns from `Task-completion:` commits read with `tasks . --with-body --with-trailers`. An update reads only tasks completed since `git log -1 -- task_assignment_guideline.md` and asks only about kinds that are new or whose tasks ran under other values. The session commits the one file under a fixed subject once the person agrees, and the extension itself writes nothing.

### Finished mission window's Capture principles button

A finished mission's window (`src/finishedWindow.ts`), opened from the Finished missions row, carries one action, **Capture principles**. It runs the shipped button recipe `capture-mission-principle-updates` (`BUTTON_RECIPES.capturePrinciples` in `src/recipes.ts`), whose `fable high` variant is `claude "/gurita:capture-mission-principle-updates <path>" --dangerously-skip-permissions --model "fable" --effort high; # interactive`. The mission's path fills `<path>` positionally. The run starts at the project root in a terminal held under that path, with its variant picked once per workspace (`captureButton` in `src/pane.ts`). Nothing else in the extension reads the principle store or `Principle-capture:` commits.

### User documentation

`docs/workflow.md`'s "The answer-principle-learning loop" and `docs/skill-reference.md`'s `capture-mission-principle-updates <path>` entry describe the capture as run for one named mission, whenever the author likes and naturally after its finish. `docs/design-claims.md` claim 5, "Advice gets better with each mission", says the capture reads a mission's answers, mainly the overrides, and measures recommendation agreement with and without the store. `gurita-vscode/USAGE.md` documents the Settings window's sections, the guideline run, and the Capture principles button.

### Reference project

`/Users/lucask/workspace/bottom_up_kingdom/` holds a 21.7 KB root store of 18 entries, whose header names the retired skills `try-answer-questions-by-principle` and `try-capture-answer-principle`. Its store history is two `Principle-capture:` commits on 2026-09-25 (`milestone_90_…`, `milestone_92_…`), a hand edit on 2026-09-26, and the move to the root by `Workflow-bootstrap: missions` on 2026-11-22. It has 44 `Mission-finish:` commits, from 2026-11-20 to 2026-12-20, and 3,281 `Recommendation-answer:`, 335 `Alternative-answer:`, and 152 `Manual-answer:` commits. No `task_assignment_guideline.md` stands there, and its one live mission is defined.

### Record and work in flight

Of the 20 finished missions, Per-task assignment (2026-11-30) introduced `task_assignment_guideline.md`, its Settings run, Auto-assign, and the `Gurita-*` trailers. Activity bar view and per-mission windows (2026-11-23) made Settings a window of its own, and VS Code extension update pack (2026-12-20) is the latest finish. No other live mission overlaps this one's scope. The idea `ideas/project-wide-principle-training/` is marked handed over to this mission and stands untouched until this mission's finish removes it.

## Decisions

### Entries a training may change

A training treats the principle store as one body of principles, recomposed from the mindset the answers it reads show. Any entry, including one that none of the trained missions touched, may be narrowed, generalized, replaced, merged into a broader principle, or deleted wherever that fits the recomposed store better. Unlike the per-mission capture's evidence gate, a training is not bound to keep an untouched entry's meaning verbatim.

### Training mission range

Each training reads the recorded answers of exactly the missions that are new since the last training, the same set the Settings section counts, and never a mission an earlier training already read. The first training therefore takes the whole record. What earlier trainings learned reaches a later one only through the entries the store already holds.

### Live missions in training

A training reads the recorded answers of finished missions only, those with a `Mission-finish: <path>` commit. A live mission's answers stay unread, however many it already holds, until its finish brings its whole answer set into the next training, so every mission is read once, with a closed answer set.

### Answers before the record

A training reads only the answers of missions the missions tool lists, those under the current `mission_*/` form. It never reads an answer commit made under a `milestones/` directory before the first `Mission-finish:` commit (2026-11-18 in this project, 2026-11-20 in the reference project), and no second discovery pattern or fallback read is added for them. The two `Principle-capture:` commits of 2026-09-27 stay the only learning drawn from that era.

### Training instructions home

The training's instructions are a plugin skill under `core/skills/`, rendered into every host tree by the build and runnable by hand on Claude Code, Antigravity, or Codex without the extension. The Settings window's run starts a line naming that installed skill (`/gurita:<skill>`, `$gurita:` on Codex), as the Capture principles button runs `/gurita:capture-mission-principle-updates` today, and the extension holds no prompt of its own for the training.

### Question order for share

An accepted recommendation's place is its rank among its mission's answer commits (`Manual-answer:`, `Alternative-answer:`, `Recommendation-answer:`) in the order they were committed, read from the path-scoped log of the mission's `open_questions.xml`. The plugin's ordering of questions stays as it is, no impact ranking is introduced, and a training judges no impact itself.

### Early acceptance weight

An accepted recommendation in the early share yields a new principle only together with others. A candidate is drawn from early acceptances when the same reusable reasoning, or the same choice among the kinds of alternatives offered, recurs across several of them, typically in more than one mission, and no existing entry already holds it. A single early acceptance whose reasoning does not recur only counts as stronger evidence for or against existing entries.

### Override reason prompts

A training asks the author for no reason behind an override and invents none. An override recorded without a reason yields no candidate by itself, as a skipped prompt does in the per-mission capture, but counts as evidence from what its removed block holds: the recorded option against the rejected recommendation, and any cited entry it went against. Overrides recurring in one direction across missions can thus surface a principle or flag an entry where a single one could not.

### Training commit confirmation

After the consultation on direction, a training writes the whole changed store into the working tree, tells the author it is ready to review (with `git diff -- answer_decision_principles.md` or the editor's own diff), and asks once whether to commit it. The author can ask for changes in review rounds, each answered by editing the store in place and asking again, as in the per-mission capture and the guideline run. Acceptance commits the one file. An explicit rejection restores the store from the training's own snapshot and commits nothing.

### Training run assignment

The training is a third extension-owned run beside `assign` and `guideline`: a new `RunKey` with its own entry under `runAssignments` in `~/.gurita/variants.json`, kept per user for every project. It is picked in the Auto-assign and guideline runs section from the same harness, model, and effort lists, Claude Desktop never offered, and falls back to the default task assignment (or the shipped Claude Code, `opus`, `high`) while unset. The run's line is composed from those three values by `composeLine`, as the guideline run's is.

### Reference project role

The reference project `/Users/lucask/workspace/bottom_up_kingdom/` serves as design evidence only. Its history and store are read while the training is designed (its answer commits, the place of accepted recommendations among their questions, its 18-entry store with its retired-skill header, its milestone-era answers from before its finished-mission record) to inform choices such as the early share, volume handling, and what a training may change. The finished training is never run there.

### Store header upkeep

The training's instructions hold one canonical header paragraph that says only what the file is (confirmed keep/eliminate directives, weighed as advice and cited where they bear, an entry's presence meaning it is confirmed) and names no skill, agent, or procedure. Every training writes it verbatim above the entries, replacing whatever header stands, and a newly created store gets the same text.

### Last training record

A training commits the changed store under a fixed subject of its own, such as `Principle-training:`, and the latest commit under that subject marks when the store was last trained. A mission is new by its place in the log relative to that commit. The commit carries no list of what it read, its position alone being the record, and the store's text gains no bookkeeping. No other commit touching the store file passes for a training.

### Missions counted as new

A mission counts as new only when its `Mission-finish: <path>` commit comes after the last training record. Live missions never count, whatever answers they already hold. The count is the finished missions the `missions .` print lists, newest first, down to the last training.

### Training volume handling

Each mission's answer set is condensed first by an agent dispatched per mission. The agent reads that mission's answers in full and returns a fixed-shape digest: candidate principles with their evidence, support and contradictions for existing store entries, overrides and their reasons, and the directions its answers pull in. The training session reads only the digests and the current store, merges them, consults the author, and writes the store. Every training takes this one path, whatever its size.

### Per-mission capture fate

The skill `/capture-mission-principle-updates` is reshaped into the training, with no one-mission form and no alias kept. The finished mission window's Capture principles button, its shipped recipe, and `captureButton` are removed, so that window becomes a read-only view and the Settings section is the training's only entry point in the extension.

### Question set for share

The early share is counted against every question the mission recorded an answer for, under any marker (`Recommendation-answer:`, `Alternative-answer:`, or `Manual-answer:`), taken as one sequence across all its review rounds. An accepted recommendation is early when its place falls in the early share of that one sequence, so the questions of a later round, which come after the first round's, fall in it only when the first round is small.

### Answer commit record changes

Answer commits stay exactly as they are, and the plugin adds no record of a question's place or of how a recommendation was accepted. A training reads only what answer commits already hold: the subject, the body, and the removed block. A block's place among its siblings is found by reading `open_questions.xml` at the parent of the answer commit. A single acceptance is told from a sweep acceptance, if at all, only by a guess from runs of consecutive `Recommendation-answer:` commits close together in time.

### Reference project changes

The reference project `/Users/lucask/workspace/bottom_up_kingdom/` is strictly read only to this mission's work: no file, commit, branch, or ref in it changes. Any trial of the training over its history runs in a throwaway copy outside it, such as a temporary clone, and the trained store that run produces is looked at and then discarded. Training the reference project's own store is left to the author, who runs the shipped training there as an ordinary user after this mission.

### Earlier captures as trainings

Nothing counts as a training until the first training over several missions runs. No `Principle-capture:` commit of the per-mission capture, under any subject, is read as one, so until then every mission in the record counts as new (all 20 finished missions in this project, all 44 in the reference project).

### Answer reading mechanism

A new query of `core/tools/missions.py`, such as `answers PATH`, taking a root or one mission's path as `missions` does, joins each `Manual-answer:`, `Alternative-answer:`, and `Recommendation-answer:` commit to its mission by the discovery pattern read with `open_questions.xml`, live and finished alike. Per answer it prints the hash, date, mission, marker, and Short Title, the body with trailers dropped, and the question block the commit removed, verbatim and unparsed, in the order the answers were recorded. The training runs that one fixed call and does all interpretation itself: whether an answer agrees or overrides, the recommended option, and the `<applied-principle>` citations. The missions tool stays the one reader of git, and the training makes no git read of its own for answers.

### Count computation home

The missions tool `core/tools/missions.py` gains a new query, or a new option on an existing one, that finds the last training itself and prints the missions new since it, or their count. The extension runs it through the bundled copy with `python3` from the project root and reads its print, as `src/finishedMissions.ts` reads `missions .`, and makes no git read of its own for the count. A training runs the same query to find the missions it reads.

### Early share size

A training applies one hard cut at the lower bound of the author's range, for every mission: the early share is the first 25% of the mission's answer commits under any marker (`Manual-answer:`, `Alternative-answer:`, `Recommendation-answer:`), taken as one sequence in commit order across all its review rounds, the count rounded up. An accepted recommendation whose own place falls inside that share counts as consciously accepted, and every one after counts as a later acceptance. A mission whose opening places are all overrides or manual answers has no early acceptance.

### Training control at zero

The Settings section's training control is drawn disabled while the count of new missions is zero, as it is while no folder is open or a training run is going, and the section's fixed line then says that no mission has passed since the store was last trained. The control becomes enabled once the count reaches one.

### Section without a store

The Settings section is drawn whether or not `answer_decision_principles.md` stands. While none stands it says so on a fixed absent line and prints the count of new missions with every mission in the record counted as new. From a count of one it offers an enabled control for a first training that writes the store from those missions; at a count of zero the control is drawn disabled, as it is with a store standing. The zero-count fixed line is one neutral line that names no last training, such as saying no finished mission is new to train from, drawn whether a training has ever run or not. Once the store stands, the same control is the training that updates it, as Write the guideline turns into Update the guideline.

### Consultation triggers

A training consults the author only where the answers it reads pull apart on a direction: once for each such split, asking which of the two leanings the store should hold, whatever the size of the minority, so no majority threshold settles a split without them. Nothing else in the training asks them a question. New principles, revisions, narrowings, replacements, and deletions of existing entries, and form-only hygiene, are composed from the answers and the author's split choices, and reach the author only in the diff of the changed store they review before any commit.

### Store size bound

A training keeps the per-mission capture's rule unchanged: there is no ceiling on the store's entry count. Pruning by contradiction and merging of plain duplicates are the only count control, each directive is held to the soft 40–80-word compactness bar, and no entry is ever dropped or merged to reach a size. The recommendation pass and `/review-mission-idea` go on reading the store whole.

### Later acceptance weight

An accepted recommendation that falls after the early share stays evidence, at a lesser weight than an early acceptance or an override. It still bears on existing entries by citation and by contradiction, entering the training's cross-mission tally for or against an entry at a reduced weight, so it shields or flags an entry only when enough such acceptances line up, never on its own. It never sources or supports a new principle.

### Training skill name

The skill that runs a training is named `train-principle-store`. Its directory under `core/skills/` is renamed from `capture-mission-principle-updates`, the host trees are rebuilt, and every mention of the old name is rewritten, with no alias kept, so an old per-mission line fails instead of running a project-wide training. The Settings run starts `/gurita:train-principle-store`.

### Training commit subject

A training commits the store under the fixed subject `Principle-training: answer_decision_principles.md`, the marker followed by the store's path as a descriptor that never varies. The missions tool's query finds the last training by matching that whole subject exactly, as `finish_commits` in `core/tools/missions.py` matches a marker followed by a path. The subject carries no count of missions read and no other varying value.

### Count refresh triggers

The Settings section re-reads the count, by running the missions tool's new-since-last-training query, at exactly the moments the Task assignment guideline section is redrawn: every ready message of the window (its opening or a hidden window shown again), the Refresh command (which already calls `refreshSettings`), and the close of a training run's terminal. Nothing else re-reads it while the window stands open, and the Settings window is not tied to the git watcher, so a mission finished meanwhile shows only after one of those moments.

### Mission finished mid-training

Just before committing, a training runs its missions-tool query for new missions again. For each mission finished since its first read, it dispatches the per-mission digest agent, merges the new digest into the store it already changed, consults the author on any direction that digest adds, and asks again whether to commit. It repeats the check until one finds no new finish and only then commits, so every mission finished before the training's record has been read by it.

### Training section naming

The Settings section is headed **Answer decision principles**, after its file, and its one control reads **Train the principles** whether or not a store stands, the label never switching. Whether the run creates the store or updates it is told only by the section's absent or standing fixed line.

## Out of Scope

