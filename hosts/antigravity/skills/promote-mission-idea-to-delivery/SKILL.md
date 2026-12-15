---
name: promote-mission-idea-to-delivery
description: Promote an idea to a new mission created from its goal section, marking the idea as handed over.
---

# promote-mission-idea-to-delivery

Hands an idea over as a mission, one way. It creates a new mission directory at `<scope>/mission_<slug>/`, directly in the scope the run works out itself, holding the three files every mission starts with — `requirements.md`, `open_questions.xml`, and `TASKS_TODO.md` — all created by the plugin's mission-definition tool, which also derives the directory name from the title, with the idea's goal section as the mission's goal, word for word. It then marks the idea as handed over, and records the new mission and the marked idea in one commit. Your work is reading the idea, working out the mission's scope, choosing the mission's title, writing the mark, handing the tool's output and the marked document to the commit procedure, and reporting the result; the mission's files are filled in by the skills that follow (`/specify-mission-starting-state`, `/review-mission-requirements`, etc.). This skill never updates `AGENTS.md`, and it activates nothing: every later skill is aimed at the new mission by being given the path the tool printed as its `--mission <path>`.

It asks nothing and checks no prerequisite of the workflow: no probe of git or of `python3` opens the run. Attended or headless, a run acts on the idea as it stands and on the project as it stands: it works the mission's scope out itself, on every run, from its own reading, takes no scope from anyone, shows no goal and no placement for approval, and puts none of the idea's open questions to anyone. One idea yields one mission, so an idea already handed over is never promoted a second time. Nothing of the idea but its goal section goes over: no open question of the idea is carried into the mission, whose `open_questions.xml` is created empty, and nothing of the idea's list of decisions to be made during delivery is carried either. The idea's open questions still standing are marked, where they stand, as left unanswered, and named in the closing report.

What an idea is kept in — its directory, its one document `idea.md`, the three sections standing under fixed headings, how an open question of an idea is named, and the handover mark — is stated in `~/.gemini/config/plugins/gurita/shared/idea-document.md`. Steps 2, 6, and 7 follow it.

## Usage

```
/promote-mission-idea-to-delivery --idea <path>
```

- `--idea <path>`: required — the idea, named by the repo-relative path of its directory, trailing slash included, e.g. `ideas/getting-started-guide/`.

Nothing else is given, and this is the skill's one form: the mission's goal is the idea's goal section and its scope the directory step 3 works out, never text of the invocation.

**Example:**
```
/promote-mission-idea-to-delivery --idea ideas/getting-started-guide/
```

## Workflow

### 1. Resolve the idea

Read and follow `~/.gemini/config/plugins/gurita/shared/resolve-idea.md` on the invocation text: it strips the leading `--idea <path>` and resolves `<IDEA_DIR>`. A missing flag, a flag with no value, and a path naming no idea are that procedure's own stop: its fixed line is the whole report, and nothing is created or edited.

Whatever the text holds after the idea's path is not read: nothing in it is taken as a scope, a title, or a goal, the run goes on exactly as if it were not there, and neither the run nor its report says a word about it.

### 2. Read the idea

Read `~/.gemini/config/plugins/gurita/shared/idea-document.md`, then read `<IDEA_DIR>/idea.md` whole, and take three things from the document, each by that file's rules.

**Whether the idea was handed over.** Apply that file's test for the handover mark. Where the mark stands, **stop without changing anything**: create no mission and edit nothing, the idea's document included, and print this one fixed line with nothing beneath it:

```
Mission not defined — the idea was already handed over.
```

The mark in the document is the whole test. Search no mission, live or finished, to tell a handed-over idea, and name neither the mission the mark names nor any other step in the stop.

**The goal.** It is the whole body of the `## Goal` section, from the line after the heading to the next `##` heading or the end of the file, with the blank lines around it left out: take it exactly as written, rewording and shortening nothing and adding nothing, neither the idea's path nor a note on the handover. Where the document holds no `## Goal` section, or the section holds no text, **stop without changing anything** and report the fixed line `Mission not defined — the idea holds no goal.` first, then below it what must be present: a `## Goal` section in the idea's document holding the goal.

**The open questions that stood.** Hold the Short Title of every open question standing in the `## Open questions` section, each `###` heading there, in document order, for step 8's report, each as step 7 leaves it: none when the document holds no such section or the section holds no question. They are read and nothing more: no question is answered, reworded, weighed, or asked of anyone, and none is written into the mission.

### 3. Work out the scope

The mission's scope is the directory its own directory will stand in. This run works it out itself, on every run, from its own reading made now: nothing given with the invocation names it, no earlier skill worked one out, and `idea.md` holds none. Read for it, as independent tool calls wherever one does not depend on another:

