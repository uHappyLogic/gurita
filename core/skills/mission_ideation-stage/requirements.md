# Ideation stage

## Goal

Add the ideation stage drafted in `ideas/ideation/idea.md` to the Gurita plugin: skills, beside the mission skills, that shape an idea kept in a directory holding `idea.md` by asking its author for inputs only and never for a decision, that write what they classify as a decision into the idea's list of what is left to delivery, merged and generalized, a list no skill sets out to make and nothing takes as complete, that briefly challenge a decision the author brings and keep it where the author doubles down, and that hand it over one way as a mission's goal. The mission adds the four idea skills, `/discuss-new-mission-idea`, `/review-mission-idea`, `/discuss-in-mission-idea-context`, and `/discuss-mission-idea-open-question`, under names that may still change, dissolves `/discuss-mission-goal` into them, the opening skill taking its conversation as its base, and refactors `/define-mission-goal` into `/promote-mission-idea-to-delivery`, which is given an idea's path, uses its goal section directly, and marks each open question still standing there as left unanswered. It renames `/ask-in-mission-context` to `/discuss-in-mission-context`, relaxing it, and makes it and `/discuss-in-mission-idea-context` the catch-alls of their two sides: where the user's intent matches a Gurita skill the catch-all hands over to that skill, and otherwise, where the user wants something modified, it says in a plan how the query will be handled, asks whether that is fine, and carries it out on confirmation. The first release takes the simplest form, even against the owner's practice by hand: typed text only, an open input shaped for an answer of one sentence, one idea to one mission, and the owner alone as author. What the draft draws and lists as the mission's, under Where the idea ends, is raised as the mission's open questions, a general entry as the questions it gathers, beside whatever the mission's own review finds, and judged by that priority, and the carried-out draft leaves `ideas/`.

## Relevant starting state

### The ideation draft

`ideas/ideation/idea.md` (71 KB) is the draft the goal names, kept in the form it proposes: a directory holding one plain-Markdown `idea.md`. It holds a `## Goal` section whose one paragraph is this mission's goal as it went over, eight numbered statements a design is checked against, the two flows with a table of the five skills and each one's mission counterpart, and per-skill proposals under Finding the open inputs, Giving an input, What an idea is kept in, The handover, and The first release, each section saying in its first line which parts are the owner's answers and which the draft's proposal. Under Where the idea ends it draws the line to the mission in one paragraph and lists eleven general entries of decisions left to delivery, closed by the one priority they are judged by. Its `## Open questions` section opens on the line marking the handover to `core/skills/mission_ideation-stage/` and holds two inputs left unanswered: I11, what a catch-all may change, and I12, whether a review pass's questions are answered where it raised them. `ideas/README.md` names the draft in its Purpose and in a pointer line that `tests/test_knowledge_tree.py` resolves, and states the rule that a carried-out draft leaves `ideas/`, its text standing in git history.

### `/discuss-mission-goal`

`core/skills/discuss-mission-goal/SKILL.md` takes a free-form goal as its whole invocation text, writes no file, and has no fixed console line. Before the conversation it reads the context file, follows the directed-read procedure, and runs `missions.py missions .`, with `summary` and `record` reads at its discretion; it then analyses the goal for scope ambiguity, dependency gaps, success criteria, and conflicts, and opens with a one-sentence restatement and the two or three questions whose answers would most change the scope. It closes by proposing a goal of one to three sentences and one placement, the existing directory holding the core of the work, asks one approval of the pair through the `WRAP_UP_QUESTION` slot, and on approval invokes `/define-mission-goal --at <scope> <refined goal>` in the same session through `WRAP_UP_INVOCATION`. A headless run ends once the two proposals are printed, nothing invoked.

### `/define-mission-goal` and the definition tool

