# Idea Support In The VS Code Extension

## Goal

Add support for ideas to the Gurita VS Code extension, as described in `ideas/vs-code-extension-idea-support/idea.md`, so that an idea can be worked on without composing a single CLI prompt, as the extension already allows for a mission. The side-bar panel lists the project's ideas with their status, so that each is easy to find and locate. Each idea opens in a window of its own, similar in spirit to the mission window but holding only what an idea needs, which lists the idea's open questions, lets the user interact with them, lists in a sub tab of its own beside them the decisions to be made during delivery, lets the user give input on a selected one, and can open the idea's `idea.md` in a native VS Code editor. The ideation stage changes with it: `/discuss-new-mission-idea` never asks to promote the idea to a mission, `/discuss-in-mission-idea-context` updates the idea's document directly where what it is given is a new fact about the idea and commits every change it makes automatically, without asking about the commit or mentioning it, the section `Where the idea ends` of an idea's document is renamed `Decisions to be made during delivery`, each of its entries carrying a unique identifier, and promoting an idea with `/promote-mission-idea-to-delivery` always assigns the mission's scope automatically. The Discord integration is extended to ideas: each idea gets a post of its own in a new place there called `development-ideas`. The extension may be overhauled where this flow needs it.

## Relevant starting state

### The idea this mission carries out

`ideas/vs-code-extension-idea-support/idea.md` is the idea the goal names, and the one idea directory in `ideas/`, which otherwise holds two hand-written drafts, `benchmark.md` and `kepala.md`, single files that are no ideas. Beside the goal it holds six free-prose sections, on what the extension should offer and on the five changes to the ideation stage, and a `## Where the idea ends` list of ten decisions left to delivery. It carries the handover mark naming this mission, with no open question under it, so by the rule in `ideas/README.md` no skill and no task edits, moves, or removes it, and it leaves whole in this mission's `Mission-finish:` commit.

### The idea document

`core/shared/idea-document.md` alone states what an idea is kept in: a directory holding one Markdown file, `idea.md`, with exactly three fixed headings, `## Goal`, `## Open questions`, and `## Where the idea ends`, in any order, everything else free prose. An open question is a `###` heading that is its Short Title alone, unique case-insensitively and kept to the open-question tool's character rules, with its text beneath it and, as `review-mission-idea` writes it, a `Samples:` line over `- ` bullets. `## Where the idea ends` holds a few sentences on where the idea ends and a list of `- ` bullets, each naming a kind of decision in general words and merged with its like by `core/shared/idea-inputs.md`; an entry carries no identifier. No tool of the plugin reads or writes an idea: the skills edit `idea.md` with the file tools, and nothing parses it. The heading `Where the idea ends` is written in `idea-document.md`, `idea-inputs.md`, four skills (`discuss-new-mission-idea`, `review-mission-idea`, `discuss-mission-idea-open-question`, `discuss-in-mission-idea-context`), `docs/workflow.md`, and `docs/skill-reference.md`, and in every host tree's rendering of the six `core/` files.

### How an idea is addressed and found

Every skill working on an existing idea takes one required leading `--idea <path>`, the idea directory's repo-relative path with its trailing slash, resolved by `core/shared/resolve-idea.md`, which matches when `<path>/idea.md` exists and otherwise stops on one fixed line that lists nothing. Nothing lists or discovers ideas: `core/shared/README.md` names an idea discovery pattern and a tool query among that rule's retired forms, and the missions tool has no query for ideas. `discuss-new-mission-idea` creates every idea at `ideas/<slug>/` under the workspace root, the slug derived from a title it chooses, while the promotion accepts any directory holding an `idea.md`. An idea was handed over exactly when the first non-blank line under its `## Open questions` heading opens with `Handed over as`, and the document holds no other statement of its status. The idea skills commit `idea.md` under subjects naming the idea's path: `Idea-opening:`, `Idea-review:`, `Idea-input:`, and `Idea-change:`.

### Opening an idea

