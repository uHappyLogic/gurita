# TASKS TODO

## Assign Each Mission And Idea A Colour

Give every live mission and every idea a colour picked automatically when it is first seen live and kept per machine under its path in the project's `workspaceState`, with nothing written into the project's files: the first of the theme colours `terminal.ansiRed`, `terminal.ansiGreen`, `terminal.ansiYellow`, `terminal.ansiBlue`, `terminal.ansiMagenta`, and `terminal.ansiCyan` that no other live mission or idea carries (no `terminal.ansiBright*` colour joins the palette, `package.json` contributes no colour, and the extension holds no colour value of its own), a carried colour reused once all six are taken with the reuse spread so that none is carried by many more than the others, a promoted mission taking the colour of the idea whose handover mark names its path with the pair counting as one carrier, and an entry dropped once its mission or idea no longer stands. This is the assignment the pack's colour coding of rows, tabs, and terminals reads; it is verified by unit tests of the first free pick, the spread reuse beyond the palette, the stored colour holding through re-reads and reloads, the idea's colour copied to its mission, and the freed colour, with `gurita-vscode/USAGE.md` stating the rule.

---

## Tint The Side-Bar Row Icons

Draw each mission row's and each idea row's `ThemeIcon` in the side-bar view in its assigned colour as a `ThemeColor`, on all three state icons: the rocket or light bulb while idle, the spinning icon while a run goes, and the bell with a dot while it waits on the user, so a row can be matched to its tab and terminals at a glance. It is verified by the tree's tests reading the colour on each state's icon for a mission and for an idea, and by `gurita-vscode/USAGE.md` stating it.

---

## Tint The Mission And Idea Window Tabs

Give a mission's window tab and an idea's window tab the same tinted `ThemeIcon` its side-bar row carries while idle, set through the existing cast with `engines.vscode` left at 1.107.0, the tab keeping the coloured idle icon whatever the run's state and no icon image made or kept. It is verified by the window tests reading the tab icon's colour for a mission and for an idea, a promoted pair showing one colour, and by `gurita-vscode/USAGE.md` stating that a host below 1.108 keeps drawing the tab with no icon and therefore no colour.

---

## Give Each Run Terminal Its Icon And Colour

Have `launch` in `gurita-vscode/src/runs.ts` create every run's terminal with the idle codicon of what it runs under as its `iconPath`, the rocket for a mission's run and the light bulb for an idea's run, a promotion run included since it is held under its idea's path, and that mission's or idea's colour as its `color` option, a run under no path keeping the default terminal icon. It is verified by the run tests reading the terminal's options for a mission's run, an idea's run, a promotion run, and a run under no path, and by `gurita-vscode/USAGE.md` stating it.

---

## Name One-Line Shipped Variants By Model And Effort

Write a `####` sub-heading above the block of every one-line recipe in `gurita-vscode/shipped_recipes.md`, naming its variant by its line's model, then its effort, and nothing else (`fable xhigh` on `discuss-open-question`, `fable high` on `discuss-new-task`, `opus high` on `Finish mission`, `sonnet medium` on `init-mission-base-workflow`), with the reader's parsing left as it is, so a one-block recipe with no `####` sub-heading in the project's `gurita_recipes.md` or a user's own recipe file still reads as `default`, and with nothing carried over for a record of `~/.gurita/variants.json` or a `workspaceState` selection naming a shipped `default`, a loss `gurita-vscode/USAGE.md` states the way it already does for the five renamed chains. It is verified by a new test in the extension's suite that checks every one-line shipped variant's heading against the name its line's model and effort call for, failing when a line changes and its heading does not, and by `npm test` passing with the assertions that named these variants `default` brought to the new names.

---

## Title The Shipped Chains And The Task Run

Write a `####` sub-heading naming each multi-line shipped chain's variant by the steps it goes through, in order, with no model or effort (`starting state, review, alternatives, picks` on `Review requirements`, `answer, review, alternatives, picks` on `Approve picks and review again` in place of its `default`, `answer, derive` on `Derive tasks`, and `answer, derive, assign, complete` on `Derive and complete tasks`), and name the one variant of `Complete tasks` `per-task assignment`, with `isTaskRun` recognising only the shipped variant and a stored copy standing in for that new name. Records and selections naming the old `default` are left unmatched, which `gurita-vscode/USAGE.md` states; it is verified by the recipe, page, and Settings tests showing the new names beneath the buttons, in their dropdowns, in the running headline, and under **Variants**, with `Complete tasks` still starting the task run and `Derive and complete tasks` still ending in it.

---

## Mark The Default In Variant Dropdowns

Mark the entry of a recipe's default variant with the suffix `(default)` after its name in every variant dropdown (the mission page's recipe list, the fixed-name buttons, the answer-with-alternative buttons, and the idea window's buttons), the way a project variant's entry already carries `(project)`, while every button keeps showing the selected variant's bare name. It is needed now that no shipped variant is called `default`, and is verified by the page tests reading the suffix on the default's entry alone, a default picked in the Settings window included, and by `gurita-vscode/USAGE.md` stating it.

---