`core/skills/define-mission-goal/SKILL.md` is invoked as `--at <scope> <overall_goal_description>`: it checks for a git work tree and a `python3` of 3.9 or later, reads the scope, chooses a short title from the goal text, and runs `core/tools/define_mission.py --at "<scope>" --title "<title>"` with the goal on standard input. The tool creates only `<scope>/mission_<slug>/`, holding `requirements.md` headed by the title with its Goal filled in, an empty `open_questions.xml`, and an empty `TASKS_TODO.md`, and prints the subject `Mission-definition: <path>` and the path, which the skill commits through the commit procedure. The skill owns six rows of `tests/fixed_console_lines.tsv` (`Mission defined.`, one no-op, four stops), and `tests/test_define_output.py`, `tests/test_define_scope.py`, and `tests/test_define_slug.py` pin the tool. Both take a goal's text only: neither reads a path to a document, and neither writes anything outside the new mission directory.

### `/ask-in-mission-context`

`core/skills/ask-in-mission-context/SKILL.md` is invoked as `--mission <path> <question>` and answers from the mission's three files, `missions.py tasks <MISSION_DIR> --with-body --bodies 10`, the context file with its directed read, a discretionary `missions.py record <PATH>`, and the live deliverables, creating and editing no file. Where an answer surfaces a next step, its step 4 shows one proposal from four routes (`/discuss-open-question`, `/submit-task` or `/discuss-new-task`, `/discuss-mission-goal`, `/complete-task`), asks one approval, and on approval invokes that skill in the same session; with no clear next step it proposes nothing, and a headless run ends once the proposal is printed. It has no fixed console line of its own, and `core/shared/README.md` records it as tree-only, a finished mission resolving under no `--mission`. Claim 19 of `docs/design-claims.md` states that each skill has one function, its metric the count of file changes outside a skill's declared paths.

### The mission-side counterparts

The skills the draft names as counterparts stand in `core/skills/`. `/review-mission-requirements` is the only author of open-question blocks, commits under `Requirements-review:`, and reports its still-open list with no convergence line, the empty list being the signal. `/discuss-open-question` and `/discuss-new-task` are conversations that write nothing themselves and on approval invoke the recording skill, `/answer-open-question` or `/modify-mission-goal` for the first and `/submit-task` for the second. `/modify-mission-goal` edits only `## Goal`, clears the picks the change undermines, and commits both files under `Goal-revision:`.

### Rules a skill edit keeps

`core/skills/README.md` holds them: frontmatter of `name` and a one-clause `description` of at most 25 words; every file-changing skill committing exactly its own paths under a `<Marker>: <descriptor>` subject through `core/shared/commit-procedure.md`; shell commands written literally; every report, no-op, and stop opening on one fixed line listed in `tests/fixed_console_lines.tsv`, which `tests/test_fixed_console_lines.py` checks against the rendered file of each row's source in every host tree; no report naming a follow-up step outside the four wrap-up skills and `capture-mission-principle-updates`; and every context-file reader following `core/shared/directed-read-procedure.md`. That node's own rules name `discuss-mission-goal`, `define-mission-goal`, and `ask-in-mission-context` (placement, the wrap-up, environment context), as `core/shared/README.md` does under mission resolution. The root rule in `CLAUDE.md` that the plugin answers to its current names only allows no alias for a renamed skill and ships no migration.

### What a mission holds, and what nothing holds yet

By the root rule in `CLAUDE.md` a mission directory holds exactly three files, `requirements.md` prose only, each written after its creation by one of the six tools under `core/tools/`; a mission is found by the one pattern `**/mission_*/requirements.md` and named by `--mission <path>` through `core/shared/resolve-mission.md`. No skill, shared procedure, or tool reads, writes, addresses, or discovers an idea directory, an `idea.md`, or a section of one, and outside `ideas/` and this mission's directory no tracked file names an idea skill.

### Where the three names are written

Outside `core/skills/`, `discuss-mission-goal`, `define-mission-goal`, and `ask-in-mission-context` are named in the user pages (`docs/workflow.md` in its Initializing a mission and Semi-manual follow-up sections, their two diagrams, and its commit-subject table; three entry headings of `docs/skill-reference.md`; the notation and two definition lines of `docs/ways-of-using.md`), in the root `README.md`, `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/proposal.yml`, and the three host README templates under `scripts/hosts/`, in `snippets/GURITA_USAGE.md`, in the nodes `core/skills/README.md`, `core/shared/README.md`, `snippets/README.md`, `tests/README.md`, and `ideas/README.md`, in the dated hands-on block of each host's `settings.toml`, in published `CHANGELOG.md` entries, and in the drafts `ideas/benchmark.md` and `ideas/kepala.md`. `core/shared/workflow-guidance.md` names `/define-mission-goal` inside the `## Mission Workflow` section the bootstrap writes into a project's context file, this repository's `CLAUDE.md` included, and the bootstrap leaves a file already holding that section exactly as it is. `core/skills/init-mission-base-workflow/SKILL.md` and `core/skills/capture-mission-principle-updates/SKILL.md` each name `/define-mission-goal` once in prose.