`/discuss-new-mission-idea <idea_description>` writes and commits `ideas/<slug>/idea.md` before it asks anything, reports `Idea opened.` with `Opened at <IDEA_DIR>` beneath it, then holds a conversation asking for inputs only and commits what it settles under the same `Idea-opening:` subject. Its step 7 then shows the goal with a placement it proposes, asks one approval through the `WRAP_UP_QUESTION` slot, and on approval invokes `/promote-mission-idea-to-delivery --idea <IDEA_DIR> --at <scope>` in the same session through `WRAP_UP_INVOCATION`; its frontmatter description ends on "offering to promote it to a mission". A headless run ends on the report, or on the printed proposals, with nothing invoked. This step is the one place a mission's placement is proposed today, by the rule in `core/skills/README.md` that the scope holds the work's core, as deep as the core allows.

### The idea catch-all

`/discuss-in-mission-idea-context --idea <path> <question>` answers from the idea's document and the project, and a run that only answers changes no file. It changes something only on approval: it proposes another idea-side skill and invokes it in the session, or it shows a plan naming `Files: <IDEA_DIR>/idea.md`, asks once, carries the approved plan out, commits it under `Idea-change: <IDEA_DIR>` with a body, and ends on `Idea changed.`. It has no path that edits the document without that approval, a decision the author brings is challenged once ahead of the plan, a plan never adds an open question, and a headless run ends once the proposal or the plan is printed, with nothing changed. A failed commit stops on `Idea change not committed — the commit tool failed.`, with the tool's `Error:` line and the uncommitted path beneath it. The rule that five discuss skills ask once at wrap-up, in `core/skills/README.md`, states this behaviour.

### The idea's review and question skills

`/review-mission-idea --idea <path>` is the only skill that adds an open question to an idea; it asks nothing, runs the same headless, commits under `Idea-review:`, and reports the Short Titles still open. `/discuss-mission-idea-open-question --idea <path> <Short Title>[. <input>]` shows a question with its samples and waits, or, given text after the first `.` followed by whitespace, records that input at once, which is the one way a headless run records one; it commits under `Idea-input:` and reports each question the run changed. An idea has no answer skill, no alternatives, and no recommendation. These two skills and the catch-all each stop on a handed-over idea with one fixed line.

### Promotion and the mission's scope

`/promote-mission-idea-to-delivery --idea <path> --at <scope>` asks nothing and proposes no placement: a call without `--at` stops on `Mission not defined — no --at scope was given.`, and the scope is passed verbatim to `core/tools/define_mission.py`, whose own `--at` is required and refuses an empty, absolute, climbing, or non-existent scope. It takes the idea's `## Goal` body as the mission's goal word for word, writes the handover mark, and commits the mission and the marked idea together under `Mission-definition: <path>`. `core/skills/README.md` states the placement as a rule of this skill, a required `--at <scope>` recorded nowhere, and `ideas/README.md` relies on `--at ideas` for a mission whose core is a draft. The promotion reads neither the context file nor the project's layout today.

### Where the ideation stage is stated beside the skills

The idea skills' rules stand in `core/skills/README.md`, at 11,998 of its 12,000-byte budget, and `core/shared/README.md`, at 11,990, and the root `CLAUDE.md`, which holds the description of `gurita-vscode/`, stands at 19,998 of 20,000, so a rule added to any of them needs room made by compressing. `docs/workflow.md` and `docs/skill-reference.md` describe the stage and each idea skill for users; `docs/ways-of-using.md`, `snippets/GURITA_USAGE.md`, and `gurita-vscode/shipped_recipes.md` carry the opening and promotion lines, the latter with `--at <scope>`; and `tests/fixed_console_lines.tsv` holds a row for every fixed line of the five idea skills and of `resolve-idea.md`. A change under `core/` is rendered into `hosts/` by `uv run scripts/build_hosts.py` and committed with it, and the wrap-up question and invocation are per-host slot values under `scripts/hosts/<host>/`. No test under `tests/` or `host_tests/` exercises an idea skill beyond the fixed-lines check.

### The side-bar view

The extension's one view, **Missions** (`gurita.missions`), is a native tree drawn by `src/missionTree.ts`: the plugin notice and bootstrap offer rows while they stand, the two rows that start a mission, one row per live mission, and a collapsible **Finished missions** row. **New mission** runs the `discuss-new-mission-idea` recipe on a description typed in the input panel, and **Define mission** runs `promote-mission-idea-to-delivery` on an idea's path and a scope typed into input boxes; the extension lists no idea, so the path is typed or pasted. A mission row shows the title, the next step with two counts, and an icon for running, waiting on you, or idle, with a context menu that opens `requirements.md` or `TASKS_TODO.md` in a native editor, reveals the directory, or copies the path, and the view's badge counts the missions that wait. The window of a mission that either starting row's run defines opens by itself on the first re-read listing it.

