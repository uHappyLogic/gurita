# Changelog

The release notes of Gurita for VS Code, one entry per version published to the Visual Studio Marketplace and Open VSX, newest first.

## 1.1.0 — 2026-12-29

### Visual nodes for the queue

- The Gurita Queue window is a free canvas, panned and zoomed: every action on an idea or a mission is a node you drag anywhere, and a line drawn from one node to another has the second wait for the first.
- Add nodes with the `+` on a node or with **Add an action**, and click a node to open its settings beside the canvas. The colours of nodes and lines show how far the work has come.
- A node can wait for several others, and a line that would close a circle is refused. The condition **Open questions left?** has a flow go on by its Yes or its No exit, skipping what only the other way leads to.
- Nothing you lay out runs until you click **Start flow**. Everything that bears on what runs and when can also be arranged by keyboard.
- **Save as flow** keeps the marked nodes of one idea or mission under a name in `~/.gurita/flows.json`, to be dragged from the palette onto any idea or mission in every project.

### One-way door questions

- An open question that Gurita 4.0.0's recommendation pass marked as hard to undo shows a `One-way door` badge on its card, with the sentence naming what cannot be undone.
- A mission's side-bar row counts its marked questions with the letter `D`, as in `Derive · 3 Q · 1 D · 2 T`. The mark changes nothing in the steps, recipes, or queue.

### VS Code run queue

- Gurita for VS Code has a queue that lines up actions across all ideas and missions of a project. It opens from an icon beside the Settings gear or from the Command Palette.
- Queued actions start by themselves once all they wait for is done: those of one idea or mission one at a time, different ones side by side. A promoted idea's actions go on as those of its mission.
- Clicking an action on a page, or a promotion on an idea's side-bar row, while a run of that idea or mission goes queues it behind that run.
- Task work is kept back while another started mission holds its scope. Actions with nothing left to act on, such as one on a finished mission, hold nothing back.
- An action that stopped holds what waits for it until you pick **Run again**, **Count as done**, or **Remove**. The queue outlives a reload or a restart, a run cut off by one counting as stopped.
- Notifications tell of a task waiting for you, of a queued run that stopped, and of the whole queue being done, whether or not the project is connected to Discord.

### VS Code extension improvements pack

- Every live mission and every idea has an icon of its own beside its colour, on its row, its tab, and its terminals, kept when the idea becomes a mission.
- A harness, model, or effort pick changes any recipe variant in place, kept in `~/.gurita/variants.json`, and each variant has a **Reset**. The Settings window names and filters variants by their action, and a gear beside each recipe button opens that action's entry.
- An idea's open question now has **Give input** alone, its **Discuss** button and recipe being gone. Each of the question's samples has a button that opens the input panel with that sample as the starting text.
- The Command Palette offers **New idea**, **Settings**, and **Open Idea…**, and an idea's row has a context menu for opening `idea.md`, revealing it in the Explorer view, and copying its path.
- Mission and idea windows come back from a reload or a restart as they were left, and the buttons under Actions share one size.
- The listing has a new demo recording of the whole way from New idea to Finish mission.

### Project-wide principle training

- The Settings window has an **Answer decision principles** section that shows how many finished missions are new since the last training and starts one in its own terminal with **Train the principles**, on the harness, model, and effort you pick. It runs `/train-principle-store`, which needs Gurita 4.0.0.
- The **Capture principles** button and its recipe are gone, and a finished mission's window is a read-only view.

## 1.0.1 — 2026-12-21

### Changes since gurita-vscode-1.0.0

- Nothing in the extension itself changes. 1.0.0 was tagged but never published, because one of the extension's own tests failed on its publish run. This version fixes that test, so it is the first published version to carry everything listed under 1.0.0.

## 1.0.0 — 2026-12-21

### VS Code extension update pack

- Each live mission and each idea gets a colour from the theme's terminal colours, shown on its side-bar icon, its window's tab, its thinking windows' tabs, and its run terminals; a promoted mission keeps its idea's colour.
- Every shipped recipe variant has a descriptive name in place of `default`: its model and effort, its chain's steps, or `per-task assignment`, with the default marked `(default)` in every variant dropdown. Stored variants of recipes that no longer exist are no longer listed.
- The running banner of mission and idea windows has a **Show thinking** button beside **Show terminal**, opening the running Claude Code step's thinking window, disabled with its reason while there is no transcript yet.
- An idea handed over to a mission leaves the Ideas list once its promotion run ends, and the mission page opens it through an **Open idea** button.
- The ended-run report shows whether the run finished or stopped and how many questions it answered, without listing the answers.
- The idea window disables its run buttons during every run of the idea, and shows its decisions to be made during delivery as cards, each with its own **Give input** button and variant dropdown.

