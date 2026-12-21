---
name: train-principle-store
description: Train the project-wide principle store from the recorded answers of every mission finished since its last training.
---

# train-principle-store

This is the training of the answer-principle-learning loop. Over a mission, every recorded
answer is one commit under one of three subjects — `Manual-answer:`, `Alternative-answer:`, or
`Recommendation-answer: <Short Title>` — whose body carries the recorded answer and whose diff
preserves the analysis the author saw when recording it. A training takes **every mission
finished since the store was last trained** into account at once and recomposes the principle
store `answer_decision_principles.md` from the mindset their answers show: the recommendations
the author accepted, the ones they overrode, and the answers they gave on their own.

It reads no answer itself. Each mission's answers are condensed first by a subagent dispatched
for that mission alone, which returns one digest. The training reads only the digests and the
current store, merges them as **one body of principles** in which any entry may change,
consults the author once for each direction on which the answers split and on nothing else,
and writes the changed store. It is the **sole writer** of `answer_decision_principles.md`, a
single project-wide file at the workspace root, **above** any one mission, which every
recommendation weighs as advice.

## Usage

```
/train-principle-store
```

It takes **no argument**. The missions a training reads are never named by its caller: they
are exactly the missions the plugin's missions tool prints as new since the last training
(step 1). A finished mission is new when its `Mission-finish: <path>` commit comes after the
latest `Principle-training: answer_decision_principles.md` commit, and every finished mission
is new while no such commit exists, so a first training takes the whole record. A live mission
is never read, whatever answers it already holds: its finish brings its whole answer set into
the next training, so every mission is read once, with a closed answer set.

> This skill writes **only** the principle store at the fixed path
> `answer_decision_principles.md`. It touches no mission's files and runs no git command of
> its own: the missions tool is its one reader of the log and the commit tool its one writer.
> It writes the changed store in place and — once the author has reviewed the working-tree
> change and accepted it — **commits** that one file itself (step 8); a training that changes
> nothing, or whose rewrite the author rejects, leaves the store as it stood and commits
> nothing. It imposes no clean-store precondition: a store carrying uncommitted edits is read
> as it stands, the edits built on and never discarded.

## Workflow

### 1. Read the missions new since the last training

If any text follows the invocation, **stop without changing anything** and print the one
fixed line `Training stopped — the training takes no argument.` A training has no one-mission
form, so a mission path handed to it is never read as the mission to train from.

Run, from the workspace root, the plugin's missions tool:

```
python3 ${PLUGIN_ROOT}/tools/missions.py untrained
```

It prints one line per finished mission new since the last training, newest first, four
tab-separated fields each, the mission's path with its trailing slash the third, and nothing
when no finished mission is new.

- If the call fails, print the fixed line `Training stopped — the new-missions read failed.`
  first, then its one `Error: <reason>` line from stderr verbatim below it, and stop.
- If it prints nothing, there is nothing to train from: print the one fixed no-op line
  `Nothing trained or committed — no finished mission is new to train from.` and stop.

Otherwise hold the mission paths it printed, each exactly as printed: they are the missions
this training reads, each the `Mission path:` its dispatch prompt carries, and the set step 8's
check is read against.

### 2. Dispatch one digest agent per mission

Every training takes this one path, whatever its size: one mission or fifty, each mission's
answers are condensed by an agent of its own and reach you only as its digest. Never read a
mission's answers yourself — not for a single mission, and not as a fallback when an agent
fails.

**a. Create the run's scratch directory.** Before the first dispatch, run

```
mktemp -d
```

once and hold the path it prints as `<scratch dir>`: a fresh, uniquely named directory under
the system temp location, outside the repository, that belongs to this run alone. Every agent
writes its files into it, and every later command names it by that path, written out in full,
never held in a shell variable. You delete nothing in it at any point in the run; the system's
own temp handling reclaims it.

**b. Dispatch one agent per mission step 1 printed.**

