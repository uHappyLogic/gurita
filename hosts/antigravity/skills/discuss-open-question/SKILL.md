---
name: discuss-open-question
description: Discuss a named open question in a mission's requirements, surfacing alternatives, trade-offs, and a recommendation to help the user decide.
---

# discuss-open-question

Facilitates a deliberation on a named `<open-question>` block in the named mission's `open_questions.xml` where the user cannot give an immediate answer. The goal is a concrete decision by the end of the conversation — not a design document. The skill is purely conversational: it never edits `open_questions.xml`, `requirements.md`, or any other file. It works on a block in **any state** — bare, carrying the `<alternative>` set the alternatives pass embedded, or carrying that set plus the `<recommendation>` the recommendation pass picked — and the state decides only where the option set comes from: an embedded alternative set is reused as it stands, never re-enumerated, and a bare block gets its options enumerated here first. The pick is always this skill's own, formed afresh over that set, and shown beside the sweep's standing pick when the block carries one.

## Usage

```
/discuss-open-question --mission <path> <Short Title>
/discuss-open-question --mission <path> <Short Title>. <note>
```

The `<Short Title>` must match (case-insensitive) the `id` of an existing `<open-question>` block in `<MISSION_DIR>/open_questions.xml`. The separator is the first `.` followed by whitespace, the one the hand-answer skills split on, so a Short Title may name a dotted file (`CLAUDE.md wording. note` splits after `wording`). Everything after that separator is an optional note, the user's opening remark on the question; text holding no separator is the Short Title alone. The required leading `--mission <path>` names the mission by its repo-relative path, exactly as the definition tool printed it, trailing slash included, e.g. `mission_user-guide/`.

**Example:**
```
/discuss-open-question --mission mission_user-guide/ Getting-started section order
```

**Example (with a note):**
```
/discuss-open-question --mission mission_user-guide/ Getting-started section order. New readers keep skipping the overview, so I lean towards the walkthrough first.
```

## Workflow

### 0. Find the mission

First strip the leading `--mission <path>` from the invocation text by the rule in `~/.gemini/config/plugins/gurita/shared/resolve-mission.md`, then split the rest on the first `.` followed by whitespace — a `.` with no whitespace after it, as in a dotted file name, is part of the text and never the separator:
- Before: the question **`<Short Title>`** (trim whitespace), the handle step 1 passes to `locate`
- After: the optional **note** (trim whitespace), the user's opening remark on the question, which step 3 takes up

Text holding no `.` followed by whitespace is the `<Short Title>` alone, with no note, and a note that is empty once trimmed is no note. Then follow `~/.gemini/config/plugins/gurita/shared/resolve-mission.md` to resolve `<MISSION_DIR>`. Never use a hardcoded task-list path.

### 1. Locate the question

Locating a block by its handle is a deterministic lookup, so it is a call to the plugin's open-question tool — the sole writer of `<MISSION_DIR>/open_questions.xml`, and the only way this skill ever locates, lists, or lifts a block:

```
python3 ~/.gemini/config/plugins/gurita/tools/open_questions.py locate <MISSION_DIR> "<Short Title>"
```

On success it prints the **whole matched block** verbatim — its `<question>` text plus whatever the two annotating passes have embedded so far: the `<alternative>` elements (each with its `id`, what-it-is text, `<advantage>`, and `<drawback>`), and any `<applied-principle>`, `<depends-on>`, `<recommendation>`, and `<one-way-door>` children. That block is the question context the deliberation runs on and the **QUESTION** you carry into step 3, and what it holds fixes the block's state for step 3: a block with `<alternative>` elements carries a **frozen alternative set**; one with none is **bare**; a `<recommendation option="…">` element, when present, is the sweep's **standing pick**; a `<one-way-door>` element, when present, is the recommendation pass's **mark**, its text the reason for it.

If it fails — no block's `id` matches the title — stop and report the mismatch: the fixed line `Cannot discuss: no open question matches the title.` first, then below it the tool's `Error:` line quoted verbatim, which lists every id the document holds so the user can retry.

