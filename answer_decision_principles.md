# Answer decision principles

The project's confirmed principles for answering open questions. Each entry is a reusable
keep/eliminate directive, weighed as advice wherever it bears on a question and cited where it
shaped the recommended option, never a filter or a veto. An entry's presence here means it is
confirmed: there is no status field.

### Prefer domain-neutral terms

When a question chooses among candidate names or vocabulary, eliminate any candidate that carries a specific domain's connotation (coding, ops, a particular industry) and keep the plain-English option that reads naturally across arbitrary workflows. Gurita is a domain-agnostic workflow tool, so naming that implies one domain is out. Tie-breaker among surviving neutral candidates: prefer the one that doesn't overload a word already reserved for a distinct meaning in the vocabulary, except that a term the author already uses and existing names fix stands over a coined one.

*Origin: Replace-implement-verb — "complete" chosen over the coding-flavored "execute".*

### Drop-vs-replace by ambiguity

When a question chooses how to retire a qualifier word from a name, eliminate the "drop it entirely" candidate **only if** the bare noun left behind stays unambiguous in its structural context; otherwise keep that candidate out and prefer one that keeps or replaces the qualifier. Bare nouns that name a whole, self-evident thing in their location (e.g. a `## Decisions` section inside a known document) survive being dropped; bare nouns that still need a temporal or relational qualifier to be clear (e.g. "state" — state of what, when?) do not.

*Origin: State-heading-rename — "implementation" was replaced with "starting" (`## Relevant starting state`), not dropped as it was for `## Decisions`, because bare "state" stays ambiguous where bare "decisions" did not.*

### Mutate live machinery last

When a question orders a change set that modifies the very tooling executing it, eliminate any ordering that alters an actively-used component before its final use; prefer the ordering that defers each such change to that component's last use and applies it atomically. Machinery read fresh each step breaks the in-flight run the moment it is changed out from under it. Corollary: distribute cross-cutting updates into each unit of work so every committed state stays self-consistent, rather than a trailing pass the now-broken machinery could no longer execute.

*Origin: Order-of-renaming — the execution machinery (implement-backlog-tasks orchestrator + implement-backlog-task skill/agent + shared/implement-procedure.md + dispatch type string) is renamed in a single atomic task that is the last one the orchestrated run dispatches.*

### Name by distinctive function

When a question chooses among candidate names that are all accurate, eliminate any candidate that states only a generic action or an incidental mechanism, and keep the one that names the operation's **distinctive responsibility** — the trait that separates it from its sibling operations and that a reader could not re-derive from the generic verb alone. Tie-breaker among surviving candidates: prefer the one whose object-noun keeps consistency with the established naming family for the same kind of artifact.

*Origin: Populate fan-out grammar — `populate-backlog` renamed to `derive-tasks` ("derive" names the distinctive requirements→tasks derivation with proven coverage) rather than the generic `populate-tasks`; object "tasks" keeps consistency with the `complete-task` / `submit-task` / `discuss-new-task` family.*

### One rule for every member

When a question asks whether some members of a set — callers, items, hosts, windows, triggers — get a rule, shape, or branch of their own, keep the option under which every member follows the one rule: a real difference held in a per-member value, a value callers can resolve passed as a required input. Eliminate the optional input branched on, the run-time capability branch, and the partial rule that is only the smaller build, even where the one rule widens the edit past what the goal named.

*Origin: Milestone resolution per question — `MILESTONE_DIR` became a required input of both answer procedures, resolved once per caller, over an optional pre-resolved input or a per-question re-lookup.*

### Report only unrecoverable signals

When a question asks whether a run should print an advisory about items it skipped or left behind, eliminate the advisory when another mechanism already records or recovers those items by construction, such as the commit diffs of the run or a later pass's own filter; keep an advisory only for a signal git does not hold and no later pass surfaces. Per-item output and state kept across a loop buy nothing when the next pass finds the same items on its own.

*Origin: Skipped-question report source — the sweep enumerates no skipped question, because the commit diffs record stripped blocks and the next recommendation pass finds them through its own filter.*

### Description over retirement note

When a question asks whether a durable instructions file should carry a retirement note or a do-not-restore ban for a design the file no longer describes, eliminate the note when the positive description of the current shape already rules the retired design out; keep an explicit ban only where the current description leaves the retired shape a natural reading. Keep measurement-bound figures out of durable rationale, since they go stale; the history belongs in the changelog and the mission record, but the reasons for a choice still standing stay in the document that outlives their source.

