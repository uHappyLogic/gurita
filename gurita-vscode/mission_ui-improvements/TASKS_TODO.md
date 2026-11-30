# TASKS TODO

## Retry A Stopped Chain Line Once

In `gurita-vscode/runner.py`, run every headless chain line that stops, on a fixed stop line or on a print holding no fixed line, once more exactly as the recipe wrote it, in a fresh session and never by resuming the stopped one, the second run's print teed and checked as the first's and the chain going on only if it ends on a success or no-op line; this is the automatic retry draft entry 3 asks for. The retry stands inside the one composed chain script, as a second copy of the line's tee-and-check group run only when the first check fails, so `runner.py` never reads the line's harness, flags, or session, and no line is run a third time. Verified by a runner test under `gurita-vscode/runner_tests/` driving a line that stops once and then succeeds and one that stops twice, with both pytest runs passing and `gurita-vscode/USAGE.md` describing the retry.

---

## Gap-Check The Alternatives Pass In Chains

After a checked `provide-alternatives-to-all-open-questions` chain line ends on a success or no-op line, have `runner.py`'s check step read the mission's `open_questions.xml` itself with the standard library, the path taken from the line's `--mission` argument, and count any `<open-question>` block holding no `<alternative>` as a failed check, so the line gets its one retry (draft entry 3). A gap still standing after the retry stops the chain exactly as a stop line does: the run reports `Chain stopped at recipe line N of M` with the questions still lacking alternatives as what the line ended on, no later line runs, the terminal waits for a keypress, and the runner exits 1; only this skill's line is gap-checked, in every recipe and on every harness, and nothing under `core/` or in `tests/fixed_console_lines.tsv` changes. Verified by runner tests covering a gap the retry closes, a gap left after it, and a pass leaving none on `Alternatives embedded.` and on a no-op line, with both pytest runs passing and `gurita-vscode/USAGE.md` following.

---

## Write A Run End Signal File

Give the runner's `chain`, `loop`, and `assign` commands one new end signal in the form `--finished-file`, `--result-file`, and `--session-file` already take: a file named on the command line that the runner writes, whole and at once, on every end, finished or stopped, before its report and before `Press any key to close this terminal.`, holding the outcome and, for a stopped chain, the recipe line's number of the total and that line's skill. It is the channel through which the extension's status area and run-end notifications of this mission learn how a run ended without waiting for its terminal to close. Verified by runner tests reading the file after a finished and a stopped run of each command and after a run handed no such option, with both pytest runs passing and the runner section of `gurita-vscode/USAGE.md` describing the option.

---

## Rename The Shipped Action Recipes

Rename the six shipped recipes of `gurita-vscode/shipped_recipes.md`, in today's order from `First run` to `Finish mission`, to `Review requirements`, `Approve picks and review again`, `Derive tasks`, `Derive and complete tasks`, `Complete tasks`, and `Finish mission`, the `TASK_RUN_RECIPE` and `PREPARE_AND_EXECUTE_RECIPE` constants in `recipes.ts` taking the new names, and restate in each recipe's `Description:` note what the short name leaves out: the chain's full sequence, the starting-state exploration, the recording of standing recommendations before deriving, and the auto-assign step (draft entry 6). No alias, no button label apart from the recipe's name, and no migration is added, and `gurita-vscode/USAGE.md` states per renamed recipe that nothing stored or selected under the old name is carried over and that what the user keeps is moved by hand in the Settings window, as it already does for `Requirements iteration`. Verified by `npm test` passing with every source, test, script, and document under `gurita-vscode/` naming a recipe by its new name, the old names standing only in those `USAGE.md` statements.

---

## Move Mission-Wide Buttons Into The Actions List

On the mission page, give each of `Pause execution`, `New task`, `Ask in mission context`, and `Auto-assign` a row of its own beneath the step's recipe rows in the Actions list, in the recipe rows' design: its button, its dropdown where it has one (`New task` and `Ask in mission context`), and a note to its right, completing the button-plus-note-per-row design of draft entry 6. The three new notes are fixed text the page carries, `Pause execution` keeps its pending-pause line in place of its note, `Auto-assign`'s note says why it is disabled while no `task_assignment_guideline.md` stands, and the `controls mission-actions` row in `src/webview/page.ts` goes. Verified by page tests pinning the four rows, their notes, and the pending-pause line, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Correct The Review Round And Running Stage

Correct the step choice of `src/workflow.ts` so a mission's first review round is behind it once git holds one `Requirements-review: <path>` commit, a question lacking alternatives or a pick then filling `additional review round`, and so that while a run the extension started goes the diagram fills the block the running recipe's `Stage:` line declares, kept in memory beside the run's terminal, the review commit count alone deciding once no run goes (draft entry 7). `nextStep` otherwise stays as it stands for a started mission: a review round is filled while a question lacks alternatives or a pick whatever its tasks, every question picked fills `derive tasks`, an open question outranks a remaining task, and `follow up tasks` is never filled. Verified by workflow tests pinning each case, the diagram, the page's recipe list, and the side-bar row's step all following the one choice, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## List The First Review Chain Only Once