Dispatch one subagent per mission, in **rounds of at most the session's configured subagent
thread cap**: the value of the `agents.max_threads` setting in the session's configuration (also
read under its newer name, `agents.max_concurrent_threads_per_session`), or 6, its default, when
the setting is unset; a spawn beyond the cap is refused. Dispatch a round of up to that many
pending missions at once, each under its own task name, then wait with the `wait_agent` tool
until every agent in the round has delivered its final message. One `wait_agent` call names no
agent: it returns at the first update from any of them, or at its timeout, and each agent's
final message reaches you on its own, so call it again, with a long `timeout_ms`, until the
round's last final message has arrived. A finished agent holds no slot and needs no closing, so
dispatch the next round at the full cap, and repeat until every mission has been dispatched and
its round's last final message has arrived. No order precedes the dispatches: each agent
condenses its own mission alone, so no dispatch reads what another wrote. However many run at
once, the run lands the same digests; the cap changes only wall-clock time.

Use the `spawn_agent` tool to spawn one default (generic) subagent per mission, with no custom
agent type, and have it act as the plugin's `digest-mission-answers` agent by reading and
following that agent's file, `${PLUGIN_ROOT}/agents/digest-mission-answers.md`. Pass it that
file's path, the mission's path, exactly as the missions tool printed it, and the
`<scratch dir>` created in sub-step **a**, and nothing else — the path, which the subagent has no
other way to learn, and the two values you already hold:

```
Read and follow the agent instructions in ${PLUGIN_ROOT}/agents/digest-mission-answers.md.

Condense the recorded answers of this finished mission.

Mission path: <mission path>

Scratch directory: <scratch dir>
```

The prompt carries the mission's path exactly as step 1's call printed it and the one
`<scratch dir>` of this run, the same directory on every dispatch, and nothing else: no answer
and no store text. The agent fetches its mission's answers through the missions tool and reads
the store itself, read-only toward the project. Its return is one file,
`<scratch dir>/<mission path>digest.md`, written under a temporary name and renamed into place,
and its final message is then the bare token `DONE`, or `FAILED: <reason>` when it could not
land that file.

**c. Wait until every agent has ended, then check what landed.** A wait that returns with
dispatched agents still running skips nothing: wait again, with no limit on how many times,
until every dispatched agent has ended. As each agent ends, read the **last non-whitespace
line** of its final message: a line beginning with `FAILED:` is that mission's failure, its
reason the text after `FAILED:`. Then run once

```
find "<scratch dir>" -type f -name digest.md
```

It prints the path of every digest that landed. A mission's digest landed when
`<scratch dir>/<mission path>digest.md` is among the printed paths and its agent did not end on
`FAILED:`.

**d. Dispatch once more for a mission whose digest did not land.** A mission whose agent ended
on `FAILED:`, or whose digest path the check did not print whatever its agent's final message
said, gets **one** fresh agent with the same prompt, dispatched and waited on as sub-steps
**b** and **c** state, and the check is run again. A mission still without a digest after its
second agent **stops the training**: print the fixed line
`Training stopped — a mission's digest could not be produced.` first, then below it each such
mission's path with its reason, the `FAILED:` text or `no digest landed`, one per line. Never
skip a mission and never train from the others alone: the training's commit marks every
mission finished before it as read, so a mission left out here would never be read at all.
Nothing has been written to the project at this point, so the stop leaves it as it was.

### 3. Read the digests and the store

**a. Keep the store as this run found it.** Run this one fixed shell call from the workspace
root, written out in full exactly as shown, with only `<scratch dir>` replaced:

```
if [ -e answer_decision_principles.md ]; then
  cp answer_decision_principles.md "<scratch dir>/store-as-found.md"
fi
```

It prints nothing. The copy is this run's **snapshot**: the store as it stands in the working
tree — not `HEAD` — with any uncommitted edit it carries, the baseline the changed store is
composed over and the one restore point of the run (step 7). When no store stands, no copy is
made and the snapshot is recorded as *absent*: the baseline holds no entry, and the write in
step 6 creates the file.

