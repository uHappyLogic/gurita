---
name: answer-open-question
description: Answer a named open question of a mission by recording the supplied answer as a decision in its requirements.md.
---

# answer-open-question

Resolves a named open question of the mission named by `--mission` by recording the user's answer as a decision in `requirements.md`, removing the answered block from `open_questions.xml`, propagating the answer's implications through both, and committing those edits on their own with the decision's rationale in the commit body — establishing the `Manual-answer:` commit that `/train-principle-store` later reads, alongside `Alternative-answer:` and `Recommendation-answer:` commits, once the mission is finished, when it trains the principle store from the answers of the missions finished since its last training: a manual answer is a decision the recommender did not make, so the rationale its body states is what a new principle is drawn from. The answer text is recorded **literally**; the one reserved answer text is the retired sentinel `record the recommendation`, on which this skill stops instead of recording (step 2).

## Usage

```
/answer-open-question --mission <path> <Short Title>. <answer text>
```

The `<Short Title>` must match (case-insensitive, against the block's `id`) an existing `<open-question>` block. The separator is the first `.` followed by whitespace, so a Short Title may name a dotted file (`CLAUDE.md wording. answer` splits after `wording`). Everything after that separator is the answer. The required leading `--mission <path>` names the mission by its repo-relative path, exactly as the definition tool printed it, trailing slash included, e.g. `mission_user-guide/`.

**Example (literal answer):**
```
/answer-open-question --mission mission_user-guide/ Getting-started section order. Use approach B — open the "Draft the Getting Started section of the user guide" deliverable with the install-and-run walkthrough, then follow it with the conceptual overview, so a new reader reaches a working setup before the background material.
```

**Example (retired sentinel — stops, records nothing):**
```
/answer-open-question --mission mission_user-guide/ Getting-started section order. record the recommendation
```

## Workflow

### 1. Parse the input

First strip the leading `--mission <path>` from the skill args by the rule in `~/.gemini/config/plugins/gurita/shared/resolve-mission.md`, holding its value for step 3, then split the rest on the first `.` followed by whitespace — a `.` with no whitespace after it, as in a dotted file name, is part of the text and never the separator:
- Before: the question **Short Title** (trim whitespace)
- After: the **answer text** (trim whitespace)

If no `.` followed by whitespace is found, stop and report the parse error: the fixed line `Answer not recorded — the input has no ". " separator.` first, then below it the form the input must take, `<Short Title>. <answer text>`, written with no skill name or invocation before it.

### 2. Guard for the retired sentinel

Compare the parsed answer text — **trimmed and lowercased** — against the retired sentinel `record the recommendation`, as an **exact whole-string match** (never a substring: an answer that merely *contains* those words is a literal answer, not the sentinel). This is a pure string comparison on the parsed text — no mission resolution, no file read.

- **Exactly the sentinel — stop:** this skill records literal answer text only, and that text records no recommendation here. **Stop without recording or committing anything** and print the fixed line `Answer not recorded — "record the recommendation" is retired here.` first, then below it one statement of what the stop leaves to change: the question is still open, and an answer in literal text, or its embedded recommendation, has yet to be recorded for it. Name no skill, no invocation, no shell command, and no re-run.
- **Anything else — literal-answer path:** the parsed answer text *is* the `ANSWER`. Carry it forward to the recording in step 4.

### 3. Find the mission

Follow `~/.gemini/config/plugins/gurita/shared/resolve-mission.md` to resolve `<MISSION_DIR>`. Never use a hardcoded path. Hold `<MISSION_DIR>` — you need it for the delegated recording and the commit.

### 4. Record the answer

Read and follow the shared hand-answer procedure at `~/.gemini/config/plugins/gurita/shared/hand-answer-procedure.md`, carrying out every step **yourself, in this conversation**. Pass it the `<MISSION_DIR>` resolved in step 3, the **Short Title** parsed in step 1, and the **answer text** resolved in step 2 as its `MISSION_DIR`, `SHORT TITLE`, and `ANSWER` inputs, and pass **no `RECORDED OPTION`** — a literal answer lifts no option id, so the recording core forms its one judgment itself: whether the answer plainly settles on one of the answered block's own alternatives.

That procedure names the standing picks on the other open questions that the answer undermines, then delegates the locate / analyse / fold / remove / cascade recording to the shared recording core, handing it those names. Its whole read of `<MISSION_DIR>/open_questions.xml` with the file-reading tool is for reasoning only, and every locate, list, lift, and write of that file is a call to the plugin's open-question tool. If the Short Title matches no block, the core's `locate` call fails and it stops without changes — print the fixed line `Answer not recorded — no open question matches the title.` first, then below it relay the tool's `Error:` line, which lists the ids the document holds.

### 5. Commit the manual answer

Read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call. Supply it these three inputs, using the `<MISSION_DIR>` resolved in step 3:

- **PATHS** — this skill's own edits: `<MISSION_DIR>/open_questions.xml` and `<MISSION_DIR>/requirements.md`.
- **SUBJECT** — exactly `Manual-answer: <Short Title>` (the answered question's handle). The marker is the provenance `/train-principle-store` reads in a finished mission's answer commits across all three subjects: `Manual-answer:` and `Alternative-answer:` mark the user's own choices, a new principle being drawn from the reasoning such a body states, while `Recommendation-answer:` marks an accepted recommendation, weighed by its place among the mission's answers.
- **BODY** — the decision's rationale — but record only rationale that genuinely exists in this conversation. Never prompt the user for a rationale and never fabricate one. When `/discuss-open-question` deliberation is in context, the body captures that reasoning. On a cold answer (no deliberation), the body is the literal answer text — recorded verbatim, including any inline "because" clause the user typed; when the answer states no reasoning, the body holds the bare decision. The answer string is itself the cold path's rationale affordance — add no separate rationale prompt.

The commit tool runs the dirty-own-path guard, the path-scoped staging, and the commit. Its guard also covers this skill's clean-stop cases: if step 4 stopped on the tool's `Error:` line, step 2's guard fired on the retired sentinel, or step 1 hit a parse error, neither file changed, so the commit tool prints its no-op line `Nothing committed — none of the paths changed.` and nothing is staged or committed.

### 6. Report findings

On the success path — the answer was recorded and committed — print exactly one fixed terse status line, carrying no identifier (no Short Title, no commit subject):

```
Answer recorded.
```

Do **not** re-narrate which question resolved or how the documents changed (the removed block, the decision folded into `## Decisions`, the cascading resolutions). Alongside the terse line keep only the one piece of genuinely git-absent advisory output: any new open questions the answer may have introduced — surface these but do **not** add them to the document without user confirmation.

**No-op case:** if step 5's commit tool printed `Nothing committed — none of the paths changed.` — nothing was committed because neither file changed (a step 1 parse error, the step 2 retired-sentinel stop, or a step 4 stop on the tool's `Error:` line) — do **not** print the terse success line. The report is that stop's own message, opening with the fixed line its step gives.
