# Project-defined knowledge placement

## Goal

Make the plugin agnostic about where a project keeps its lasting knowledge. `/finish-mission` stops writing lasting changes into the context file by rule and records them wherever the project's own context file says such knowledge belongs; the runners that read project context (the starting-state procedure, `derive-tasks`, the completion procedure) read the context file and then whatever it directs them to read for the area they work in. The plugin prescribes no structure of its own (no tree, no node format, no size rule), and a project whose context file states no such rules behaves exactly as today.

## Relevant starting state

### `finish-mission`'s lasting-changes step

Step 5 of `core/skills/finish-mission/SKILL.md` scans the completed tasks and requirements for changes that affect how future missions are worked (new tools, new working conventions, new documentation locations, structural changes) and, when it finds any, updates "the relevant section" of the context file, forbidding a mission history section or accomplishment bullets there and skipping itself when nothing changed. No step has the skill read the context file, or anything that file points at, before the edit. Step 6 hands the commit procedure the context file as PATHS only on a pass where step 5 edited it, at most one path beside the mission directory's removal, decided as the edit is made and never by diffing. The skill's frontmatter description, its opening paragraph, and its confirm step name the context file as well.

### The runners that read project context

Three runners read the workspace root context file as the one named source of a project's environment: `core/shared/starting-state-procedure.md` (step 2, suggesting `/init` when the file lacks that context), `core/skills/derive-tasks/SKILL.md` (step 3, and step 5's grouping of briefs by the project's organization as that file gives it), and `core/shared/complete-procedure.md`, which the inline `complete-task` skill and every dispatched completion agent follow. Each holds from it the domain context, working conventions, available tools, and how work is verified as done, and none has a step that follows a direction in the file to a further document, for the area worked in or otherwise. The completion procedure also takes its finishing and done-verification conventions from that file, names `README.md` beside it in `## Project context`, and in its past-work read counts only the mission's goal, starting state, and decisions as explaining a file's shape, never what the context file says about the file. Every path a task touches goes into its running list and so into its `Task-completion:` commit, whatever file it is. Three further skills read the context file and are not named in the goal: `discuss-mission-goal`, `discuss-new-task`, and `ask-in-mission-context`.

### The `CONTEXT_FILE` slot and the bootstrap

`core/` names the context file only through the `{{CONTEXT_FILE}}` slot, a one-word value per host definition (`CLAUDE.md` for Claude Code, `AGENTS.md` for Antigravity and Codex) used by ten files under `core/`, always as a single file and at the workspace root wherever a use gives its location. `init-mission-base-workflow` writes only the `## Mission Workflow` section into it, exactly as `core/shared/workflow-guidance.md` states it: that section says where missions live and how each is named and finished, nothing about where lasting knowledge goes, and the guidance forbids documenting the project's environment in it. The environment context itself is written outside the plugin, by the host's `/init` or by hand. The one file of its own the plugin keeps at the workspace root is the principle store `answer_decision_principles.md`, written by `capture-mission-principle-updates` and read by the recommendation procedure.

### Where the current behaviour is stated outside the runtime files

Rules in three nodes state it: `core/skills/README.md` (the `finish-mission` rule's "the context file a path only when edited for lasting changes", and the rule "Environment context comes from the context file", naming the three readers), `core/shared/README.md` (the starting-state rule's reason citing finish's context-file edit, and the task rule's "never the context file"), and `core/agents/README.md` (the completion agent carrying on from the context file after a failed past-work read). `core/skills/README.md` stands at 11,997 bytes and `core/shared/README.md` at 11,936 of the 12,000-byte node budget, and the root `CLAUDE.md` at 19,865 of its 20,000. For users, `docs/workflow.md`, `docs/skill-reference.md`, and `docs/ways-of-using.md` each say finish updates the context file only for lasting changes, and the root `README.md` and the three host README templates say the skills read the project's environment from the context file. Each definition's `settings.toml` comments the slot as the file the skills read, the bootstrap creates or extends, and `finish-mission` updates.

### This repository's own knowledge tree