**b. Read every digest whole,** with the file-reading tool, each at
`<scratch dir>/<mission path>digest.md`. A digest opens with the line
`# Answer digest: <mission path>` and holds five sections in this order, a section with nothing
to report holding the one line `- none`:

- `## Answers` — how many answers the mission recorded, how many places its early share
  holds, and the count of each class.
- `## Candidate principles` — each a `### <handle>` with a keep/eliminate directive, its
  `source` class, one `evidence` line per answer it is drawn from, and a `store` line saying
  whether an entry already holds it.
- `## Store entries` — per store entry the mission's answers bear on, its `support` and
  `contradiction` lines, each naming the answer's class.
- `## Overrides` — every override, the recommended option against the recorded one, its
  reason as recorded or `none recorded`, and the entries the rejected recommendation cited.
- `## Directions` — each a leaning between two general kinds of option, with the count of
  answers toward either leaning by class.

**c. Read the store whole,** `answer_decision_principles.md` as it stands in the working tree:
each `### <Short Title>` section is one entry. Read nothing else for the training: no answer
commit, no file the agents kept beside their digests, and no log.

### 4. Merge the digests and the store into one body of principles

This step is internal: it writes nothing and asks nothing. It treats the store and the digests
as **one body of principles**, recomposed from the mindset the answers show. Every entry is in
play, one that no answer of these missions touched included.

**What each class of answer weighs.** The digests class every answer; the weight of a class is
fixed here and never re-judged per answer:

| Class in the digests | As the source of a new principle | As evidence for or against an existing entry |
|---|---|---|
| override with a reason, own answer with reasoning, accepted with own reasoning | on its own, through the reasoning the author stated | on its own |
| early acceptance | only together with others: the same reusable reasoning, or the same choice among the kinds of alternative offered, recurs across several early acceptances, typically in more than one mission, and no entry already holds it | on its own, as strong evidence |
| override without a reason, own answer without reasoning | never by itself; several recurring in one direction across missions can surface one | only where several recur in one direction |
| later acceptance | never, and it supports no new principle either | only where several line up the same way, never on its own, and at less weight than any class above |

An early acceptance is a recommendation accepted within the first quarter of its mission's
answers, where the author is taken to have accepted it consciously; a later one is evidence
only. An override without a reason counts through what its block holds — the recorded option
against the rejected recommendation, and any entry that recommendation cited — and **no reason
is ever asked for or invented**: the reason an answer carries is the one its digest records.

**a. Gather the candidates across the digests.** Put candidates of different missions that
state the same underlying rule under one candidate, whatever their handles, carrying the
strongest phrasing and all their evidence. Keep a candidate only where the table lets its
evidence source a principle: one with the author's own stated reasoning behind it stands on
that reasoning; one drawn from early acceptances alone stands only where the reasoning recurs
across several of them; a single early acceptance whose reasoning does not recur yields no
principle and counts only as strong evidence for or against the entries it bears on. A
candidate must be a **reusable directive, not a restatement of one past decision** — a rule
that could judge the options of a different future question — so drop one that is one-off or
bound to its situation, and one an existing entry already holds becomes that entry's support.

**b. Tally every store entry.** For each entry, gather its `support` and `contradiction` lines
from every digest and weigh each side by the table: the answers that count on their own, the
reasonless overrides and own answers only where several recur the same way, the later
acceptances only where several line up. A side holding nothing that counts is no side.

**c. Merge the directions.** The same leaning named in different digests is one direction:
match directions by the matter they turn on, not by their wording, and add up each leaning's
answers by class. A direction a store entry decides joins that entry's tally. A direction
whose answers all lean one way surfaces a principle exactly where the table lets its evidence
source one.

