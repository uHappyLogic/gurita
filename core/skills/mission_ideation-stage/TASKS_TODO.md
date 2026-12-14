# TASKS TODO

## Rename The Mission Catch-All And Generalize Handover

Rename `/ask-in-mission-context` to `/discuss-in-mission-context`, leaving no alias, and replace its list of four routes with one rule: where the user's intent matches the function of any skill that takes a mission, it shows that skill with its arguments as that skill's own usage reads, asks the one approval through `WRAP_UP_QUESTION` with the two fixed choices, and invokes through `WRAP_UP_INVOCATION` only on approval, no handover opening a new idea. The rules of `core/skills/README.md` and `core/shared/README.md` naming the skill follow in the same change, each node kept within its 12,000 bytes. Verified by a hand run whose question ends in an approved handover, a headless run ending once the proposal is printed, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Mission Catch-All Carries Out A Confirmed Plan

Relax `/discuss-in-mission-context` with a plan branch: where no skill of its side matches and the user wants something modified, it says in a short plan how the query will be handled, asks whether that is fine, and on confirmation changes only the named mission's `requirements.md`, `open_questions.xml`, and `TASKS_TODO.md`, the two tool-written files only through calls their tools already offer and `requirements.md` only in the sections an existing skill edits and on that skill's terms, so a deliverable fix becomes a task or a handover and anything else is handed over or declined in the plan. Each confirmed plan is one commit of exactly the paths the plan listed, under one fixed marker of the skill's own followed by the mission's resolved path, with a body of a few lines saying what changed and why, and a headless run ends once the plan is printed, nothing modified or committed. Verified by hand runs in a scratch mission (a confirmed plan landing as that one commit, a requested deliverable fix leaving every deliverable unchanged, a headless run changing nothing), the skill's fixed lines standing as rows of `tests/fixed_console_lines.tsv`, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Workflow Guidance Names No Defining Skill

Reword the `## Mission Workflow` section in `core/shared/workflow-guidance.md` so it says where a mission's path comes from without naming any skill, for example exactly as printed when the mission was created, trailing slash included, adding no sentence on ideas and leaving the bootstrap as it is, so a context file already holding the section stays untouched. Edit the section in this repository's `CLAUDE.md` to the new text by hand, compressing so the file stays within its 20,000 bytes. Verified by the two texts matching, and by `tests/test_knowledge_tree.py`, the drift gate, and both pytest runs passing.

---

## Add The Shared Idea Resolution Procedure

Add to `core/shared/` the one statement of how a skill is given an existing idea: one required leading flag of the idea side's own, such as `--idea <path>`, recognized by the rule `resolve-mission.md` states for `--mission`, its value the idea's directory path read verbatim with no normalization and matching only when it ends in `/` and `<path>/idea.md` exists in the working tree, no bare-path spelling accepted beside it. A path naming no idea stops before any change on one fixed line, such as `No idea resolved — pass an idea's path.`, with nothing printed beneath it, and no discovery pattern or tool query for ideas is defined anywhere. Verified by the line standing as a row of `tests/fixed_console_lines.tsv` whose test passes on the rebuilt host trees, and by the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Add The Shared Idea Document Layout

Add to `core/shared/` the one statement of what an idea is kept in, for the five skills that read or write one: a directory holding `idea.md`, plain Markdown stating what holds as it stands, with exactly three parts under fixed headings, each appearing at most once and standing in any position (the goal, the open questions, and the list of decisions left to delivery with its line on where the idea ends), every other section free prose under headings the skills or the author choose. It states that what an idea still lacks is called an open question, asks for an input only, and is identified by a Short Title of a few words, unique among the questions standing and kept to the character rules the open-question tool applies to a mission's Short Titles; that no skill writes any file but `idea.md`, material the author names recorded as the path the author gave; and the one-line handover mark the promotion writes at the head of the open questions section. Verified by the text holding each of these points as the recorded decisions state them, and by the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Add The Shared Input And Decision Rules