List the `Review requirements` recipe, the former `First run`, on a mission page only while git holds no `Starting-state: <path>` commit for the mission reachable from `HEAD`, read beside the `Requirements-review:` count in `src/workflow.ts` by a `git log --grep` on the marker, so the chain is offered only while no first run was made (draft entry 4). Any such commit counts whoever made it, the extension and the runner record nothing new, a starting-state line that committed nothing leaves the recipe listed to be run again whole, and a run that stopped on a later line leaves its rest to `Approve picks and review again`. Verified by tests pinning the page's list with and without the commit, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Mark Passed Steps In The Workflow Diagram

Draw the steps the workflow diagram has already passed, the blocks before the filled one, muted with a check, so progress reads at a glance and not only the step to run next (draft entry 13). An optional block keeps the look of a step to come while the page still offers it: `additional review round` is marked only from `execute tasks` on, with the check when two or more review commits stand and as skipped otherwise, `follow up tasks` is never marked, and no new git read is made. Verified by page tests pinning every block's look for each filled step, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Name The Run In A Status Area

Turn the run indicator beneath the workflow diagram into the mission page's one status area, reworked visually so it is easy to spot: while a run goes its headline names the run's recipe, its variant, and the clock since the action's start, adds during a task run the title of the task in flight, taken from the session file's last report, and carries a `Show terminal` control bringing the run's terminal forward (draft entries 12, 14, and 15). The headline sticks to the top edge once scrolled past (`position: sticky; top: 0` with an opaque background), the area holds run messages only, the two stop notices staying beneath it as their own bordered column and Auto-assign's result notice beneath the **Remaining tasks** heading, and the extension keeps the recipe, variant, and start time in memory beside the run's terminal. Verified by tests pinning the posted run line and the control's effect, with `npm test` passing and `gurita-vscode/USAGE.md` following, its statement that no control brings the terminal forward reversed.

---

## Treat A Run As Ended At Its Signal

Hand every run the extension starts for a mission the runner's end-signal file, look for it with the polling `watchFile` in `runs.ts` already runs, and show the run as ended on the page the moment the file stands: the run's clock stops, the diagram stops pulsing and falls back to the step the review commit count decides, and every action button is enabled while the run's terminal still waits on its keypress, a finished run with `gurita.autoCloseFinishedRuns` off included. The in-memory note is split in two, the mission released from its held run at the signal while the terminal stays noted until it closes, and a new run of that mission started meanwhile disposes of that terminal first. Verified by tests pinning the page's posts at the signal, at the terminal's close, and at a new run over a waiting terminal, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Report The Last Run In The Status Area

Once a run has ended, have the status area say what it did (draft entry 12): a sticky headline saying whether the run finished or stopped, for a stopped chain the recipe line's number of the total and that line's skill, with a count of the questions it answered, such as `Finished · answered 12 questions`, and directly beneath it, in the page's normal flow, every `Answered:` line in full, such as `Answered: Data file format → CSV`. The extension notes the repository's HEAD when a run starts and reads the commits made since whose subject opens with `Recommendation-answer:`, `Alternative-answer:`, or `Manual-answer:`, the Short Title being the rest of the subject and the short answer the alternative id opening the body before its ` — `, or for a typed answer the body's opening cut to its first sentence or a fixed length; the message is kept in memory by mission path, posted with every page, and cleared when the mission's next run starts. Verified by tests pinning the commit read and the message across a window closed and opened again and a next run, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Notify When A Mission Run Ends

Show a notification the moment a run's end-signal file stands, saying whether the run finished or stopped and offering an `Open mission` action, whenever at that moment the mission's window is not the active editor or the VS Code window is not focused (`vscode.window.state.focused` is false), so the page no longer has to be watched (draft entry 16). Every run of a mission holding a headless line notifies, every recipe chain, the task run, Auto-assign, `Derive and complete tasks` once, at its end or at the step that stopped, and the question card's typed answer and answer with an alternative, while the runs of one interactive line alone, **New mission**, **Define mission**, and the runs belonging to no live mission notify nothing; the terminal's later close adds no second notification, and a run whose terminal is closed before the file stands gets none. Verified by tests against the `vscode` stub pinning when the notification shows, its text, and its action, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Compact The Side-Bar Row Descriptions