### The mission windows

A click on a mission row opens that mission's webview panel (`gurita.mission`, `src/pane.ts` with its page script `src/webview/page.ts`), one per mission, restored after a reload through a panel serializer. Its page holds an introduction, the workflow diagram, an **Actions** list of the step's recipes and four mission-wide actions, a status area for the run, and two panes behind headers, **Open questions** and **Tasks**. The question view draws one card per question, parsed in process from `open_questions.xml` by `src/questions.ts`, with **Discuss**, **Answer**, and an **Answer with this alternative** button per alternative, each running a recipe by its fixed name with a variant dropdown beside it. A finished mission has a separate, simpler window (`gurita.finishedMission`, `src/finishedWindow.ts`) holding a summary, the completed tasks, and one action, not restored after a reload. The extension has no reader of `idea.md` and no window for an idea.

### Recipes, placeholders, and typed values

Every action the extension runs is a recipe line from `shipped_recipes.md`, the project's `gurita_recipes.md`, or the user's own file, its variants picked in dropdowns and edited in the Settings window; nine shipped button recipes are named by the skill they invoke (`BUTTON_RECIPES` in `src/recipes.ts`), two of them `discuss-new-mission-idea` and `promote-mission-idea-to-delivery`. No shipped recipe invokes `review-mission-idea`, `discuss-mission-idea-open-question`, or `discuss-in-mission-idea-context`. The known placeholders are `<path>`, `<Task Title>`, `<Short Title>`, `<Alternative Id>`, `<idea description>`, `<idea path>`, `<scope>`, `<answer text>`, `<issue description>`, `<question>`, and `<note>`; each is passed as a `GURITA_*` variable in the run's environment and never written into the line, and a variant holding an unknown placeholder is drawn as non-runnable. Typed values are asked for before a run starts (`src/typedValues.ts`), the long ones in the input panel and the rest in input boxes. A selected variant is remembered in `workspaceState` per mission path and recipe, or once per project for the rows that belong to no mission.

### Runs that belong to no mission

Every run is the bundled `runner.py` in a terminal, and a headless line is judged by the plugin's fixed console lines, bundled from `tests/fixed_console_lines.tsv`, which already hold the idea skills' rows. The extension's handling of a run is keyed by a live mission's path: only such a run is handed an end file, from which its page shows it ended, and gets a run-end notification, a last-run report, and, on a connected project, a progress file and `--remote-control`. A run for no live mission, **New mission** and **Define mission** among them, gets none of these and ends when its terminal closes. A finished mission's **Capture principles** run is held under that mission's path, so a second click while it goes starts nothing.

### What the extension reads and watches

The session's one live read is `missions.py live`, run with the bundled copy of `core/tools/missions.py`, the only plugin tool the package carries, from the top level of the git work tree holding the first workspace folder. Its file watcher covers `**/mission_*/{requirements.md,open_questions.xml,TASKS_TODO.md}` alone, beside a watch of `HEAD` and the branch refs, and every re-read redraws the tree and the open windows. Nothing reads or watches `ideas/`.

### The Discord bridge

On a project connected in the Settings window, the bridge (`src/discord*.ts`) keeps three standing channels in the project's one Discord category: the `active-missions` forum, with one silent post per live mission, its first message the status text and goal embed edited in place and its tag the mission's state; the `needs-you` text channel, with one mentioning message per open wait; and the `finished-missions` forum, with one post per mission finished since. Every keeping is drawn from the live read of the missions, and the ids of the category, channels, tags, posts, and messages are remembered in `workspaceState` with the layout's number, `LAYOUT_NUMBER`, now 2. By the rule in `CLAUDE.md` a changed layout raises that number, which rests every connected project until its **Rebuild** removes every channel in the category and makes the new layout, and no code converts a layout. The bot is asked for five permissions, the one thing taken from Discord is **End session** on a handed-over task's message, and nothing there stands for an idea.

### The extension's build, tests, and documents