*Origin: Retired-agent rationale home — the mutation-in-agent inversion invariant was deleted with no retirement clause, because the inline sweep description already rules the recording agent out.*

### Strongest setting on the whole-set judgment

When a question allocates model strength, effort, or budget across pipeline stages, eliminate the candidate that mirrors one setting across every stage. Keep the one that puts the strongest setting on the stage making one whole-set judgment per run, and the cheaper setting on the per-item fan-out whose cost scales with item count, provided a per-item miss costs one item's redo rather than a run. That a stage's output is frozen does not earn it the strongest setting; only an unbounded miss cost does.

*Origin: Headless chain alternatives line — the per-question alternatives fan-out runs at the cheaper model and the once-per-run recommendation pass at the stronger one, over the mirror pick that put one strong setting on both lines.*

### Check tier claims against the live environment

When a candidate's ranking, or the question's own premise, rests on a claim nobody has checked — which model is the stronger tier, what a CLI accepts, what the code does, what an agent cannot do — eliminate any pick carrying the claim from memory or assumption. Keep a pick whose claim was checked against the live source or the code before it was weighted, naming what stayed unverified. An unchecked claim is no ground to shrink what is offered where the check can join the work; where it cannot, the deliverable declares and offers only what was observed.

*Origin: Headless chain alternatives line — the embedded analysis treated fable as the mid tier and opus as the strong model; the CLI lists both as family aliases with Fable the more capable, so the mirror pick's strength placement inverted.*

### Goal's wording is the bar

When options differ in how they read the goal or its source draft, keep the one delivering exactly what the wording names. Eliminate options that withhold or stretch something it names outright, a cost another decision already incurs not counting against the full option, and options that leave the scope open or carry the work to further things it does not name: a later addition joins by a goal revision.

*Origin: Further improvements reach — the scope is the set the goal already names, and later work joins by goal revision.*

### Counterpart's form for parallels

When a new path, item, or mechanism parallels one the project already handles, keep the option that takes the existing counterpart's rule, form, and gates, so the same input is treated alike through either. Eliminate a second convention or a more forgiving variant of the newcomer's own. The counterpart yields only where the newcomer differs in the very trait its form was shaped for, or where that form is heavier than what the newcomer binds.

*Origin: Direct update boundary — the idea skill records by the rule its sibling question skill already uses.*

### Standing rule holds whole

When an option would break a rule the repository states or reverse an earlier recorded decision, eliminate it while another option delivers the ask within the rule, and read a new case under the rule whole instead of carving an exception. An earlier decision stands for whatever the goal does not replace; one taken for a design the current work removes does not carry over to its replacement.

*Origin: Window restore after reload — the first version's no-serializer decision was taken for a single pane the mission removed, so it did not bind.*

### Build on what stands

When a new need can be met in more than one way, first eliminate any option failing something the goal asks for outright, then keep the one resting on what already stands: a mechanism in the code extended where it lives, a form the project documents, the host platform's own facility. Eliminate a new tool, asset, setting, or second mechanism built for a rare setup or a small gain in exactness; added handling earns its place only where the plain form would show a false state.

*Origin: Colour drawing form — the platform's own drawing serves every surface, with no image made or kept.*

### Standing surfaces stay unchanged

Among options that close a failure or serve an add-on, keep the one that leaves standing surfaces as they are: fixed calls, tool contracts, shipped lines, the release procedure, the shared layer. A consuming layer or side artefact computes or carries what it needs itself, and stands apart with its own version, documents, and tests. Eliminate revising a recorded contract, widening the main product's scripts for the add-on, or breaking installed copies.

*Origin: Answer text separator — every shipped answer line stays byte-identical, so the installed extension keeps working with no release.*

### Superseded form goes whole

When a new form, name, or mechanism supersedes an old one, keep the option in which it takes the old one's place outright. Eliminate the alias, fallback read, second discovery pattern, migration, or old path kept beside it: records stored under the old form stay as written and unmatched, the loss stated where users read. A capability with no recorded user is given up and can return as work of its own.

*Origin: Stored records under default — earlier renames carried nothing over, and an alias or rewrite would be kept for good.*