Make the side-bar rows' descriptions fit a side bar of normal width (draft entry 18): a mission row's description names its step by a shortened name out of a compact `STEP_NAMES` (such as `Review`, `Review 2+`, `Derive`, `Execute`, `Finish`) followed by the two counts in a compact form, such as `Derive · 3 Q · 2 T`, and a mission-starting row's and the bootstrap offer row's show only the selected variant's model and effort, such as `fable · xhigh` or `sonnet · medium`, a variant whose lines carry neither still described by its name. The starting rows' hover text gains a line naming the harness, model, and effort in full above the variant's lines, and the **Choose Variant** QuickPick keeps the full three-value form. Verified by row tests pinning the descriptions and hover texts, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Show Waiting Missions In The Side Bar

Give a mission row an icon of its own, such as `bell-dot`, while the mission waits on the user, apart from the steady mission icon while idle and `loading~spin` while its run goes, and give the `gurita.missions` view a badge counting the missions that wait (draft entry 19). A mission waits in exactly two states: recommendations standing to be approved, every open question carrying a pick at the `derive tasks` step with questions still open, and a run that stopped, from the moment it stops until its terminal is closed, held only in the extension's in-memory note; every other state is merely idle, a mission no run can start for included. Verified by tree tests pinning the icon and the badge count in each waiting and idle state, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Add A Context Menu To Mission Rows

Give the side-bar view's mission rows a context menu of four actions, open the mission's `requirements.md`, open its `TASKS_TODO.md`, reveal the mission in the Explorer, and copy the mission's path, where today only the rows that start a mission have one (draft entry 20). The rows gain a `contextValue` and the manifest's `view/item/context` menu their entries. Verified by tests pinning each command against the `vscode` stub and the manifest's entries, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Open A Window For A Newly Defined Mission

Open a mission's window by itself for a mission made by either of the extension's two defining runs, a **New mission** conversation or a **Define mission** run, each noting the live missions when it starts: the window opens on the first full re-read, made while that run's terminal is still open, that lists a live mission the run did not find at its start (draft entry 2). A mission made in a terminal outside the extension, or arriving with a pull or a branch switch, never opens a window by itself. Verified by tests pinning the opening for both runs and its absence for a mission no defining run made, with `npm test` passing and `gurita-vscode/USAGE.md` following, its two statements that the automatic opening is a **Define mission** run's alone reversed.

---

## Show The Directory A Mission Holds

Name the directory a mission holds, computed by the extension as the parent of the mission's path, on an always-shown line beneath the title in the mission page's introduction and on a new line of the side-bar row's hover text (draft entry 5). A started mission states the hold in force, for example `Holds gurita-vscode/`, and a defined one a future hold in a wording and look apart, for example `Will hold gurita-vscode/ once started`, switching when `missions.py live` first reads the mission `started`; the row's label and description stay as they are and nothing under `core/` changes. Verified by page and row tests pinning both statements, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Colour-Code Advantages And Drawbacks

On a question card, keep each alternative's advantages and drawbacks one list in the tool's order, every item keeping its `Advantage` or `Drawback` word as a bold label and coloured by its kind, the label or a left border drawn in one theme colour for advantages and another for drawbacks, a warning or chart colour and never the error colour, so the alternatives read quickly (draft entry 1). Every alternative stays drawn in full, stacked as `drawCard` in `src/webview/page.ts` draws them today with no fold control, and spacing and separation are drawn between the alternative blocks. Verified by page tests pinning the items' markup and the stylesheet's rules for the `advantage` and `drawback` classes, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Mark And List First The Recommended Alternative

On a question card, mark the alternative the pick names with a `Recommended` badge and list it first, drawing the pick's rationale inside it, beneath its text and above its advantages and drawbacks (draft entry 9). The separate pick block goes while a pick stands, its slot kept only for a one-line `No pick yet` while the question has no pick and for the stray-pick warning while the pick names no alternative of the question. Verified by page tests pinning the card with a pick, with none, and with a stray pick, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Size The Question Area To The Longest Question

Give the question card's text area the height of the mission's longest open question as drawn at the window's current width, measured in the page script and recomputed when the window is resized or the question set changes, in place of the one fixed height that leaves a blank gap under a short question, so the cards still keep one height (draft entry 10). No question ever scrolls inside the area, and the `overflow-y: auto` of `.card .question-text` in `pane.ts` goes. Verified by page tests pinning the height taken from the longest question and its recomputation on a resize and on a changed question set, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Show Counts In The Pane Headers

Make the mission page's two pane headers carry their counts, such as `Open questions (4)` and `Tasks (3 remaining)`, so the other pane's state is visible without switching to it (draft entry 11). Verified by page tests pinning both headers as the counts change, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Summarize Progress In The Tasks Pane