### Idea Support In The VS Code Extension

- The Missions tree has an **Ideas** group listing every idea under `ideas/*/idea.md`, each row telling whether it awaits a review, has open questions, is reviewed, or is handed over. **New idea** is its one starting row, and **Define mission** is gone.
- Each idea opens in a window of its own, restored after a reload, showing its status, its goal, its open questions as cards, its decisions to be made during delivery, and `idea.md` in a native editor; a handed-over idea starts no run.
- Reviewing, asking, promoting, discussing a question, and giving input on a question or a decision entry run shipped recipes from the idea window, and promoting also from the side-bar row. These run the idea skills of Gurita 3.0.0.
- The Discord bridge keeps one post per idea in a fourth channel, the `development-ideas` forum, and opens an inbox wait when an idea's run stops. This is layout 3, so every connected project needs a Rebuild.

### Discord structure overhaul

- The Discord bridge keeps three standing channels in a project's category: the `active-missions` forum, one post per live mission showing its status, run, goal, and a link to its `requirements.md`, tagged waiting on you, running, stopped, idle, or not checked out; the `needs-you` inbox, one mentioning message per open wait, removed once it is settled; and the `finished-missions` forum, one post per mission finished.
- The only action taken from Discord is **End session**, on a task reopened in Claude Code.
- A **Rebuild** control in the Settings window's Discord section, after a warning naming what it will remove, clears the project's category and builds the layout from the live missions. Disconnecting keeps the remembered ids, so a later setup in the same server takes the posts up again, and a project holding an earlier layout rests until it is rebuilt.
- The recommendation pass closing the shipped review chains now runs headless.

### Discord bridge

- Gurita for VS Code has an optional, per-project Discord bridge, set up in the Settings window's Discord section, its token kept in the editor's credential storage. It is built on the editor's own `WebSocket` and `fetch`, so the extension still carries no library.
- In a connected project, interactive chain lines and reopened task sessions run with Claude Code's Remote Control, each session's link posted to Discord, and a session can be ended from there.
- A project that is not connected runs exactly as before, and every mission page shows the connection state.

## 0.5.1 — 2026-11-30

### Changes since gurita-vscode-0.5.0

- Nothing in the extension itself changes. 0.5.0 was tagged but never published, because two of the extension's own tests failed on its publish run. This version fixes those tests, so it is the first published version to carry everything listed under 0.5.0.

## 0.5.0 — 2026-11-30

### UI improvements

- The mission page's question cards now show every alternative in full, with colour-coded advantages and drawbacks. The recommended alternative is marked and listed first, and the question area is sized to the longest question.
- The page has an Actions list of recipes renamed after their outcomes, with one primary button per step and the four mission-wide actions as rows. The diagram marks passed steps and the correct review round, and the page shows the directory the mission holds and a progress summary in the Tasks pane.
- A sticky status area names the running recipe and the task in flight, and reports how the last run ended and which questions it answered. A notification announces a run's end.
- The runner retries a stopped headless chain line once in a fresh session, and stops the chain when the alternatives pass leaves an open question without alternatives.
- In the side bar, rows have compact descriptions, a waiting-on-you icon and view badge, and a context menu. A mission's window opens when the extension's own defining run creates it.
- The Settings window has section navigation, collapsing sections, an alphabetical recipe list with a filter, chips for models and efforts, and harness status icons and toggles. A harness that cannot run is dimmed.
- The usage reference, the listing README, the screenshots, and the demo follow every change.

### Per-task assignment

- Every remaining task now has a harness, model, and effort, shown in the Remaining tasks list. Each comes from a hand pick saved per person in workspace storage, from Auto-assign following the project-root `task_assignment_guideline.md`, or from the default set in the Settings window.
- A guideline run writes or updates `task_assignment_guideline.md` from completed tasks, and Auto-assign's output is checked entry by entry before it is used.
- Execute tasks and Prepare and Execute tasks end in the shipped task run, which runs each task under its assignment. A stopped task is retried headless, then resumed interactively for the person, and the run can pause between tasks.
- Every commit made in a task's session carries `Gurita-Harness`, `Gurita-Model`, `Gurita-Effort`, `Gurita-Source`, `Gurita-Resume`, and `Gurita-Duration` trailers.
- The mission window shows each task's time, reports each task's session, and opens a See thinking window for Claude Code, Codex, and Antigravity sessions. Versions after 0.5.1 label its button **Show thinking** in place of **See thinking**.
- The looped recipes and the named single-task lines are gone, replaced by the task run.

## 0.4.0 — 2026-11-26

### Claude Desktop harness

