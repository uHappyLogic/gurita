# Idea document (shared)

This is the single source of truth for what an idea is kept in: its directory, its one
document `idea.md`, the title that opens it, the three parts of it that stand under fixed
headings, what an open question of an idea is, how it is named, and the exact form it is
written in, what an entry of its list of decisions is and how it is identified, the mark a
handed-over idea carries, and the step that rereads the form before `idea.md` is committed.
Every skill that reads or writes an idea follows it. Which skill writes which part, and when,
is stated in each skill's own text.

## The directory and its document

An idea is a directory holding `idea.md`. The document is plain Markdown, and it is the one
statement of what the idea holds.

No skill writes any file but `idea.md`: none creates, copies, moves, or removes anything else
in the idea's directory, and no tool touches an idea, so the document is written and edited
directly. Material the author names, something that already exists and must be used, is
recorded in `idea.md` as the path the author gave, wherever that path points, and is never
copied into the idea's directory. A file standing in the directory beside `idea.md` is the
author's to add, change, and remove; a skill reads it only where `idea.md` names it or the
author names it in the invocation.

An idea's directory is removed by one step only: the finish of the mission the idea was handed
over as removes it whole, in that mission's finish commit, where the mission's goal names the
idea. Until then the directory stands, and no other skill removes an idea.

## What holds as it stands

`idea.md` always reads as the idea is now. An input the author gives is written where it
bears, in every section it bears on, so the document stays one statement. It holds no record
of how it came to read as it does: no answers as they were typed, no dates, no list of what
a run changed. An open question answered or removed simply leaves its section. What a run
changed is said to the author in the conversation, and what the document said before is read
from git.

## The title

`idea.md` opens with one `# ` heading holding the idea's title, above every `## ` section. No
skill removes it.

## The three fixed parts

Exactly three parts of `idea.md` stand under fixed headings, each written exactly as shown:

- `## Goal` holds the idea's goal.
- `## Open questions` holds the open questions still standing.
- `## Decisions to be made during delivery` holds the idea's line on what the idea holds and
  what is its mission's, and the list of decisions to be made during delivery.

Each fixed heading appears at most once, so a part the idea does not hold yet has no heading.
The three sections stand in any position in the document: no order among them, or between
them and the rest, is stated, kept, or checked. A section runs from its `##` heading to the
next `##` heading or the end of the file.

Every other section is free prose under a heading the skills or the author choose, any
heading but the three above.

### The goal

The section holds the goal alone, as prose with no heading inside it: it is taken whole and
verbatim as the goal of the idea's mission, so nothing about the section itself stands in it.
It reads as the goal at every point, so a change to what the goal rests on brings it in line
in the same edit.

### The open questions

What an idea still lacks is called an open question, and the idea's are told from a mission's
by saying whose: an idea's open question, a mission's open question. An idea's open question
asks for an input only, something the author gives that nobody else holds, and never for a
decision. Only what stands open is in the section.

**The form is closed.** The section holds only the handover mark stated below, where one
stands, and the questions, with blank lines between them as wanted. Each question is, in this
order:

1. **Its title**: a `### ` heading line holding its Short Title alone.
2. **Its text**: the question itself, everything up to the `Samples:` line or, where there is
   none, to the question's end. A question always has one.
3. **Its samples**, where any were found when it was raised: one line holding `Samples:` alone,
   then one `- ` bullet per sample to the question's end, at least one. The samples are part of
   the question and leave the section with it.

```markdown
### Who the guide is for

Who should be able to follow the guide from start to end? How much it explains rests on this. One sentence naming the reader answers it.

Samples:

- Someone who has never run a command-line tool
- The reader the release page already names:

  ## Who this is for
  Anyone moving over from the 1.x series.
```

Two kinds of line are reserved where they open at the first column, inside a code fence as
anywhere else: one opening with `## ` or `### ` is always a heading, and one opening with
`Samples:` is always the label. So a question's text holds neither, and a sample of several
lines, or one holding such a line, is written indented under its bullet, every line after the
bullet's own set in by two spaces.

Title, text, and each sample are thereby separate parts that a reader may count on. Whatever
falls outside this form (a line above the first question that is not the mark, a question with
no text, a line at the first column beneath `Samples:` that opens no bullet) is an error in
the form, and no reader guesses what it was meant to be.

