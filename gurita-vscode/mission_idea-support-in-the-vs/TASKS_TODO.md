# TASKS TODO

## Rename The Idea Decisions Section Everywhere

Rename the section `## Where the idea ends` of an idea's document to `## Decisions to be made during delivery` wherever it is written: `core/shared/idea-document.md`, `core/shared/idea-inputs.md`, the idea skills, `docs/workflow.md`, and `docs/skill-reference.md`, the running text naming "the list of decisions to be made during delivery", the outcome of `/discuss-mission-idea-open-question` reading `moved to the decisions to be made during delivery`, and the section keeping its opening sentences above the list. The goal renames the section and the extension's reader is built on the new heading, while the handed-over `ideas/vs-code-extension-idea-support/idea.md` stays untouched. Verified when the old heading and "decisions left to delivery" stand in no tracked file but that idea and this mission's directory, `uv run scripts/build_hosts.py --check` passes, and both pytest runs pass.

---

## Give Each Decision Entry An Identifier

Have `core/shared/idea-document.md` state, and every idea skill that writes the list of decisions to be made during delivery follow, that each entry is one `- ` bullet opening with its identifier in bold type and then naming the kind of decision in general words, as in `- **Git integration** How a run commits, and under what subject`, with no entry under a heading of its own. The identifier is a phrase of a few words under the Short Title character rules of an idea's open question, unique among the standing entries and matched case-insensitively, given once when the entry is made and kept while its text is reworded or widened, the standing entry keeping its title when two are merged and a title being free again once its entry leaves; the extension lists entries by it and input on a selected entry names it. Verified by the rendered shared documents and skills stating that one form and its lifetime rules, with the drift gate and both pytest runs passing.

---

## State The Idea Document Closed Grammar

Have `core/shared/idea-document.md` state the `## Open questions` section as a closed grammar, in the same visible shape and in no file of its own: it holds only the handover mark, where one stands, and the questions, each a `###` heading line holding its Short Title alone, its text, and then optionally one `Samples:` line standing alone followed by `- ` bullets to the question's end, lines opening at the first column with `## ` or `### ` being reserved for headings and `Samples:` for its label, so a sample of several lines, or one holding such a line, is written indented under its bullet. The same document states that `idea.md` opens with one `# ` heading holding the idea's title, above every `## ` section, which no skill removes, and the skills that open an idea and write its questions follow both, because the extension's reader counts on title, text, and each sample as separate parts and takes whatever falls outside the grammar as a form error. Verified by the rendered document and skills stating the grammar and the title heading, with the drift gate and both pytest runs passing.

---

## Reread The Idea Form Before Committing

Add one fixed step to the shared idea text that each idea skill follows after its edit of `idea.md` and before its commit: read the two parts, the open questions and the decision entries, again, hold them against a short list of the form's rules, and put right whatever departs, the author's hand edits included. No tool is added and the check is the agent's own reading; it is what keeps the form the extension extracts from. Verified by the step standing once in the shared text and being followed ahead of the commit in every idea skill of the rendered trees, with the drift gate and both pytest runs passing.

---

## Create A Missing Scope In The Definition Tool

Change `core/tools/define_mission.py` so that a scope directory that does not exist yet is created, with any missing parents, as part of defining the mission, the mission's three files being its first content, instead of being refused; `--at` stays required and the empty, absolute, and climbing refusals stay. The promotion is to take the directory the work will live in as the scope whether or not it exists, falling back to no ancestor. Verified by the tool's tests defining a mission in a missing nested scope under both pytest runs, with its `--help`, its docstring, and its rule in `core/tools/README.md` saying the same and the host trees rebuilt.

---

## Let The Promotion Work Out The Scope

Rewrite `/promote-mission-idea-to-delivery` to the one form `/promote-mission-idea-to-delivery --idea <path>`: on every run it works the mission's scope out itself, reading the whole idea, the context file with what that file directs it to read, and the project's layout, and applying the placement rule that stands today in the closing step of `/discuss-new-mission-idea` (the one directory holding the core of the work, as deep as the core allows, the root only when the core is the project itself, whether or not that directory exists yet), then fills the definition tool's `--at` with it. Whatever follows the idea's path, an `--at <scope>` included, is not read and not remarked on, and the step that read the scope goes with its fixed line `Mission not defined — no --at scope was given.` and nothing in its place. Every statement of the old form follows in the same change (the fixed-lines file, the skill's rule in `core/skills/README.md`, the user pages, the snippets, the contributor texts, the `--at ideas` rule of `ideas/README.md`, and the extension's shipped recipe, usage reference, and scope prompt), verified by no promotion line carrying `--at` outside the tool call, the drift gate, both pytest runs, and `npm test`.

