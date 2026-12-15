---
name: finish-mission
description: Finish a mission by removing its directory in one commit whose body summarizes its accomplishments, recording lasting changes in AGENTS.md or where it directs.
---

# finish-mission

Wraps up the mission named by `--mission` — verifies that no open question stands and all tasks are done, composes a summary of what the mission accomplished, and records it as the body of one `Mission-finish: <MISSION_DIR>` commit that removes `<MISSION_DIR>` from the project, together with the edits recording the lasting changes the mission introduced to the project's environment context, if any: each written where `AGENTS.md` directs lasting knowledge to be recorded, and only when the documents there do not already hold it, or into `AGENTS.md` itself when it states no such direction. Where the mission's goal names the idea the mission was handed over from and that idea's directory still stands, the same commit removes the idea's directory beside the mission's: a carried-out idea leaves with its mission, and no other skill removes an idea. Edits written under such a direction pass the check the project states for those documents before the commit, and a lasting change no place it states fits is reported, never written. A mission is finished exactly when its directory is gone: its files stand at the finish commit's parent, the plugin's missions tool's `summary` and `record` queries print the commit's body back as the mission's summary, and reverting the finish commit makes the mission live again, its idea standing again with it. It never invokes `/capture-mission-principle-updates`. Run this when every open question is answered and all tasks are complete.

## Usage

```
/finish-mission --mission <path>
```

The required leading `--mission <path>` names the mission by its repo-relative path, exactly as the definition tool printed it, trailing slash included, e.g. `mission_user-guide/`.

## Workflow

### 1. Resolve the mission

Follow `~/.gemini/config/plugins/gurita/shared/resolve-mission.md` to resolve `<MISSION_DIR>` from the required leading `--mission <path>`. A call naming no mission, or one that does not match, ends on that procedure's stop, its fixed line opening the report.

### 2. Read mission content

In parallel, as two independent tool calls:
- Read `<MISSION_DIR>/requirements.md` — to extract the mission's title, its **Goal**, and its key decisions. The title is the text of the file's top-level `# ` heading as it stands.
- Run the plugin's missions tool, to list what was concretely built:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py tasks <MISSION_DIR> --with-body --bodies 10
  ```

  It prints, newest first, one tab-separated line per task completed in the mission (the commit's abbreviated hash, its date, the mission directory, and the task title), with the verified bar of each of the 10 newest tasks indented beneath it, every older task its line alone, and prints nothing when no task has been completed, which is no failure.

If the call fails, stop and report it, writing and committing nothing: the fixed line `Cannot finish the mission: the completed-task read failed.` first, then its one `Error: <reason>` line from stderr verbatim below it.

**The mission's idea.** Once `requirements.md` is read, tell from its **Goal** alone whether the mission has an idea to remove. A mission holds its idea's path only where the goal's own wording names it: a path to an idea's directory, or to the `idea.md` inside one, written in the goal's prose. Take the directory such a path names, written from the workspace root with its trailing slash, and hold it as `<IDEA_DIR>` only when both of these hold:

- **The idea's directory still stands** — `<IDEA_DIR>/idea.md` exists in the working tree.
- **The idea was handed over as this mission** — read `~/.gemini/config/plugins/gurita/shared/idea-document.md` and apply its test for the handover mark to `<IDEA_DIR>/idea.md`: the mark stands, and the path it names, the one in backticks right after `Handed over as`, is exactly `<MISSION_DIR>`.

When the goal names no such path, or a path it names fails either test, the mission has no idea to remove: hold no `<IDEA_DIR>`, print nothing about it, and go on, the finish running exactly as it does for a mission with none. The goal is the whole source: read no other section of `requirements.md` for an idea, search no directory and no commit for one, and run no tool to find one. An idea that is another mission's, or that was never handed over, is left standing however the goal names it. The idea is read here and nothing more: this skill never edits it.

### 3. Verify the mission is done

First check that no open question stands. Run

```
python3 ~/.gemini/config/plugins/gurita/tools/open_questions.py list <MISSION_DIR>
```

It prints the Short Title of every `<open-question>` block still in `<MISSION_DIR>/open_questions.xml`, one per line. If it prints nothing, proceed. If it prints anything, stop immediately, writing and committing nothing whatever tasks step 2's `tasks` call listed, and output, with the printed lines as the bullets verbatim:

```
Cannot finish the mission: the following open questions must be resolved first:
- <Short Title>
- ...

Each listed question must be answered, since a mission is finished only once no open question stands.
```

The closing line is the remedy, stated as what must change in the mission: name no skill, no invocation, no shell command, and no re-run beside it.

If the call fails, stop and report it: the fixed line `Cannot finish the mission: the open-question check failed.` first, then its one `Error: <reason>` line from stderr verbatim below it. This `list` call is the whole check — never read `open_questions.xml` to make it yourself.

Then check that `<MISSION_DIR>/TASKS_TODO.md` contains no `##` sections. If tasks remain, stop: print the fixed line `Cannot finish the mission: tasks remain to be completed.` first, then below it the remedy, stated as what must change and naming no skill, invocation, shell command, or re-run: the remaining tasks must be completed or moved to another mission.

### 4. Compose the completion summary

Write a short summary (3–8 bullet points) of what was accomplished. Draw from:
- The Goal section of `requirements.md`
- The completed tasks step 2's `tasks` call listed, each by its title and, for the 10 newest, its verified bar
- Any significant decisions recorded in `requirements.md`