The extension is TypeScript compiled by `tsc` alone, with `devDependencies` only, and every `npm` command runs through the nvm wrapper on Node 22. `npm test` runs 71 `node:test` files against a stub of the `vscode` module, a stand-in DOM for the page scripts, and in-process fakes of Discord, and the runner's pytest tests under `runner_tests/` are collected by both of the repository's pytest runs; CI runs all of them and `npm run package`. `USAGE.md` is the full reference of what the extension does, `README.md` the listing page, and the screenshots and `media/demo.gif` are re-recorded by `scripts/capture_demo.js` whenever the UI they show changes. `package.json` contributes the one view, twelve commands, and two settings, and activates on `onView:gurita.missions`, the two restorable panels, and `onStartupFinished`.

### Versions released

The plugin's `VERSION` is 2.2.0 and the extension's `package.json` version is 0.5.1, both released on 2026-11-30: the tag `2.2.0` holds no idea skill and the tag `gurita-vscode-0.5.1` no Discord module, so neither the ideation stage nor the Discord bridge has shipped in a release. The extension's harness check counts a harness whose installed plugin copy is older than the packaged `bundled/plugin_version.txt`, written from `VERSION` at build time. The plugin is released by `/release-plugin` and the extension by `/release-vscode-extension`, each on its own.

### The record and what is in flight

No other mission is live, so nothing holds `gurita-vscode/`, this mission's scope, or overlaps it; the idea skills and shared documents the goal also changes stand outside that scope, under `core/`. Eleven finished missions stood in `gurita-vscode/` and built what the sections above describe: `gurita-vscode/mission_activity-bar-view-and-per-mission/` made the side-bar tree and the per-mission windows, and `gurita-vscode/mission_discord-bridge/`, then `gurita-vscode/mission_discord-structure-overhaul/`, made the bridge and its present three-channel layout, removing every action started from Discord but **End session**. `core/skills/mission_ideation-stage/`, finished on 2026-12-15, created the five idea skills, the three shared idea documents, and the two starting rows' use of them. `core/skills/mission_question-form-wrap-ups/` introduced the approval-then-invoke wrap-up and its two slots, which the opening skill and the catch-all use.

## Decisions

### No scope on the promotion

`--at` leaves `/promote-mission-idea-to-delivery`: its one form is `/promote-mission-idea-to-delivery --idea <path>`, the scope of every mission it creates is the automatic one, and no scope can be given. Whatever follows the idea's path, an `--at <scope>` included, is not read, and the promotion goes on without a stop or a word about it, so the step that reads the scope and its fixed line `Mission not defined — no --at scope was given.` go with nothing put in their place. The mission-definition tool keeps its own required `--at`, which the skill fills with the scope it arrived at.

### A missing scope directory is created

The promotion always takes the directory the work is to live in as the mission's scope, whether or not that directory exists yet. Where it does not, it is created, with any missing parents, as part of defining the mission, and the mission's three files are its first content, landing with it in the one `Mission-definition:` commit. The promotion neither falls back to an existing ancestor nor stops because the directory is missing, so the mission-definition tool's rule that it refuses a scope that does not exist and never creates one gives way for a promotion.

### An idea's post goes with the idea

Once an idea is no longer in the checked-out tree, the Discord bridge removes its post from `development-ideas`, with whatever people wrote in it. The cases are not told apart: a removal by the mission's finish commit, a deletion by hand, and an absence after a branch switch all remove the post alike, so the bridge decides it from the tree alone, reads no git log for it, and an idea's post has no `not checked out` state as a mission's has. An idea that returns, on a switch back to its branch or a revert, gets a new post.

### The opening skill ends on its opening report

Once `/discuss-new-mission-idea` never asks to promote, an attended run ends on the report it opened on, `Idea opened.` with `Opened at <IDEA_DIR>` beneath, alone in the closing message, as a decline ends it today. It prints the same whether or not the conversation changed the document, and no new fixed line is made.

### A stated input is a new fact, an edit of the text takes a plan