---

## End The Opening Skill On Its Report

Remove from `/discuss-new-mission-idea` the closing step that proposes a placement, asks for approval, and invokes the promotion, so the skill never asks to promote and works out no placement: an attended run ends on `Idea opened.` with `Opened at <IDEA_DIR>` beneath, alone in the closing message, whether or not the conversation changed the document, and no new fixed line is made. Its frontmatter description, the wrap-up rule in `core/skills/README.md`, and the user pages drop the offer with it. Verified by the rendered skill holding no promotion invocation, wrap-up slot, or placement proposal, with the drift gate and both pytest runs passing.

---

## Write New Facts Directly In The Idea Catch-All

Give `/discuss-in-mission-idea-context` a direct update: any input about the idea the author states outright, as what they came to say, is written with no plan and no approval wherever it bears, the `## Goal` section included, a statement it contradicts giving way, while a request to reword, move, merge, or remove what the document holds still takes a plan and a fact only mentioned in passing inside a question is answered, not written. A direct update carries out the plan's whole open-question check in the same run and commit, every stated decision is first challenged with the turn ending there (a headless run ending once the challenge is printed, nothing written or committed) and then written as the author's reply leaves it, and every change, direct or planned, is committed with the commit neither asked about nor mentioned. Its closing message is `Idea changed.` alone, or with one `<Short Title> — <outcome>: <why>` line beneath for each open question it changed, and both `Idea change not committed —` lines stay word for word; verified by the rendered skill, its rule in `core/skills/README.md`, and the user pages stating this, with the drift gate and both pytest runs passing.

---

## Take Input On A Decision Entry

State in `/discuss-in-mission-idea-context` the case of input on an entry of the list of decisions to be made during delivery: whenever what it is given names an entry by its identifier and gives input on it, however worded, as in a priming part like `On the decision <identifier>:`, for which the skill defines no form and no argument, the input is handled as a new fact and written wherever it bears. The entry leaves the list only where the input settles everything the entry names, and stays word for word where it settles a part or only gives a criterion; this is what the extension's input on a selected decision invokes. Verified by the rendered skill stating the case and the entry's two outcomes, with the drift gate and both pytest runs passing.

---

## Parse An Idea Document In Process

Add to the extension's own TypeScript under `gurita-vscode/src/` an in-process parser that reads one `idea.md` into its title, goal, open questions, decision entries, and handover mark by the form `core/shared/idea-document.md` states, the title being the first `# ` heading standing before the first `## ` heading and every other one ignored. The goal, the open questions, and the decisions to be made during delivery are read as three parts that fail alone, each failure naming the file and the departure: two questions under one Short Title fail the whole open questions part, an entry with no identifier the whole decisions part, a missing goal the goal alone, an absent open questions or decisions section is an empty part and no departure, and a fault tied to no one part, such as a merge-conflict marker, fails all three. Every idea surface draws from it, nothing under `core/tools/` reads an idea, and nothing new is bundled; verified by `node:test` unit tests over sample documents, every departure among them, under `npm test`.

---

## Find The Project Ideas On Every Re-Read

Add a module that finds the project's ideas from the work tree, exactly the directories directly under `ideas/` at the top of the git work tree that hold an `idea.md` (`ideas/*/idea.md`), and have the session's read keep each with its parsed parts, its title (its path standing for a missing or blank one, with no departure told), and its state: no review recorded while git holds no `Idea-review:` commit naming the idea's path, open questions standing with their count, reviewed with no open question standing, or handed over. The file watcher covers those documents, so an idea made, changed, or removed is re-read and redrawn, and an uncommitted change to an `idea.md` is neither read nor shown. The tree, the idea windows, and the Discord bridge all draw from this read; verified by unit tests of the finder, the four states, and the refresh under `npm test`, with `USAGE.md` saying what is read and watched.

---

## Ship The Idea Recipes

