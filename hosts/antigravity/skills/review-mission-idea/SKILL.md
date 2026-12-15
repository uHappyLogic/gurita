---
name: review-mission-idea
description: Review an idea to find what only its author can give, writing each as an open question with samples into its idea.md.
---

# review-mission-idea

Reviews an idea, in one pass that is repeated: once after the idea is opened, and again after every input its author gives, since an input given can open another. A pass reads the idea and, afresh, as much of the project as the idea reaches, forecasts the decisions a mission defined from the idea as it stands would meet, and sorts what it forecast:

- A decision whose pick can be reasoned is to be made during delivery. It is never asked of the author, and goes into the idea's list of decisions to be made during delivery, merged with its like and generalized.
- Each unsaid thing a pick rests on, something only the author holds, is written into the idea as one **open question**: under a Short Title, shaped so that one typed sentence answers it, with the samples the pass found for it.

This skill is the only one that adds an open question to an idea. It answers none: it gives no input for the author and picks nothing for them, and each open question it leaves standing is answered in a run of its own, apart from the pass.

A pass asks nothing and waits for nobody, so it runs the same with someone attending and headless: it reads, writes `idea.md`, commits it, and ends on its report, a status line and the Short Titles of the open questions still standing. An idea already handed over as a mission is not reviewed.

How the skills shaping an idea tell an input from a decision, where a decision ends up, and how samples are gathered is stated in `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`; what an idea is kept in, its directory, its document, the title heading that opens it, the three sections standing under fixed headings, how an open question is named and the closed form it is written in, how an entry of the list of decisions is identified, and the handover mark, is stated in `~/.gemini/config/plugins/gurita/shared/idea-document.md`. Steps 2 to 8 follow the two.

## Usage

```
/review-mission-idea --idea <path>
```

- `--idea <path>`: required and leading; names the idea by the repo-relative path of its directory, trailing slash included, e.g. `ideas/getting-started-guide/`.

Nothing else is given: whatever follows the path is not read.

**Example:**
```
/review-mission-idea --idea ideas/getting-started-guide/
```

## Workflow

### 1. Resolve the idea

Read and follow `~/.gemini/config/plugins/gurita/shared/resolve-idea.md` on the invocation text: it strips the leading `--idea <path>` and resolves `<IDEA_DIR>`. A missing flag, a flag with no value, and a path naming no idea are that procedure's own stop: its fixed line is the whole report, and nothing is read further or changed.

### 2. Read the idea, and stop where it was handed over

Read `~/.gemini/config/plugins/gurita/shared/idea-document.md` and `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`, then read `<IDEA_DIR>/idea.md` whole.

**Whether the idea was handed over.** Apply the test `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for the handover mark, before anything else is read. Where the mark stands, **stop without changing anything**: read nothing of the project, edit nothing, the idea's document included, and print this one fixed line with nothing beneath it:

```
Idea not reviewed — the idea was handed over.
```

The mark in the document is the whole test. Name neither the mission the mark names, nor any way a correction could be made, nor any other step in the stop.

**What the idea holds.** Otherwise take inventory of the document, because the rest of the pass plays these against the project and against each other:

- the **goal**, and every statement the other sections make: what the thing is for and for whom, what it should be like and unlike, what must not happen or change, which want gives way, a decision the author brought and kept;
- the **open questions** standing under `## Open questions`, each by its Short Title;
- the **entries** of the list of decisions to be made during delivery under `## Decisions to be made during delivery`, each by its identifier;
- the **material** the document names: read each path it gives, a file standing beside `idea.md` only where the document names it.

### 3. Read the project, as far as the idea reaches

A pass forecasts from the project as it is now, so every pass makes every read below, afresh and in full: none is taken from an earlier pass, from earlier in the session, or from memory, and nothing in the idea records an earlier reading to pick up from. The reach is fixed, whatever the idea's size, and this reading is the pass's main cost.