### 2. Gather context

Before forming a view, read any project artifacts — deliverables, documents, or design notes — that bear on the question. Prefer reading the real project state over reasoning from memory. Read `<MISSION_DIR>/requirements.md` (the goal, relevant starting state, and recorded decisions) and `<MISSION_DIR>/open_questions.xml` (the sibling blocks, with whatever the annotating passes have embedded in them) **whole** with the file-reading tool, as you read the bearing artifacts. A whole read is for reasoning only; a locate, list, or lift of a block is the tool's job, as in step 1.

### 3. Present the discussion

Open with a concise framing of what is actually at stake — one or two sentences: no preamble, no summary or restatement of the question, no meta-commentary about what you are about to do. When step 0 parsed a note, it is the user's opening remark on the question: let the framing and the deliberation below answer it — the concern it raises, the option it leans towards, the constraint it names — as you would a first reply in the conversation, never as a pick to adopt or a new question to answer instead.

The analytical core is two shared procedures followed **inline in this conversation**, in this order, their output the spine of the deliberation. Both have a grounding step that overlaps the context you already gathered in step 2 — reuse that reading rather than repeating it.

**The option set** — fixed first, from the block's state:

- **The block carries `<alternative>` elements.** Reuse them as the option set, exactly as embedded: present each option under its `id` with its what-it-is text, advantage, and drawback, and do not enumerate afresh — the set is the frozen alternative set the two annotating passes own, and the recommendation pass never revisits a block once it has picked, so the options a user will be offered later are these. If your grounding surfaces a genuinely realistic option the set lacks, you may put it on the table, but only **marked plainly as a departure** from the frozen set — say that it is not one of the block's embedded alternatives, so recording it would be a literal answer that matches no `<alternative id>` rather than a pick among the frozen options. Never present a departure unmarked, never silently drop a frozen option — one that a decision recorded since has closed is kept in view and noted as closed, with the decision that closed it — and never rewrite a frozen option's text.
- **The block is bare.** Read and follow `~/.gemini/config/plugins/gurita/shared/alternatives-procedure.md`, passing the located block as its **QUESTION** input, and enumerate the options here as that procedure lays them out, each with what-it-is / key advantage / key drawback. That enumerated set is the option set for the rest of the deliberation. It is this conversation's and is written nowhere; the alternatives pass supplies the block's frozen set when it next runs.

**The pick** — then read and follow `~/.gemini/config/plugins/gurita/shared/recommend-procedure.md`, passing the located block as its **QUESTION** and the option set just fixed — the frozen set, plus any marked departure, or the set enumerated here — as its **ALTERNATIVES**, and state **one recommendation of your own**: a single option named by its label, with a direct rationale and, where two are genuinely equivalent, the one thing that breaks the tie. Form this pick afresh from the set and your grounding, never by adopting or arguing back to whatever the block already carries. When the procedure's disclosure duty applies — the pick leans on a still-unanswered sibling settling on one of its alternatives — render it as plain prose in the rationale, naming that sibling's Short Title and the option assumed, never as markup; a confirmed principle that bore on the pick is likewise cited in prose.

**The standing pick** — when the block carries a `<recommendation option="…">` element, show it **beside** your own, labelled as the sweep's standing pick: its option and its rationale, with any `<applied-principle>` and `<depends-on>` children the block carries as the principles it cited and the sibling options it assumed. Then say **plainly whether the two agree, and why**: when they agree, what both rest on and what your independent read confirms; when they disagree, what the standing pick weighed differently, or what has changed since it was made — a decision recorded since, a sibling assumption in a `<depends-on>` that no longer holds, a departure option the frozen set never offered. Never soften your own pick into agreement, and never omit the standing pick or present it as your own; the user came for an independent read against it. When the block carries no `<recommendation>`, there is nothing to show — your pick stands alone.

