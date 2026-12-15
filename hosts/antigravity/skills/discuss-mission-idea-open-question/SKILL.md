---
name: discuss-mission-idea-open-question
description: Discuss a named open question of an idea with samples and record the input its author gives into its idea.md.
---

# discuss-mission-idea-open-question

Takes one open question of an idea, named by its Short Title, and does both halves of the work on it: it discusses the question with the idea's author, and it records the input the author gives. An idea has no separate answer skill. An idea's open question asks for an input only, something its author holds that nobody else does, so there are no alternatives to lay out and nothing to recommend: the skill shows samples, picks nothing, and waits for what the author says.

What the author gives is recorded with no approval asked: an idea binds no work, and a recording that reads wrong is righted by a later run. The input is written into the idea's document, `idea.md`, where it bears, the named question leaves its section, and every other open question standing in the document is then checked against the answer, each one it bears on answered, modified, removed, or moved to the idea's list of decisions to be made during delivery, in the same run. The run commits the document and closes by naming every open question it changed, with what became of it and why.

The skill writes `idea.md` only to record an input. It never writes a sample into the document, and it never adds an open question: a question the answer opens is left to the idea's next review pass, the one author of an idea's open questions. An idea already handed over as a mission takes no further input.

How the skills shaping an idea tell an input from a decision, what they do with each, and how samples are gathered and shown is stated in `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`; what an idea is kept in, its directory, its document, the three sections standing under fixed headings, how an open question is named and the closed form it is written in, and the handover mark, is stated in `~/.gemini/config/plugins/gurita/shared/idea-document.md`. Steps 2 to 8 follow the two.

## Usage

```
/discuss-mission-idea-open-question --idea <path> <Short Title>
/discuss-mission-idea-open-question --idea <path> <Short Title>. <input>
```

- `--idea <path>`: required and leading; names the idea by the repo-relative path of its directory, trailing slash included, e.g. `ideas/getting-started-guide/`.
- `<Short Title>`: the open question's Short Title, the `###` heading it stands under in the idea's `## Open questions` section, matched case-insensitively.
- `<input>`: optional; what the author gives for the question, stated outright. The separator is the first `.` followed by whitespace, which no Short Title holds. Text holding no separator is the Short Title alone.

**Example:**
```
/discuss-mission-idea-open-question --idea ideas/getting-started-guide/ Who the guide is for
```

**Example (the input stated outright):**
```
/discuss-mission-idea-open-question --idea ideas/getting-started-guide/ Who the guide is for. Someone who has never run a command-line tool and installs this one from the release page.
```

## Workflow

### 1. Resolve the idea, and read the invocation

Read and follow `~/.gemini/config/plugins/gurita/shared/resolve-idea.md` on the invocation text: it strips the leading `--idea <path>` and resolves `<IDEA_DIR>`. A missing flag, a flag with no value, and a path naming no idea are that procedure's own stop: its fixed line is the whole report, and nothing is read further or changed.

Split the text the flag left on the first `.` followed by whitespace. A `.` with no whitespace after it, as in a dotted file name, is part of the text and never the separator:

- Before: the question's **Short Title** (trim whitespace), the handle step 3 looks the question up by.
- After: the **text given with it** (trim whitespace), which step 5 reads.

Text holding no `.` followed by whitespace is the Short Title alone, and text after the separator that is empty once trimmed is no text at all.

### 2. Read the idea, and stop where it was handed over

Read `~/.gemini/config/plugins/gurita/shared/idea-document.md` and `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`, then read `<IDEA_DIR>/idea.md` whole.

Apply the test `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for the handover mark, before anything else is read and before anything is shown or asked. Where the mark stands, **stop without changing anything**: read nothing of the project, edit nothing, the idea's document included, and print this one fixed line with nothing beneath it:

```
Input not recorded — the idea was handed over.
```

The mark in the document is the whole test. Name neither the mission the mark names, nor any way a correction could be made, nor any other step in the stop.

### 3. Locate the question

Find, in the `## Open questions` section of `<IDEA_DIR>/idea.md`, the open question whose `###` heading is the Short Title step 1 read, by the rule `~/.gemini/config/plugins/gurita/shared/idea-document.md` states: case ignored, and a run of whitespace read as one space. The question is everything under that heading up to the next heading or the end of the section: its own text, and the samples written with it when it was raised. Hold its Short Title as the heading writes it.

If no open question matches, an empty Short Title and a document holding no open question included, **stop without changing anything** and print the fixed line

```
Input not recorded — no open question of the idea matches the title.
```

first, then below it the Short Titles standing in the section, each `###` heading there, one per line in document order, and nothing where the document holds none.

### 4. Read the project, as far as the question reaches

Read `AGENTS.md` for the project's domain context and overview. Right after that read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, with the part of the project the question and the statements around it reach as its AREA, holding what the directed documents say beside what you hold from `AGENTS.md`. This is a fixed step of every run that reaches here. When `AGENTS.md` states no such direction, that read finds nothing to follow.