Add to `core/shared/` the rules every idea skill sorts and asks by, following the draft's proposals under Inputs and decisions and Giving an input: the three-outcome test telling an input from a decision, a question classified as a decision written into the idea's list under the entry that already covers it or as a new general one and never asked of the author, a decision the author brings briefly challenged and kept where the author doubles down, and what an answer leaves unsaid put to the test rather than guessed. It also states how samples are gathered, as typed text only: found in the project, found by research outside it, or made on the spot, the nearest thing that already exists first, the runner finding them itself before it asks, with no means, tool, or search named. Verified by the text holding each of these points, the draft's term open input standing only in the explanation of the distinction between inputs and decisions, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Refactor The Definition Into The Promotion Skill

Refactor `/define-mission-goal` into `/promote-mission-idea-to-delivery`, leaving no alias: given an idea through the shared idea resolution and the required `--at <scope>`, it asks nothing, stops before any write on a fixed line of its own where `idea.md` already carries the handover mark, and otherwise passes the idea's goal section verbatim to the definition tool on standard input, writes the mark at the head of the idea's open questions section (naming the mission, saying the questions under it are left unanswered, and pointing at its `requirements.md`), and makes one commit holding the new mission directory and the marked `idea.md` under the subject the tool prints, `Mission-definition: <path>`. Its report names the open questions that stood and where the mission was placed, the mission's `open_questions.xml` is created empty as today, and the git and `python3` checks stay in the skill until the opening skill's task moves them. Verified by hand runs in a scratch repository (a promotion landing as that one commit, a second promotion of the same idea stopping with nothing changed, a call without a scope stopping), the rows of `tests/fixed_console_lines.tsv` following the renamed source, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Opening Idea Skill Replaces The Goal Conversation

Add `/discuss-new-mission-idea` in the place of `/discuss-mission-goal`, whose directory is removed with no alias: it runs the git work tree check and then the `python3` 3.9 check at its start, both moved here from the promotion with their fixed lines and the reason recorded in `core/skills/README.md`, then holds the dissolved skill's conversation with its project reads, asking for inputs only and for no mission order or stopping point, and creates `ideas/<slug>/idea.md` (the slug derived by the definition tool's rules from a title it chooses, `ideas/` created when missing) holding the goal section and whatever the conversation settled, no open question. It commits the idea under a marker of its own followed by the idea's path, reports on a fixed status line such as `Idea opened.`, then proposes the mission's placement and asks one approval through `WRAP_UP_QUESTION`, on approval invoking `/promote-mission-idea-to-delivery` on the idea's path with the approved scope as `--at <scope>`; run headless it asks nothing, writes the idea from its invocation text, commits, and invokes nothing. Verified by hand runs in a scratch repository (a conversation ending in a committed idea and an approved promotion, a headless run from a thin text, a directory outside a git work tree stopping before any write), the fixed lines standing as rows of `tests/fixed_console_lines.tsv`, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Add The Idea Review Pass

