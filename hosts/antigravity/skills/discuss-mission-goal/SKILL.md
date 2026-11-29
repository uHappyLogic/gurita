---
name: discuss-mission-goal
description: Analyze an overall goal description and ask clarifying questions to make the mission goal crisp, complete, and ready for formal definition.
---

# discuss-mission-goal

Facilitates a structured conversation to sharpen a vague or incomplete mission goal into a clear, actionable statement ready for `/define-mission-goal`. The output is a refined goal description and the one directory the mission is placed at, both the user's to approve: this skill itself writes no file, and once the user approves the pair it invokes `/define-mission-goal` in the same session, which creates the mission.

## Usage

```
/discuss-mission-goal <overall_goal_description>
```

- `<overall_goal_description>`: a free-form description of what you want the mission to accomplish.

**Example:**
```
/discuss-mission-goal add a getting-started guide that walks a new user through their first session
```

## Workflow

### 1. Read project context

In the same turn, as two independent tool calls, read `AGENTS.md` for the project's domain context and overview, and run, from the workspace root, the plugin's missions tool for the overview of the project's record — every mission recorded, live or finished:

```
python3 ~/.gemini/config/plugins/gurita/tools/missions.py missions .
```

It prints one tab-separated line per mission (`live` or `finished`, the finish date or `-` for a live one, the mission's path, and its title; the live ones first, then the finished ones newest first), and prints nothing when the project has no mission yet, which is no failure. Run it once on every invocation, before the conversation opens, whatever the goal names. Together the two reads ground all questions in the real project state.

Right after the `AGENTS.md` read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, holding what the directed documents say beside what you hold from `AGENTS.md`. This is a fixed step of every invocation, not one of the reads left to your discretion below: follow it once here, before the conversation opens, with the part of the project the goal as given reaches as its AREA. Then follow it again whenever the goal as the conversation refines it, or the placement step 6 proposes, reaches a further part of the project whose directed documents this run has not yet read, with that part as AREA, before you ask about it or propose it. Each area's directed documents are read at most once in a run. When `AGENTS.md` states no such direction, each of these reads finds nothing to follow and the conversation goes on exactly as the rest of this skill states.

Then read deeper at your own discretion, wherever the overview bears on the goal, through the same tool from the workspace root, writing out the full command on every call, never through a variable, alias, or function of your own defined to stand for the command or any part of it. For a mission whose line bears on the goal, read its summary — a finished one's finish date and summary bullets, a live one's goal — with `<path>` the mission path exactly as the overview printed it:

```
python3 ~/.gemini/config/plugins/gurita/tools/missions.py summary <path>
```

Once the placement is in view, read the record of the directory the goal concerns — each mission that changed it or whose scope overlaps it, with that mission's summary and its completed tasks that changed it — with `<path>` that directory's path relative to the workspace root, `.` for the root:

```
python3 ~/.gemini/config/plugins/gurita/tools/missions.py record <path>
```

If any of these calls fails, tell the user in prose that the record read failed, quoting its one `Error: <reason>` line from stderr verbatim, and carry on from the context file and the other reads, printing no fixed line.

### 2. Analyze the goal

Identify what is clear, what is ambiguous, and what is missing. Look for:

- **Scope ambiguity** — what exactly is in vs. out?
- **Dependency gaps** — does this assume systems that don't exist yet?
- **Success criteria** — how would you know the mission is done?
- **Conflicts** — does anything in the goal conflict with the current architecture or existing missions?

### 3. Open with a crisp framing

Restate the goal in one sentence to show you understood it. Then immediately surface the most important ambiguities as direct questions. Do not pad with preamble or list every possible concern — focus on the two or three questions whose answers would most change the scope.

Format as:

**Understood goal:** one sentence.

**Questions:**
1. ...
2. ...
3. (optional) ...

### 4. Continue the conversation

After each user answer, either:
- Ask the next most important clarifying question, or
- Confirm that the goal is now clear enough to define

Ask questions one at a time when the user seems overwhelmed; batch them when context is thin and answers are likely short. Keep each response short after the opening — the conversation should move fast. Do not ask questions for their own sake. Stop when the goal is specific enough that `/define-mission-goal` could fill `requirements.md` without further guessing.

### 5. Propose the refined goal

When the conversation reaches a natural close, present a refined goal statement:

**Proposed mission goal:**
> <one to three sentences that could go directly into the `## Goal` section of requirements.md>

Go straight on to the placement, inviting no adjustment here: step 7 asks for approval of the goal and the placement together.

### 6. Propose the placement

From the refined goal, name the one directory that holds the core of the work — the code, module, or package the mission is about — reading the project's actual layout to find it. Go as deep in the tree as the core allows, and propose the root, `.`, only when the core is the project itself. Work the mission also needs outside that directory (documentation kept elsewhere, a shared configuration file, a test tree beside the package) is adjacent and does not widen the proposal: never move up to cover it, or to the root for safety, since a mission placed higher overlaps every mission placed beneath it and so runs one at a time with all of them. The directory must already exist in the working tree, because the definition refuses one that does not; when the core does not exist yet, propose its nearest existing ancestor, or say that the user can create the directory first. That one directory is the whole proposal, and the refined goal does not restate it.

**Proposed placement:** `<scope>`, the directory's path relative to the workspace root.

### 7. Ask for approval and define the mission

Right after the two proposals, ask one question for approval of the pair, the refined goal and the placement together, offering two choices in this order: first the approval, labelled like `Approve and define the mission`, then the decline, `Stop here, invoke nothing`. A change to either proposal comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — invoke `/define-mission-goal --at <scope> <refined goal>`, `<scope>` the approved placement and `<refined goal>` the approved goal. Invoke it yourself by reading, with `read_file`, the file `skills/<skill>/SKILL.md` for `/<skill>` under this plugin's install root, `~/.gemini/config/plugins/gurita`, the path written absolute with the home directory expanded, then following that text in this same session as the skill invoked with the arguments written after its name, reading its shared procedures and running its tools under the same install through `run_command`. The definition takes the placement as given. Ask nothing about what comes after it: its own report ends the conversation.
- **Decline** — end the conversation there, invoking nothing and writing nothing.
- **A change** — apply it to the goal, the placement, or both, then show both proposals again as steps 5 and 6 present them, re-deriving the placement by step 6 whenever the goal moved, and ask the same question again.

A headless run, with no one to answer, ends once the two proposals are printed: nothing is invoked, and no line is added after them.