Then read further at your own discretion, wherever the question, the answer, or a sample to be found reaches: the parts of the project the idea names, as they stand in the working tree, and the material the idea's document names, a file standing beside `idea.md` only where the document or the invocation names it. Nothing of this reading is written into the idea.

### 5. Read what was given

What the author gives arrives either as the text step 1 read after the separator or as a reply in the conversation. Read each the same way, by `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`, and decide from it alone whether to record or to show and wait:

- **Nothing was given yet.** The invocation named the question alone: show it, as step 6 states, and wait.
- **An input stated outright.** The author says the thing the question asks for. It is recorded as steps 7 to 9 state, at once: show no sample, ask for no approval, and do not put the question first. An answer may come from outside every sample, may take one sample or parts of several, and may give more than was asked: all of what it says is recorded.
- **The input released.** The author says the thing is not theirs to hold, with a criterion or without one. That is an answer, and it is recorded.
- **An input given for now.** It is given: it is recorded and its question leaves the section, the words for now kept where the answer is stated.
- **A decision the author brings.** Do not turn it away. Challenge it briefly, once: say what problem or want the decision appears to serve, and offer a way to put the focus back on defining that; where the want already stands in the idea, the challenge is a check of the decision against it, which may come out agreeing, and you then say so. End the turn on the challenge. Where the author doubles down, the decision is kept and recorded as made, with the reason the author gave; where the author takes the way back, what they then say is what is read here.
- **A sign the question was not understood, or a wish for more to react to.** Show further samples, as step 6 states, and ask again.
- **A wish to leave the question open.** End the conversation there, writing and committing nothing: the question stands as it was.

Pick nothing for the author at any point: recommend no sample, lean towards none, and never record an answer the author did not give. Where you find that a pick for the named question could be reasoned from the project and from what the idea already says, it was a decision and not an input: say so plainly beside the question, and where the author's reply agrees, the recording is the question moving to the list of decisions to be made during delivery, by step 8's rule for one.

**A run records only what the invocation or a reply states.** A headless run, with no one to reply, therefore records an input only where the invocation text states it outright. Given the Short Title alone, it ends once step 6's message is printed; given text that is no input stated outright, a decision brought or a remark, it ends once the message answering that text is printed. Either way nothing is written and nothing committed, and no line is added after the message.

### 6. Show the question and its samples

Show the question in one message, and nothing before it:

- its **Short Title**, as the heading writes it;
- its **text**, exactly as the document holds it;
- the **samples written with it**, first and exactly as written, each opening a line of its own, one of several lines shown as those lines.

Where every sample written still fits the idea as it now reads, that is the whole message: add no framing, no restatement, no recommendation, and no line after the samples. End the turn there.

Further samples are found or made only in two cases: a sample written with the question no longer fits the idea as it now stands, since the document may have changed after the question was raised, or the author's reply shows the question was not understood or asks for more. Then find or make further ones by the rules of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`: found in the project, found by research outside it, or made on the spot, the nearest thing that already exists first, and typed text only, a thing that is itself text shown as that text and never as a description of it. Find them yourself, and never ask the author to supply or pick out an example. Show them beneath the written ones, said plainly to be further samples, and where a written sample no longer fits say which and why in one line. Where the question itself was not understood, put it again in the author's words, the words the idea's document and the project use for the thing, in one sentence that stands on its own and that one typed sentence can answer.

Further samples are shown in the conversation only. They are written nowhere: not under the question, not elsewhere in `idea.md`, and not into any file.

### 7. Record the input

Edit `<IDEA_DIR>/idea.md` directly with the file tools: no tool of the plugin touches an idea, and no other file is created, copied, or changed, in the idea's directory or outside it. Ask for no approval before the edit and none after it.