For `/discuss-in-mission-idea-context` a new fact is any input about the idea the author states outright, as what they came to say, whether it adds to the document or goes against it; input on a selected entry of the decisions to be made during delivery counts too. The skill writes it with no plan and no approval wherever it bears, the `## Goal` section included, and a statement it contradicts gives way to it, as `/discuss-mission-idea-open-question` already records an input. A plan is still taken by a request about the document itself rather than about the idea: to reword, move, merge, or remove what it holds, with no new fact behind it. A fact only mentioned in passing inside a question is answered, not written.

### A direct update checks the open questions as a plan does

A direct update of `/discuss-in-mission-idea-context` carries out the whole check a plan does, in the same run and the same commit, with no approval: every open question standing is checked against the document as the new fact leaves it. One the fact gives the input for leaves the section, one whose ground shifts has its text brought in line with its Short Title and samples kept, one nothing rests on any longer leaves, and one that is now a decision moves to the list of decisions. A question is changed only with evidence, and in doubt it stays as it is.

### A commit that did not land is still reported

Not mentioning the commit covers only a commit that lands. Both lines of `/discuss-in-mission-idea-context` stay word for word: a failed commit stops the run on `Idea change not committed — the commit tool failed.` with the tool's `Error:` line and the uncommitted path beneath, and a commit that found nothing changed ends it on `Idea change not committed — the idea's document held no uncommitted change.`

### Input removes a decision entry only where it settles it

Input the author gives on an entry of the list of decisions to be made during delivery is written into the document wherever it bears. The entry leaves the list only where the input settles everything the entry names, so that no choice under it is left to delivery; where it settles a part, or only gives a criterion the mission's decisions are to be judged by, the entry stays word for word as it stood.

### Open questions stay in idea.md under a closed grammar

An idea's open questions stay under `## Open questions` in `idea.md` in the same visible shape, in no file of their own, but `core/shared/idea-document.md` states that shape as a closed grammar. The section holds only the handover mark, where one stands, and the questions. Each question is a `###` heading line holding its Short Title alone, its text, and then optionally one `Samples:` line standing alone, followed by `- ` bullets to the question's end. Lines opening at the first column with `## ` or `### ` are reserved for headings, and `Samples:` for its label, so a sample of several lines, or one that holds such a line, is written indented under its bullet. Title, text, and each sample are separate parts a reader may count on, and whatever falls outside the grammar is a form error and not a guess.

### Each idea skill rereads the form before it commits

The form the extraction needs is kept by the idea skills themselves, with no tool added. The skills keep editing `idea.md` with the file tools, and a fixed step in the shared text has each of them read the two parts, the open questions and the decision entries, again after its edit, hold them against a short list of the form's rules, and put right whatever departs, the author's hand edits included, before it commits. The check is the agent's own reading.

### A decision entry's identifier is a Short Title kept for life

The identifier of an entry of the list of decisions to be made during delivery is a phrase of a few words, unique among the entries standing in the list and matched case-insensitively, under the character rules an idea's open question's Short Title keeps to. It is given once, when the entry is made, and stays as it is while the entry's text is reworded or widened. When entries are merged, the one that stands keeps its title and the other's goes. A title is free again once its entry leaves the list.

### A decision entry is a bullet opening with its identifier

Each entry of the list of decisions to be made during delivery is one `- ` bullet that opens with its identifier, set off by one fixed mark such as bold type, and then names the kind of decision in general words, for example `- **Git integration** How a run commits, and under what subject`. No entry stands under a heading of its own.

### The list takes its new name everywhere

The rename reaches beyond the heading: the running text of the skills and the two shared idea documents, the two user pages, and the fixed outcome all take the new words. The list is "the list of decisions to be made during delivery", and the outcome of `/discuss-mission-idea-open-question` reads `moved to the decisions to be made during delivery`.

### Only ideas under the root ideas folder are listed

The extension lists exactly the directories directly under `ideas/` at the top of the git work tree that hold an `idea.md` (`ideas/*/idea.md`). An idea standing anywhere else is not listed, while the idea skills go on accepting any directory holding an `idea.md` through `--idea <path>`.

### Ideas are a group in the Missions tree

The Missions tree gains one collapsible **Ideas** row, built like the **Finished missions** row but expanded by default, its children the idea rows. It stands beneath the live mission rows and above **Finished missions**; the live mission rows stay ungrouped at the top level, and no second view is added.

### An idea's row tells four states apart