## Leave Retired Stored Recipes Unlisted

Make the recipe reader pass over the stored variants of a recipe name that none of the shipped file, the project's `gurita_recipes.md`, or the user's own recipe file holds, so that such a stored-only recipe, `ask-in-mission-context` among them, forms no recipe of its own and no Settings list or page lists or draws it, while `~/.gurita/variants.json` is left as it stands, nothing deleted or moved, and its records join the recipe once more if a recipe file comes to hold the name again. It is verified by reader and Settings tests over a store holding stored variants, a hiding record, and a picked default under a retired name, and by `gurita-vscode/USAGE.md` no longer saying that stored variants of a recipe the files do not hold form a recipe of their own.

---

## Audit The Shipped Recipes And Their Reference

Make one pass over `gurita-vscode/shipped_recipes.md` and the recipe sections of `gurita-vscode/USAGE.md` for further mechanical inconsistencies, such as a placeholder used in a line but not defined in the file's preamble, stale or mismatched recipe names, or the reference's account disagreeing with the shipped file, and fix what it finds in wording and form only, leaving out anything that would change behaviour and auditing nothing outside the two documents. It is verified by every placeholder a shipped line uses being defined in the preamble, every recipe and variant name the reference's recipe sections cite standing in the shipped file, and `npm test` passing with no shipped line's command changed.

---

## Relabel See Thinking As Show Thinking