**d. Find the splits.** A **split** is a direction — one the digests name, or the one a store
entry decides — on which the answers these missions recorded pull apart: each of its two
leanings holds evidence that counts by the table, and nothing in the digests' lines tells the
two apart. Where a condition does tell them apart — one leaning taken in one kind of situation,
the other in another — there is no split: one directive scoped by that condition holds both.
The size of the minority never settles a split: one answer that counts on its own makes a
side, and no majority, however large, decides the direction without the author. Each split is
one question for the author (step 5), and the splits are the only thing they are asked.

### 5. Consult the author on each split

If step 4 found no split, ask nothing and go to step 6.

Otherwise ask **one question per split**, one at a time, each in a turn of its own, waiting
for its answer before the next. Each question shows:

- the matter the direction turns on, in general terms;
- the **two leanings**, each with the count of answers toward it by class and a few of those
  answers named by Short Title and mission;
- the store entry that decides the direction, when one does, and which leaning it holds today.

Then ask which of the two leanings the store should hold. Ask for **no reason**, offer no
guess at one, and propose no answer of your own. The author's choice settles the direction:
the store holds the chosen leaning, as a new principle, a kept entry, or a revised one. A reply
that takes neither leaning but states what the store should hold instead — a condition under
which each applies, or neither — is taken as given, in their words. A reply that does neither
is a question or a remark: answer it and ask the same question again.

Nothing else in a training asks the author anything before the store is written: no reason
behind an override, no approval of a single principle, no confirmation to start. New
principles, revisions, narrowings, replacements, deletions, and form-only changes are composed
from the answers and the author's split choices, and reach the author only in the diff of the
changed store they review before any commit (step 7).

### 6. Compose the changed store and write it in place

Compose **one** store from the baseline, the merged findings of step 4, and the author's
choices of step 5, as one composition and never as a sequence of writes:

- **Place each kept candidate.** Find the baseline entries whose *statements*, not just their
  headings, bear on it. Where an entry overlaps, the candidate becomes a revision of that entry,
  its directive restated so it carries both; where none does, it becomes a new
  `### <Short Title>` entry. Two candidates that would add the same rule become one entry.
- **Hold each split as the author chose.** The chosen leaning becomes or stays a directive; an
  entry holding the other leaning is revised to the chosen one or deleted, and a reply given in
  the author's own words is composed as stated.
- **Revise each entry its tally stands against.** For an entry whose contradiction counts and
  that is no split, take the first of these forms that fits, a form fitting when the resulting
  entry still predicts both the answers that supported it and the ones that went against it:
  narrow its scope clause until the contradicting answers fall outside it; generalize it to
  the altitude where both are instances of one rule; replace it with the different rule the
  answers jointly support; delete it only when nothing survives. An entry whose support
  counts and that nothing counts against keeps what it decides.
- **Recompose the body.** A training is not bound to keep an entry verbatim because no answer
  touched it: any entry may be narrowed, generalized, replaced, merged into a broader
  principle, or deleted wherever that fits the recomposed store better — where a new or revised
  principle now covers it, overlaps it, or states its rule at a better altitude. An entry the
  recomposed store gives no reason to change stays as it reads.
- **Merge plain duplicates.** Two entries — baseline, new, or one of each — that plainly state
  the same rule become one entry carrying the stronger phrasing under one `### <Short Title>`.
- **Hold every directive to the compactness bar.** A directive should run roughly **40–80
  words**. One past about **100** words is shortened, the deciding standard being the
  qualitative test — **as short as it can be while still reading as an intuitive rule** — so a
  directive keeps a condition or corollary it genuinely needs and sheds everything else. The
  numbers are a soft target under that test, never a hard cap.
- **No ceiling on the entry count.** Pruning by contradiction and merging plain duplicates are
  the only count control: never drop or merge an entry to reach a size.

Every entry follows the schema in step 6a, and the store opens with the header of step 6b,
written verbatim whatever header stood before.

If the composed store is **identical to the baseline**, header included — the header already
canonical, every candidate already held, no entry changed — there is nothing to write: write
nothing and go to step 9 (the store already holds what the new missions teach).