- **The whole idea.** `<IDEA_DIR>/idea.md` as step 2 read it, every section of it and not its goal alone: what the work is about, and which parts of the project it reaches.
- **The context file and what it directs to.** Read `AGENTS.md` for the project's domain context and overview. Right after that read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, with every part of the project the idea reaches as its AREA, holding what the directed documents say beside what you hold from `AGENTS.md`. When `AGENTS.md` states no such direction, that read finds nothing to follow, and a project holding no `AGENTS.md` gives nothing to read here: the run goes on from the idea and the layout.
- **The project's layout.** The directories and files as they actually stand in the working tree, as far as the idea reaches, so that the scope is found from what is there and never from a name the idea happens to use.

Then name the one directory that holds the core of the work — the code, module, or package the mission is about. Go as deep in the tree as the core allows, and take the root, `.`, only when the core is the project itself. Work the mission also needs outside that directory (documentation kept elsewhere, a shared configuration file, a test tree beside the package) is adjacent and does not widen the scope: never move up to cover it, or to the root for safety, since a mission placed higher overlaps every mission placed beneath it and so runs one at a time with all of them. The directory need not exist yet: when the core is still to be made, take the directory the work will live in and never fall back to an existing ancestor, since the tool creates a missing scope with any missing parents.

That one directory, written as its path relative to the workspace root, is `<scope>` from here on. Create no directory yourself: normalizing the scope, refusing one that is absolute, climbs out of the workspace root, holds whitespace or a shell-syntax character, or runs into something that is not a directory, and creating one that does not exist yet are the tool's. Show the scope to no one and ask no approval of it. It is written nowhere but into step 5's call: not into `idea.md`, and not into any other file.

### 4. Choose the title

Read the goal step 2 took and choose a short title that names the mission's objective (e.g. `Getting-started guide` for the example above). The tool derives the directory name from the title's first words, so lead with the words that identify the mission.

### 5. Create the mission

From the workspace root, run the tool once, passing the scope step 3 worked out and the title each as one quoted argument and the goal step 2 took, unchanged, on standard input through a **quoted-delimiter heredoc** (`<<'EOF'`, so nothing inside is expanded; pick a delimiter line the goal does not contain):

```
python3 ~/.gemini/config/plugins/gurita/tools/define_mission.py --at "<scope>" --title "<title>" <<'EOF'
<the idea's goal section>
EOF
```

On success the tool prints exactly two lines: the commit subject, then the mission's path, in its canonical repo-relative form with its trailing slash. Hold both unchanged for the steps below; compose, reword, and re-derive neither. The path is `<MISSION_DIR>` from here on.

If the call fails — the shell cannot find `python3`, or the tool exits non-zero with one `Error: <reason>` line on stderr — stop here and report it in full: the fixed line `Mission not defined — the definition tool failed.` first, then the shell's or the tool's line verbatim below it. The tool leaves nothing behind on failure, and the idea's document has not been touched, so there is nothing to clean up and nothing to commit.

### 6. Mark the idea as handed over

Only now that the mission exists, write the handover mark into `<IDEA_DIR>/idea.md`, in exactly the form and at exactly the place `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for it, with `<MISSION_DIR>` as step 5 holds it. Beside what step 7 puts right in the form, the mark is this run's only edit of the document, and no skill edits the idea after this run: answer, reword, reorder, and remove no open question under it, and touch no other section and no other file of the idea's directory.

### 7. Reread the form, and commit the mission and the marked idea

First take, on `<IDEA_DIR>/idea.md`, the step `~/.gemini/config/plugins/gurita/shared/idea-document.md` states under "Rereading the form before the commit": read its open questions and decision entries again and put right whatever departs from the form. The goal is no part of it and stays as step 2 took it.

Then read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call. Supply it these two inputs and no body:

- **PATHS** — the mission path, the tool's second line, exactly as printed (the directory holds exactly the three files the tool just created), and `<IDEA_DIR>/idea.md`, the document step 6 marked.
- **SUBJECT** — the tool's first line, exactly as printed.

The commit tool runs the dirty-own-path guard, the path-scoped staging, and the commit. The promotion is this one commit: the new mission and the marked idea land together under the mission's subject, and the mark gets no commit and no subject of its own.

### 8. Report

On the success path — the commit in step 7 recorded the new mission and the marked idea — print the fixed terse status line first:

```
Mission defined.
```

Beneath it print only these, in this order:

- **Where the mission was placed** — one line, `Placed at <MISSION_DIR>`, the path exactly as the tool printed it, trailing slash included.
- **The idea's open questions that stood** — where step 2 held any, the line `Left unanswered in the idea:` and under it the Short Titles it held, one per line, in document order. Where it held none, print neither that line nor a list.

Do not add the title, the goal text, how the scope was worked out, what a standing question asks, or a next-step pointer: name no skill, no invocation, and no command.

If instead the step-7 commit tool printed `Nothing committed — none of the paths changed.` (neither the mission directory nor the idea's document held an uncommitted change, so nothing was committed), do not print the status line or anything beneath it — print this one fixed line and nothing else:

```
Mission not committed — its directory held no uncommitted file.
```