Relabel the Tasks pane's **See thinking** button **Show thinking**, so one label opens a thinking window wherever it stands: the label constant and its hover text beside it, the test assertions, and `gurita-vscode/USAGE.md` (its mentions of the button, its name for the window, `See thinking window`, and its `Seeing a task's thinking` section) follow, and `gurita-vscode/CHANGELOG.md` notes the change. It is verified by `npm test` passing with the page tests reading the new label, and by no `See thinking` remaining in the extension's sources, its tests, or `gurita-vscode/USAGE.md`.

---

## Report Step Sessions From Chain And Assign

Have `runner.py chain` and `runner.py assign` take `--session-file` as `runner.py loop` does, and add a fresh `--session-id` UUID of the runner's own choosing to each run of a headless Claude Code line of a chain and of the line `assign` is handed, a retry getting a new one, writing the file whole afresh, beside and renamed over, each time a step's session id is known, its entries naming the step (line, total, skill) in place of a task title. Antigravity and Codex lines run exactly as written and leave no session known, a line that already names its own session (`--session-id`, `--resume`, `--continue`) is left untouched and reports none, and `--progress-file` stays as it is; it is verified by pytest tests under `gurita-vscode/runner_tests/` and by the runner's `--help` and `gurita-vscode/USAGE.md` stating the report.

---

## Hand Every Chain Run A Session File

Have the extension hand a session file to every chain and Auto-assign run of a mission or an idea, connected to Discord or not, made afresh outside the project and taken away when the terminal closes as `gurita-vscode/src/taskSessions.ts` already does for the task run, and keep the running step's reported session, with its line, total, and skill, under the mission's or the idea's path while the run goes, `--progress-file` still handed only on a connected project's runs. It is what lets **Show thinking** find the session of the step actually running, and is verified by run tests reading `--session-file` on a mission's chain, an idea's run, and an Auto-assign run of a project not connected, the step's session read from the file, and the file's directory gone once the terminal closes.

---

## Open A Thinking Window On A Step

Let a thinking window be opened on the session of a chain's step, an Auto-assign run, or a run on an idea: its tab carries the skill alone, `Thinking: <skill>`, or the run's fixed name for a line invoking no skill, and its page's heading carries the recipe, the step's place in the chain, and the skill, above the harness, session id, and transcript path. The window behaves as every thinking window does today, its tab title and page fixed at opening, following that one transcript, one window per transcript as `openThinkingWindow` keys it; it is verified by the thinking window's and its page's tests drawing a step's session beside a task's.

---

## Add Show Thinking To The Mission Banner

Draw a **Show thinking** button beside **Show terminal** on the mission page's running status area for the length of every run, leaving with **Show terminal** the moment the run ends so the ended headline carries no button: it stands disabled, its hover text naming the cause, while no Claude Code transcript of the running step stands on this machine (the session not reported or its transcript not written yet, a shell step, a Codex or Antigravity step, or a chain's interactive line, whose hover says the session is open in the run's terminal), and is enabled once the extension posts that the step's transcript stands, a click then opening the step's thinking window, or, during the task run, the running task's session as that task's own row button does, a task reopened interactively included. A further click after the run has moved on to its next step or a retry opens the new session in a window of its own or reveals it where one is open; it is verified by page and pane tests of each state, the hover texts, the window a click opens, and the button gone at the run's end, with `gurita-vscode/USAGE.md` describing it.

---

## Add Show Thinking To The Idea Banner

Draw the same **Show thinking** button beside **Show terminal** on the idea window's running banner for every run of the idea (**Review idea**, **Give input** and **Discuss** on an open question, **Give input** on a decision, **Ask in idea context**, and **Promote to mission**), with the mission banner's disabled and enabled states and hover texts and the running step's session kept under the idea's path: `drawStatus` in `gurita-vscode/src/webview/idea.ts` gains the button and `gurita-vscode/src/ideaWindow.ts` the message that opens a thinking window on it. It is verified by the idea page's and the idea window's tests of the disabled and enabled states, the window a click opens, and the button leaving with the run, with `gurita-vscode/USAGE.md` describing it.

---

## Colour And Mark The Thinking Window Tabs

Give every thinking window's tab the colour of the mission or idea its session belongs to, and replace its `lightbulb` codicon with `eye`, a built-in codicon that neither a mission's nor an idea's window carries, drawn in that colour. It is verified by the thinking window's tests reading the tab's icon and colour for a task's session, a mission step's, and an idea step's, and by `gurita-vscode/USAGE.md` stating it.

---

## Hide Handed-Over Ideas From The Ideas Row

Leave out of the side-bar's **Ideas** list every handed-over idea whose mark names a mission standing among the live missions, but only while neither `runningIdeas` nor `stoppedIdeas` holds its path, so that its row keeps its spinner, then its bell, and its place in the badge's count until the promotion run has ended and its waiting terminal has closed; an idea whose mark names a path with no live mission there, or names no path, stays listed as today, described `Handed over` with no promotion control. The empty row's line `No idea stands in ideas/.` becomes `No idea waits for promotion.`, serving `ideas/` holding no idea or only hidden ones, in the label, its test, and `gurita-vscode/USAGE.md`; it is verified by the tree's and the idea rows' tests of each of these cases.

---

## Open The Mission Idea From Its Page

Draw a control in the mission page's title row, after the Show goal control (`drawIntroduction` in `gurita-vscode/src/webview/page.ts`), only on a mission whose idea is found, the idea being the one `idea.md` standing directly under `ideas/` whose handover mark names the mission's path exactly, with the mission's goal text not read; it opens the idea's own window through the existing `openIdeaWindow` and, like the goal control, stays enabled while a run goes. The **Actions** list gains no row for it and the side-bar row's context menu stays as it is; it is verified by page and pane tests of the control drawn and left out, its click opening the idea's window, and its staying enabled during a run, with `gurita-vscode/USAGE.md` describing it.

---

## Drop The Answered List From The Ended Report

Take `drawAnswered` and its `Answered: <Short Title> → <answer>` list out of `gurita-vscode/src/webview/page.ts`, so the list is drawn after no mission run, a single **Answer** or **Answer with this alternative** click included, and the status headline alone reports `Finished` or `Stopped` with `answered N questions`; the git read in `gurita-vscode/src/lastRun.ts` keeps counting the answer commits since the run's start and no longer works out each answer's short form from its commit body. It is verified by page tests showing the count and no list after an answer sweep and after a single answer, by the last-run tests of the count, and by `gurita-vscode/USAGE.md` following.

---

## Block The Idea Window During Its Runs

While any run of an idea goes, whichever of its six buttons started it, headless or interactive, draw the idea window's run-starting buttons disabled the way a mission's page does through its busy flag: **Review idea**, **Ask in idea context**, and **Promote to mission** in the Actions list, **Discuss** and **Give input** on the question card, and **Give input** on a decision, while their variant dropdowns, **Show goal**, **Open idea.md**, the two sub tabs, the question paging and arrow keys, and **Show terminal** stay usable. The extension keeps its `A run is already going for this idea.` guard behind the disabled buttons; it is verified by the idea page's tests of every run-starting button disabled and every other control usable during a run and the buttons enabled again at its end, with `gurita-vscode/USAGE.md` following.

---

## Draw The Delivery Decisions As Cards

Replace the `radiogroup` list of the idea window's **Decisions to be made during delivery** tab (`drawDecisions` in `gurita-vscode/src/webview/idea.ts`) with a list of cards, each carrying its own **Give input** button with the arrow-only variant dropdown beside it, every dropdown standing on the one pick remembered once per project for that button, each button disabled while a run of the idea goes and none drawn on a handed-over idea's page. The identifier of the entry whose **Give input** was last clicked is saved, with its index, in the webview state when the click is posted, so a re-created page brings that card into view, falling back to its index, clamped, where a run has removed or renamed the entry, while the card carries no mark, a redraw keeps the scroll position, and before any click the list opens at its top; it is verified by the idea page's tests of these and by `gurita-vscode/USAGE.md` following.

---

## Update The Listing And Re-Record The Captures

Bring `gurita-vscode/README.md` in line with the delivered pack wherever it describes what changed (the **Ideas** group no longer listing an idea handed over to a live mission, each decision card carrying its own **Give input**, the colour coding, and **Show thinking**), and re-record `media/demo.gif` and the three screenshots with one run of `gurita-vscode/scripts/capture_demo.js`, adjusted wherever the changed UI breaks it, since they are re-recorded whenever the UI they show changes. It is verified by the script exiting 0 and writing the four files together, the stills showing the coloured row icons and the named variants, and every description of the stills, in the listing and in `gurita-vscode/BUILDING.md`'s recording entry among them, naming what they now show.

---