This repository is itself a project whose context file states where knowledge goes and what to read. The root `CLAUDE.md`'s `## Rules` open with "An area's lasting knowledge goes to the node of the folder holding it" and "Before working in a folder, read the nodes on the way down to it", over thirteen `README.md` nodes and four folder descriptions in the root, with a fixed part set, a fixed pointer form, and byte budgets that `tests/test_knowledge_tree.py` checks. The tree is kept up outside the plugin by the maintainer-only `/update-knowledge-tree` skill under `.claude/skills/`, whose anchor is its latest `Knowledge-tree-update:` commit, and the log holds no such commit. Since the root was replaced on 2026-11-25 two missions have finished, `mission_readme-knowledge-tree/` and `gurita-vscode/mission_claude-desktop-harness/`: both finish commits changed only the mission's three files, and the second mission's twelve task commits changed no node. Of the six finish commits before those, three edited `CLAUDE.md`, each a change of two to six lines.

### Checks on the affected files

No test reads the wording of finish's step 5 or of a runner's context-file read. `tests/test_commit_procedure_call.py` runs the commit procedure's call on a fixture built as a finish's lasting-changes edit, one `CLAUDE.md` path beside the mission directory's removal, and `tests/test_fixed_console_lines.py` checks every row of `tests/fixed_console_lines.tsv` against every rendered host tree, six rows for `finish-mission` among them. The host suite's three tests cover a `derive-tasks` refresh, plugin-root resolution, and subagent write tools, and drive neither a finish nor a context-file read. The build's `host-name-in-core` check and the rule that rendered files carry no rationale and name no host bind any wording under `core/`, and the three trees under `hosts/` are rebuilt and committed with every change there.

### The record and what is in flight

The scope's overview lists twelve finished missions, the oldest finished on 2026-11-18. One bears here: `mission_readme-knowledge-tree/` (finished 2026-11-25) built the tree above, and its decision `Placement mission dependency` records that the tree holds with the plugin as it stood, that the root's rules on where knowledge lives and how nodes are read were written as plain directions a runner could follow, and that once a plugin following such directions lands, `finish-mission` and the context-reading runners use them with no further change to the tree. No other live mission overlaps this scope.

## Decisions

### Unreadable directed document

No runner's text states what happens when the context file directs it to a document that does not exist or cannot be read. The starting-state procedure, `derive-tasks`, and the completion procedure each fall back on their general handling. For the completion procedure, followed inline or by a dispatched agent, that is its opening rule: diagnose the root cause, fix it, retry, and never skip a step. The planning runners have no rule for the case, and its outcome is left to the session's judgement. The case therefore gets no wording, no fixed console line, and no stop of its own.

### Other context-reading skills

`discuss-mission-goal`, `discuss-new-task`, and `ask-in-mission-context` also follow what the context file directs, beside the three runners the goal names. Each reads the context file and then, as a fixed step of its context gathering rather than at its own discretion, whatever the file directs for the area it works in: for `discuss-mission-goal` the part of the project the proposed goal and its placement reach, for `discuss-new-task` the system the issue touches, and for `ask-in-mission-context` the area the question concerns. All six readers of the context file therefore follow its directions the same way, and the mission edits these three skill texts and the `core/skills/README.md` rule that names the readers. Like the other readers, none of the three gives a missing or unreadable directed document any wording of its own.

### Shared directed-read procedure

A new shared procedure under `core/shared/` states the new step once, and only that step: taking the directions the context file gives and reading the documents they direct for an area the calling runner names. It does not restate the context-file read itself. Each reader of the context file keeps its existing context-file read word for word and adds, right after it, a reference to the procedure, together with the area it passes and when it reads. This holds for the three runners the goal names (the starting-state procedure, `derive-tasks`, and the completion procedure) and for `discuss-mission-goal`, `discuss-new-task`, and `ask-in-mission-context`, which follow the directions the same way. A project whose context file states no directions meets the same runner text as today apart from that one reference, which finds nothing to follow.

### Recognising project directions

A runner tells whether the context file states a rule on where lasting knowledge is recorded, or on what to read before working in an area, from its own reading of the file's prose. A rule counts wherever the file directs either thing, in any wording and under any heading. A passage that only describes documents (a directory list, a link to a docs folder, a note of what a README holds) and directs nothing does not count, and a passage the runner cannot read as such a direction counts as none, so doubt falls on today's behaviour. The plugin defines no marker and no fixed heading, and a project counts as stating no such rules, and so behaves exactly as today, when its context file holds no such direction.

### Change without a stated home

When the context file states where lasting knowledge is recorded and a lasting change's destination is unclear among the stated places, `finish-mission` picks the best-fitting one by its own judgment. When no stated place fits the change, it leaves the change unrecorded, finishes the mission all the same, and reports the unplaced change on a new fixed console line, beside or in place of `Mission finished.`, for the user to place by hand. An unplaced change never blocks the finish and is never written into a file the project's directions give no room for.

### Destination rules at finish