Add `/review-mission-idea`, the only skill that adds an open question to `idea.md`: taking an idea through the shared idea resolution and stopping on a fixed line of its own where the idea was handed over, each pass reads afresh the reach its own text states (the context file with the documents it directs to, the record of the project's missions, the principle store, every part of the project the idea names, changes, or replaces, the rules of the node holding each such part, and every tracked file naming those parts) and keeps nothing of that reading in the idea. Following the draft's proposal under Finding the open inputs, it forecasts the decisions a mission would meet, writes those whose pick can be reasoned into the list of decisions left to delivery, merged and generalized, and writes each unsaid thing a pick rests on as one open question under a Short Title, shaped for an answer of one typed sentence, with the samples it found; it commits `idea.md` under a marker of its own followed by the idea's path and ends on a status line and the handles still open, naming no follow-up and no entry of the decision list. Verified by hand runs on a scratch idea (a first pass raising questions with their samples, a pass on a handed-over idea stopping, a headless pass ending exactly as an attended one), the fixed lines standing as rows of `tests/fixed_console_lines.tsv`, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Add The Idea Open Question Skill

Add `/discuss-mission-idea-open-question`, the one skill that both discusses and records an idea's open question, named by its Short Title and matched case-insensitively: following the draft's proposal under Giving an input, it shows the samples written with the question first, finds or makes further ones in the conversation only, records the input the author gives with no approval asked by writing it where it bears in `idea.md`, and checks every other open question against the answer, answering, modifying, or removing each it bears on, one found to be a decision moving to the list of decisions and a question the answer opens left to the next review pass. It stops on a fixed line of its own where the idea was handed over, commits under a marker of its own followed by the idea's path, and closes on a fixed status line such as `Input recorded.` with one line per question it changed (the handle, what became of it, and a plain line of why); run headless it records only an input stated outright in its invocation text and, given the handle alone, writes nothing and ends once the question and its samples are printed. Verified by hand runs on a scratch idea (an input recorded with a second question removed and reported, a headless run given the handle alone changing nothing, a handed-over idea stopping), the fixed lines standing as rows of `tests/fixed_console_lines.tsv`, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Add The Idea Catch-All

Add `/discuss-in-mission-idea-context`, the idea side's catch-all, taking an idea through the shared idea resolution and stopping on a fixed line of its own where the idea was handed over: a general conversation that, where the user's intent matches the function of one of the three other idea skills or the promotion, shows that skill with its arguments as its own usage reads and invokes it on the one wrap-up approval, its text holding that rule and no list of routes. Otherwise, where the user wants something modified, it says in a short plan how the query will be handled and on confirmation writes only that idea's `idea.md`, in any of its parts but with no new open question, a decision the author brings briefly challenged first and a change wanted elsewhere named in the plan and left to whatever it belongs to, then commits exactly that file under a marker of its own followed by the idea's path; a headless run ends once the plan is printed. Verified by hand runs on a scratch idea (an approved handover, a confirmed plan landing as one commit of `idea.md` alone, a headless run changing nothing, a handed-over idea stopping), the fixed lines standing as rows of `tests/fixed_console_lines.tsv`, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Finish Removes The Carried-Out Idea

Have `/finish-mission` remove a carried-out idea: where the mission's goal names its idea in its own wording and that idea's directory still stands, the finish passes the directory to the commit tool as a second `--remove` path beside `<MISSION_DIR>`, so both leave in the one `Mission-finish: <MISSION_DIR>` commit and reverting it revives the mission and its idea together, no other skill removing an idea. Verified by a hand run in a scratch repository whose finish commit removes the mission and its idea together, a mission whose goal names no idea finishing as today, and the drift gate, the knowledge-tree test, and both pytest runs passing.

---

## Workflow Page Gains The Ideation Stage

Tell the ideation stage in `docs/workflow.md` as a stage before the six phases, with its own section and diagram ending on the promotion and leading into the `D1` state node, in the place of what Initializing a mission says of `/discuss-mission-goal` and `/define-mission-goal`. The follow-up section and its diagram tell the relaxed `/discuss-in-mission-context`, Ending a mission tells the idea leaving with the finish, and the commit-subject table gains the four idea markers and the mission catch-all's. Verified by every skill name, invocation, and subject on the page matching the live `SKILL.md` files, the page holding user content only, and every link into the page's headings from the other pages and the root `README.md` still resolving.

---

## Skill Reference Gains The Idea Skills

Give each idea skill and the promotion an entry in `docs/skill-reference.md` in pipeline order, ahead of the delivery skills, each heading spelling the invocation as the skill's Usage fence does, in the place of the `discuss-mission-goal` and `define-mission-goal` entries. Rewrite the `ask-in-mission-context` entry for `/discuss-in-mission-context`, bring the `finish-mission` entry and the page's opening paragraphs in line, and have the four idea markers and the mission catch-all's join the commit subjects the page lists. Verified by each entry's heading, stops, and commit matching its live `SKILL.md`, and the page holding user content only.

---

## Headless Chains Start From An Idea

Change the lines of `docs/ways-of-using.md` (the notation, Setting up a project, and the chain that opens with the definition line) and of `snippets/GURITA_USAGE.md` that define a mission from a goal's text so that an idea exists first, written by the author or by the opening skill, and the promotion then runs on it. Every other line and recipe block naming a renamed or dissolved skill follows the new Usage fences, and the rule of `snippets/README.md` naming the defining skill follows. Verified by every changed line reading as the Usage fence of the skill it invokes, the lines the two documents share staying in step, and the knowledge-tree test passing.

---

## Design Claims Reworded Only Where False

Check each of the 19 claims of `docs/design-claims.md` against the plugin as this mission's tasks left it and reword a claim only where those changes make it false, for example where it names the review skill, a commit-subject marker, or a renamed skill, keeping its metric, the six groups, and the numbering, and adding no claim for ideation. Claim 19 keeps its text word for word, design and metric alike. Verified by the page still holding 19 claims in six groups with claim 19 unchanged, and each reworded claim traced to the change that made it false.

---

## Root And Host READMEs Follow The Names

Bring the two passages of the root `README.md` and the one passage of each host README template under `scripts/hosts/` that name `/define-mission-goal` in line with the plugin: the prerequisite checks are made by `/discuss-new-mission-idea`, and a mission's path is given as it was printed when the mission was created. Verified by the rebuilt host trees carrying the new text, no README naming an old skill, and the drift gate passing.

---

## Contribution Flow Reserves Missions Through Ideas

Rewrite the reservation step of `CONTRIBUTING.md` and the wording of `.github/ISSUE_TEMPLATE/proposal.yml` that have the maintainer run `/define-mission-goal --at <scope>` with the accepted goal: since every mission starts from an idea, the maintainer puts the accepted goal into an idea, written by hand or by the opening skill, and reserves the mission by running `/promote-mission-idea-to-delivery` on it, its `Mission-definition: <path>` commit still the reservation. Verified by both files describing only invocations the live skills accept and the issue form still loading as YAML.

---

## Extension Starting Rows Run The Idea Skills

Point the side bar's two starting rows at the new skills, changing the extension only as far as the names force: **New mission** runs the `discuss-new-mission-idea` recipe and **Define mission** the `promote-mission-idea-to-delivery` recipe, which asks for the path of an idea the user types or pastes in place of a goal's text, each line reading as its skill's Usage fence does. The two `BUTTON_RECIPES` entries, their `shipped_recipes.md` blocks and placeholders, the rows' account in `USAGE.md`, and the fixtures under `src/test/` and `runner_tests/` follow, and the extension lists no idea and gains no row or recipe for the other idea skills. Verified by `npm test` and `npm run package` under Node 22 and both pytest runs passing.

---

## Extension Mission Button Runs The Renamed Catch-All

Point the mission page's button at `/discuss-in-mission-context`, changing the extension only as far as the name forces: its `BUTTON_RECIPES` entry, its `shipped_recipes.md` block, the button's account in `USAGE.md`, and the fixtures under `src/test/` and `runner_tests/` follow, the line reading as the skill's Usage fence does. Verified by `npm test` and `npm run package` under Node 22 and both pytest runs passing.

---

## Ideas Node Covers Skill-Written Ideas

Bring `ideas/README.md` in line with the stage: `ideas/` is also the fixed folder where `/discuss-new-mission-idea` creates each idea as `ideas/<slug>/idea.md`, a handed-over idea stands untouched until its mission's finish removes it, and the node's rules and placement pointer follow the renamed skills. The node stops describing and pointing at the handed-over ideation draft, which itself stays untouched, so the finish that removes `ideas/ideation/` leaves no pointer unresolved. Verified by no pointer or prose of the node naming `ideas/ideation/`, the node within its 12,000 bytes, and `tests/test_knowledge_tree.py` passing.

---

## Sweep The Remaining Old Skill Names

Search every tracked file for `discuss-mission-goal`, `define-mission-goal`, and `ask-in-mission-context` and bring each remaining mention to the current names, the nodes and the skills' own prose included, leaving verbatim only what the decisions keep: the `CHANGELOG.md` entries for 2.1.0 and 2.2.0, each host's dated hands-on block in `settings.toml`, `ideas/benchmark.md`, `ideas/kepala.md`, and, until the finish removes them, this mission's directory and the ideation draft. Verified by the search listing no other file, and by the drift gate, the knowledge-tree test, and both pytest runs passing.

---