### The VS Code extension

`gurita-vscode/` keys its buttons to recipes by bare skill name in `BUTTON_RECIPES` (`src/recipes.ts`): `discuss-mission-goal` and `define-mission-goal` behind the side bar's **New mission** and **Define mission** rows (`src/startingRows.ts`), and `ask-in-mission-context` behind a mission page's **Ask in mission context** button. `gurita-vscode/shipped_recipes.md` ships one `###` recipe block named for each of the three, `gurita-vscode/USAGE.md` describes the rows and the button, and fourteen test files under `src/test/` and two under `runner_tests/` carry the names in their fixtures. Nothing in the extension reads or shows an idea. It has its own version (0.5.1 in `package.json`) and its own release, apart from the plugin's `VERSION` (2.2.0).

### The host build and the host suite

The build renders the 21 skill directories under `core/skills/` into `hosts/claude/`, `hosts/antigravity/`, and `hosts/codex/plugins/gurita/`, the trees committed with every `core/` change and checked by `uv run scripts/build_hosts.py --check`; it neither renders nor checks this mission's directory. Each host definition declares the same eleven slots, of which the conversation skills use `CONTEXT_FILE`, `WRAP_UP_QUESTION`, and `WRAP_UP_INVOCATION`, each value naming that host's own question form and invocation mechanism. The on-demand host suite's trigger set is each definition directory, `core/agents/*.md`, `scripts/build_hosts.py`, and `host_tests/`, and none of its four modules runs any of the three skills. This run's skills were loaded from `hosts/claude/` in the working tree, the path the directory marketplace in `.claude-plugin/` points at.

### Knowledge tree budgets

A rule a new or changed skill must keep is written into its folder's node in the same change, and the nodes this mission reaches stand at their budgets: `CLAUDE.md` is 19,998 of 20,000 bytes, and `core/skills/README.md` (11,999), `core/tools/README.md` (11,999), `scripts/README.md` (11,998), and `core/shared/README.md` (11,997) each stand against 12,000. `tests/test_knowledge_tree.py` fails a node over its budget, and by the root rule a budget failure is repaired by compressing, never by moving a rule out of the tree.

### The record and what is in flight

Three finished missions bear on the goal. `core/skills/mission_question-form-wrap-ups/` (finished 2026-11-30) gave the four conversation skills, `discuss-mission-goal` and `ask-in-mission-context` among them, their approve-then-invoke wrap-up and the two wrap-up slots, and removed every follow-up pointer from the other skills' reports. `mission_project-defined-knowledge-placement/` (2026-11-26) added the directed-read procedure those two skills follow after their context-file read, and `mission_mechanical-issues/` (2026-11-25) had new names refused at creation when they hold characters that break the shell arguments they are copied into and gave `discuss-mission-goal` its two-tier record read. No other live mission's scope overlaps `core/skills`.

## Decisions

### Removing a carried-out idea

`/finish-mission` removes a carried-out idea: the idea's directory leaves in the same `Mission-finish: <MISSION_DIR>` commit that removes the mission directory, passed to the commit tool as a second `--remove` path beside `<MISSION_DIR>`. No task and no other skill removes an idea, and the idea stands untouched for the whole run of its mission, so reverting the finish commit revives the mission and its idea together.

### Files beside the document

No idea skill of the first release writes any file but `idea.md`, so each writes and commits that one file and none copies material into the idea's directory. Material the author names, the Material kind of input (what already exists and must be used), is recorded in `idea.md` as the path the author gave, wherever it points. A file standing in the idea's directory beside `idea.md` is the author's to add, change, and remove, and the skills read it only where `idea.md` names it or the author names it in the invocation, so `idea.md` stays the one statement of what the idea holds.