Add five recipes of one line each to `gurita-vscode/shipped_recipes.md`, run by their fixed names: `review-mission-idea` as a headless `claude -p` line, `discuss-mission-idea-open-question` as an interactive line on the Short Title alone, `discuss-mission-idea-open-question-with-input` as a headless line recording the typed input, and `discuss-in-mission-idea-context` and `discuss-in-mission-idea-context-on-decision` as interactive `claude` lines marked `# interactive`, the last holding the priming words literally in its prompt, such as `On the decision <identifier>:`, before the placeholder for what the user typed. Placeholders carry only plain values (the idea's path, the selected entry's identifier, the typed input), the new ones joining the known placeholders with their `GURITA_*` variables and typed-value prompts, and no shipped recipe chains a review pass behind another idea step. The idea window's controls run these; verified by the recipe reader's tests finding each new recipe runnable under `npm test`, with `USAGE.md` listing them.

---

## Hold An Idea Run Under Its Path

Extend the extension's runs so that every run started on an existing idea, the promotion included, is held under the idea's path as a mission's run is: it is handed an end file, a second start while it goes starts nothing and brings its terminal forward, and the idea is released the moment the end file stands, its terminal still open or not. A run holding a headless line notifies its end when the idea's window is not in view, the button opening that window, a run of one interactive line alone notifies nothing, and the last-run report says only how the run ended, finished or stopped, with the recipe line and its skill; an idea waits on the user in one state alone, a run of it stopped, none going, and the stopped run's terminal still open, and a run that opens a new idea stays a run that belongs to nothing. The idea rows, windows, and Discord waits read this; verified by run tests against the `vscode` stub under `npm test`, with `USAGE.md` describing an idea's runs.

---

## List Ideas In The Missions Tree

Add to the Missions tree one collapsible **Ideas** row, built like the **Finished missions** row but expanded by default, beneath the live mission rows and above **Finished missions**, its children one row per found idea; the live mission rows stay ungrouped at the top level and no second view is added. An idea's row tells its state apart (no review recorded, its hover text saying that a pass that found nothing to raise or list leaves no record; open questions standing, with their count; reviewed at least once with none standing; handed over), draws a part that did not read as `?` with the cause in the hover text, and shows the running icon while its run goes and the bell while it waits, a waiting idea counting in the view's badge. Verified by tree tests against the tree stand-in under `npm test`, with `USAGE.md` describing the group and its rows.

---

## Open An Idea In Its Own Window

Add the idea window, a webview panel of its own view type, one per idea, opened or revealed by a click on the idea's row: it carries the idea's title, path, and status, one **Show goal** control that shows the whole `## Goal` section beneath them and turns into **Hide goal** (the goal hidden whenever the page loads), the open questions as cards and, in a sub tab of its own beside them, the decisions to be made during delivery with one of them selectable, and a control that opens `idea.md` in a native VS Code editor, the free-prose sections staying off the page. A part that did not read is replaced in its pane by a notice naming the file and the departure while the other parts are drawn, and a handed-over idea's window says the idea was handed over and names the mission, with a control that opens the mission's window while that mission is live, still listing the open questions and decisions left standing. Verified by window and page-script tests against the `vscode` stub and the stand-in DOM under `npm test`, with `USAGE.md` describing the window.

---

## Run Idea Actions From Row And Window

Wire the idea window's controls to the shipped recipes by their fixed names, each with a variant dropdown beside it and the idea's path filled in so nothing but the input is typed: an **Actions** list of exactly three idea-wide actions (the review pass, an ask action taking a typed question or statement to `/discuss-in-mission-idea-context`, and the promotion), **Discuss** and **Give input** side by side on each open question's card with nothing on a sample, and a button giving typed input on the selected decision through `discuss-in-mission-idea-context-on-decision`; recipes of the project's and the user's own file only add variants to these. The promotion also stands as a control on the idea's row with its variant chosen there, starts at once with no question, and has beside its control a display-only line saying how many open questions stand and that a promotion leaves them unanswered, shown only while any stand. The page draws the idea's run running and then ended, no run is refused and no notice shown for an uncommitted `idea.md`, and a handed-over idea's row and window hold no control that starts a run; verified by page, window, and tree tests under `npm test`, with `USAGE.md` describing each control.

---

## Replace The Starting Rows With New Idea

Rename the side-bar row **New mission** and its command's title to **New idea**, the `discuss-new-mission-idea` recipe behind it keeping its name, and remove the **Define mission** row together with its `gurita.defineMission` command, so that the one starting row left opens an idea and a promotion is started only from a listed idea. Verified by the manifest and the tree tests holding that one starting row under `npm test`, with `USAGE.md` describing it.