### Dated records stand

When a change leaves earlier text untrue, keep published and dated records exactly as written, true of their date, and correct in place only the present-tense claims a later reader would take as live. Eliminate rewriting records to the current form, re-measuring what the next change outdates, and rewriting a document into a second description of the delivered thing.

*Origin: Past CHANGELOG entries — each entry is its release's notes verbatim, so the file stays an exact mirror of the published pages.*

### Hold it by construction

When a question chooses how a property is kept true, keep the option whose structure leaves the failure impossible or whose drift a mechanical check catches: a value refused once where it is created, a copy derived at each build, free text carried in a form that is never syntax, a fixed shape a test verifies. Eliminate the option resting on a guard, a hand-kept copy, a rule every runner must apply, or an instruction someone must obey.

*Origin: Short Title refused characters — one check where a title is created closes every later call, with no escaping rule at each use.*

### Hold whichever way it behaves

When two ways of delivering the same thing differ in whether they turn on behaviour outside the project that nobody has observed — an outside tool, the reader's environment, a person's setup — keep the one that works whichever way it turns out and that the project's own tests verify. Eliminate the one resting on a guess about it, the one waiting on a hand trial, and the richer one that works only where the environment supplies what it needs.

*Origin: Hook events reporting the id — registering on every event needs no hand trial, the id written at whichever event first sees the variable.*

### One home, pointed at

When content bears on several places, keep the option that states it once, whole, in one fixed place every other place points at or is derived from by a committed mechanism. Eliminate second copies, restatements, and hand-kept inventories no check can compare with their source, and layouts that scatter it over several places or over names unknown in advance.

*Origin: Rules spanning folders — one text per rule cannot drift, and other places reach it by a pointer a check resolves.*

### Home beside what it serves

When a question places logic, a record of an observation, or lasting knowledge, keep the home beside what it works on: the component that owns the artifact it writes, holds what it is fed, or is edited when it changes, so they ship, version, and are re-checked together. Eliminate a central place every reader loads, an optional front end, and a separately released layer that knows nothing of the concern.

*Origin: Training instructions home — the store is read by the plugin's own procedures, so its one writer belongs beside them.*

### No record without a reader

When a question asks whether to store, compute, or remember a value, eliminate it where no standing reader needs it or where the fact can be re-read from the source that already holds it. Keep reading the state a step left behind over what the step printed about itself, and add no second record, kept counter, or run memory beside the source.

*Origin: Naming the guideline version — both readers of the version were decided away, so naming none leaves nothing to compute or store.*

### Recurring pass, bounded input

When a question chooses what a recurring pass reads, keep the option under which its input stays bounded: each unit read once and only after it is closed, or one distilled standing text a person corrects before it steers anything. Eliminate re-reading raw history on every run and reading a unit whose content can still grow or be superseded.

*Origin: Training mission range — each finished mission is read once, with a closed answer set.*

### Guard only what breaks

When a question adds a refusal, guard, gate, limit, or standing check, keep only what stops a form shown to break something, drawn so the inputs on record almost never meet it. Eliminate a guard against a slip that already ends harmlessly, a gate on an action whose needless run costs nothing, a permanent check for a regression with little way to occur, and a refusal mirrored from a sibling for a reason that does not apply.

*Origin: Task title characters — only two of 752 recorded headings would have been refused.*

### Guard weight follows what binds

When a question sets how strongly a write is guarded, match the guard to what the write binds. A rewrite of a file every later pass reads, wording published for good, or a choice writing to shared state is shown to the author before it lands, each option's effect named. A write that binds no downstream work, and that a later run can right, goes through at once with no approval, tool, or blocking check.

*Origin: Direct update boundary — an idea binds no work, and a recording that reads wrong is righted by a later run.*

### Settle judgment before the run

When a question chooses when a real judgment, a shared name, or permanent wording is fixed, keep recording it as a reviewed decision before execution. Eliminate leaving it to an isolated or unattended executor, to a placement judged while little is known, or to the last pause before publishing; and eliminate raising as questions the items the recorded rules already decide.

*Origin: Placement decision timing — a real judgment is settled before any text moves, and rule-decided cases cost no question.*

### Build while surfaces are open