### Mission link to idea

A mission holds its idea's path only where the goal's own wording names it, as the idea skills wrote the goal section and the promotion copied it verbatim, the way this mission's goal names `ideas/ideation/idea.md`; the promotion writes no fixed line and no commit-body form for it, and no tool gains a query. No delivery skill gains a step: the starting state, the review, and task derivation each read the idea only when their own reading of the goal leads them to it.

### Unresolved idea path

An idea skill given a path that names no idea stops before any change on one fixed line of its own, such as `No idea resolved — pass an idea's path.`, listed as a row of `tests/fixed_console_lines.tsv`, and prints nothing beneath it: unlike a mission skill's stop, it lists nothing. No discovery pattern for ideas is defined anywhere, no tool gains a query, and nothing in the plugin finds an idea except by the path it is given.

### Idea already promoted

Before any write, `/promote-mission-idea-to-delivery` reads its idea's `idea.md` for the handover mark, the line the promotion itself writes at the head of the open questions section naming the mission it created. Where the mark stands, the promotion stops on a fixed stop line of its own, listed as a row of `tests/fixed_console_lines.tsv`, and creates and edits nothing, so one idea yields one mission and the mark stays the idea's last edit. It searches no mission, live or finished, to tell a handed-over idea.

### Idea catch-all write reach

`/discuss-in-mission-idea-context` writes `idea.md` of the idea it was given and no other file: a confirmed plan changes only that document, in any of its parts (the goal section, the open questions, the list of decisions left to delivery, or any other part), and touches no mission, deliverable, other idea, or other file in the idea's directory. Where the user wants something changed elsewhere, the plan says so and leaves that change to whatever skill or hand it belongs to, rather than listing it as a change the catch-all will make.

### Idea skills after handover

`/review-mission-idea`, `/discuss-mission-idea-open-question`, and `/discuss-in-mission-idea-context` each check, before any conversation or write, whether the idea they are given was handed over, by the handover mark the promotion writes at the head of the idea's open questions section, and where it was, each stops on one fixed line of its own, listed as a row of `tests/fixed_console_lines.tsv`, and prints nothing beneath it: the stop names no mission and no route for a correction. After the handover an idea is not edited by any idea skill, so a correction goes through the mission's own skills.

### Claim 19 under catch-alls

Claim 19 of `docs/design-claims.md` keeps its text word for word, design and metric alike, and the mission changes nothing on the page for it. Each catch-all, `/discuss-in-mission-context` and `/discuss-in-mission-idea-context`, has the one function of handing over to the matching skill or carrying out a plan the user confirmed, and the paths a confirmed plan lists are that run's declared paths for the claim's metric: the catch-all commits exactly those paths as its pathspec, as `/complete-task` commits exactly the paths its run recorded, so a plan lists every path it changes.

### Standing of draft proposals

Only the owner's answers and the recorded decisions bind outright. Each proposal of the draft `ideas/ideation/idea.md` is the default a task follows unless it finds a concrete reason to depart: a repository rule, something a recorded decision implies, or the priority that the first release takes the simplest form. A task that departs names the departure and its reason in its brief or in its commit's verified bar, so the departure is found in the record, and it neither stalls nor raises a further round of questions.

### Idea skill names

The four idea skills ship exactly as the goal lists them: `/discuss-new-mission-idea`, `/review-mission-idea`, `/discuss-in-mission-idea-context`, and `/discuss-mission-idea-open-question`. The mission side's catch-all is `/discuss-in-mission-context`, as the goal renames it, and nothing beyond the existing mission resolution guards against invoking one catch-all for the other: no rename and no redirect is added.

### Idea vocabulary in skills

The idea skills and the promotion call what an idea still lacks an open question, in their own instruction text and in everything they show the author: their messages, their closing reports, and the section of `idea.md`. Where one text names both kinds, as the promotion and the catch-alls do, it says whose: an idea's open question or a mission's open question. The draft's term open input stays only in the draft and in the explanation of the distinction between inputs and decisions, never as the name of the thing, and that an idea's open question asks for an input only is stated in prose.

### Idea directory placement

