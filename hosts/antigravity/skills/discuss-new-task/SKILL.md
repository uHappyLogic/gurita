---
name: discuss-new-task
description: Clarify a rough or ambiguous issue into one or more well-defined, task-sized pieces ready to add to the named mission's task list.
---

# discuss-new-task

Facilitates a short, focused conversation that turns a half-formed issue — the kind that surfaces mid-flight — into a description concrete enough to become a task. This skill is the conversational front-end for `/submit-task`: it clarifies just enough, shows the task-sized description(s) it proposes, asks for approval, and on approval invokes `/submit-task` itself in the same session. The skill itself never creates or edits any files, including the task list — producing the task(s) is `submit-task`'s job.

Most issues are a single task. But some are a bigger chunk of work that only makes sense as **several** tasks — the user may flag this up front ("this might be a few entries"), or it may become apparent mid-discussion that one "issue" is really two or three independent pieces. When that happens, this skill helps draw the boundaries and produces an ordered set of task-sized descriptions, approved together as one breakdown and then submitted one at a time, in order.

The bar to clear is **conceptual clarity**, not full design detail. For each task that comes out of the discussion, three things must be unambiguous:

1. **Which system** the issue touches (a file, component, section, or requirement).
2. **What the desired behavior is** — what should be true after the fix that isn't true now.
3. **Roughly how you'd verify it** — what you'd look at to confirm it's done.

When the work splits into several tasks, one more thing must be clear: **where the boundaries are** — each piece should be independently completable, and their order (what depends on what) should be evident.

Once those are clear, `submit-task` takes over — keep what you produce high-level. Don't push the conversation, or the descriptions you write, past conceptual clarity.

## Usage

```
/discuss-new-task --mission <path> <issue description>
```

- `--mission <path>`: required and leading; names the mission by its repo-relative path, exactly as the definition tool printed it, trailing slash included, e.g. `mission_user-guide/`.
- `<issue description>`: a free-form, possibly rough description of a problem, gap, or idea surfaced mid-flight. May be a single issue or a larger "we need to create X" that spans several pieces.

**Example (single task):**
```
/discuss-new-task --mission mission_user-guide/ the setup section's steps are out of order, feels confusing
```

**Example (likely several tasks):**
```
/discuss-new-task --mission mission_user-guide/ I think we need a proper glossary — this is probably a few tasks, not one
```

## Workflow

### 0. Find the mission

First strip the leading `--mission <path>` from the invocation text by the rule in `~/.gemini/config/plugins/gurita/shared/resolve-mission.md`, reading only the rest as the issue description. Follow `~/.gemini/config/plugins/gurita/shared/resolve-mission.md` to resolve `<MISSION_DIR>`. Never use a hardcoded task-list path.

### 1. Gather context

In parallel, as independent tool calls, to ground the discussion in the real project state rather than guessing:

- Read `<MISSION_DIR>/requirements.md` — the goal, constraints, and decisions the issue must fit within.
- Read `<MISSION_DIR>/TASKS_TODO.md` — pending tasks, to spot overlap and dependencies.
- Run the plugin's missions tool — completed work, to catch issues already addressed:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py tasks <MISSION_DIR> --with-body --bodies 10
  ```

  It prints, newest first, one tab-separated line per task completed in the mission (the commit's abbreviated hash, its date, the mission directory, and the task title), with the verified bar of each of the 10 newest tasks indented beneath it, every older task its line alone, and prints nothing when no task has been completed, which is no failure.
- Read `AGENTS.md` — the project's conventions and context, so the discussion uses the project's real terms.

Right after the `AGENTS.md` read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, holding what the directed documents say beside what you hold from `AGENTS.md`. This is a fixed step of every invocation, never left to your discretion: follow it once here, before step 2's triage and before you read any project file the issue names or implies, with the system the issue touches, as the issue names or implies it, as its AREA. Then follow it again whenever the discussion brings in a further system the issue touches whose directed documents this run has not yet read, a piece of a breakdown into several tasks included, with that system as AREA, before you ask about it or propose its handoff. Each area's directed documents are read at most once in a run. When `AGENTS.md` states no such direction, each of these reads finds nothing to follow and the discussion goes on exactly as the rest of this skill states.

If the `tasks` call fails, tell the user in prose that the completed-task read failed, quoting its one `Error: <reason>` line from stderr verbatim, and carry on from the other reads, printing no fixed line.

If relevant project files are named or implied by the issue, read them too. Concrete grounding makes for sharper questions.

### 2. Triage before discussing

Before asking anything, check two things:

- **Already covered?** If pending tasks in `TASKS_TODO.md` or completed tasks the `tasks` call listed already address this, say so and name them instead of starting a discussion. For a larger chunk, part of it may already be tracked — point out what's covered and focus the discussion on the genuinely new remainder.
- **Already clear?** If the issue is *already* conceptually clear and is plainly a single task (affected system, desired behavior, and verification all evident), skip straight to step 5 and propose it. Don't ask questions for their own sake.

### 3. Size the work: one task or several?

Decide whether the issue is a single task or a chunk that needs several. The anchor is the same one the task list uses: **a task should be completable in a single `/complete-task` invocation.** "Do X and Y" is two tasks when X and Y can be completed and verified independently.

Treat it as several tasks when any of these hold:
- The user flagged it as a bigger chunk or "a few entries."
- The work spans multiple systems, or mixes an immediate fix with follow-on improvements.
- There are parts that could be completed and verified on their own, in sequence.

Lean toward a single task when in doubt — splitting has a cost. Don't manufacture extra tasks to look thorough.

If it's several, sketch a **provisional** breakdown into atomic, ordered pieces — just a working title or one-line gist per piece. You're finding the task boundaries here, not writing the tasks; resist any detail that belongs to `submit-task`.

### 4. Clarify the ambiguities

Open with a one-sentence restatement of the issue as you understand it. If you're treating it as several tasks, follow that with your provisional breakdown so the user can react to the shape early.

Then surface only the ambiguities that actually block writing the task(s). Anchor each question to the readiness checks — affected system, desired behavior, verification — and, for a multi-task chunk, to the **boundaries and order** between pieces (is this really one task or two? does A have to land before B?).

Format as:

**Understood issue:** one sentence.

**Proposed breakdown (if several):**
1. <piece — one line>
2. <piece — one line>

**Questions:**
1. ...
2. ...
3. (optional) ...

Continue the conversation: after each answer, either ask the next question that matters most or confirm things are clear enough. Keep replies short and move fast. Favor judgment over completeness — listing every conceivable edge case wastes the user's time. The breakdown is allowed to shift as you learn: pieces may merge, split, or drop.

Reach for `/discuss-open-question` instead if the ambiguity is really an open design decision about the mission's direction (a trade-off to deliberate and record in `requirements.md`), not a concrete issue to queue up.

### 5. Propose, ask for approval, and submit

When the readiness checks are satisfied, synthesize what you've learned into refined, self-contained issue description(s) — each at the high level `submit-task` expects as input, **not** a fleshed-out task. Naming the affected system, the desired behavior, and how to verify it is enough.

**If it's a single task**, show the one description:

**Refined issue:**
> <2–4 sentences naming the affected system, the desired behavior, and how to verify it.>

**If it's several tasks**, show the ordered list, prerequisites first:

**Proposed tasks (in order):**
1. **<short title>** — <1–3 sentence high-level description: system, desired behavior, verification.>
2. **<short title>** — <...>

Right after the proposal, ask one question for its approval — for several tasks the breakdown as a whole: number, ordering, and scope of the pieces — offering two choices in this order: first the approval, labelled like `Approve and submit`, then the decline, `Stop here, invoke nothing`. A change to the wording, the ordering, or the split comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — invoke `/submit-task --mission <path> <issue description>`, `<path>` the mission path this run was given, exactly as step 0 resolved it, and `<issue description>` the approved description: once for a single task, and for several tasks **once per task, in dependency order (prerequisites first)**, each invocation ended before the next begins. Invoke it yourself by reading, with `read_file`, the file `skills/<skill>/SKILL.md` for `/<skill>` under this plugin's install root, `~/.gemini/config/plugins/gurita`, the path written absolute with the home directory expanded, then following that text in this same session as the skill invoked with the arguments written after its name, reading its shared procedures and running its tools under the same install through `run_command`. Once the last one has ended, close with a one-line summary of what was added, and ask nothing about what comes after.
- **Decline** — end the conversation there, invoking nothing and writing nothing. A breakdown is refused whole: none of its tasks is submitted.
- **A change** — incorporate it, then show the proposal again, as the one `**Refined issue:**` or the ordered `**Proposed tasks (in order):**`, whichever it now is, and ask the same question again.

A headless run, with no one to answer, ends once the proposal is printed: nothing is invoked, and no line is added after it.