- **The context file and what it directs to.** Read `AGENTS.md` for the project's domain context and overview. Right after that read, follow `~/.gemini/config/plugins/gurita/shared/directed-read-procedure.md` for the directions `AGENTS.md` gives, with every part of the project the idea reaches as its AREA, holding what the directed documents say beside what you hold from `AGENTS.md`. When `AGENTS.md` states no such direction, that read finds nothing to follow.
- **The record of the project's missions.** Run, from the workspace root, the plugin's missions tool for the overview, every mission recorded, live or finished:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py missions .
  ```

  It prints one tab-separated line per mission (`live` or `finished`, the finish date or `-` for a live one, the mission's path, and its title; the live ones first, then the finished ones newest first), and prints nothing when the project has no mission yet, which is no failure. For each mission whose line bears on the idea, read its summary, a finished one's finish date and summary bullets, a live one's goal, with `<path>` the mission path exactly as the overview printed it:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py summary <path>
  ```

  And for each directory holding a part of the project the idea names, changes, or replaces, read that directory's record, each mission that changed it or whose scope overlaps it, with `<path>` the directory's path relative to the workspace root, `.` for the root:

  ```
  python3 ~/.gemini/config/plugins/gurita/tools/missions.py record <path>
  ```

  Write out the full command on every call, never through a variable, alias, or function of your own defined to stand for the command or any part of it.
- **The principle store.** Read `answer_decision_principles.md` at the workspace root, whole, where it stands: the project's confirmed principles for answering a mission's open questions. A project that has captured none yet has no such file, which is no failure. A principle that bears on a forecast decision is a reason its pick can be drawn from.
- **Every part of the project the idea names, changes, or replaces.** Each file, folder, command, document, or system the idea's document names, and each one that carrying the idea out would change or put something in the place of, whether or not the document names it: read each as it stands in the working tree, itself and not an account of it.
- **The rules of the place each such part stands in.** For each part, the rules the project keeps for working there: what the directed read above gives with that part as its AREA, and whatever document of the part's own folder states how that folder is worked.
- **Every tracked file naming those parts.** Search the project's tracked files for the name of each part, the path, file name, command, or term the project itself calls it by, with this one call run from the workspace root, written out in full, one name per line of the quoted heredoc (the delimiter is quoted so nothing inside is expanded; pick a delimiter line no name is):

  ```
  git grep -l -F -f - <<'EOF'
  <name of one part>
  <name of another part>
  EOF
  ```

  It prints the path of every tracked file holding any of the names, one per line, and prints nothing, exiting 1, when no tracked file names any, which is no failure. Read each listed file as far as it bears on the part it names: what else says, uses, or depends on what the idea would change.

**Any missions-tool call above that fails**, any non-zero exit, whatever its `Error:` line says, is one condition: **stop the pass here**, before any edit of the idea. Report the fixed line `Idea review stopped — the missions record could not be read.` first, then below it the call's `Error:` line from stderr, verbatim. Make no commit and print no list of open questions: that is the whole report.

**The idea holds nothing of this reading.** No fact found, no list of what was read, no commit, date, or other as-of mark, and no note that a pass ran is written into `idea.md` or anywhere in the idea's directory, in this step or any later one. What a pass leaves in the document is only what steps 4 to 8 state.

### 4. Check the open questions standing

The document may have changed since its open questions were raised, by an input recorded or by the author's own hand, so check each one standing against the idea as it now reads. Tidy only with evidence, and never by answering:

- **A question the document now answers leaves the section.** Remove an open question only when you can point to a statement standing in `idea.md` that gives the input it asks for. If you cannot point to one, it stays.
- **A question that is a decision moves to the list.** Where the test of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`, put again against the idea and the project as they now stand, classifies a standing question as a decision, it leaves the section for the list of decisions to be made during delivery, written there by step 8's rule.
- **Two questions asking for the same thing are one.** Keep the clearer one and remove the other.
- **When in doubt, leave it.** A question that only looks answered stays as it is.

You never give an input for the author here, and you change the Short Title, the text, and the samples of no question that stays, beyond what step 9 puts right in its form.

### 5. Forecast the decisions

List the choices the work would meet if a mission were defined from the idea as it stands, against the project as step 3 read it: what a first review of that mission's requirements would raise. The forecast is working material, made to find what is unsaid. It is held in this run and written nowhere, the idea's document included.

Do not set out to make the idea's list of decisions to be made during delivery: look ahead as far as finding what the idea lacks takes, and no further for the list's sake.

### 6. Put each forecast decision to the test

Put each to the test `~/.gemini/config/plugins/gurita/shared/idea-inputs.md` states: try to write its alternative set, then try to pick one, for a reason drawn from the project as step 3 read it, the principle store included, and from what the idea already says.

- **A pick can be reasoned.** It is a decision. Ask the author nothing about it: it goes into the list of decisions to be made during delivery, by step 8's rule.
- **The set covers, but no pick can be reasoned.** What the pick rests on is something only the author holds. That unsaid thing, and never the decision, is an open question to raise.
- **No covering set can be written.** The gap is itself something only the author holds, and it is an open question to raise.

**Merge on both sides.** Several forecast decisions resting on the same unsaid thing make one open question: the author is asked for the thing, once, and never for the decisions. Several decisions of one kind make one entry of the list, and none gets a line of its own.

**Three things are never raised as an open question**, whatever the forecast shows: an order among missions, the point at which the idea's mission stops, and how its result will be judged as done. Each is the mission's to settle.

Raise nothing that already stands: an unsaid thing an open question standing in the idea already asks for is that question, left as it is.

### 7. Look once more by kind

A forecast finds only what the idea already reaches toward, so end the search with one look per kind of input, for a kind the idea is silent on and the work cannot go without:

- **Purpose**: what the thing is for, and for whom.
- **Reference**: what it should be like, and unlike.
- **Material**: what already exists and must be used.
- **Priority**: which want gives way when two pull apart.
- **Boundary**: what must not happen or change.

The kinds are a lens for the pass, never a form shown to the author and never a heading in the document. A kind the idea is silent on raises an open question only where the work cannot go without it, and then by step 6's rules: what is missing is put to the test first, and nothing already standing is raised again.

### 8. Write the pass into the idea

Edit `<IDEA_DIR>/idea.md` directly with the file tools: no tool of the plugin touches an idea, and no other file is created, copied, or changed, in the idea's directory or outside it. This step writes two things and nothing else.

**The decisions, into the list.** Each question steps 4, 6, and 7 classified as a decision goes into the list of decisions to be made during delivery under `## Decisions to be made during delivery`, by the rule of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`: under the entry that already covers it, which changes nothing where that entry's words already hold it, and as a new entry, one `- ` bullet opening with an identifier of its own in bold type (`- **<Identifier>** <the kind of decision>`) and worded as generally as the others, only where no entry covers it. An entry already standing keeps its identifier however its words are widened, and a new one's keeps to the rules `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for it. Where the document holds no `## Decisions to be made during delivery` section, write the heading and the list as a new section at the end of the document. Write and change no sentence of the section's line on what the idea holds and what is its mission's, and remove no entry.

**The open questions, into their section.** Each unsaid thing steps 6 and 7 found is written as one open question under `## Open questions`, after the questions already standing there. Where the document holds no such section, write the heading as a new section at the end of the document. Each question takes this form, the closed one `~/.gemini/config/plugins/gurita/shared/idea-document.md` states, and the section holds nothing beside its questions:

```markdown
### <Short Title>

<What is missing, in one sentence that stands on its own.> <What rests on it.> <The form the answer takes.>

Samples:

- <one sample, as typed text>
- <a sample of several lines, its first line>
  <each further line, indented under the bullet>
```