`finish-mission` follows the rules the project states for its knowledge documents as it writes, then runs the check the project states for those documents on the edited tree before committing. When the check fails, it revises its own edits (for example by compressing the text it added) and re-runs the check. If the check still fails after that, it stops before the commit, committing nothing, and reports the failing check's output. The plugin prescribes no form or size rule of its own, so the project's stated check is the only authority on whether an edit to its documents holds.

### Finish commit change set

Every file `finish-mission` edits for lasting changes, wherever the project's directions send it, goes into the one `Mission-finish: <MISSION_DIR>` commit as PATHS beside the mission directory's removal. Step 5 keeps a running list of the paths it edits, adding each as the edit is made and never finding them by diffing, and step 6 hands that whole list to the commit procedure, or no paths when step 5 edited nothing. The edits are never committed apart from the removal, and no second marker is introduced. A project stating no placement rules gets exactly today's commit: the context file alone when it was edited, otherwise the removal alone.

### Area of planning runners

`derive-tasks` and the starting-state procedure each read the directed documents once, up front, for every part of the project the mission's goal and requirements reach. Each then also reads them for every further area its own reading reaches: a folder the starting-state exploration opens a file in, or a file `derive-tasks` reads from the starting state's references. Each area's directed documents are read at most once in a run.

### Completion read timing

The completion procedure reads the directed documents in step 2 for the areas of the files the task names, and what it reads there can fix criteria of the acceptance bar. In step 3 it also reads them the first time its edits reach a file in an area whose directed documents it has not yet read, before it makes that change. Reaching a file means creating, editing, deleting, renaming, or moving it, as the running list counts paths. The late read shapes only how that edit is made, as the past-work read's late form does today, and the acceptance bar stays exactly as step 2 derived it.

### Past-work read and directed documents

In the completion procedure's past-work read a directed document counts no more than the context file does. Only this mission's goal, relevant starting state, and recorded decisions explain a file's shape, and what any document the context file directs the procedure to says about the file, however fully it gives the reason, never spares the read. The trigger sentence's clause in `core/shared/complete-procedure.md` is widened to name the documents the context file directs it to beside `{{CONTEXT_FILE}}`, and the `core/shared/README.md` task-altitude rule's "never the context file" is widened the same way.

### Principle store location

The principle store stays the plugin's own fixed-path file `answer_decision_principles.md` at the workspace root, written only by `capture-mission-principle-updates` and read in place by the recommendation procedure, exactly as today. Making the plugin agnostic about where a project keeps its lasting knowledge does not reach it: the store is the plugin's own answering artifact, not project knowledge whose home the project decides, and it stands outside this mission's scope. Moving it would be a separate later mission.

### Informing project authors

A project's author learns of the feature from the user documentation alone. The `## Mission Workflow` section stated in `core/shared/workflow-guidance.md` stays as it is, so every bootstrapped context file stays as it is too. `docs/workflow.md`, `docs/skill-reference.md`, `docs/ways-of-using.md`, the root `README.md`, and the three host README templates are corrected in this mission anyway, because each says that finish updates the context file or that the skills read the environment from it alone. In the same edit they explain that a project's context file may state where lasting knowledge is recorded and what to read before working in an area, and that a context file stating neither behaves as today.

### Definition of lasting knowledge

The plugin's criterion stays the only test of what `finish-mission` records: changes that affect how future missions are worked (new tools, working conventions, documentation locations, structural changes). The ban on a mission history section and accomplishment bullets stays fixed as well. What the project's context file says its knowledge documents hold is used only to choose where each such change is written, never to widen or narrow what counts as lasting.

### Recording by tasks or finish

`core/shared/complete-procedure.md` gains an explicit step for a project whose context file directs that lasting knowledge is written in the same change that makes it true: the task writes the knowledge its own change makes true into the documents the project directs, and those paths go into its running list and so into its `Task-completion:` commit like any other touched file. `finish-mission` keeps its lasting-changes step but records only the lasting changes the directed documents do not already hold, judged by reading them as they stand at the finish. A project stating no timing direction keeps today's finish-only recording.

### Checking the new behaviour

The mission adds host-suite coverage of both halves of the new behaviour, each against a seeded repository whose context file states placement and reading rules. One test drives a finish and asserts from the git log that the `Mission-finish:` commit edits the directed document and not the context file. The other runs a task completion and asserts from the tool-call records that the directed document was read. The case of a project stating no rules is left to the existing checks, and no test of the skills' wording is added.

## Out of Scope

