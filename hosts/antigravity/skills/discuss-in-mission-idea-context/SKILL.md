---
name: discuss-in-mission-idea-context
description: Discuss the named idea from its document and the project it reaches, handing over to a matching idea skill or carrying out a confirmed plan.
---

# discuss-in-mission-idea-context

The idea side's catch-all: a general conversation about the named idea, bound to no one open question of it and grounded in what the idea's document, `idea.md`, holds and in the project as far as the idea reaches. Most runs end on **a clear answer**, and such a run only reads: it creates and edits no file.

Use it to take stock ("what does this idea still leave open?", "which decisions are to be made during delivery here, and why?"), to think the idea through against the project ("does anything we already have do part of this?"), or to state what you already hold about it, a decision on how the work is carried out included.

Two things can follow an answer, each only on the user's own approval:

- **A handover.** When what the user intends is the function of another Gurita skill that works on an idea, this skill shows the step it proposes, that skill and the arguments it would be given, asks for approval, and on approval invokes that skill itself in the same session (step 4) — the work is then that skill's.
- **A confirmed plan.** When no such skill matches and the user wants something modified, this skill says in a short plan how it will handle the request, asks whether that is fine, and on confirmation carries the plan out and commits it (step 5). A plan changes only the named idea's `idea.md`, in any of its parts, and adds no open question to it. It never changes another file: what the user wants changed elsewhere is named in the plan and left to whatever it belongs to.

An idea already handed over as a mission is not discussed here.

How the skills shaping an idea tell an input from a decision, what they do with each, and how samples are shown is stated in `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`; what an idea is kept in, its directory, its document, the three sections standing under fixed headings, how an open question is named and the closed form it is written in, and the handover mark, is stated in `~/.gemini/config/plugins/gurita/shared/idea-document.md`. Steps 1 to 5 follow the two.

## Usage

```
/discuss-in-mission-idea-context --idea <path> <question>
```

- `--idea <path>`: required and leading; names the idea by the repo-relative path of its directory, trailing slash included, e.g. `ideas/getting-started-guide/`.
- `<question>`: a free-form question about the named idea, something you hold about it, or a request to change something in it. Optional — invoked with no question, give a brief orientation to the idea (its goal, what else it states, which open questions stand) and invite a specific question.

**Examples:**
```
/discuss-in-mission-idea-context --idea ideas/getting-started-guide/ what does the idea still leave open, and which decisions are to be made during delivery?
/discuss-in-mission-idea-context --idea ideas/getting-started-guide/ does anything in docs/ already cover a first session?
/discuss-in-mission-idea-context --idea ideas/getting-started-guide/ the guide is one page, not a series, bring the idea in line
```

## Workflow

### 0. Find the idea

Read and follow `~/.gemini/config/plugins/gurita/shared/resolve-idea.md` on the invocation text: it strips the leading `--idea <path>` and resolves `<IDEA_DIR>`, and only the rest is read as the question. A missing flag, a flag with no value, and a path naming no idea are that procedure's own stop: its fixed line is the whole report, with no answer and no fallback, and nothing is read further or changed.

### 1. Read the idea, and stop where it was handed over

Read `~/.gemini/config/plugins/gurita/shared/idea-document.md` and `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`, then read `<IDEA_DIR>/idea.md` whole.