- Claude Desktop joins Harnesses as a fourth harness, with an Enabled or Disabled switch and a check that the Claude Desktop app is installed. It is offered only in a local macOS window.
- A recipe line opening with `claude-desktop` runs in Claude Desktop. The line editor offers `Claude Desktop interactive` on the last line of any variant that is neither single-task nor looped, dropping the model, effort, and bypass values Desktop does not take.
- The harness dropdown now picks a harness together with its form, switching a line between headless and interactive for Claude Code, Antigravity, and Codex. Interactive forms are offered on a variant's last line only.
- A one-line Desktop action opens a new Claude Desktop session in the project folder with the prompt filled in. No run is tracked, and a failed send shows one error message.
- A chain ending in a Desktop line runs its earlier lines in a tracked terminal run, then sends the last line to Claude Desktop once every earlier line has run. A stopped chain sends nothing.
- A prompt longer than Claude Desktop's 14,336-character limit runs as an interactive `claude` session in a VS Code terminal instead, with a notice saying why.
- The usage reference documents Claude Desktop: the harness row, the line word, the harness and form dropdown, sending, the chain hand-off, and the long-prompt fallback.

## 0.3.0 — 2026-11-25

### Tracker improvements and next release

- Recipes are now called actions where you run them, and action recipes in the Settings window. The requirements chain is renamed Approve all standing recommendations and review again and no longer has a mixed-agent variant.
- Question cards render backtick code, put the alternative button on its own row, and add a First button to the pager. The Answer with recommendation button is gone.
- Mission pages open with an introduction, a Show goal button, and a headed workflow diagram. They show a run indicator, an Ask in mission context button, a description on each action row, notices when the scope gate is held or there are uncommitted changes, task briefs, and completed tasks linked to their commits.
- The Missions side-bar view gains rows for plugin notices and for offering the workflow bootstrap, plus one Finished missions row with Capture principles. Define mission opens the new mission's window, Gurita: Open Mission… is in the Command Palette, and missions are re-read whenever the git state changes.
- Runs take their input in a multi-line panel, and the new `gurita.autoCloseFinishedRuns` setting closes finished runs.
- A project's own `gurita_recipes.md` is read as a third recipe source.
- Codex joins the harness dropdown, with a shipped `codex exec` single-task line.
- The listing is a short showcase with three screenshots and a new demo, and links a full usage reference.

## 0.2.0 — 2026-11-24

### Marketplace and Open VSX publication

- Gurita for VS Code is published as `BusyMinds.gurita-vscode` on the Visual Studio Marketplace and Open VSX, with a listing icon, description, keywords, and a demo of a recipe run.
- It installs on VS Code forks such as VSCodium, Cursor, Windsurf, and Antigravity, through its lowered engine floor.
- On native Windows it shows one message saying it runs only on macOS, Linux, or through Remote-WSL, and stays inert.
- Bug reports go through an extension bug form, linked from the listing beside the documentation and Q&A links.

### Plugin install and update from Settings

- The Settings window offers an Install control for each harness whose CLI is found, Claude Code asking which scope (user, project, or local) to install into.
- An Update control beside each installed copy updates it to the latest published plugin release, every detected Claude Code scope at once.
- Install and update run in a visible terminal, one at a time, and the harness check runs again when they finish.
- The harness check now shows Claude Code's installed scopes, disabled Antigravity and Codex copies, and copies installed from another source, with the commands to switch.

### Activity bar view and per-mission windows

- A Gurita entry in the activity bar opens a Missions side-bar view listing every live mission with its title, next workflow step, open-question and remaining-task counts, and a marker while a run is going.
- New mission and Define mission rows stand above the missions, with Refresh and Settings as title-bar actions.
- Clicking a mission opens its own window in the editor area, several at once, replacing the single mission pane.
- Settings opens as a window of its own, and a mission's run terminal comes forward when its window becomes active.
- Mission and Settings windows are restored after a restart or window reload.

### Recipe variants and harness settings view

- Each recipe button carries a dropdown of its variants, the choice remembered per mission.
- The extension ships its own recipe file, and a recipe of your own with a shipped name joins that recipe as further variants.
- A Settings view checks Claude Code, Antigravity, and Codex: the CLI found, the Gurita plugin installed, and its version.
- Each harness can be enabled or disabled and holds editable model and effort lists.
- Variants and single-task lines can be duplicated, renamed, deleted, reset, and made the default, and each line's harness, model, and effort edited, every change stored in `~/.gurita/variants.json`.
- The answer, alternative, and New task buttons carry variant dropdowns of their own.

### VS Code extension first version

- A page per live mission shows the seven-step workflow diagram, the runs in progress, and the open questions and remaining tasks, refreshed as the mission's files change.
- Recipe, per-question, discuss, answer, new-task, and mission-starting buttons start runs in terminals, each chain run as one shell session.
- Looped task runs assign each task a single-task recipe line through a rule file, previewed and overridable before the run starts.