Otherwise **write the composed store in place, once**: replace the full content of
`answer_decision_principles.md` with it in a single write, creating the file when none stood.
Do not stage or commit it, and print no diff and no store content to the conversation: the
working tree is the review surface.

#### 6a. Entry schema

Each entry is one principle per subsection:

```markdown
### <Short Title>

<The principle as a generalizable keep/eliminate directive — a reusable decision
rule that can be applied to the candidate answers of a future question, not a
restatement of one past decision.>

*Origin: <originating question or example>*
```

- **`### <Short Title>` heading — the handle.** A 2–5 word unique name, mirroring the
  open-question Short-Title convention. A recommendation cites an entry by this handle, so a
  kept entry keeps its title unless what it decides changed.
- **Body — the directive in prose.** It opens with an explicit scope clause saying which kind
  of question it judges, then states what to keep and what to eliminate, held to step 6's
  compactness bar.
- **`*Origin:*` line — optional, single-line.** A one-line pointer to an originating question
  or example, to aid a human reader. Omit it when there is nothing useful to record. What is
  applied is the *statement*, not the origin.
- **No status field and no bookkeeping.** Presence in the file means confirmed, and the store
  records nothing about which missions it was trained from: the training's commit is that
  record, by its place in the log.

#### 6b. The store's header

The store opens with exactly these lines, a blank line between them and the first entry:

```markdown
# Answer decision principles

The project's confirmed principles for answering open questions. Each entry is a reusable
keep/eliminate directive, weighed as advice wherever it bears on a question and cited where it
shaped the recommended option, never a filter or a veto. An entry's presence here means it is
confirmed: there is no status field.
```

Every training writes this header verbatim above the entries, replacing whatever header
stands, and a newly created store gets the same text. It says only what the file is and names
no skill, agent, or procedure, so nothing in it goes stale when one is renamed.

### 7. Review and confirm

This step runs only after step 6 wrote the store. **The write was not the confirmation; this
is.** Tell the author, in one line, that the changed store has been written to
`answer_decision_principles.md` and is ready to review with
`git diff -- answer_decision_principles.md` or the editor's own diff, and ask **once** whether
to commit it. Print no diff and no store content yourself. Exactly one confirmation gates the
commit: there is none per entry or per change, and none for the write itself.

**Review rounds.** The author reviews the working-tree change and may ask for changes in
conversation — reword an entry, undo a deletion, keep two merged entries apart, tighten or
loosen a directive, hold a direction the other way. Each round, **edit
`answer_decision_principles.md` in place** to carry the request, still under step 6's schema,
header, and compactness bar, then ask the same confirmation again. Take no new snapshot and
print no diff after a round either. A reply that is neither an explicit acceptance nor an
explicit rejection is a change request or a question: handle it and ask again. There is no
round limit; the rounds end only on one of the two answers below.

**On acceptance,** go to step 8.

**On explicit rejection — restore the snapshot and commit nothing.** Restore the store from
the step-3 snapshot, **not from `HEAD`**:

```
cp "<scratch dir>/store-as-found.md" answer_decision_principles.md
```

When the snapshot was recorded as *absent*, remove the file the write created instead
(`rm answer_decision_principles.md`). Either way the store stands exactly as this run found
it, an uncommitted edit of the author's own surviving intact. Then **exit without invoking the
commit procedure**, not even for its tool's guard, which would read those surviving edits as
this training's change and commit them under its subject. Go to step 9 (declined).

### 8. Check for missions finished meanwhile, then commit

A training takes time, and a mission can finish while it runs. Just before committing, run
step 1's call again:

```
python3 ${PLUGIN_ROOT}/tools/missions.py untrained
```

- **It prints a mission path this run has not digested** — a mission finished since the last
  read. For each such path, dispatch its digest agent into the same `<scratch dir>` and check
  that its digest landed, as step 2 states, read that digest (step 3b), and merge it into the
  store as it now stands in the working tree, by steps 4 and 6: the store the author just
  accepted is what the new digest is merged into, and the step-3 snapshot stays the run's one
  restore point. Consult the author on each split the new digest adds (step 5) — a direction
  they already settled in this run is not asked again — write the store, and ask again whether
  to commit (step 7). On that acceptance, run this check again.