---

## Restore Idea Windows With Their Place

Register a panel serializer for the idea window's view type, with its activation event, so every idea window open before a restart or a window reload comes back in the editor group and tab position it held: its page saves the idea's path and the user's place, the sub tab and the open question or decision shown, in the webview state, and is redrawn from a fresh read of the idea at that place. A window whose saved state cannot be read, or whose idea already has a window open, is closed, and one whose idea is no longer found stays open on a notice saying so, as a mission window does for a mission no longer live. Verified by restore tests against the `vscode` stub under `npm test`, with `USAGE.md` describing the restore.

---

## Open New Idea And Promoted Mission Windows

Open a window by itself after the run that made its subject: a run started from the side bar that opens a new idea notes the ideas found at its start, and the new idea's window opens once, without taking the keyboard focus, on the first re-read that lists an idea beyond them while the run's terminal is still open, a window closed never being opened again by a later re-read and an idea made any other way getting its row alone. A promotion started from an idea's row or window notes the live missions at its start, and the new mission's window opens as the active editor, once, on the first full re-read made while the run's terminal is open that lists the mission, both starting places behaving alike. Verified by tests of both paths against the `vscode` stub under `npm test`, with `USAGE.md` describing them.

---

## Add The Development-Ideas Forum To The Layout

Add `development-ideas` to the Discord layout as a fourth standing channel, a forum in the project's one category beside `active-missions`, `needs-you`, and `finished-missions`, created the way `active-missions` is: its creating request denies Send Messages to everyone and allows it to the bot, Send Messages in Threads stays as the category has it, and where Discord refuses the added overwrites the channel is made under the category's overwrites alone and stays open. The forum is made with one ordinary tag per state of an idea's document (open questions standing, no open question standing, handed over), a missing one added at setup, and `LAYOUT_NUMBER` becomes 3, so every project connected under 2 rests, with the notification and the Connection row already shown for an earlier layout, until its **Rebuild** clears the category and makes every standing channel anew. Verified by the setup, standing-channel, rebuild, and resting tests against the in-process Discord fakes under `npm test`, with `USAGE.md` describing the layout.

---

## Keep A Post Per Idea On Discord

Have the bridge's keeping hold one forum post per listed idea in `development-ideas`, its first message mirroring a mission's: a status text giving the idea's state in words and the count of its open questions, the goal in an embed, and the link to `idea.md`, or its path, beneath, with no step, no task count, and no question named, and its one tag read from `idea.md` and set only when the state changes, a tag changed by hand left until the next change. At the handover the bridge edits its own first message in place, once, to say the idea was handed over and to name the mission by the path the handover mark holds, touching nothing people wrote, and an idea already handed over when the project is connected or rebuilt gets its post in that marked form. Once an idea is no longer in the checked-out tree its post is removed with whatever people wrote in it, decided from the tree alone with no git log read and no `not checked out` state, and an idea that returns gets a new post; verified by keeping tests against the Discord fakes under `npm test`, with `USAGE.md` describing the posts.

---

## Show Idea Sessions And Stops On Discord

On a connected project, start every interactive `claude` session of a run on an idea that already exists for Remote Control, named by the idea's title and the action as a mission's is, draw its way in on the bridge's message in the idea's post while the session is open, and take it out when the session is left. Open a wait in `needs-you` for an idea in one case alone, a run started for it stopped with its terminal still open: the message a mission's stopped run gets, with the mention, what stopped and where, and the line it ended on, removed once the terminal is closed or another run of the idea starts, open questions standing opening no wait. The conversation that opens a new idea runs as on a project not connected, as does every run of a project that is not; verified by the bridge tests against the Discord fakes under `npm test` and the runner tests with a stand-in `claude` on `PATH` under both pytest runs, with `USAGE.md` describing both.

---

## Update The Listing README And Captures

Bring the extension's listing page in line with idea support: `gurita-vscode/README.md` names the ideas group, the idea window, and the `development-ideas` posts, and `media/demo.gif` with the three screenshots is recorded again by `gurita-vscode/scripts/capture_demo.js`, the script adjusted where the changed side bar needs it, since the captures are re-recorded whenever the UI they show changes. Verified by one successful run of the script writing the four files together, the side-bar still showing the **New idea** row and the **Ideas** group, and the README's text matching what the extension now does.

---