Apply the test `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for the handover mark, before anything else is read and before anything is answered, shown, or asked. Where the mark stands, **stop without changing anything**: read nothing of the project, answer nothing, edit nothing, the idea's document included, and print this one fixed line with nothing beneath it:

```
Idea not discussed — the idea was handed over.
```

The mark in the document is the whole test. Name neither the mission the mark names, nor any way a correction could be made, nor any other step in the stop.

### 2. Gather context

So the answer rests on the real state rather than memory:

- Hold what `<IDEA_DIR>/idea.md` says: the goal, every statement the other sections make, the open questions standing under `## Open questions`, each by its Short Title, and the entries of the list of decisions to be made during delivery under `## Decisions to be made during delivery`, each by its identifier.
- Read `AGENTS.md` — the project's domain context, conventions, and real names for its systems and files, so your answer uses the project's vocabulary.
- Read the material the idea's document names, each at the path it gives, a file standing beside `idea.md` only where the document or the invocation names it.
- Read the parts of the project the question reaches, as they stand in the working tree: what the idea names, would change, or would put something in the place of.
- When the question concerns past work — what an earlier mission built, or whether something like the idea was done or decided before — run the plugin's missions tool for the project's composed record, at your own discretion and scoped to the question: the path the question concerns (a file or directory), or `.` for a project-wide question:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py record <PATH>
  ```

  It prints one tab-separated line at column 0 for each mission, live or finished, that changed PATH or whose scope overlaps it (`live` or `finished`, the finish date or `-` for a live one, the mission's path, and its title; the live ones first, then the finished ones newest first), with its summary bullets, or a live one's goal, and its tasks that changed PATH indented beneath it, and prints nothing when no mission did, which is no failure.

Right after the `AGENTS.md` read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, holding what the directed documents say beside what you hold from `AGENTS.md`. This is a fixed step of every invocation that reaches here, whatever the question, and not one of the reads left to what the question needs: follow it once here, before you answer, with the part of the project the question concerns as its AREA, or, for an orientation given with no question, the part of the project the idea's goal reaches. Then follow it again whenever a follow-up question concerns a further area whose directed documents this run has not yet read, with that area as AREA, before you answer it. Each area's directed documents are read at most once in a run. When `AGENTS.md` states no such direction, each of these reads finds nothing to follow and the run goes on exactly as the rest of this skill states.

If a `record` call fails, tell the user in prose that the record read failed, quoting its one `Error: <reason>` line from stderr verbatim, and carry on from the other reads, printing no fixed line.

Beyond the idea's document, the context file, and the directed read, read only what the question needs. Nothing of this reading is written into the idea.

### 3. Answer directly

Open with the answer, not a recap of the question or a tour of what you read. Be specific and concrete: quote the idea's statement, name the open question by its Short Title, cite the file and line (`path/to/file.ext:42`) of what the project holds. If the honest answer is "the idea does not say this" or "the idea and the project disagree," say that plainly — a grounded "the idea leaves this unsaid" beats a confident guess.

Give no input for the author and pick nothing for them: what only the author holds is said to be unsaid, never filled in, and what the idea leaves to delivery is said to be left, never decided here. Where an answer would rest on something the idea does not settle, put it to the test `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` states and say which it is, an input the idea still lacks or a decision left to the idea's mission.

Keep it tight. A thorough first answer is fine when the question is broad; follow-ups should be short. Continue the conversation as the user probes, re-grounding in the document and the files each time rather than repeating your first reply.

### 4. Hand over where the user's intent matches a skill, ask for approval, and invoke it

A conversation here often comes to something another skill does: the user asks for it outright, in the question itself or a follow-up, or the answer brings it out. Where the user's intent matches the function of another Gurita skill that works on an idea, show the step you propose: what it is, then that skill and the arguments it would be given. The proposal is an offer, not the goal, and **this skill does none of that skill's work itself**:

**Proposed next step:**
> <one or two sentences naming the step and what in the conversation points at it.>
>
> `/<skill> <arguments>`

That one rule decides the skill and its arguments, and this skill holds no list of routes beside it:

- **The skill** is the one whose function is what the user intends, among the plugin's skills that work on an idea. The plugin's skills are the directories of `skills/` under the plugin's root, `~/.gemini/config/plugins/gurita`, each holding a `SKILL.md` whose frontmatter `description` and opening lines state its function and whose usage fence, under its `## Usage` or `## Invocation` heading, states its arguments. A skill works on an idea when that fence is given an existing idea's path, as `--idea <path>`, or the description a new idea is opened from. Any such skill can be proposed, whatever part of an idea's shaping or handover it does, except this one. A skill given a mission's path is never proposed, so no proposal reaches into a mission. Where the intent spans more than one skill, propose the one that comes first in what the user wants done.
- **The arguments** are written as that skill's own usage reads. Read the proposed skill's `SKILL.md` before showing the proposal and write the invocation from its usage fence as it stands there, never from memory: an existing idea's `<path>` is the idea path this run was given, exactly as step 0 resolved it, and every other argument is filled as that usage states it, from what the user said, kept as the user put it, and from what the answer brought out. An argument that usage requires and that neither the user nor the conversation has given is asked for, in one plain question, before the proposal is shown: none is guessed.

