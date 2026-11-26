# TASKS TODO

## Add The Shared Directed-Read Procedure

Add a shared procedure under `core/shared/` that states one step and only that step: taking the directions a project's context file gives on what to read before working in an area and reading the documents they direct for the area the calling runner names, without restating the context-file read itself. A direction is recognised from the runner's own reading of the file's prose, in any wording and under any heading, with no marker or fixed heading of the plugin's own, while a passage that only describes documents or cannot be read as a direction counts as none, and a directed document that is missing or unreadable gets no wording, fixed console line, or stop. Verified by reading the procedure against the `Shared directed-read procedure`, `Recognising project directions`, and `Unreadable directed document` decisions, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees, each holding the new file.

---

## Starting-State Procedure Follows Directed Reads

In `core/shared/starting-state-procedure.md`, keep step 2's read of the context file word for word and add, right after it, a reference to the shared directed-read procedure with the area passed and when the read is made: once, up front, for every part of the project the mission's goal and requirements reach, and then for every further area the exploration reaches, a folder it opens a file in, each area's directed documents read at most once in a run. A context file stating no directions leaves a run exactly as today, the reference finding nothing to follow. Verified by the diff leaving the existing read's wording unchanged, by reading the addition against the `Area of planning runners` decision, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Derive-Tasks Follows Directed Reads

In `core/skills/derive-tasks/SKILL.md`, keep step 3's read of the context file word for word and add, right after it, a reference to the shared directed-read procedure with the area passed and when the read is made: once, up front, for every part of the project the mission's goal and requirements reach, and then for every further area the skill's own reading reaches, a file it reads from the starting state's references, each area's directed documents read at most once in a run. A context file stating no directions leaves a run exactly as today, the reference finding nothing to follow. Verified by the diff leaving the existing read's wording unchanged, by reading the addition against the `Area of planning runners` decision, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Completion Procedure Follows Directed Reads

In `core/shared/complete-procedure.md`, keep step 2's read of the context file word for word and add, right after it, a reference to the shared directed-read procedure: the directed documents are read in step 2 for the areas of the files the task names, where what they say can fix criteria of the acceptance bar, and in step 3 the first time an edit reaches a file (creating, editing, deleting, renaming, or moving it) in an area whose directed documents are not yet read, before that change is made, shaping only how the edit is made while the bar stays exactly as step 2 derived it. The past-work read's trigger sentence is widened to name the documents the context file directs the procedure to beside `{{CONTEXT_FILE}}` as never explaining a file's shape, and the `core/shared/README.md` task-altitude rule's "never the context file" is widened the same way within that node's 12,000 bytes. Verified by reading both passages against the `Completion read timing` and `Past-work read and directed documents` decisions, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Discussion Skills Follow Directed Reads

In `core/skills/discuss-mission-goal/SKILL.md`, `core/skills/discuss-new-task/SKILL.md`, and `core/skills/ask-in-mission-context/SKILL.md`, keep each read of the context file word for word and add, right after it and as a fixed step of the skill's context gathering, a reference to the shared directed-read procedure with the area the skill passes: the part of the project the proposed goal and its placement reach, the system the issue touches, and the area the question concerns, none of the three giving a missing or unreadable directed document any wording of its own. The `core/skills/README.md` rule naming the context file's readers is brought to name all six and the directed read they follow, within that node's 12,000 bytes. Verified by the diff leaving each existing read's wording unchanged, by reading the additions against the `Other context-reading skills` decision, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Tasks Record Lasting Knowledge Where Directed

Give `core/shared/complete-procedure.md` an explicit step for a project whose context file directs that lasting knowledge is written in the same change that makes it true: the task writes the knowledge its own change makes true into the documents the project directs, and those paths go into its running list and so into its `Task-completion:` commit like any other touched file. A project whose context file states no such timing direction, recognised as the `Recognising project directions` decision states, keeps today's finish-only recording. Verified by reading the step against the `Recording by tasks or finish` decision, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Finish Records Lasting Changes Where Directed

Rework the lasting-changes and commit steps of `core/skills/finish-mission/SKILL.md` so that the skill reads the context file and writes each lasting change where the project's directions say such knowledge is recorded, picking the best-fitting stated place by its own judgment when the destination is unclear and recording only the changes the directed documents do not already hold as they stand at the finish, the plugin's criterion of a lasting change and the ban on a mission history section and accomplishment bullets staying as they are. The step keeps a running list of every path it edits, added as each edit is made and never found by diffing, and the commit step hands that whole list as PATHS beside the mission directory's removal in the one `Mission-finish: <path>` commit, a context file stating no placement rule giving exactly today's edit and commit; the skill's frontmatter description, opening paragraph, and confirm step, the `core/skills/README.md` finish rule, and the `core/shared/README.md` starting-state rule's reason are brought in line, each node within its 12,000 bytes. Verified by reading the skill against the `Recognising project directions`, `Change without a stated home`, `Definition of lasting knowledge`, `Finish commit change set`, and `Recording by tasks or finish` decisions, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Finish Checks And Reports Its Placement

Extend `core/skills/finish-mission/SKILL.md` so that the skill follows the rules the project states for its knowledge documents as it writes and runs the check the project states for them on the edited tree before committing, revising its own edits and re-running a failed check, and, when the check still fails, stops before the commit on a new fixed first line, committing nothing and reporting the failing check's output beneath it. A lasting change no stated place fits is left unrecorded and written into no file the directions give no room for, the mission finishing all the same with the report opening on a new fixed console line in place of `Mission finished.` and the unplaced change beneath it for the user to place by hand. Verified by reading the skill against the `Destination rules at finish` and `Change without a stated home` decisions, by each new line having its row in `tests/fixed_console_lines.tsv`, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing on the rebuilt trees.

---

## Correct The User Pages

Correct `docs/workflow.md`, `docs/skill-reference.md`, and `docs/ways-of-using.md` wherever they say that `/finish-mission` updates the context file for lasting changes or that the skills read the project's environment from that file alone, explaining in the same edit that a project's context file may state where lasting knowledge is recorded and what to read before working in an area, and that a context file stating neither behaves as today. The pages keep to user content, naming no `core/` file, shared procedure, or tool mechanic. Verified by reading each changed passage against the skills and shared procedures under `core/` as they then stand, by every link into and between the pages still resolving, and by both pytest runs passing.

---

## Correct The Root And Host READMEs

Correct the root `README.md` and the three host README templates under `scripts/hosts/claude/`, `scripts/hosts/antigravity/`, and `scripts/hosts/codex/` where they say the skills read the project's environment from the context file alone, explaining in the same edit that a project's context file may state where lasting knowledge is recorded and what to read before working in an area, and that a context file stating neither behaves as today; each definition's `CONTEXT_FILE` slot comment in `settings.toml` is brought in line where it says `finish-mission` updates that file. Each template names only its own host's mechanism. Verified by reading each changed passage against the skills under `core/` as they then stand, by each rebuilt `hosts/<host>/README.md` carrying its template's change, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing.

---

## Add Host Tests For Directed Knowledge

Add host-suite coverage of both halves of the new behaviour under `host_tests/`, each test naming no host and running against a seeded repository whose context file states placement and reading rules: one drives a finish and asserts from the git log that the `Mission-finish:` commit edits the directed document and not the context file, the other runs a task completion and asserts from the tool-call records that the directed document was read. No test of the skills' wording and none of a project stating no rules is added, and `host_tests/README.md` covers the new tests within its 12,000 bytes. Verified by each seeded history's assertions holding before the host runs, and by the host suite run the change owes under the trigger-set rule of `host_tests/README.md` passing with both tests.

---