**The Short Title** is a phrase of a few words that identifies the question. It is unique
among the questions standing in `idea.md`, and a question is named by it case-insensitively,
a run of whitespace read as one space, so two titles differing only in case are one title. No
number is given, and a title is free again once its question leaves the section. It keeps to
the character rules the open-question tool applies to a mission's new Short Titles: it is not
empty, and it holds no `/`, `"`, `$`, backtick, `\`, or control character and no `.` followed
by whitespace, and neither opens with a `-` nor ends in a `.`. These are the characters a
command line or an invocation naming the question would read as something other than text.

### The decisions to be made during delivery

The section holds two things. The line, which opens it, is a few brief, general sentences on
what kind of thing the idea holds and what kind is its mission's. The list of decisions to be
made during delivery stands beneath the line. It is never complete, and an entry is not an
open question: it holds back nothing.

Each entry is one `- ` bullet that opens with its identifier in bold type and then names the
kind of decision in general words, in exactly this form:

```markdown
- **Git integration** How a run commits, and under what subject
```

No entry stands under a heading of its own.

**The identifier** is a phrase of a few words that identifies the entry. It is unique among
the entries standing in the list, and an entry is named by it case-insensitively, a run of
whitespace read as one space. It keeps to the character rules stated above for an open
question's Short Title, and no number is given. An entry is given its identifier once, when
it is made, and keeps it for as long as it stands, however its text is reworded or widened.
Where two entries are merged, the one that stands keeps its identifier and the other's goes
with it. An identifier is free again once its entry leaves the list.

## The handover mark

An idea handed over as a mission carries the handover mark, written by the promotion, the
skill that creates the idea's mission, and by nothing else. It is one line at the head of the
open questions section, the first line under the `## Open questions` heading and above every
question, in exactly this form, `<MISSION_DIR>` being the mission's path as it was printed
when the mission was created, trailing slash included:

```markdown
Handed over as `<MISSION_DIR>`. Every open question under this line stood open then and is left unanswered; an answer may since stand in `<MISSION_DIR>requirements.md`, and none is promised.
```

Where `idea.md` holds no open questions section, the mark is written with the heading above
it, as a new section at the end of the document. The mark answers and changes no question under
it.

An idea was handed over exactly when the first non-blank line under its `## Open questions`
heading opens with `Handed over as`. A document with no such section, or with anything else
at its head, was not.

## Rereading the form before the commit

Every skill that edits `idea.md` takes this step each time it is about to commit the document,
after its last edit and before the commit. No tool checks the form: the check is your own
reading.

Read the two parts a reader takes apart, the `## Open questions` section and the
`## Decisions to be made during delivery` section, again from the file as it now stands, not
from memory of the edit. Hold each against this list:

- **The sections.** Each of the two headings stands at most once, written exactly as shown
  above.
- **The open questions section** holds the handover mark, where one stands, as its first line,
  then questions, and nothing else.
- **Each question** has a `### ` heading holding its Short Title alone, then a text, then,
  where it has samples, one line holding `Samples:` alone with at least one `- ` bullet beneath
  it and nothing but bullets to the question's end.
- **The reserved lines.** No line of a text or a sample opens at the first column with `## `,
  `### `, or `Samples:`, and every further line of a sample is indented by two spaces.
- **The decisions section** holds its line, then the list, with no heading inside it.
- **Each entry** is one `- ` bullet opening with its identifier in bold type, then naming the
  kind of decision.
- **The names.** Every Short Title is unique among the questions and every identifier among the
  entries, case ignored, and each keeps to the character rules.

Put right whatever departs, in the same file and before the commit, whoever wrote it: what an
author's hand edit left out of form is put right as this run's own writing is, also where the
skill otherwise leaves that part as it stands. A part the document does not hold is no
departure and is not added.

**Only the form changes.** Keep the words, and lose nothing the document says:

- A text or a line standing out of place moves to where the form has a place for it. A line of a
  sample goes under its bullet, a line of a question's text above `Samples:`, and a statement
  that is part of no question or entry into the free prose.
- A question or an entry written in another shape is given its own shape. One without a name is
  given one drawn from its own words, and a question with no text is given one sentence asking
  for what its title names. This adds no open question: it was standing already.
- A name that breaks the character rules is changed as little as they need. Where two share a
  name, the one standing first keeps it and the other is given one that tells it apart. Every
  other name stays as it is.

Nothing is answered, decided, merged, or removed here, and the handover mark is neither written
nor reworded. What was put right goes into the run's own commit, and neither the document nor the
report says anything of it.
