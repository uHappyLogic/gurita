---
name: discuss-new-mission-idea
description: Open a new idea through a conversation that asks for inputs only, writing its idea.md and offering to promote it to a mission.
---

# discuss-new-mission-idea

Opens a new idea, once: it writes the idea's directory and its one document, `ideas/<slug>/idea.md`, from what you describe, commits it, and then holds a conversation that captures the core of what you want done, writing what the conversation settles into that document. An idea comes before a mission and binds no work. Its document holds the goal, which the idea's mission will take word for word, and whatever else you said of it.

The conversation asks for inputs only: what only you hold, what you want done. It never asks for a decision on how the work is carried out, which is settled later, in the idea's mission, and it asks for no order among missions and no point at which the mission stops. It writes no open question into the idea either: finding what an idea still lacks, and writing that into its document, is left to the idea's review pass, the one author of an idea's open questions.

The idea is written and committed before anything is asked, so a run with no one to answer, a headless run, still leaves the idea behind: written from the invocation text alone, committed, and reported, with nothing invoked. Once the conversation closes, the skill proposes where the idea's mission would be placed, asks one approval, and on approval invokes `/promote-mission-idea-to-delivery` on the idea in the same session, which creates the mission.

How the skills shaping an idea tell an input from a decision, what they do with each, and how samples are shown is stated in `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`; what an idea is kept in, its directory, its document, the title heading that opens it, and the three sections standing under fixed headings, is stated in `~/.gemini/config/plugins/gurita/shared/idea-document.md`. Steps 2 to 7 follow the two.

## Usage

```
/discuss-new-mission-idea <idea_description>
```

- `<idea_description>`: a free-form description of what you want done, however rough.

No name and no location is given for the idea: the skill chooses its title, and every idea is created under `ideas/` at the workspace root.

**Example:**
```
/discuss-new-mission-idea add a getting-started guide that walks a new user through their first session
```

## Workflow

### 0. Check the prerequisites

The workflow's skills commit their own changes with git and run the plugin's stdlib-only Python tools, kept in its `tools` directory, as `python3`, so the workspace root must lie inside a git work tree and a Python 3.9 or later interpreter must answer as `python3`. Check both here, on every invocation, before anything is read or written, since the idea this skill writes is the project's first write in the workflow: git first, then Python, each stopping before any write on its own fixed line. A project failing both stops on the git line alone, the Python check never reached.

**Git.** Run `git rev-parse --is-inside-work-tree` once, in the workspace root. If it prints `true`, the check passes: continue to the Python check. It passes anywhere inside a work tree — a subdirectory of a larger repository, or a freshly initialized repository with no commits yet — with no existing commit required, no match with the repository's top level required, and no advisory printed when the two differ.

Otherwise — the shell reports `git` as not found, or the probe prints `false` or fails with a not-a-repository error — **stop before any write**: create nothing, prompt for nothing, and never run `git init` yourself. Print one full message whose first line is the fixed line

```
Idea not opened — no git work tree at the workspace root.
```

and whose lines below it state, in order:

- **What it looked for** — a git work tree at the workspace root.
- **What it found** — that the `git` executable is missing, or that the directory is not a work tree.
- **The remedy** — stated as what must be present: git itself when the executable is missing; otherwise a git work tree holding the workspace root.

Name no skill, no invocation, no shell command, and no re-run in the message.

**Python.** Run `python3 --version`. If it prints a version of 3.9 or later, the check passes: continue to step 1. Compare the version numerically, minor by minor — `3.10` and `3.13` are later than `3.9`, `3.8` is not.

Otherwise — `python3` is not found, or it reports a version below 3.9 — run `python --version` as well. Its result decides nothing about passing; it only makes the message below precise. Then **stop before any write**: create nothing, and print one full message whose first line is the fixed line

```
Idea not opened — no suitable python3 interpreter.
```

and whose lines below it state, in order:

- **What it looked for** — a Python 3.9 or later interpreter answering as `python3`, and failing that as `python`.
- **What it found** — for each of the two names, that it was not found or the exact version it reported.
- **The remedy** — stated as what must be present, a Python 3.9 or later interpreter answering as `python3`: when `python` reported 3.9 or later, that interpreter exists under the other name and must be exposed as `python3` (a `python3` symlink or alias on the PATH, or the platform's equivalent); otherwise Python 3.9 or later must be installed so that `python3` resolves to it.

Name no skill, no invocation, no shell command, and no re-run in the message.

### 1. Read project context

Before any read, look at the invocation text. Given no `<idea_description>`, there is nothing to open an idea from yet: write nothing, and print one message whose first line is the fixed line

```
Idea not opened — no text was given to open it from.
```

with one sentence beneath it asking, in plain words, what the author wants done. End the turn there. A reply is taken as the description, and the run goes on from here with it; a headless run, with no one to reply, ends on that message.

In the same turn, as independent tool calls, read `AGENTS.md` for the project's domain context and overview, read `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` and `~/.gemini/config/plugins/gurita/shared/idea-document.md`, and run, from the workspace root, the plugin's missions tool for the overview of the project's record — every mission recorded, live or finished:

```
python3 ~/.gemini/config/plugins/gurita/tools/missions.py missions .
```

It prints one tab-separated line per mission (`live` or `finished`, the finish date or `-` for a live one, the mission's path, and its title; the live ones first, then the finished ones newest first), and prints nothing when the project has no mission yet, which is no failure. Run it once on every invocation, before the idea is written, whatever the idea names. Together the reads ground all questions in the real project state.

Right after the `AGENTS.md` read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, holding what the directed documents say beside what you hold from `AGENTS.md`. This is a fixed step of every invocation, not one of the reads left to your discretion below: follow it once here, before the idea is written, with the part of the project the idea as given reaches as its AREA. Then follow it again whenever the idea as the conversation shapes it, or the placement step 7 proposes, reaches a further part of the project whose directed documents this run has not yet read, with that part as AREA, before you ask about it or propose it. Each area's directed documents are read at most once in a run. When `AGENTS.md` states no such direction, each of these reads finds nothing to follow and the conversation goes on exactly as the rest of this skill states.

Then read deeper at your own discretion, wherever the overview bears on the idea, through the same tool from the workspace root, writing out the full command on every call, never through a variable, alias, or function of your own defined to stand for the command or any part of it. For a mission whose line bears on the idea, read its summary — a finished one's finish date and summary bullets, a live one's goal — with `<path>` the mission path exactly as the overview printed it:

```
python3 ~/.gemini/config/plugins/gurita/tools/missions.py summary <path>
```

Once the part of the project the idea concerns is in view, read the record of that directory — each mission that changed it or whose scope overlaps it, with that mission's summary and its completed tasks that changed it — with `<path>` that directory's path relative to the workspace root, `.` for the root:

```
python3 ~/.gemini/config/plugins/gurita/tools/missions.py record <path>
```

If any of these calls fails, tell the user in prose that the record read failed, quoting its one `Error: <reason>` line from stderr verbatim, and carry on from the context file and the other reads, printing no fixed line.

### 2. Analyze the idea

Identify what the description makes clear and what it leaves unsaid, against the project as step 1 read it. Look for what only the author holds:

- **What it is for, and for whom** — the want behind the thing, and who it serves.
- **What it should be like and unlike** — what the author would recognise as right, and as wrong.
- **What already exists and must be used** — material the author holds or the project already has.
- **Which want gives way** — where two things the description asks for pull apart.
- **What must not happen or change** — in the result or in the project, existing missions included.

Put everything the description does not settle to the test `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` states before you ask or write anything. What the test classifies as a decision is never asked: it goes into the idea's list of decisions to be made during delivery. Only an input is asked for: the thing only the author holds, or the unsaid thing a pick would rest on, never the pick.

Hold back two things whatever the description says. Ask for no order among missions and no stopping point: what this mission waits for, what comes after it, and where it ends are never asked. Ask for no bar either: how a result will be judged as done is raised in the mission. Whatever the author volunteers of any of these is recorded like any other statement.

### 3. Write the idea

Write the idea now, from the description as given and before anything is asked, by the rules of `~/.gemini/config/plugins/gurita/shared/idea-document.md`. However thin the description is, it is enough to open the idea from: the conversation in steps 5 and 6 fills in what it leaves out.

**The title and the directory.** Choose a short title that names what the idea is about (e.g. `Getting-started guide` for the example above), leading with the words that identify it. Derive `<slug>` from it by the rules the plugin's mission-definition tool derives a mission's name by: take the title's whitespace-separated words in order; fold each to its ASCII base letters, lowercase it, delete its apostrophes, turn every other run of characters outside `a`–`z` and `0`–`9` into one hyphen, and trim the hyphens at its ends, so a hyphenated compound stays one word; skip a word that cleans down to nothing; and join the first five words that survive with hyphens. `Getting-started guide` gives `getting-started-guide`.

The idea's directory is `ideas/<slug>/`, directly under the folder `ideas/` at the workspace root, with no prefix before the slug: that path, trailing slash included, is `<IDEA_DIR>` from here on. Ask the author for no name and no location, and propose none: every idea is created under `ideas/`, which is created when it is missing. Where anything already stands at `ideas/<slug>`, choose another title, one whose slug names nothing there, and never write into an existing directory.

**The document.** Create `<IDEA_DIR>` and write exactly one file in it, `ideas/<slug>/idea.md`, with the file tools: no tool of the plugin touches an idea, and nothing else is created, copied, or moved into the directory. The document is plain Markdown:

- **`# <title>`** — the title as the one `# ` heading of the document, which opens it, above every `## ` section. It stays there through every later edit.
- **`## Goal`** — the goal alone, as prose with no heading inside it. It says what the idea is for and what its mission adds, in the author's terms, and not when the mission is done. It names the idea's own document by its path, `ideas/<slug>/idea.md`, in its own wording (for the example, "Add the getting-started guide described in `ideas/getting-started-guide/idea.md`: …"), since the goal goes over to the mission word for word and is the one link the mission holds back to its idea. Write it so that it reads as a mission's goal as it stands: nothing about the section or the conversation stands in it.
- **Whatever else the author said** — each in free prose under a heading you choose, any heading but the three fixed ones: what the thing is for and for whom, what it should be like and unlike, what must not happen or change, which want gives way. Material the author named is recorded as the path the author gave, wherever it points, and never copied. A decision the author brought and kept is written as made, wherever it bears, the goal included, with the author's reason beside it. Write a section only for what the author said: none stands empty, and none holds a guess.
- **`## Decisions to be made during delivery`** — only where something belongs there: a question the test classified as a decision, written into the list of decisions to be made during delivery under a general entry, merged with its like, each entry one `- ` bullet opening with its identifier in bold type (`- **<Identifier>** <the kind of decision>`), or what the author said of what the idea holds and what is its mission's. Do not set out to make the list, and write no entry nothing brought up.

Write no `## Open questions` section and no open question anywhere in the document, however much is left unsaid. The document reads as the idea is now: it holds no record of the conversation, no answers as they were typed, no dates, and no list of what was asked or is still to ask.

### 4. Reread the form, and commit the idea

First take, on `ideas/<slug>/idea.md`, the step `~/.gemini/config/plugins/gurita/shared/idea-document.md` states under "Rereading the form before the commit": read its open questions and decision entries again and put right whatever departs from the form.

Then read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call. Supply it these two inputs and no body:

- **PATHS** — `ideas/<slug>/idea.md`, the one file this skill writes, and no other.
- **SUBJECT** — `Idea-opening: <IDEA_DIR>`, the idea's path as step 3 fixed it, trailing slash included.

The commit tool runs the dirty-own-path guard, the path-scoped staging, and the commit. If it prints an `Error:` line, stop: print the fixed line `Idea not committed — the commit tool failed.` first, then below it that line verbatim and the path of the document left uncommitted.

Steps 6 and 7 reread and commit a later edit of the document by this same step, under the same subject.

### 5. Report, and open the conversation

Once step 4's commit recorded the idea, the next message opens on the report, the fixed terse status line first:

```
Idea opened.
```

Beneath it comes one line, `Opened at <IDEA_DIR>`, the idea's path with its trailing slash: it is what every later skill is given to find the idea. The report carries nothing else: not the title, not the goal text, and no next-step pointer.

If instead the step-4 commit tool printed `Nothing committed — none of the paths changed.` (git holds no change to the document, as where the project ignores the path), do not print the status line or anything beneath it — print this one fixed line and nothing else, and end the run there, asking and proposing nothing:

```
Idea not committed — its document held no uncommitted change.
```

Below the report, after a blank line and in the same message, open the conversation. Restate the idea in one sentence to show you understood it. Then ask for the most important inputs it lacks, as direct questions. Do not pad with preamble or list every possible gap — focus on the two or three inputs the core of the idea most rests on. Put a question so that one typed sentence can answer it, and show samples with it wherever any can be found or made, by the rules of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`: find them yourself before you ask, the nearest thing that already exists first, and never ask the author to supply one.

Format as:

**Understood idea:** one sentence.

**Questions:**
1. ...
2. ...
3. (optional) ...

Where step 2 found no input worth asking for, ask none: go straight on to step 7, its proposals standing below the report in the place of the questions.

A headless run, with no one to answer, ends on this message, the idea standing as step 4 committed it: nothing more is written, proposed, or invoked. How a run with no one to answer shows on this host is stated with the question in step 7; a run that can tell so here prints the report alone and asks nothing beneath it.

### 6. Continue the conversation, and write what it settles

After each user answer, either:
- Ask for the next most important input, or
- Confirm that the core of the idea is captured

Ask questions one at a time when the user seems overwhelmed; batch them when context is thin and answers are likely short. Keep each response short — the conversation should move fast. Do not ask questions for their own sake, and stop as soon as the core of the idea is captured, or the author says it is enough: an idea is opened roughly, and what it still lacks then is left unasked, with no open question written for it.

Take each reply by `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`. A decision the author brings is challenged briefly, once, and kept where the author doubles down, with the reason given. What an answer leaves unsaid is put to the test and never read in: an input is asked, a decision goes into the list, and no guess is written. An input the author releases, with a criterion or without one, is an answer.

When the conversation closes, write what it settled into `ideas/<slug>/idea.md` by step 3's rules: each input where it bears, in every section it bears on, the goal brought in line with what it now rests on and still naming the document's path, and still no open question. Then reread its form and commit it by step 4. Ask for no approval of what is written: an idea binds no work, and the author reads it in its document. Where the conversation settled nothing the document does not already hold, edit and commit nothing.

### 7. Propose the placement, ask for approval, and promote the idea

The run goes on from the conversation to the idea's promotion, which creates its mission from the goal as `idea.md` now holds it, at a placement this step proposes. Show the two together:

**Mission goal:**
> <the body of the `## Goal` section of `ideas/<slug>/idea.md`, exactly as written>

**Proposed placement:** `<scope>`, the directory's path relative to the workspace root.

For the placement, name the one directory that holds the core of the work — the code, module, or package the mission is about — reading the project's actual layout to find it. Go as deep in the tree as the core allows, and propose the root, `.`, only when the core is the project itself. Work the mission also needs outside that directory (documentation kept elsewhere, a shared configuration file, a test tree beside the package) is adjacent and does not widen the proposal: never move up to cover it, or to the root for safety, since a mission placed higher overlaps every mission placed beneath it and so runs one at a time with all of them. The directory must already exist in the working tree, because the promotion refuses one that does not; when the core does not exist yet, propose its nearest existing ancestor, or say that the user can create the directory first. That one directory is the whole proposal. It is written nowhere: not into `idea.md`, whose goal does not restate it, and not into any other file.

Right after the two, ask one question for approval of the pair, the goal and the placement together, offering two choices in this order: first the approval, labelled like `Promote the idea to a mission`, then the decline, `Stop here, invoke nothing`. Word the question so that it stands without the text above it: it names the idea's path and the placement, since the approval is of promoting exactly that idea at exactly that directory. A change to either comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — invoke `/promote-mission-idea-to-delivery --idea <IDEA_DIR> --at <scope>`, `<IDEA_DIR>` the idea's path as step 3 fixed it and `<scope>` the approved placement. Invoke it yourself by reading, with `read_file`, the file `skills/<skill>/SKILL.md` for `/<skill>` under this plugin's install root, `~/.gemini/config/plugins/gurita`, the path written absolute with the home directory expanded, then following that text in this same session as the skill invoked with the arguments written after its name, reading its shared procedures and running its tools under the same install through `run_command`. The promotion takes the idea and the placement as given. Ask nothing about what comes after it: its own report ends the conversation.
- **Decline** — invoke nothing and change nothing: the idea stands as committed. End the run on step 5's report, the status line and the `Opened at` line, alone in the closing message.
- **A change** — a change to the placement is applied to the proposal alone. A change to the goal, or to anything else the idea holds, is written into `ideas/<slug>/idea.md`, in the goal section and every section it bears on, by step 3's rules and with no open question added, then reread and committed by step 4. Then show both again, re-deriving the placement whenever the goal moved, and ask the same question again.

A headless run that came here from step 5 with nothing to ask ends once the two proposals are printed: no question is asked, and nothing is invoked.
