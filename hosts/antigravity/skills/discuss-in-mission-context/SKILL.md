---
name: discuss-in-mission-context
description: Discuss the named mission from its goal, decisions, tasks, and live deliverables, handing over to a matching skill or carrying out a confirmed plan.
---

# discuss-in-mission-context

The mission side's catch-all: a conversation about the named mission, grounded in the real project state: the mission's goal and recorded decisions, the tasks done and still pending, the actual deliverables those tasks produced, and, when a question reaches into past work, the project's record of its missions. Most runs end on **a clear answer**, and such a run only reads: it creates and edits no file.

Use it to look back ("how did the onboarding section end up covering setup?", "where did we put the troubleshooting steps?"), to take stock ("what's left in this mission, and why is it ordered that way?", "what has this mission changed so far?"), or to pull up relevant context on demand before deciding what to do next.

Two things can follow an answer, each only on the user's own approval:

- **A handover.** When what the user intends is the function of another Gurita skill that takes a mission, this skill shows the step it proposes, that skill and the arguments it would be given, asks for approval, and on approval invokes that skill itself in the same session (step 4) — the work is then that skill's.
- **A confirmed plan.** When no such skill matches and the user wants something modified, this skill says in a short plan how it will handle the request, asks whether that is fine, and on confirmation carries the plan out and commits it (step 5). A plan changes only the named mission's `requirements.md`, `open_questions.xml`, and `TASKS_TODO.md`, each only as its existing writers change it. It never changes a deliverable or any other file: a fix to a deliverable is the work of a task.

## Usage

```
/discuss-in-mission-context --mission <path> <question>
```

- `--mission <path>`: required and leading; names the mission by its repo-relative path, exactly as the definition tool printed it, trailing slash included, e.g. `mission_user-guide/`.
- `<question>`: a free-form question about the named mission, or a request to change something in it. Optional — invoked with no question, give a brief orientation to the mission (goal, what's done, what's left) and invite a specific question.

**Examples:**
```
/discuss-in-mission-context --mission mission_user-guide/ how did we end up handling the case where two missions are active at once?
/discuss-in-mission-context --mission mission_user-guide/ what's left in this mission and what's blocking it?
/discuss-in-mission-context --mission mission_user-guide/ what changed in the rename task — which files did it touch?
/discuss-in-mission-context --mission mission_user-guide/ the guide moved to docs/guide/, bring the decisions and the queued tasks in line
```

## Workflow

### 0. Find the mission

First strip the leading `--mission <path>` from the invocation text by the rule in `~/.gemini/config/plugins/gurita/shared/resolve-mission.md`, reading only the rest as the question. Follow `~/.gemini/config/plugins/gurita/shared/resolve-mission.md` to resolve `<MISSION_DIR>`. Never use a hardcoded task-list path. A call that resolves no mission stops as that procedure says, with no answer and no fallback: this skill works only within a named mission.

### 1. Gather context

In parallel, as independent tool calls, so the answer rests on the real state rather than memory:

- Read `<MISSION_DIR>/requirements.md` — the goal, relevant starting state, and recorded decisions.
- Read `<MISSION_DIR>/open_questions.xml` — any remaining open questions, each an `<open-question>` block carrying whatever alternatives and recommendation the recommend sweep has embedded. Read it whole with the file-reading tool, exactly as you read `requirements.md`; that whole read is for reasoning only, and a locate, list, or lift of one block is a call to the plugin's open-question tool, `python3 ~/.gemini/config/plugins/gurita/tools/open_questions.py <subcommand> <MISSION_DIR> …`, never a search of your own over the file.
- Run the plugin's missions tool — completed tasks:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py tasks <MISSION_DIR> --with-body --bodies 10
  ```

  It prints, newest first, one tab-separated line per task completed in the mission (the commit's abbreviated hash, its date, the mission directory, and the task title), with the verified bar of each of the 10 newest tasks indented beneath it, every older task its line alone, and prints nothing when no task has been completed, which is no failure. Each task's title and verified bar tell you *what the task was meant to achieve* — the intent behind the deliverable that now exists — and its brief stands in its commit's diff, as the section removed from `TASKS_TODO.md`, which `git show <hash>` pulls up.
- Read `<MISSION_DIR>/TASKS_TODO.md` — pending tasks, in priority order. Their ordering explains dependencies ("what's blocking what").
- Read `AGENTS.md` — the project's domain context, conventions, and real names for its systems and files, so your answer uses the project's vocabulary.
- When the question concerns past work — what an earlier mission built, when or why something landed, a finished mission — run the plugin's missions tool for the project's composed record, at your own discretion and scoped to the question: the path the question concerns (a file or directory), the mission's scope (the directory its mission directory stands in, `.` for one at `mission_<slug>/`) for the work around this mission, or `.` for a project-wide question:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py record <PATH>
  ```

  It prints one tab-separated line at column 0 for each mission, live or finished, that changed PATH or whose scope overlaps it (`live` or `finished`, the finish date or `-` for a live one, the mission's path, and its title; the live ones first, then the finished ones newest first), with its summary bullets, or a live one's goal, and its tasks that changed PATH indented beneath it. A finished mission, its directory removed, resolves under no `--mission`, so it is answered from this read, scoped as wide as `.` when nothing narrower lists it.

Right after the `AGENTS.md` read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, holding what the directed documents say beside what you hold from `AGENTS.md`. This is a fixed step of every invocation, whatever the question, and not one of the reads left below to what the question needs: follow it once here, before step 2 reads any live deliverable, with the area the question concerns as its AREA, or, for an orientation given with no question, the part of the project the mission's goal reaches. Then follow it again whenever a follow-up question concerns a further area whose directed documents this run has not yet read, with that area as AREA, before you answer it. Each area's directed documents are read at most once in a run. When `AGENTS.md` states no such direction, each of these reads finds nothing to follow and the run goes on exactly as the rest of this skill states.

If the `tasks` call or a `record` call fails, tell the user in prose that the completed-task read or the record read failed, quoting its one `Error: <reason>` line from stderr verbatim, and carry on from the other reads and the live deliverables, printing no fixed line.

Read only what the question needs — a "what's left?" question barely touches `requirements.md`; a "how did task X turn out?" question leans hard on the completed tasks the `tasks` call lists and the live deliverables. Don't read everything reflexively.

### 2. Ground the answer in what was actually produced

For a question about *how finished work turned out* ("how did task X handle Y?", "where did Z go?"), the markdown artifacts give you intent — but the truth is in the deliverable. Go look:

- **The live deliverable is primary.** Read the actual artifact the task produced. The task's title and verified bar, as the `tasks` call lists them, tell you what to look for and what "done" meant; the deliverable itself tells you what was actually produced. When they diverge, the deliverable wins — and that divergence is often exactly what the user is asking about.
- **Git history is a supporting lens, not the spine.** Completed tasks are committed and their commits carry the task heading, so searching commit subjects and bodies for the heading text (`git log --grep`) usually finds the commit for a done task and `git show` pulls up its diff — but the task→commit mapping stays best-effort. Use git to enrich an answer ("this landed in commit abc123, touching these files"), never as the sole source — fall back to reading the live files when no clean commit matches.

For a question about *direction or state* (decisions, what's pending and why), the markdown artifacts are usually enough; reach for the deliverables only when the user asks something the documents can't settle.

### 3. Answer directly

Open with the answer, not a recap of the question or a tour of what you read. Be specific and concrete: cite the file and line (`path/to/file.ext:42`), name the task, quote the decision. If the honest answer is "the artifacts don't record this" or "the deliverable and the task description disagree," say that plainly — a grounded "we don't actually know" beats a confident guess.

Keep it tight. A thorough first answer is fine when the question is broad; follow-ups should be short. Continue the conversation as the user probes, re-grounding in the files each time rather than repeating your first reply.

### 4. Hand over where the user's intent matches a skill, ask for approval, and invoke it

A conversation here often comes to something another skill does: the user asks for it outright, in the question itself or a follow-up, or the answer brings it out. Where the user's intent matches the function of another Gurita skill that takes a mission, show the step you propose: what it is, then that skill and the arguments it would be given. The proposal is an offer, not the goal, and **this skill does none of that skill's work itself**:

**Proposed next step:**
> <one or two sentences naming the step and what in the conversation points at it.>
>
> `/<skill> <arguments>`

That one rule decides the skill and its arguments, and this skill holds no list of routes beside it:

- **The skill** is the one whose function is what the user intends, among the plugin's skills that take a mission. The plugin's skills are the directories of `skills/` under the plugin's root, `~/.gemini/config/plugins/gurita`, each holding a `SKILL.md` whose frontmatter `description` and opening lines state its function and whose usage fence, under its `## Usage` or `## Invocation` heading, states its arguments. A skill takes a mission when that fence is given an existing mission's path. Any such skill can be proposed, whatever part of the mission's work it does, except this one. A skill given no mission is never proposed, so no proposal opens a new idea or a new mission: an intent to reshape what this mission aims at is matched, like any other, among the skills that take this mission. Where the intent spans more than one skill, propose the one that comes first in what the user wants done.
- **The arguments** are written as that skill's own usage reads. Read the proposed skill's `SKILL.md` before showing the proposal and write the invocation from its usage fence as it stands there, never from memory: `<path>` is the mission path this run was given, exactly as step 0 resolved it, and every other argument is filled as that usage states it, from what the user said, kept as the user put it, and from what the answer brought out.

Right after the proposal, ask one question for its approval, offering two choices in this order: first the approval, labelled like `Approve and invoke it`, then the decline, `Stop here, invoke nothing`. A change to the step, the skill, or its arguments comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — invoke the proposed skill, written exactly as the approved proposal shows it. Invoke it yourself by reading, with `read_file`, the file `skills/<skill>/SKILL.md` for `/<skill>` under this plugin's install root, `~/.gemini/config/plugins/gurita`, the path written absolute with the home directory expanded, then following that text in this same session as the skill invoked with the arguments written after its name, reading its shared procedures and running its tools under the same install through `run_command`. Ask nothing about what comes after it: what follows is that skill's own run.
- **Decline** — end the conversation there, invoking nothing and writing nothing.
- **A change** — apply it to the step, the skill, or its arguments, then show the proposal again and ask the same question again.

If the user's intent matches no such skill, don't manufacture a match: show no proposal, ask no question, and invoke nothing. Where the user then wants something modified, step 5 takes the request; plenty of questions just want an answer.

A headless run, with no one to answer, ends once the proposal is printed: nothing is invoked, and no line is added after it.

### 5. Where no skill matches and the user wants something modified, show a plan, ask, and carry it out

Only an intent step 4 matched to no skill comes here, and only when the user wants something modified, asked for outright in the question or a follow-up. A question that wants an answer has it from step 3, and this step does nothing for it. This skill has no one defined behaviour for such a request, so before it changes anything it says how the request will be handled and asks whether that is fine.

**What a plan may change.** Only three files of the mission step 0 resolved, `<MISSION_DIR>/requirements.md`, `<MISSION_DIR>/open_questions.xml`, and `<MISSION_DIR>/TASKS_TODO.md`, and each only as its existing writers change it. Read the three whole before planning, where step 1 read them only in part, so the plan rests on what they hold.

- **`open_questions.xml`** changes only through three subcommands of the plugin's open-question tool, the file's sole writer, never by an edit of your own:
  - `add`, for a new bare block. Its question stands on its own, is question-shaped, and asks one choice; its Short Title is a phrase of 2–5 words no other block carries.

    ```
    python3 ~/.gemini/config/plugins/gurita/tools/open_questions.py add <MISSION_DIR> "<Short Title>" <<'EOF'
    <question text>
    EOF
    ```
  - `strip`, which takes every embedded child from each named block, or with `--recommendation` only its pick, keeping its alternatives.

    ```
    python3 ~/.gemini/config/plugins/gurita/tools/open_questions.py strip [--recommendation] <MISSION_DIR> "<Short Title>" …
    ```
  - `remove`, for a block a change of the plan settles or makes moot, with `--undermined` naming the blocks whose standing picks that change undermines.

    ```
    python3 ~/.gemini/config/plugins/gurita/tools/open_questions.py remove <MISSION_DIR> "<Short Title>" [--undermined "<Undermined Short Title>" …]
    ```
- **`TASKS_TODO.md`** changes only through three subcommands of the plugin's task-list tool, the file's sole writer, never by an edit of your own:
  - `insert`, for a new task: its title 4–8 words, unique in the file, its brief the 1–3 sentences `~/.gemini/config/plugins/gurita/shared/task-format.md` describes, and `<position flag>` exactly one of `--end`, `--before "<Task Title>"`, or `--after "<Task Title>"`, by what the task depends on and what depends on it.

    ```
    python3 ~/.gemini/config/plugins/gurita/tools/task_list.py insert <MISSION_DIR> "<New Task Title>" <position flag> <<'EOF'
    <the 1–3 sentence description>
    EOF
    ```
  - `remove`, for a queued task that is no longer needed.

    ```
    python3 ~/.gemini/config/plugins/gurita/tools/task_list.py remove <MISSION_DIR> "<Task Title>"
    ```
  - `replace`, for a queued task's brief, its title and position kept.

    ```
    python3 ~/.gemini/config/plugins/gurita/tools/task_list.py replace <MISSION_DIR> "<Task Title>" <<'EOF'
    <the task's revised brief>
    EOF
    ```
- **`requirements.md`** changes by targeted edits of your own in three of its sections only, each on the terms the skill that edits that section keeps:
  - **`## Goal`** — its body replaced with the revised goal, what still holds of the old one kept, as a goal revision makes it. The standing picks the revision undermines are cleared in the same plan by one `strip --recommendation` call naming them all, their alternatives kept. The clearing is not transitive: a block whose `<depends-on>` names a cleared block is not named on that account.
  - **`## Decisions`** — an entry added, or an existing entry's text rewritten in place, as step 3 of `~/.gemini/config/plugins/gurita/shared/answer-procedure.md` writes one: clean prose with no citation marker, in the shape of the subsection it lands in, holding no line that opens at column 0 with `## ` or `### ` beyond a new subsection's own heading, one targeted edit per decision. No entry is removed whole, and the section is never restructured.
  - **`## Noted contradictions`** — one note for each standing entry that cannot hold beside a decision the plan writes and that the plan is not plainly meant to replace, in the form and at the place step 4 of that procedure gives, the heading inserted with the first note. No note is deleted.

  Nothing else in the file is touched: not its title, not `## Relevant starting state`, not `## Out of Scope`.

Which standing picks a goal or decision change undermines is judged by the two tests of step 2 of `~/.gemini/config/plugins/gurita/shared/hand-answer-procedure.md`, the change read in the place of its ANSWER, doubt stripping. Those picks are cleared in the plan's own `remove` call, as its `--undermined`, when the plan removes a block that change settles, and otherwise through `strip --recommendation`.

Every title in a call is written inside double quotes, with any `"`, `$`, `` ` ``, or `\` it holds escaped by a backslash, and each heredoc's delimiter is quoted so nothing inside is expanded (pick a delimiter line the text does not contain). Every call is written out in full, never through a variable, alias, or function of your own defined to stand for the command or any part of it.

**What a plan never holds.** A plan lists only changes the calls and edits above can express.

- **A deliverable.** A request to fix a deliverable is never carried out here, and no plan lists a file outside the three. Where the fix is the whole of what the user wants, it is a task to add or to complete, the function of a skill that takes a mission, so step 4 hands it over. Inside a wider plan it becomes a task the plan inserts, so the fix lands as a completed task with its verified bar.
- **Anything else.** A change none of the above expresses — an `## Out of Scope` edit, a decision removed whole, a file of another mission, any other file — is never listed as a change. The plan names it as left out and says which of two things holds: it is the function of a skill that takes this mission, which step 4 proposes once the plan has been carried out, or no skill does it, and it is declined.

**Ask first what would change the plan.** Where an answer from the user could change what the plan does, ask that before showing a plan. A question that bears only on how the plan is worded is asked together with it.

**Show the plan.** Keep it short: how the request will be handled, not a list of edits.

**Plan:**
> <a few lines: how the goal changes, where it does, then each other change by what it does and why.>
>
> Files: <every path the plan changes, each written in full>
>
> Left out: <each thing asked for that the plan does not change, and whether it is handed over or declined>

The `Files:` line lists every path the plan changes, and the run changes no file the line does not list: those paths are exactly what the plan's commit will hold. Write the `Left out:` line only when something is left out.

Right after the plan, ask one question for its confirmation, offering two choices in this order: first the approval, labelled like `Approve and carry it out`, then the decline, `Stop here, change nothing`. Word the question so that it stands without the plan above it: it says in a sentence what the plan does and names every path of the `Files:` line, since the approval is of exactly those paths. A change to the plan comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — carry the plan out as below, exactly as approved.
- **Decline** — end the conversation there, changing and committing nothing.
- **A change** — apply it to the plan, then show the plan again and ask the same question again.

A headless run, with no one to answer, asks nothing and ends once the plan is printed: nothing is modified, nothing is committed, and no line is added after it.

**Carry out the approved plan**, in this order:

1. **The scope gate, when the plan inserts a task.** Before any change, follow `~/.gemini/config/plugins/gurita/shared/check-scope-gate.md` for `<MISSION_DIR>`. When the gate is closed, its report is the whole output: change nothing, commit nothing, and print no line below. A plan inserting no task checks no gate.
2. **The changes.** First the edits of `requirements.md`, then the open-question tool's calls, then the task-list tool's calls, so a decision is written before the block it settles is removed. If a call exits non-zero, stop and do not commit: print the fixed line `Plan stopped — a change could not be made.` first, then below it the call's `Error:` line verbatim and which of the plan's files hold changes left uncommitted.
3. **The commit.** Read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call, with these three inputs:
   - **PATHS** — exactly the paths the approved plan's `Files:` line listed, each written in full, and no other.
   - **SUBJECT** — `Context-change: <MISSION_DIR>`, the mission path exactly as resolved, trailing slash included. The subject is the same for every plan.
   - **BODY** — a few lines worded for this plan: what changed and why.

   If the commit tool prints an `Error:` line, stop: print the fixed line `Plan stopped — the changes could not be committed.` first, then below it that line verbatim.
4. **The handover the plan named**, when its `Left out:` line left something to a skill. Take that part through this skill's step 4 now: show its proposal and ask for its approval. On approval the invoked skill's own report ends the run, and the report below is not printed. Propose nothing here that the line did not leave to a skill, and skip this step when it left nothing to one.
5. **The report.** Once the commit landed, and after a handover declined just above, end the run on exactly one fixed terse status line, alone in the closing message:

   ```
   Plan carried out.
   ```

   Carry no path, title, or commit subject beside it, and no account of what changed: the commit is the record. If the commit tool instead printed `Nothing committed — none of the paths changed.`, the plan left every file as it stood: print this one fixed line in its place:

   ```
   Plan carried out — no file changed.
   ```