`/discuss-new-mission-idea` always creates a new idea's directory under one fixed folder named `ideas/` at the project root, as `ideas/<name>/idea.md`, creating the folder when it is missing. The author names no location and the skill proposes none, so no placement is judged or approved at the opening, and an idea holds nothing of its mission's placement.

### Idea argument form

Every skill given an existing idea (the review pass, `/discuss-mission-idea-open-question`, the idea catch-all, and the promotion) takes it through one required leading flag of the idea side's own, such as `--idea <path>`. The flag is recognized by the rule `core/shared/resolve-mission.md` states for `--mission`: the first whitespace-separated token is exactly the flag, the next token is its value, and the rest is the skill's own text. The rule is stated once for ideas, and no bare-path spelling is accepted beside it.

### Idea path target

An idea skill and the promotion take only the idea's directory path, read verbatim with no normalization, exactly as `core/shared/resolve-mission.md` reads a mission's: the path matches when it ends in `/` and `<path>/idea.md` exists in the working tree. A path to the file, or a directory path missing its trailing slash, matches no idea.

### Open question handle

Each open question of an idea is identified by a Short Title of a few words, unique among the questions standing in `idea.md` and kept to the character rules the open-question tool applies to a mission's Short Titles. The author names a question by that title when invoking `/discuss-mission-idea-open-question`, matched case-insensitively as a mission's is. No number is given, and a title becomes free again once its question leaves the section, as in a mission.

### Idea document layout

Exactly three parts of `idea.md` stand under fixed headings: the goal, the open questions, and the list of decisions left to delivery with its line on where the idea ends. Each fixed heading appears at most once, and the three sections stand in any position in the document. Every other section is free prose under headings the skills or the author choose, so no order is stated, kept, or checked.

### Idea document writer

No tool touches an idea. The opening skill creates the idea's directory and `idea.md` with the file tools, every idea skill edits the document directly, and the promotion reads the goal section itself and passes it to the definition tool on standard input, as `/define-mission-goal` passes a goal's text today. No tool is added under `core/tools/` for ideas.

### Open question authors

`/review-mission-idea` is the only skill that adds an open question to `idea.md`, as `/review-mission-requirements` is the only author of a mission's open-question blocks. `/discuss-new-mission-idea` writes the idea's directory, its goal section, and whatever its conversation settled, but no open question, and `/discuss-in-mission-idea-context` writes no new open question, as a plan step or otherwise. `/discuss-mission-idea-open-question` answers, modifies, or removes existing questions, and a question an answer opens is left to the next review pass. The promotion only marks what stands.

### Samples in the document

The `/review-mission-idea` pass that raises an open question finds its samples and writes them into `idea.md` with the question. `/discuss-mission-idea-open-question` shows those first; where they no longer fit the idea as it stands, or the author's reply shows the question was not understood, it finds or makes further samples and shows them in the conversation only. That skill writes `idea.md` only to record an input, never to store a sample.

### Review pass reading depth