Open the Tasks pane on a progress summary that counts the completed tasks against all of them, sums the timed completed tasks, and names how many completed tasks it leaves out, such as `3 of 11 done · 1h 42m spent · 1 untimed` (draft entry 17). The untimed count is dropped when every completed task is timed, the time part and the count are both dropped when none is timed or none is completed, leaving `3 of 11 done`, and while a task run goes the task in flight is highlighted as a row, not only by its timer. Verified by page tests pinning each form of the line and the highlighted row, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Organize The Settings Window Sections

In the Settings window, list every recipe under **Variants** in one flat alphabetical list sorted case-insensitively, whatever file or store it comes from and with no grouping by source, each recipe's variants keeping today's order (shipped, the project's, your own, stored, the Deleted entries last), so a recipe is found at once (draft entry 8). Every one of the six sections opens on a line saying what it holds, the three that have none today included, and the sections are set apart visually. Verified by settings page tests pinning the recipe order and each section's line, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Add Navigation And Collapsing To Settings

Give the Settings window a sticky row of anchors to its sections and make every section collapsible, with **Variants** collapsed per recipe by default (draft entry 21). The state of each section and each recipe is saved with the webview's `setState`, beside the fixed state the page already saves, and read back with `getState` on every load, so it survives hiding and showing the tab and a restart or reload that restores the open window, while a window closed and opened again starts from the defaults. Verified by settings page tests pinning the anchors, the defaults, and the state read back, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Add A Filter Box To Variants

Give **Variants** in the Settings window a filter box filtering by recipe name, harness, or model (draft entry 22): while it holds text, a recipe whose name matches is listed with all its variants, a recipe matched only through the harness or model of some of its variants, any of a variant's lines counting, with those variants alone, every listed recipe is drawn expanded, and recipes with no match are hidden. Clearing the box returns every recipe to the collapse state it held before the text was typed. Verified by settings page tests pinning each kind of match and the collapse state after clearing, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Draw Models And Efforts As Chips

Under **Models and efforts** in the Settings window, draw each model and each effort as a chip with a small remove control, with one add control per list, in place of a full-size **Remove** button beside every value (draft entry 23). Every removal and addition is still written to `~/.gurita/variants.json` as today. Verified by settings page tests pinning the chips and what their remove and add controls send, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Clarify The Settings Harness Rows

Make each harness row of the Settings window clearer (draft entry 24): a status icon for a passing and for a failing check, a toggle in place of the `Enabled` or `Disabled` text with its **Disable** or **Enable** button, and no row wrapping its toggle onto a second line. Claude Code's install control reads `Install at another scope…` where it stands beside **Update**, its hover text naming the free scopes as `drawInstall` does today and the scope pick unchanged, and still reads `Install` where it stands alone, as on Antigravity and Codex. Verified by settings page tests pinning the icons, the toggle, and both install wordings, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Dim A Harness That Cannot Run

In the Settings window, dim the models and efforts block of a harness that cannot run at all, its CLI not found or the user having disabled it, with one line in the block saying which (draft entry 25). Only the model and effort values and the block's labels are dimmed, the remove and add controls staying at full strength and working, and a failing plugin check (copy not installed, disabled, unreadable, or outdated) dims nothing, the variant cards and the mission page staying as today. Verified by settings page tests pinning a block dimmed for each of the two causes and one left undimmed under a failing plugin check, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Give The Buttons A Hierarchy

Give the push buttons a hierarchy in place of their one look (draft entry 26): on a mission page exactly one button is primary, the first recipe in the page's list order (the shipped file's order, then the project's recipes, then your own) that declares the step the diagram fills, and none when no listed recipe declares it or the diagram fills no block. Every other push button that is not destructive is secondary, on the mission page and in the Settings window, which has no primary button at all, and the destructive ones (`Delete`, `Remove`, `Reset`) are styled apart. Verified by page and settings tests pinning each button's rank at each filled step, with `npm test` passing and `gurita-vscode/USAGE.md` following, its statement that every push button has one look reversed.

---

## Re-Record The Screenshots And The Demo

Re-record `gurita-vscode/media/sidebar-view.png`, `mission-page.png`, `settings-window.png`, and `demo.gif` together by running `gurita-vscode/scripts/capture_demo.js`, never by hand, adjusting the script and `scripts/demo_claude.py` wherever the reworked UI and the renamed recipes need it, so the listing shows the extension as this mission leaves it. Verified by the script ending with every step succeeded and the four files written, the stills showing the reworked side-bar view, mission page, and Settings window, and `gurita-vscode/README.md` and `BUILDING.md` describing what is recorded.

---

## Delete The Carried-Out UI Improvements Draft

Delete `ideas/vscode_gurita_ui_improvements.md` once each of its 26 entries is confirmed carried out against the mission's completed tasks and the extension as it stands, its text standing in git history as the node `ideas/README.md` rules for a carried-out draft. Verified by the file gone from the tree and `uv run pytest tests/test_knowledge_tree.py` passing.

---