An idea's row tells apart four states: not reviewed yet, while git holds no `Idea-review:` commit naming the idea's path; open questions standing, with their count; reviewed at least once with no open question standing; and handed over. Whether the idea changed after its last review is not told.

### A handed-over idea keeps a read-only window

A handed-over idea keeps its row, marked as handed over, and a click on it opens its own idea window as for any other idea. The window says that the idea was handed over and names the mission, with a control that opens the mission's window while that mission is live. It still lists the open questions left standing and the decisions to be made during delivery, and opens `idea.md`, but holds no control that starts a run.

### The New mission row becomes New idea

The side-bar row **New mission** and its command's title become **New idea**, naming exactly what a run leaves: a new `ideas/<slug>/idea.md`. The `discuss-new-mission-idea` recipe behind it keeps its name.

### A new idea's window opens by itself without taking focus

When a run started from the side bar opens a new idea, the idea's window opens by itself once, on the first re-read that lists an idea the run did not find at its start, while the run's terminal is still open, but it opens without taking the keyboard focus, so the cursor stays in the terminal where the conversation runs. A window closed is not opened again by a later re-read, and an idea made any other way gets its row alone.

### A promoted mission's window opens by itself

A promotion started from an idea's row or window notes the live missions at its start, as a **Define mission** run does today, and the new mission's window opens as the active editor, once, on the first full re-read made while the run's terminal is open that lists the mission. Both starting places behave alike.

### The idea window shows the goal behind a control

Beside the idea's title, path, and status its window carries one **Show goal** control, as a mission's window does. It shows the whole `## Goal` section beneath them and turns into **Hide goal**, and the goal is hidden whenever the page loads. The free-prose sections are not on the page and are read in the native editor.

### The idea window offers three idea-wide actions

An idea's window carries an **Actions** list of exactly three idea-wide actions, the same at every moment of the idea's shaping: a review pass running `/review-mission-idea`, an ask action that takes a typed question or statement to `/discuss-in-mission-idea-context`, the counterpart of the mission page's **Ask in mission context**, and the promotion running `/promote-mission-idea-to-delivery`. Each runs a shipped recipe by its fixed name with a variant dropdown beside it. Recipes of the project's `gurita_recipes.md` and of the user's own file are not listed as actions of their own; they only add variants to these three.

### An open question's card carries Discuss and Give input

An open question's card in the idea window carries two controls side by side, **Discuss** and **Give input**, as a mission's question card carries **Discuss** and **Answer**: the first opens an interactive session on the Short Title alone, the second asks for the input as typed text and records it in a headless run. Nothing stands on a sample.

### The review runs headless, the catch-all interactive

The review pass ships as a headless `claude -p` line. Both lines that invoke `/discuss-in-mission-idea-context`, the free question and the input on a decision to be made during delivery, ship as interactive `claude` lines marked `# interactive`. The mode follows the skill: the one that asks nothing runs headless, and the one that converses opens a session.

### A run on an existing idea is held under the idea's path

Every run started on an existing idea, the promotion included, is held under the idea's path as a mission's run is. It is handed an end file, the idea's page draws it running and then ended, a second click while it goes starts nothing and brings its terminal forward, and the idea is released the moment the end file stands, its terminal still open or not. A run holding a headless line notifies its end when the idea's window is not in view, the button opening that window, and a run of one interactive line alone notifies nothing. The last-run report says only how the run ended: finished, or stopped, with the recipe line and its skill. A run that opens a new idea has no idea path when it starts, so it stays a run that belongs to nothing.

### An uncommitted idea.md is not shown

The extension neither reads nor shows that an idea's `idea.md` holds an uncommitted change: it shows no notice, refuses no run, and offers no control that commits the edit. Every run of the idea starts as on a clean document, and the next skill run that commits takes the hand edit into its own commit.

### An idea's window is restored with its place

Every idea window open before a restart or a window reload comes back in the editor group and tab position it held, through a panel serializer for its own view type. Its page saves the idea's path and the user's place in it, the sub tab and the open question or decision shown, in the webview state, and is redrawn from a fresh read of the idea at that place. A window whose saved state cannot be read, or whose idea already has a window open, is closed. One whose idea is no longer found stays open on a notice saying so, as a mission window does for a mission no longer live.

### Each part of an idea document fails alone