**The mark** — when the block carries a `<one-way-door>` element, show it right after the standing pick, labelled as the recommendation pass's: say that the recommendation pass marked this question a one-way door, and give its reason, the element's text as it stands. The mark is that pass's judgment and never yours: do not confirm it, dispute it, or judge anew whether the question is a one-way door, here or in a later reply, also when your own pick differs from the standing one. When the block carries no `<one-way-door>`, say nothing on the matter: not that a mark is missing, not that the question is a two-way door or was not judged yet, and not what you would call it yourself.

Then add the layer that is this skill's own — not part of either shared procedure:

**What would change your mind** — name one or two conditions under which a different option would be the right call. This helps the user push back productively.

### 4. Continue the conversation

After the opening, invite the user to push back, ask follow-up questions, or narrow the choice. Respond to each follow-up by updating your reasoning — do not simply repeat the prior framing. Keep individual responses tight: a long initial brief is fine, subsequent replies should be shorter. The conversation ends when:

- The user reaches a decision, **or**
- The user explicitly decides to defer further

### 5. Propose, ask for approval, and record

When the user lands on an answer, show it as the proposal. Do not edit either document yourself — recording is `answer-open-question`'s responsibility, and this skill invokes it only on approval:

**Proposed answer:**
> <the answer as it would be recorded.>

When the answer is one of the block's embedded `<alternative>` elements, name its `id` in the proposed answer, so the recorded decision can be matched to that option; a marked departure is shown, and recorded, as the literal answer it is.

If the deliberation instead reveals that the mission **goal itself** needs to change — not just this question, but the objective the question hangs off — surface that explicitly and show the revised goal you propose. Still do not edit anything yourself; `modify-mission-goal` performs the write, on approval:

**Proposed revised goal:**
> <the complete goal statement that would replace the mission's `## Goal`.>

The two are not exclusive: a discussion can both resolve the question and conclude the goal must shift. When both apply, show them together, the `**Proposed revised goal:**` first and the `**Proposed answer:**` beneath it, and ask once for the pair.

Right after what is proposed, ask one question for its approval — the pair as a whole when both are shown — offering two choices in this order: first the approval, labelled like `Approve and record the answer` (`Approve and revise the goal` for a goal change alone, `Approve and record both` for the pair), then the decline, `Stop here, invoke nothing`. A change to the answer or to the revised goal comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — invoke the skill that records what was approved, written as below, `<path>` the mission path this run was given, exactly as step 0 resolved it. Invoke it yourself by reading, with `read_file`, the file `skills/<skill>/SKILL.md` for `/<skill>` under this plugin's install root, `~/.gemini/config/plugins/gurita`, the path written absolute with the home directory expanded, then following that text in this same session as the skill invoked with the arguments written after its name, reading its shared procedures and running its tools under the same install through `run_command`. Ask nothing about what comes after: the report of the last skill invoked ends the conversation.
  - **An answer** — `/answer-open-question --mission <path> <Short Title>. <answer text>`, `<Short Title>` the block's `id` as step 1's `locate` printed it and `<answer text>` the approved answer.
  - **A revised goal** — `/modify-mission-goal --mission <path> <new or revised goal text>`, `<new or revised goal text>` the approved revised goal.
  - **Both** — `/modify-mission-goal` **first**, then `/answer-open-question`, each written as above and invoked the same way, so the answer is recorded — and its implications cascaded — against the revised goal rather than a stale one. Invoke the answer only once the goal revision has ended on `Goal revised.` or `Goal unchanged — the revision matched the existing goal.`; after its `Goal revision stopped` stop invoke nothing more, that stop's report ending the conversation. The one approval covers both: ask no question between the two, and none once the revision has run.
- **Decline** — the deferring end step 4 allows: end the conversation there, invoking nothing and writing nothing, the question left open.
- **A change** — apply it to the answer, the revised goal, or both, then show what is proposed again, the pair together when both stand, and ask the same question again.

A headless run, with no one to answer, ends once the proposal is printed: nothing is invoked, and no line is added after it.