When a question asks whether to build a part now or leave it for later, keep building it now where the current work already rewrites the surfaces it touches, since deferral saves nothing that later work would not reopen. Defer only what no shipped behaviour depends on, recorded as unchecked follow-up.

*Origin: Window restore after reload — the mission already rewrote the open path, saved state, and test stub a serializer touches.*

### Script the hand step

When a step is assumed to need a person, check that premise first, then keep the option that turns the step into something an agent runs and re-runs, even at some cost in fidelity. Eliminate leaving it a hand step a script can do. Keep the manual step only where the person reviews and ends by judgment, which automation would run unscreened.

*Origin: Demo recording step — a live probe showed an agent can capture the recording, so it became an ordinary scripted task.*

### A person's own work survives

When a routine event — a reload, a branch switch, an edit beneath it — puts in doubt something a person made, such as a layout, a pick, or what they wrote, keep it in force and mark its condition with a value of its own, as the host's equivalent surfaces do. Eliminate removing it or leaving the person to rebuild it; drop only a machine-made result that one action makes again.

*Origin: Window restore after reload — several open windows are the person's working state, and every other editor tab returns after a reload.*

### Fall back, never block

When a run meets a value not yet set, a faulty item in a batch, or stored state the person's own change left unusable, keep the option that carries on — a shipped fallback, every sound item taken, the next source used — and shows what applied. Eliminate blocking until setup, refusing the whole batch, and deleting the state.

*Origin: Invalid auto-assign output — one bad entry costs one task and not a whole run's tokens.*

### State at its owner's scope

When placing state the tool keeps, give it its owner's scope: what one person's clicks or own setup produce stays in the per-person store the platform already provides, scoped to the surface its control stands on. Eliminate writing it into a tracked project file or a wider scope, where it reaches a collaborator lacking those values; only what a person edits on purpose gets a file.

*Origin: Where picks are saved — a pick names values from one person's own setup, so nothing is written into the tree.*

### Unused feature changes nothing

When an optional capability is added, keep the mechanism under which those not using it cannot differ from before: the input that adds it is never passed, shipped defaults and lists stay unchanged, and the capability is reached through the person's own configuration. Eliminate storing its words for everyone and removing them where it is off.

*Origin: Remote Control flag origin — an unconnected project's lines cannot differ by a word because the input adding the flag is never passed.*

### Limit sized by recorded cases

When a question sets a cap or limit under a binding constraint, keep the largest value that still meets the constraint, checked against the cases on record so the ordinary case passes whole and the limit bites only on the outlier. Eliminate a component, a read, or held state added to carry the rare case past it: that case is left to the path that already takes it.

*Origin: Goal cap length — 16 of the 18 goals on record stand whole at the cap.*

### One name, one meaning

When one thing is named or marked in several places — a control's label, instruction text, user pages, several surfaces — keep the option that carries the one word and the one mark to every place, and lets each cue or signal mean one thing throughout. Eliminate a second word, a display label, or a per-layer vocabulary joined by a linking sentence, and a signal given a second meaning, even where they are the smaller change.

*Origin: Decision list wording — one list takes one name in the document, reports, user pages, and instructions.*

### Names hold through edits

When a question chooses a name or identifier for something whose content will be edited, keep the one that says what it names on its own and stays true whatever routine edits change beneath it, so nothing keyed on it moves. Eliminate a name stating a changeable trait, even one telling siblings apart, and one needing a counter or history; where a written name must describe its content, a test pins it.

*Origin: Chain variant name form — the title stays true when a line's model or effort changes, so no record keyed on it is dropped.*

### In sight, detail beside

When a question sizes a display, keep in sight, in words read in place, every fact the goal names or the person acts on, each item in one short fixed shape, with fuller detail one step away. Eliminate moving a named fact behind a hover or a fold, carrying a distinction by colour alone, and the full listing that crowds the unit.

*Origin: Mission row layout — all five goal-named facts stay on one row, the tooltip giving in full whatever is cut.*

### Write for the intended reader

When a question shapes text a stranger will read — a listing, an announcement, a version label — keep the option giving that reader what they lack, in the place they look: what the product is and needs, and the one mistake they cannot undo, stated there and not behind a link. Eliminate material meant for another audience and an element that does nothing for them.

*Origin: Listing README file — the listing shows only what a person installing needs, and the build steps get a file a contributor finds.*