The extension reads an idea's goal, its open questions, and its decisions to be made during delivery as three separate parts, as a mission's three files are read. A departure in one part replaces that part alone: its slot in the row, where the row shows it, reads `?` with the cause in the hover text, and in the window its pane holds a notice naming the file and the departure, while the other parts are drawn and can be acted on as usual. Two questions under one Short Title fail the whole open questions part, an entry with no identifier the whole decisions part, and a missing goal the goal alone. An absent open questions or decisions section is an empty part and no departure. A fault that cannot be tied to one part, such as a merge-conflict marker, fails all three.

### Development-ideas is a forum in the existing category

`development-ideas` is a fourth standing channel: a Discord forum in the project's one category, beside `active-missions`, `needs-you`, and `finished-missions`, holding one forum post per idea. "Category" in the idea's document is read as an everyday word for a place.

### An idea's post holds its status and question count

The bridge's message in an idea's post mirrors a mission's: a status text giving the idea's state in words and the count of its open questions, with the goal in an embed and the link to `idea.md`, or its path, beneath. It has no step and no task count, which an idea does not have, and it names no question.

### A handed-over idea's post is kept and marked

The idea's post in `development-ideas` stands for as long as the idea's directory does, and at the handover the bridge edits its own first message in place, once, to say that the idea was handed over and to name the mission by the path the handover mark in `idea.md` holds. Nothing people wrote is touched, and an idea already handed over when the project is connected or its layout rebuilt gets its post in this marked form.

### Adding development-ideas raises the layout number

Adding `development-ideas` counts as a changed layout: `LAYOUT_NUMBER` becomes 3. Every project connected under 2 rests, with the notification and the Connection row the extension already shows for an earlier layout, until its user clicks **Rebuild**, which clears the category and makes every standing channel anew, `development-ideas` among them.

### Development-ideas is closed to new posts

`development-ideas` is created the way `active-missions` is: its creating request denies Send Messages to everyone and allows it to the bot, so only the bridge starts a post. Send Messages in Threads stays as the category has it, so people can write beneath an idea's post. Where Discord refuses the added overwrites, the channel is made under the category's overwrites alone and stays open, as for the two closed channels today.

### A stated decision is challenged before it is written

Every decision the author states to `/discuss-in-mission-idea-context` is challenged before anything is written, a direct update included: the skill says what problem or want the decision appears to serve, or that it agrees with what the idea already says, and ends its turn there. The author's reply keeping the decision has it written as made, with the reason given; a reply taking the way back has what they then say written instead. A headless run ends once the challenge is printed, with nothing written and nothing committed.

### A direct update reports only the questions it changed

The closing message of a direct update is `Idea changed.` alone where the update only wrote the fact. Where it also changed open questions, one line for each stands beneath, in the form `/discuss-mission-idea-open-question` prints: `<Short Title> — <outcome>: <why>`. The written statement itself is never reported.

### The priming part names the entry by its identifier

The priming part is a short piece of prose naming the entry by its identifier, such as `On the decision <identifier>:`, in no required wording; it carries neither the entry's text nor what the skill is to do with the input. `/discuss-in-mission-idea-context` defines no form and no argument for it, but its text does state a case for it: whenever what it is given names an entry of the list by its identifier and gives input on it, however worded, the input is handled as the skill says input on an entry is.

### The renamed section keeps its opening sentences

The sentences stay where they are: the section renamed `## Decisions to be made during delivery` opens with the same few general sentences, on what kind of thing the idea holds and what kind is its mission's, and the list of decisions follows beneath. `core/shared/idea-document.md` goes on stating that the section holds two things, the line and the list, and only the heading changes.

### The extension's own code finds and reads ideas

The code that finds the project's ideas and extracts an idea's parts lives in the extension's own TypeScript under `gurita-vscode/src/`: one module finds the ideas from the work tree, and an in-process parser reads each `idea.md` into its title, goal, open questions, decision entries, and handover mark. Nothing under `core/tools/` reads an idea, and nothing new is bundled.

### An idea waits only on a stopped run

An idea waits on the user in one state: a run of it stopped, none is going, and the stopped run's terminal is still open. Its row then shows the bell and it counts in the view's badge, as a mission does in the same state. Open questions standing are no wait, however many there are.