Right after the proposal, ask one question for its approval, offering two choices in this order: first the approval, labelled like `Approve and invoke it`, then the decline, `Stop here, invoke nothing`. Word the question so that it stands without the proposal above it: it names the skill and the arguments it would be given. A change to the step, the skill, or its arguments comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — invoke the proposed skill, written exactly as the approved proposal shows it. Invoke it yourself by reading, with `read_file`, the file `skills/<skill>/SKILL.md` for `/<skill>` under this plugin's install root, `~/.gemini/config/plugins/gurita`, the path written absolute with the home directory expanded, then following that text in this same session as the skill invoked with the arguments written after its name, reading its shared procedures and running its tools under the same install through `run_command`. Ask nothing about what comes after it: what follows is that skill's own run.
- **Decline** — end the conversation there, invoking nothing and writing nothing.
- **A change** — apply it to the step, the skill, or its arguments, then show the proposal again and ask the same question again.

If the user's intent matches no such skill, don't manufacture a match: show no proposal, ask no question, and invoke nothing. Where the user then wants something modified, step 5 takes the request; plenty of questions just want an answer.

A headless run, with no one to answer, ends once the proposal is printed: nothing is invoked, and no line is added after it.

### 5. Where no skill matches and the user wants something modified, show a plan, ask, and carry it out

Only an intent step 4 matched to no skill comes here, and only when the user wants something modified, asked for outright in the question or a follow-up: a statement brought to be recorded, a part of the document to be changed, reworded, moved, or removed. A question that wants an answer has it from step 3, and this step does nothing for it. This skill has no one defined behaviour for such a request, so before it changes anything it says how the request will be handled and asks whether that is fine.

**What a plan may change.** Only one file, `<IDEA_DIR>/idea.md` of the idea step 0 resolved, edited directly with the file tools: no tool of the plugin touches an idea. The plan may change the document in any of its parts, each by the rules `~/.gemini/config/plugins/gurita/shared/idea-document.md` states:

- **The title.** The `# ` heading that opens the document, reworded where the author wants it and never removed.
- **The goal.** The `## Goal` section brought in line with the change, still the goal alone and still naming the document's path as it does.
- **The free prose.** A statement written, reworded, moved, or removed under a heading you or the author choose, any heading but the three fixed ones, an existing section before a new one. Material the author names is recorded as the path the author gave, wherever it points, and never copied.
- **The open questions standing.** Check each against the document as the plan would leave it, and change one only with evidence, never by answering for the author: one the change gives the input for leaves the section, where you can point to the statement the plan writes from what the author said; one whose ground the change shifts has its own text brought in line within the closed form `~/.gemini/config/plugins/gurita/shared/idea-document.md` states, its Short Title and its samples kept; one nothing rests on any longer leaves the section; and one the test of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` now classifies as a decision moves to the list below. In doubt, a question stays as it is, beyond what the reread below puts right in its form.
- **The decisions to be made during delivery.** The section's line on what the idea holds and what is its mission's, where the author wants it changed, and the list of decisions to be made during delivery: a decision goes under the entry that already covers it, which changes nothing where that entry's words already hold it, and becomes a new entry, one `- ` bullet opening with an identifier of its own in bold type (`- **<Identifier>** <the kind of decision>`) and worded as generally as the others, only where no entry covers it. An entry keeps its identifier however the plan rewords or widens its text, and where the plan merges two, the one that stands keeps its own and the other's goes.

The document reads as the idea is now, so a plan writes into it no record of this run: no request as it was typed, no date, and no note of what changed.

**What a plan never holds.**

- **A new open question.** No plan adds an open question to the idea, as a step of its own or as a by-product of another change, whatever the request opens or asks for: what the idea still lacks is found and written by its review pass, the one author of an idea's open questions. A request to have one found or added is the function of that pass, so step 4 hands it over. No sample is written either.
- **The handover mark.** It is the promotion's alone to write.
- **Any other file.** A change to anything but `<IDEA_DIR>/idea.md` — a file standing beside it in the idea's directory, another idea, a mission, a deliverable or any other file of the project — is never listed as a change and never made. The plan names it as left elsewhere and says what it belongs to: the author's own hand, the function of a skill that works on an idea, which step 4 proposes once the plan has been carried out, or the work of a mission.

**A decision the author brings is challenged first, briefly and once.** Where what the user wants recorded is a decision, a choice on how the work is carried out, do not turn it away and do not record it unchallenged. Open the message holding the plan with the challenge `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` states: say in a sentence or two what problem or want the decision appears to serve, and offer a way to put the focus back on defining that; where the want already stands in the idea, the challenge is a check of the decision against it, which may come out agreeing, and you then say so. The plan beneath it is written for the decision kept: approving it is the author doubling down, and the decision is then written into `idea.md` as made, wherever it bears, the goal included, with the reason the author gave beside it and none made up where the author gave none. It is no entry of the list of decisions to be made during delivery. Where the author takes the way back instead, what they then say of the problem is what the plan is redrawn from, and the decision set aside is classified by the test as any other. The challenge is not made a second time.

**Ask first what would change the plan.** Record the request for what it says and no further. Where carrying it out would take more than it says (how far it reaches, what it does to a statement standing beside it, which of two readings is meant), put each such thing to the test of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` and guess none: one that is an input and could change what the plan does is asked before a plan is shown, in a question one typed sentence can answer; one that is a decision is never asked and goes into the list of decisions to be made during delivery as part of the plan. A question that bears only on how the plan is worded is asked together with it.