The text of `/review-mission-idea` states the reach of its reading itself and requires it on every pass: the reads `/discuss-mission-goal` makes today (the context file with the documents it directs to, and the record of the project's missions), the principle store, every part of the project the idea names, changes, or replaces, the rules of the node holding each such part, and every tracked file naming those parts. The pass reads all of it afresh each time.

### Keeping the review reading

Every `/review-mission-idea` pass reads the project from scratch, as far as the idea reaches. `idea.md` and the idea's directory hold nothing of the reading: no facts, no list of what was read, and no as-of commit. The other idea skills and the promotion read the project themselves when they need it.

### Idea commit subjects

Each idea skill that changes an idea's directory commits under a marker of its own, derived from its function as every mission skill's is: one for the opening skill's creation of the idea, one for a review pass, one for an input recorded by `/discuss-mission-idea-open-question`, and one for a change made from `/discuss-in-mission-idea-context`. Each marker is followed by the idea named by its path, the way a mission skill's descriptor is the mission's resolved path. The four new markers join the sixteen listed in `docs/skill-reference.md` and the commit-subject table of `docs/workflow.md`.

### Promotion commit shape

A promotion is one commit. It holds the new mission directory and the marked `idea.md` together, under the subject the definition tool prints, `Mission-definition: <path>`, and is made once both writes are done: the tool's directory first, then the mark, which names the mission's path. The idea's mark gets no subject of its own.

### Opening skill wrap-up

`/discuss-new-mission-idea` writes and commits the idea's directory and `idea.md` first, then closes the way `/discuss-mission-goal` does today: one question through the `WRAP_UP_QUESTION` slot with two choices, approval first (labelled like `Promote the idea to a mission`) and decline second (`Stop here, invoke nothing`), any change coming as free text. On approval it invokes `/promote-mission-idea-to-delivery` on the idea's path in the same session through `WRAP_UP_INVOCATION`; a headless run ends on its report and invokes nothing. The opening skill joins the skills that ask at wrap-up in the rules of `core/skills/README.md`, taking the place `/discuss-mission-goal` leaves.

### Standing questions in mission

The promotion carries no standing open question into the new mission. The mark it writes at the head of the open questions section of `idea.md`, naming the mission, saying that the questions under it are left unanswered, and pointing at its `requirements.md`, is the questions' whole record. The mission's `open_questions.xml` is created empty as today, and `/review-mission-requirements` finds whatever rests on a standing input as it finds any other gap, with no step of its own for it.

### Mission order and stop

No skill asks for or carries a mission's order or stopping point in the first release. Whatever an author volunteers lands in the idea's goal section like any other statement and goes over with it; otherwise the mission learns them through the paths it already has, `/modify-mission-goal` or an answer in the author's own words. The question is left for the revisit after use.

### Mission without an idea

Every mission starts from an idea. `/promote-mission-idea-to-delivery` takes an idea's path and nothing else, no skill creates a mission from a goal's text, and the definition tool stays only as what the promotion calls. The goal-text lines in `docs/ways-of-using.md` (Setting up a project, and the chain that opens with the definition line), `snippets/GURITA_USAGE.md`, and the extension's **Define mission** row change so that an idea exists first: the author writes `idea.md`, or the opening skill writes it, and then the promotion runs on it.

### Decision list in delivery

In the first release no delivery skill reads an idea's list of decisions left to delivery as a fixed step. The promotion carries nothing of the list into the mission, and `/review-mission-requirements` finds its questions as it does today, from the goal, the starting state, and the project. The list stays in the idea as what the author reads before the handover, and the revisit after use can bring it back.

### Deliverable quality questions

This mission adds no check to `/review-mission-requirements` and leaves its gap list unchanged. How a deliverable is judged is raised only where the existing checks catch it (constraints implied but not stated, edge cases), and otherwise through the bar each task's completion derives. The gap is revisited after the first release has been used, if promoted missions show it.

### Sample gathering guidance

The idea skills' text states that samples are found in the project, found by research outside it, or made on the spot, that the nearest thing that already exists comes first, and that the runner finds them itself before it asks rather than asking the author for one. It names no means, no tool, and no search, and says nothing of where the means come from.

### Catch-all unattended

On both sides a headless run of the catch-all ends once its plan is printed: nothing is modified, nothing is committed, and no line is added after the plan, the same closing the four conversation skills (`/ask-in-mission-context`, `/discuss-mission-goal`, `/discuss-open-question`, `/discuss-new-task`) carry today for their proposals. An interactive run carries the plan out on confirmation.

### Review pass close

A `/review-mission-idea` pass ends on its report the way `/review-mission-requirements` does: a status line, then the handles still open, and no follow-up named. It asks nothing and waits for nobody, so it behaves the same with or without someone attending. Every open question is then taken in a separate `/discuss-mission-idea-open-question` run, which the author may invoke in the same session.

### Decision entries in report

The report of a `/review-mission-idea` pass names no entry of the list of decisions left to delivery: what the pass added to or changed in that list is recorded only in `idea.md` and in the pass's committed diff, as `/review-mission-requirements` names nothing it reshaped beyond its still-open list.

### Idea skill closing report

Both idea skills that converse and write, `/discuss-new-mission-idea` and `/discuss-mission-idea-open-question`, open their closing report on one fixed status line of their own with no identifier, such as `Idea opened.` and `Input recorded.`, each a success row in `tests/fixed_console_lines.tsv`. Beneath it the run lists every open question it answered, modified, removed, or moved to the list of decisions, one line each in a fixed form: the question's handle, what became of it, and a plain line of why. The rule of `core/skills/README.md` allowing no line per item gains this list as one of its git-absent advisories, beside the review's still-open list.

### Mission catch-all write reach

A confirmed plan of `/discuss-in-mission-context` may change only the named mission's `requirements.md`, `open_questions.xml`, and `TASKS_TODO.md`. It never changes a deliverable: a request to fix one becomes a task added to the list, or a handover to `/submit-task` or `/complete-task`, so every deliverable change still lands under a `Task-completion:` commit with its verified bar.

### Catch-all and file writers

`/discuss-in-mission-context` is held to every existing writer. It changes `open_questions.xml` and `TASKS_TODO.md` only through calls the two tools already offer (`add`, `strip`, `remove` with its `--undermined` reconciliation, `insert`, `remove`, `replace`). It edits `requirements.md` only in the sections an existing skill edits, and on that skill's terms: a Goal change also strips the picks it undermines, as `/modify-mission-goal` does; a decision is edited as the single-question answer skills edit one; and a `## Noted contradictions` note is inserted under their rule. A plan lists only changes these can express, and anything else, such as an `## Out of Scope` edit that no skill makes, is either handed over or declined in the plan.

### Catch-all commit subject

`/discuss-in-mission-context` makes one commit per confirmed plan, under one fixed marker of its own followed by the mission's resolved path, in the house `<Marker>: <descriptor>` shape (for example `Context-change: <MISSION_DIR>`), with a body of a few lines worded for the plan: what changed and why. No subject is worded per plan.

### Handover approval

Both catch-alls keep the step 4 shape of today's `/ask-in-mission-context` for every handover: they show the proposed skill and its arguments, ask one approval through the `WRAP_UP_QUESTION` slot with the two fixed choices (approve and invoke, or stop), a change taken as free text, and invoke through `WRAP_UP_INVOCATION` only on approval. A headless run ends once the proposal is printed, as now.

### Goal reshaping route

`/discuss-in-mission-context` sends a user who wants to reshape what the mission aims at to `/modify-mission-goal --mission <path> <revised goal>`, the revised goal or the change to fold in taken from the aim as the user put it, so the reshaping edits the `## Goal` of the mission the catch-all was given. No route of `/discuss-in-mission-context` opens a new idea.

### Ideas in workflow guidance

The `## Mission Workflow` section stays about missions: `core/shared/workflow-guidance.md` changes only as far as the skill renames force (the mission path given exactly as the promotion printed it, in place of `/define-mission-goal`), and it gains no sentence on ideas, where they live, or how one becomes a mission. What an idea is and where it stands is said only in the idea skills' own text.

### Old names in records

The mission edits none of the dated or draft texts naming the old skills. The `CHANGELOG.md` entries for 2.1.0 and 2.2.0 stay verbatim, each host's dated hands-on block in `settings.toml` keeps the skills it was run on (the 2026-11-29 in-session invocation check started on `/gurita:ask-in-mission-context` and invoked `gurita:discuss-mission-goal`), `ideas/benchmark.md` keeps its `/gurita:define-mission-goal --at . <text of PROJECT.md>` harness lines, its prose, and its model table row, and `ideas/kepala.md` keeps its `define-mission-goal --at SCOPE GOAL` state transition. Each text changes only when its own later work touches it: a host re-check rewrites its block, a mission on a draft revises that draft, and the changelog is never rewritten.

### Checks for idea skills

The mission adds no automated check of the idea skills beyond what the rules already require: the new skills' fixed lines as rows of `tests/fixed_console_lines.tsv`, tests for any new tool, the drift gate, and `tests/test_knowledge_tree.py`. What each idea skill does in a conversation is verified by hand runs, a task's verified bar recording the run it made. The host suite's four modules and its trigger set stay as they are.

### Ideation in user pages

The ideation stage is told inside the existing pages, and `docs/` stays four pages. `docs/workflow.md` gains it as a stage before the six phases, with its own section and diagram ending on the promotion and leading into the `D1` state node, in the place of what Initializing a mission says of `/discuss-mission-goal` and `/define-mission-goal`. Each idea skill and the promotion get an entry in `docs/skill-reference.md` in pipeline order, ahead of the delivery skills.

### Ideation design claims

`docs/design-claims.md` gains no claim for ideation. It keeps its 19 claims, its six groups, and its numbering, and an existing claim is reworded only where this mission's changes make it false (for example where a claim names the review skill, a commit-subject marker, or a renamed skill), with its metric kept. The draft's eight statements are carried to no page.

### Idea directory name

A new idea's directory is named `<slug>` alone, with no prefix, the slug derived by the definition tool's rules from a title the opening skill chooses. The author is not asked for a name.

### Prerequisite check placement

The git work tree check and the `python3` 3.9 check move out of the definition step into `/discuss-new-mission-idea`, run at its start, before the conversation opens, git first, then Python, each stopping before any write on a fixed line of its own, a row of `tests/fixed_console_lines.tsv`. `/promote-mission-idea-to-delivery` checks nothing, as `/init-mission-base-workflow` checks nothing today, and the reason recorded in `core/skills/README.md`, that the check stands where the project's first write is, moves with the checks to the opening skill.

### Mission placement at promotion

The opening skill proposes the mission's placement and has it approved with the goal, records it nowhere, and passes it as the promotion's `--at <scope>` argument when it invokes the promotion in its own wrap-up, as `/discuss-mission-goal` passes it to `/define-mission-goal` today. A promotion invoked on its own is given the scope by the author as that same required argument, so the promotion proposes no placement and an idea holds none.

### Unattended idea writes

Run headless, neither `/discuss-new-mission-idea` nor `/discuss-mission-idea-open-question` asks anything. `/discuss-new-mission-idea` creates the idea's directory and `idea.md` from its invocation text, however thin, writes the goal section from that text, commits, and ends on its report. `/discuss-mission-idea-open-question` records an input stated outright in its invocation text: it applies the input to the named open question and to the others it checks against that answer, and commits. Given only the question's handle, it has nothing to record, so it writes nothing and ends once the question and its samples are printed.

### Catch-all handover targets

Neither catch-all's text holds a list of routes. It states the rule that, where the user's intent matches the function of any skill of its own side, it proposes that skill, its arguments written as that skill's own usage reads. The mission side reaches every skill that takes a mission (the answer, review, starting-state, derivation, task, sweep, goal-revision, principle-capture, and finish skills), and the idea side its three other idea skills and `/promote-mission-idea-to-delivery`. Only an intent no skill of its side matches goes to the plan branch.

### Workflow section in old projects

The new `## Mission Workflow` section text says where a mission's path comes from without naming any skill, for example exactly as printed when the mission was created, trailing slash included. The bootstrap stays as it is and leaves a context file already holding the section untouched, and a task edits the section in this repository's `CLAUDE.md` to the new text by hand.

### Extension part in ideation

The VS Code extension changes only as far as the three names force. **New mission** runs the opening idea skill; **Define mission** runs `/promote-mission-idea-to-delivery`, its input changing from a goal's text and a scope to the path of an idea the user types or pastes; and the mission page's button runs `/discuss-in-mission-context`. The three `BUTTON_RECIPES` entries, their `shipped_recipes.md` blocks and placeholders, `USAGE.md`, and the fixtures under `src/test/` and `runner_tests/` follow. The extension lists no idea and has no row or recipe for `/review-mission-idea`, `/discuss-mission-idea-open-question`, or `/discuss-in-mission-idea-context`.

### Promotion approval step

`/promote-mission-idea-to-delivery` asks nothing, as `/define-mission-goal` does today: given the idea's path, it creates the mission from the goal section, marks the standing open questions as left unanswered, and only its closing report names the open questions that stood.

### Promotion unattended

A headless run of `/promote-mission-idea-to-delivery` skips whatever it would have asked and acts as `/define-mission-goal` does today: it creates the mission from the idea's goal section as written, at the placement the run would otherwise have shown for approval, whether it proposed that placement or was given it, marks each open question still standing in `idea.md`, commits, and names in its report what stood open and where the mission was placed.

## Out of Scope