Keep each bullet to one sentence, factual and grounded in the requirements and completed tasks — never an invented accomplishment. Focus on what now exists in the project, not on process.

Then compose the finish commit's body from it, in exactly this shape: the title from step 2 on the first line, one blank line, then the bullets, one `- ` line each.

```
<title>

- <accomplishment bullet>
- <accomplishment bullet>
- ...
```

The body is the mission's record, which the missions tool prints back, so it holds nothing else: no heading marker, number, date, or path. A trailing trailer block (one paragraph of `Token: value` lines, such as a `Co-Authored-By:` line) is allowed after the bullets, separated from them by one blank line; the missions tool leaves it out of what it prints.

### 5. Record lasting environment-context changes where the project directs

Scan the completed tasks and requirements for changes that affect how future missions are worked — new tools now available, new working conventions adopted, new documentation locations, or structural changes to how the project is organized. This test alone decides what counts as a lasting change: what `AGENTS.md`, or any document it directs to, says the project's documents hold only chooses where a change is written, and never widens or narrows what counts.

If nothing in the mission changes the project's environment context or structure, skip this step entirely.

If any such changes exist, read `AGENTS.md` at the workspace root and tell whether it states where lasting knowledge is recorded, from your own reading of its prose: such a direction counts wherever the file gives it, in any wording and under any heading, while a passage that only describes documents and directs nothing — a directory list, a link to a documentation folder, a note of what a README holds — is not a direction, and neither is a passage you cannot read as one: in doubt, it counts as none.

- **When it states no such direction**, update the relevant section of `AGENTS.md`.
- **When it states one**, read, as they stand at this finish, the documents at the places it states that each change could go to, and leave unrecorded every change they already hold, whether a task of this mission wrote it there with the change that made it true or it stood there before. Write each remaining change into the place the direction states for knowledge of its kind, `AGENTS.md` itself included when it is one of those places. When a change's destination is unclear among the places the direction states, pick the one that fits the change best by your own judgment. When no place the direction states fits a change, leave it unrecorded and write it into no file, `AGENTS.md` included, holding it as an unplaced change for step 7 to report; the mission finishes all the same. As you write, follow every rule the project states for the documents you edit, in `AGENTS.md` or in those documents themselves, such as the form they keep, the parts they hold, or a size limit.

Do **not** add a mission history section or accomplishment bullets to `AGENTS.md` or to any other document this step edits.

**Record the paths you edit.** Keep an explicit running list of every path this step edits, a document it creates included, each written as its path from the workspace root and added as its edit is made, never reconstructed afterwards by diffing or inspecting the tree. The list stays empty when this step is skipped or edits nothing. It is the whole set step 6 commits beside the removal.

**Run the project's check on the edited tree.** When you wrote under a direction, the running list is not empty, and the project states a check for the documents you edited (a command, test, or script that `AGENTS.md` or one of those documents names as verifying them), run that check before step 6, its exit status deciding whether it passed. When it passes, go on to step 6. When it fails, revise your own edits to repair what its output reports, for example by compressing the text you added, changing no text this step did not write, and run the check once more. When that second run passes, go on to step 6. When it fails too, stop before step 6, committing nothing and leaving your edits uncommitted in the working tree: print the fixed line `Cannot finish the mission: the knowledge-document check failed.` first, then that run's output below it, as the check printed it. When you wrote under no direction, edited nothing, or the project states no such check, go on to step 6 with no check run.

### 6. Commit the finish

Read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call. Supply it these four inputs:

- **REMOVALS** — `<MISSION_DIR>`, exactly as resolved, trailing slash included, and, where step 2 holds an `<IDEA_DIR>`, that directory as a second removal beside it, each written after its own `--remove`, the mission's first: the commit tool removes the mission's directory, and the idea's with it, and records every removal in the same commit. Where step 2 holds none, `<MISSION_DIR>` is the one removal.
- **PATHS** — **every path on step 5's running list**, each written out in full as its own argument, and none when the list is empty, the commit then recording the removals alone. This set is exactly the list step 5 kept as its edits were made — never found by diffing or inspecting content.
- **SUBJECT** — `Mission-finish: <MISSION_DIR>`, the path exactly as resolved, trailing slash included.
- **BODY** — the body step 4 composed.

The commit tool runs the dirty-own-path guard, each removal, the path-scoped staging, and the commit, so the mission and its idea leave in this one commit, under this one subject, and reverting it restores both; nothing else is removed, edited, or committed, and no second commit is made for the idea.

### 7. Confirm

On the success path, when step 5 left no unplaced change, print exactly one fixed terse status line and nothing else:

```
Mission finished.
```

When step 5 left any unplaced change, print this fixed line in its place first, then below it each unplaced change as one `- ` bullet saying what the change is, for the user to place by hand, and nothing else:

```
Mission finished — lasting changes left unplaced.
- <unplaced change>
- ...
```

Do not restate the mission name, the tasks-completed count, the accomplishment bullets written into the commit body, the removal, the idea's included, any document or section step 5 edited, or the commit. Do not print any next-step or handoff pointer.

If step 6's commit tool printed `Nothing committed — none of the paths changed.` (the pass changed no files, so nothing was committed), do not print either success line. Instead print this one fixed no-op line and nothing else:

```
Nothing to finish — no changes to commit.
```