**Show the plan.** Keep it short: how the request will be handled, not a list of edits.

**Plan:**
> <a few lines: how the goal changes, where it does, then the highlights of the other changes, each by what it does and why, the open questions the change takes out of the section or moves named by their Short Titles.>
>
> Files: `<IDEA_DIR>/idea.md`
>
> Left elsewhere: <each thing asked for that lies outside the idea's document, and what it is left to>

The `Files:` line names the one path the plan changes, written in full, and the run changes no other file: that path is exactly what the plan's commit will hold. Write the `Left elsewhere:` line only when something is left elsewhere.

Right after the plan, ask one question for its confirmation, offering two choices in this order: first the approval, labelled like `Approve and carry it out`, then the decline, `Stop here, change nothing`. Word the question so that it stands without the plan above it: it says in a sentence what the plan does, names the path of the `Files:` line, since the approval is of changing exactly that file, and, where the plan keeps a decision the author brought, says in a clause what the challenge found. A change to the plan comes as free text, never as a third choice. Ask it through the `ask_question` tool, with one entry in its `questions` array: the question as its `question`, the two choices as its `options`, plain strings in their order, and `is_multi_select` false. Add no option for a change: the form puts its own `Write-in...` row beneath the options, and what the user writes there comes back as their answer, to be read as the change it asks for. The answer comes back on one line, `A1:` followed by the choice taken or the text written; `A1: User Skipped` means no one answered, as in a headless run, and is taken as the decline.

- **Approval** — carry the plan out as below, exactly as approved.
- **Decline** — end the conversation there, changing and committing nothing.
- **A change** — apply it to the plan, then show the plan again and ask the same question again.

A headless run, with no one to answer, asks nothing and ends once the plan is printed: nothing is modified, nothing is committed, and no line is added after it.

**Carry out the approved plan**, in this order:

1. **The changes.** Edit `<IDEA_DIR>/idea.md` as the approved plan says, and create, copy, move, or change no other file, in the idea's directory or outside it.
2. **The reread.** Take, on `<IDEA_DIR>/idea.md`, the step `~/.gemini/config/plugins/gurita/shared/idea-document.md` states under "Rereading the form before the commit": read its open questions and decision entries again and put right whatever departs from the form. It needs no approval of its own, since it changes nothing the document says.
3. **The commit.** Read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call, with these three inputs:
   - **PATHS** — `<IDEA_DIR>/idea.md`, the one path the approved plan's `Files:` line named, and no other.
   - **SUBJECT** — `Idea-change: <IDEA_DIR>`, the idea's path exactly as resolved, trailing slash included. The subject is the same for every plan.
   - **BODY** — a few lines worded for this plan: what changed and why.

   If the commit tool prints an `Error:` line, stop: print the fixed line `Idea change not committed — the commit tool failed.` first, then below it that line verbatim and the path of the document left uncommitted.
4. **The handover the plan named**, when its `Left elsewhere:` line left something to a skill that works on an idea. Take that part through this skill's step 4 now: show its proposal and ask for its approval. On approval the invoked skill's own report ends the run, and the report below is not printed. Propose nothing here that the line did not leave to such a skill, and skip this step when it left nothing to one.
5. **The report.** Once the commit landed, and after a handover declined just above, end the run on exactly one fixed terse status line, alone in the closing message:

   ```
   Idea changed.
   ```

   Carry no path, Short Title, or commit subject beside it, and no account of what changed: the commit is the record. If the commit tool instead printed `Nothing committed — none of the paths changed.` (git holds no change to the document, as where the plan left it as it stood or the project ignores the path), print this one fixed line in its place:

   ```
   Idea change not committed — the idea's document held no uncommitted change.
   ```