### The Define mission row goes

The **Define mission** row and its `gurita.defineMission` command are removed. A promotion is started only from a listed idea, by a control on its row or in its window, which fills `<idea path>` itself, so nothing is typed. The row that runs the `discuss-new-mission-idea` recipe is the one starting row left, and the variant of the `promote-mission-idea-to-delivery` recipe is chosen where the promotion's control stands.

### No recipe chains a review pass

No shipped recipe chains a review pass behind another idea step. `/review-mission-idea` is a recipe of one line, started by the user: once the idea is opened, and again whenever they have given the inputs they want to give. The opening and every recording of an input stay recipes of one line each.

### A promotion starts at once beside a standing notice

A click on the control that promotes an idea starts the run straight away, with no question asked. While open questions stand, a display-only line beside the control says beforehand how many there are and that a promotion leaves them unanswered; with none standing, no such line is shown.

### An idea's post carries one tag for its document's state

Each post in `development-ideas` carries exactly one tag for the state its idea's document is in: open questions standing, no open question standing, or handed over. The bridge reads the state from `idea.md` and sets the tag only when the state changes, in the same way as in `active-missions`: ordinary tags made with the forum, a missing one added at setup, and a tag changed by hand left until the next change of state. Whether a run is going is not shown by the tag.

### An existing idea's interactive sessions run for Remote Control

On a connected project, every interactive `claude` session of a run started on an idea that already exists, such as a discussion of one of its open questions, is started for Remote Control, named by the idea's title and the action as a mission's is. Its way in is drawn in the bridge's message on the idea's post while the session is open, and taken out when it is left. The conversation that opens a new idea, which starts with no idea to belong to, runs as on a project not connected.

### The priming part's words stand in the recipe line

The priming part's words stand literally in the prompt of a recipe line in `shipped_recipes.md`, before the placeholder for what the user typed. Placeholders carry only plain values: the idea's path, whatever the page supplies of the selected entry, and the typed input. The words are edited like the rest of the line, in the Settings window or in a project or own recipe file, and nothing checks them.

### An idea opens an inbox wait only on a stopped run

An idea opens a wait in the `needs-you` channel in one case: a run started for it stopped and its terminal is still open. The message is the one a mission's stopped run gets, with the mention, what stopped and where, and the line it ended on, and it is removed once the terminal is closed or another run of the idea starts. Open questions standing in the idea open no wait.

### The promotion reads the scope out of the project when it runs

`/promote-mission-idea-to-delivery` works the mission's scope out itself on every run, from its own reading made at the handover. It reads the whole idea, the context file with what that file directs it to read, and the project's layout, and applies the placement rule that stands today in the closing step of `/discuss-new-mission-idea`: the one directory holding the core of the work, as deep as the core allows, the root only when the core is the project itself. No earlier idea skill works out a placement, and none is written into `idea.md`.

### The row's first state reads as no review recorded

A review pass that changed nothing is not told as a review, and nothing new is recorded for it: `/review-mission-idea` goes on committing only when its pass changed `idea.md`. Instead the words of the first state of an idea's row change to what git can vouch for: while git holds no `Idea-review:` commit naming the idea's path, the row reads along the lines of no review recorded, and its hover text says that a pass that found nothing to raise or list leaves no record. The state is still told from the missing `Idea-review:` commit alone.

### An idea's title is its opening heading, else its path

`core/shared/idea-document.md` states that `idea.md` opens with one `# ` heading holding the idea's title, above every `## ` section, and that no skill removes it. The extension reads the first `# ` heading standing before the first `## ` heading as the title, and ignores any other. Where none stands there, or it is blank, the idea's path stands for the title on its row, in its window, and in its Remote Control sessions, with no departure told.

### A skill's second recipe takes a hyphenated suffix

On each of the two skills the idea window runs two recipes of, the line that takes no prepared input keeps the bare skill name, and the second recipe adds a hyphenated suffix saying what it carries. The four recipes ship under the fixed names `discuss-mission-idea-open-question` behind **Discuss**, `discuss-mission-idea-open-question-with-input` behind **Give input**, `discuss-in-mission-idea-context` for the free question, and `discuss-in-mission-idea-context-on-decision` for input on a decision to be made during delivery.

## Out of Scope