- **The Short Title** is a phrase of a few words that identifies the question, the heading holding it alone, with no number. It is unique among the questions standing in the document, case ignored, and keeps to the character rules `~/.gemini/config/plugins/gurita/shared/idea-document.md` states for it.
- **What is missing** is one sentence that stands on its own, readable with nothing above or below it, in the author's words: the words the idea's document and the project use for the thing, never this skill's working words. It asks for the input, never for a decision resting on it.
- **What rests on it** says, briefly, which choices of the work wait for it, so the author sees why it is asked.
- **The form the answer takes** is one typed sentence: shape the question so that one sentence answers it, and say so.
- **The samples** are found before the question is written, by the rules of `~/.gemini/config/plugins/gurita/shared/idea-inputs.md`: found in the project, found by research outside it, or made on the spot, the nearest thing that already exists first, and typed text only, a thing that is itself text shown as that text. Find them yourself, and never write a question that asks the author to supply one. They sample and do not cover: mark none as recommended, and pick none. Where you find none and can make none, write the question plain, with no `Samples:` line, and call nothing a sample.
- **The lines of the form** are the form's alone. `Samples:` stands on a line of its own, and nothing but the samples' `- ` bullets follows it to the question's end. No line of the question's text opens at the first column with `## `, `### `, or `Samples:`, and a sample of several lines, or one holding such a line, has every line after its bullet's own indented by two spaces.

Beyond the removals of step 4 and what step 9 puts right in the form, change no question already standing, and reword, reorder, and remove nothing else in the document: the `# ` heading holding the title, the goal, and every other section stay as they are. The document reads as the idea is now, so it holds no note of what this pass raised, listed, or removed.

### 9. Reread the form, and commit the idea

First take, on `<IDEA_DIR>/idea.md`, the step `~/.gemini/config/plugins/gurita/shared/idea-document.md` states under "Rereading the form before the commit", on every pass, one that wrote nothing included: read the open questions and the decision entries again and put right whatever departs from the form.

Then read and follow the shared commit procedure at `~/.gemini/config/plugins/gurita/shared/commit-procedure.md`, running its one commit-tool command yourself as this step's one git tool call. Supply it these two inputs and no body:

- **PATHS** — `<IDEA_DIR>/idea.md`, the one file this skill writes, and no other.
- **SUBJECT** — `Idea-review: <IDEA_DIR>`, the idea's path exactly as resolved, trailing slash included.

The commit tool runs the dirty-own-path guard, the path-scoped staging, and the commit. Its guard covers this skill's no-op case: a pass that raised, listed, removed, and put right nothing leaves the document unchanged, so the tool prints `Nothing committed — none of the paths changed.` and nothing is staged or committed. If it prints an `Error:` line, stop: print the fixed line `Idea review not committed — the commit tool failed.` first, then below it that line verbatim and the path of the document left uncommitted.

### 10. Report what is still open

Read the `## Open questions` section of `<IDEA_DIR>/idea.md` as it now stands and take the Short Title of every open question in it, each `###` heading there, in document order: none when the document holds no such section or the section holds no question. That read, not your recollection of the pass, is what the list below is taken from.

On the success path, the commit in step 9 recorded the pass, print exactly one fixed terse status line, carrying no identifier (no idea path, no count, no commit subject):

```
Idea reviewed.
```

Follow it with only the one piece of state the author needs from the pass:

- **What is still open** — the Short Titles read above, one per line, and nothing at all when there are none.

That list is the whole report. Do not re-narrate the pass: say nothing of which questions it raised and which stood before, of what it removed, or of what a question asks. Name no entry of the list of decisions to be made during delivery, added or changed: what the pass wrote there is read in the document and in the commit. Print no line saying that the idea has or has not converged, and no verdict of any wording: the empty list is that signal. Name no next step, no skill, no invocation, and no command, with questions still open and with none alike.

**No-op pass.** When the step-9 commit tool printed `Nothing committed — none of the paths changed.`, do **not** print `Idea reviewed.` Print in its place this one fixed line:

```
Idea unchanged — the review found nothing to raise or list.
```

Still print the still-open list beneath it, since that state is unchanged and the author still needs it.