- **It prints only paths this run has digested** — no mission finished meanwhile: commit.
- **It fails** — print the fixed line `Training stopped — the new-missions read failed.` first,
  then its one `Error: <reason>` line below it, and stop.

Repeat until a check finds no new finish, and only then commit, so every mission finished
before the training's commit has been read by it. A stop in this step — a failed read, or a
late mission's digest that could not be produced after its second agent, reported under step
2's fixed line — commits nothing and restores nothing: the store stays in the working tree as
the author accepted it. Only an explicit rejection restores the snapshot.

**Commit.** Read and follow the shared commit procedure at
`${PLUGIN_ROOT}/shared/commit-procedure.md`, running its one commit-tool command yourself as
this step's one git tool call. Supply it these three inputs:

- **PATHS** — this skill's own change set: the one file `answer_decision_principles.md`.
- **SUBJECT** — exactly `Principle-training: answer_decision_principles.md`: the marker
  followed by the store's path, never varied. It carries no mission, count, or date, because
  the missions tool finds the last training by matching this whole subject, and the commit's
  place in the log is the whole record of which missions it read.
- **BODY** — **one short line per store change**, each opening with the **change kind** —
  `add`, `revision`, `generalization`, `merge`, or `prune` — then the entry's Short Title and,
  after a spaced em dash, what drove it in a few words, e.g.
  `generalization: Report only unrecoverable signals — overrides recurring across missions` or
  `prune: Mutate live machinery last — split settled by the author`. A narrowed or replaced
  directive is a `revision`, a deleted entry a `prune`, a form-only shortening a `revision`
  driven by `hygiene`, and a replaced header the one line `revision: header`. **Compose the
  body at commit time, against the final store**: read the store as it stands after the last
  review round against the step-3 snapshot and write one line per change that comparison
  shows, so the body cannot drift from the diff it describes. The body lists no mission the
  training read and no count of them. It is the only surviving record of the why behind a
  change — the console is silent and the store keeps no changelog — so it is never printed to
  the conversation.

The commit is made over the working-tree baseline, so an uncommitted edit the store carried
when the run began rides in it. Read the outcome from what the tool prints:

- **Nothing** — the commit landed: go to step 9 (trained).
- **Its fixed line `Nothing committed — none of the paths changed.`** — the accepted store
  matches the store as last committed, and nothing was committed: go to step 9 (the store
  already holds what the new missions teach).
- **One `Error: <reason>` line** — nothing was committed. Print the fixed line
  `Training not committed — the commit tool failed.` first, then that line verbatim below it,
  and stop, the store left in the working tree as the author accepted it.

### 9. Report

- **If the store was committed** (step 8), print exactly one fixed terse status line and
  nothing else:

  `Principles trained.`

  Carry no entry's `### <Short Title>`, no list of changes (that list is the commit's body),
  no mission read, and no commit subject, and print no next-step pointer. A store that was
  written but not committed never earns this line.
- **If nothing was trained**, report it in a **single line**, distinct from the success line,
  the one fixed line of the case that ended the run:
  - **the store already holds what the new missions teach** — the composed store was identical
    to its baseline, so nothing was written (step 6), or the commit tool found the accepted
    store unchanged (step 8) —
    `Nothing trained or committed — the store already holds what the new missions teach.`
  - **rejection** (step 7), the rewrite was declined and the store restored to the state the
    run found it in —
    `Nothing trained or committed — the rewrite was declined and the store restored.`

  Each is the distinct one-line no-op message for a run that changed none of its own paths —
  git holds no record of a no-op, so the console must carry it. With no training commit made,
  the missions this run read stay new, and the next training reads them again.

A run that step 1's no-op line or any stop line ended has that line, with what stands beneath
it, as its whole output — nothing more is reported here.