- **The input, where it bears.** Write what the author gave into every section it bears on, so the document stays one statement of the idea as it now is: the `## Goal` section brought in line where the goal rests on it, still the goal alone and still naming the document's path as it does, and free prose under a heading you choose, any heading but the three fixed ones, an existing section before a new one. Material the author names is recorded as the path the author gave, wherever it points, and never copied. A sample is written only where the answer points at one, as part of the statement the answer makes. A decision the author kept is written as made, with the author's reason beside it, and is no entry of the list of decisions to be made during delivery.
- **The named question leaves its section.** Remove its `###` heading, its text, and its samples. Where it was the last one, the `## Open questions` heading stays as it stands.
- **A statement the input goes against gives way.** Where the input replaces something the document stated before, write the input where the earlier statement stood: the document holds no trace of the earlier one and no note that it changed.
- **A released input.** A criterion given with the release is written where it bears. The choices under the released input are decisions: each goes into the list of decisions to be made during delivery, by step 8's rule for one.
- **What the answer leaves unsaid is not read in.** Record the answer for what it says and no further. Where writing it would take more than it says (how far it reaches, how far an earlier statement gives way to it, which of two readings is meant), put each such thing to the test of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` and guess none. One that is a decision goes into the list by step 8's rule. One that is an input is asked before anything is written, in one message showing what the document would hold either way, where the input came as a reply in this conversation; where it came in the invocation text, ask nothing, write the answer as far as it says, and write that unsaid thing nowhere. The reading you would have made is written nowhere in `idea.md`.

The document reads as the idea is now, so it holds no record of this run: no answer as it was typed, no date, and no note of what was recorded, removed, or changed.

### 8. Check every other open question against the answer

An input given can settle, shift, or empty another question, so in the same run check every other open question still standing in the section, one by one, against the document as step 7 left it. Change one only with evidence, and never by answering for the author:

- **Answered.** The author's answer also gives the input this question asks for: you can point to a statement now standing in `idea.md`, written from what the author said, that gives it. The question leaves the section, its heading, text, and samples.
- **Modified.** The answer changes what the question asks or what rests on it, and something is still asked. Bring the question's own text in line, in the form it was written in: one sentence that stands on its own, what rests on it, and that one typed sentence answers it, no line of it opening at the first column with `## `, `### `, or `Samples:`. Its Short Title and its samples stay as they are, and no sample is added.
- **Removed.** Nothing rests on the question any longer, since the answer took away what it was asked for, or it now asks for the same thing as another question standing. The question leaves the section.
- **Moved to the decisions to be made during delivery.** The test of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`, put again with the answer in hand, now classifies the question as a decision: a pick can be reasoned from the project and from what the idea now says. It leaves the section for the list of decisions to be made during delivery under `## Decisions to be made during delivery`, by the rule that file states: under the entry that already covers it, which changes nothing where that entry's words already hold it, and as a new entry, one `- ` bullet opening with an identifier of its own in bold type (`- **<Identifier>** <the kind of decision>`) and worded as generally as the others, only where no entry covers it. An entry already standing keeps its identifier however its words are widened, and a new one's keeps to the rules `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for it. Where the document holds no `## Decisions to be made during delivery` section, write the heading and the list as a new section at the end of the document. Write and change no sentence of the section's line on what the idea holds and what is its mission's, and remove no entry.
- **When in doubt, leave it.** A question the answer only seems to touch stays as it is, beyond what step 9 puts right in its form.

**Write no new open question**, here or in step 7, whatever the answer opens: what the idea now lacks is found by its next review pass, and nothing in the document or the report says so.

Hold, for each question this run changed, the named one included, its Short Title, which of the four outcomes it met, and why, for step 10's report.

### 9. Reread the form, and commit the idea

First take, on `<IDEA_DIR>/idea.md`, the step `~/.gemini/config/plugins/gurita/shared/idea-document.md` states under "Rereading the form before the commit": read its open questions and decision entries again and put right whatever departs from the form. A question put right there in its form alone is none of the questions step 10 reports.

Then read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call. Supply it these two inputs and no body:

- **PATHS** — `<IDEA_DIR>/idea.md`, the one file this skill writes, and no other.
- **SUBJECT** — `Idea-input: <IDEA_DIR>`, the idea's path exactly as resolved, trailing slash included.

The commit tool runs the dirty-own-path guard, the path-scoped staging, and the commit. If it prints an `Error:` line, stop: print the fixed line `Input not committed — the commit tool failed.` first, then below it that line verbatim and the path of the document left uncommitted.

### 10. Report what the run changed

On the success path, the commit in step 9 recorded the input, the closing message opens on exactly one fixed terse status line, carrying no identifier (no idea path, no Short Title, no commit subject):

```
Input recorded.
```

Beneath it print one line for every open question the run changed, the named question first and the others in the order the document held them, each in this fixed form:

```
<Short Title> — <outcome>: <why>
```

- `<Short Title>` is the question's Short Title as its heading wrote it.
- `<outcome>` is exactly one of `answered`, `modified`, `removed`, and `moved to the decisions to be made during delivery`.
- `<why>` is one plain line, in the author's words and never in this skill's working words: it says what became of the question and why, naming no test and no step. For an answered question it says what now stands in the document; for a modified one, what it asks now; for a removed one, what took away its ground; for a moved one, what a pick can now be reasoned from. Where the input went against something the document stated before, the named question's line also says which earlier statement gave way.

Those lines are the whole report. Print no line for a question left as it was, and none for an entry of the list of decisions to be made during delivery, added or changed, beyond the line of a question that moved there. Do not re-narrate the run, quote the document, or list the questions still open. Name no next step, no skill, no invocation, and no command.

If instead the step-9 commit tool printed `Nothing committed — none of the paths changed.` (git holds no change to the document, as where the project ignores the path), do not print the status line or anything beneath it — print this one fixed line and nothing else:

```
Input not committed — the idea's document held no uncommitted change.
```
