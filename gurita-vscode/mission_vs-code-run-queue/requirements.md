# VS Code run queue

## Goal

Add to the Gurita VS Code extension the queue described in `ideas/vs-code-run-queue/idea.md`: a place where the user lines up the actions to run on a project's ideas and missions, one after another and across several of them, so that each starts once what it waits for is done, without the user starting it by hand. The actions within one idea or mission always run one after another, while the runs of two missions that do not depend on each other can be planned in parallel. The queue does not wait for the user, except where a task requires their presence, and goes on as normal once they have handled it. It carries a series of ideas through to finished missions, in any project that has one: completing one mission's tasks, finishing it, preparing and completing the next, promoting the next idea to a mission, and going on with that one the same way. Beside that, it is for preparing the next mission while another mission's tasks are still being completed, for giving several answers on one mission or several inputs on one idea in one go, each recorded once the one before it is done, for reviewing several ideas in one go, and for several review rounds on one mission one after another.

## Relevant starting state

### The idea behind the goal

`ideas/vs-code-run-queue/idea.md` holds what the goal calls the queue: under **What it is for** the uses the author wants supported, under **What it should be like** the shape of its window, and under **Decisions to be made during delivery** seven entries left to this mission: **Parallel runs**, **Stopped runs**, **Missions not made yet**, **Queue window**, **Queued actions**, **Keeping the queue**, and **Telling the author**. The stated shape is a new window of lanes, one row per idea or mission holding its actions from left to right, a mark where one row waits for another, order alone with no time scale, and a row that scrolls along its length. The document stated no open question when it was handed over, and none of its seven entries was carried into `open_questions.xml`. The idea is handed over, so nothing edits it until this mission's finish removes it.

### Starting a run

Every action's run is the bundled `gurita-vscode/runner.py`, started by `src/runs.ts` as a terminal's own process at the project root: `startAction` and `startChain` for a recipe's lines, `startAssignRun` for Auto-assign, and `startTaskRun` for the task run, all through one private `launch`. A run is held under its subject, a mission's path or an existing idea's, in two in-memory `RunningRuns` (`src/running.ts`). A second start on a held subject is refused by `refuseWhileRunning`: it starts nothing, queues nothing, shows `A chain is already running for this mission.` or its idea twin, and brings the going run's terminal forward. Runs of different subjects go side by side with no limit and no check of one against another. A **New idea** run and a **Bootstrap the workflow** run belong to no subject and are refused for nothing.

### How a run's end is known

The runner writes an end file on every end of a mission's or an existing idea's run, before any wait for a keypress, and the extension polls for it every 200 ms, then releases the subject and notes its last run: `finished`, or `stopped` with the chain's line, total, and skill. A task run paused on request, an Auto-assign run that left any task, and a run whose terminal was closed early all count as `stopped`. A stopped run's terminal stays open until a keypress, and starting the subject's next run closes it. The `ended` listener `extension.ts` registers takes no argument and names neither the run nor its outcome; `lastRunReports` and `ideaLastRun` give the outcome by path until the subject's next run starts, and the callbacks that do name the run (`RunReporting`) are called only on a project connected to Discord. The subject is released before the re-read of the missions that the end sets off has settled.

### Runs that already follow one another

**Derive and complete tasks** is the one place where the extension starts a run because another finished: `startChainThen` watches the finished file the runner writes only when every line of a chain finished, and `afterChain` in `src/pane.ts` then starts Auto-assign, skipped where no `task_assignment_guideline.md` stands, and after it the task run. Each run takes the mission's hold over from the one before it (`follows`), so the mission is never drawn idle between them, and a chain that stopped or an Auto-assign step that took nothing starts nothing more. The sequence is fixed in code, belongs to one mission, and lives in callbacks in memory. Inside a chain the runner runs the lines in one shell session and runs a headless line that stopped once more in a fresh session before the chain stops.

### The actions and their recipes

A mission's page offers the workflow recipes **Review requirements**, **Approve picks and review again**, **Derive tasks**, **Derive and complete tasks**, **Complete tasks**, and **Finish mission**, the project's and the user's own recipes, **Discuss**, **Answer**, and **Answer with this alternative** on a question, **New task**, **Ask in mission context**, and **Auto-assign**; an idea's window offers **Review idea**, **Ask in idea context**, **Promote to mission**, and **Give input** on a question or a decision. The recipes come from `shipped_recipes.md`, the project's `gurita_recipes.md`, and the user's own file, merged by `src/recipes.ts` with the edits in `~/.gurita/variants.json`, and the variant a button runs is remembered in `workspaceState`, per mission for a mission's recipes, per alternative for **Answer with this alternative**, and once per project for an idea's. A page lists a recipe that declares a workflow step only while it fits the mission's present one, so **Finish mission** is not offered while tasks remain. The shipped **Discuss**, **New task**, **New idea**, both **Ask** actions, and **Give input** on a decision are one interactive line, whose run ends when the user leaves the session, and a one-line variant sent to Claude Desktop is no tracked run and has no end the extension learns of.

### From a click to a run

A click is checked against what its window was last posted: `runRecipe`, `runQuestionButton`, `runAlternativeButton`, `runMissionAction`, and `runAutoAssign` in `src/pane.ts` and `runButton` in `src/ideaWindow.ts` take an open window and start only what its page showed. Beneath them `runListed`, `missionTaskRun`, `missionAutoAssign`, and `startOnIdea` take a path instead of a window, but are private to their modules; `promoteIdea`, which the side-bar row uses, is exported. Lines, variants, and task assignments are read or resolved as the run starts, and the **Complete tasks** and **Auto-assign** buttons take the remaining tasks from the session's live read, refusing with `its task list could not be read.` while none stands. The live read starts with the side-bar view's first showing, a restored window, or a Gurita command, and at activation only on a project connected to Discord.

### Typed answers and inputs

Values are asked for at the click by `askValues`: answers, inputs, and issue descriptions in the input panel (`src/inputPanel.ts`), an editor tab holding one textarea, and a question or a discussion note in VS Code's input box. The run starts as soon as the value is given, the page disables its action buttons while a run of that mission or idea goes, and typed text is stored nowhere, so an open panel is lost on a reload. The values reach the run through the terminal's environment as `GURITA_*` variables, one value per placeholder for the whole run, line breaks included. An answer or an input names its question by Short Title, and a run whose question no longer stands stops: `Answer not recorded — no open question matches the title.` for a mission, `Input not recorded — no open question of the idea matches the title.` for an idea.

### What stops an action

The skills guard their own order. `derive-tasks` stops while an open question stands, `finish-mission` while an open question or a task remains, the answer sweep while `requirements.md` or `open_questions.xml` holds an uncommitted change, and a promotion or an idea's review once the idea was handed over. The answer sweep opening **Approve picks and review again**, **Derive tasks**, and **Derive and complete tasks** records every standing pick with nobody asked, and a sweep or a review with nothing to do ends on a no-op line, which lets the chain go on. The extension reads two of these conditions ahead of a run for each live mission, the scope gate and the uncommitted changes (`src/stops.ts`), and shows them as notices that disable nothing.

### Which missions can run side by side

The plugin's scope gate is what keeps two missions' task work apart: a mission is started once tasks entered its list, and until its `Mission-finish:` commit it holds its scope against every mission whose scope is the same directory, contains it, or lies under it, also after its last task is done. `derive-tasks`, `submit-task`, and the completion skills stop on a held scope, while starting state, review, alternatives, picks, answers, promotion, and every idea skill are not gated, so an overlapping mission can be prepared while another's tasks are completed. `missions.py live <path>` lists the live missions whose scope overlaps a given one's and `gate <path>` the started ones among them; nothing records that one mission depends on another. All runs share one working tree, branch, and index, where the commit tool commits only its own named paths and waits out another process's git lock. `derive-tasks` refreshes a mission's starting state by itself when other missions' task or finish commits landed in its scope since it was recorded.

### The mission a promotion makes

**Promote to mission** gives no path in advance: `promote-mission-idea-to-delivery` works out the scope and the title itself, and the path is known only once its commit lands. The path then stands in the idea's `Handed over as` mark, which `src/ideas.ts` already matches to a live mission (`missionIdea`), and in the run's print, which the extension does not read. `startOpeningRun` in `src/pane.ts` notes the live missions at the promotion's start and opens the window of one that appears while the run's terminal is open. The run is held under the idea's path and the new mission's runs under its own, and the colour and the icon pass from the idea to the mission by the mark.

### Tasks that need the user

A task whose headless session stops is reopened by the task run as an interactive session in the same terminal, and the run waits there: once the task's `Task-completion:` commit stands at the end of a turn, the runner closes the session and goes on headless, and if the user leaves it without that commit the run stops. The mission's run is going throughout, and neither its page, its side-bar row, nor any notification says that a task waits for the user. The runner reports the reopened task only in the progress file, which it is handed only on a project connected to Discord, where the `needs-you` inbox names the task and Claude Code's session is reachable through Remote Control. On any other project the reopened session is started without Remote Control.

### How the user is told today

A run holding a headless line shows one notification at its end, finished or stopped, with **Open mission** or **Open idea**, and only while that window is not the active editor or VS Code is not focused. In the side bar a row's icon spins while a run goes and becomes a bell while the mission or the idea waits on the user, counted in the view's badge: a stopped run whose terminal is still open, or, on a mission, picks standing to be approved. A page's status area names the going run with its clock, or how the last one ended. On a connected project the Discord bridge draws the same states per mission and per idea from the `RunReporting` callbacks, and a change of its channel layout raises `LAYOUT_NUMBER` and rests each project until its rebuild.

### What outlives a reload

Run terminals are created with `isTransient`, so the editor does not bring them back after a restart or a window reload, and which runs go, their notes, and their last reports are held in memory alone. After a reload the extension knows nothing of a run that was going; what such a run did stands only in the commits and files it left. What does last is kept in `workspaceState`, per project and machine: variant selections, task picks, auto-assign results, task sessions, colours, icons, and the Discord bridge's state, each read back through a check of its form. The mission, idea, and Settings windows come back through panel serializers, each with an `onWebviewPanel:` activation event in `package.json`; the input, finished-mission, and thinking windows do not. Nothing under a project's tree is written by the extension itself.

### Windows and their pages

Each window is a webview panel with a module in `src/` and one page script in `src/webview/`, compiled by `tsc` with no bundler and no library, drawn in plain DOM inside the shared `pageShell` of `src/pane.ts`, whose one stylesheet and strict content policy every page takes. The Settings window is the one single-instance window, opened by a title-bar gear and a palette command; the side bar's title bar holds **Refresh** and **Settings**, and its tree one row per mission and idea. The workflow diagram is the only drawing of ordered boxes, and it neither scrolls nor takes clicks; no page draws lanes, connects rows, or lets anything be dragged or reordered. `runs.ts` and `pane.ts` are 1,906 and 3,732 lines, and modules that need no editor import nothing from `vscode`, so they are tested alone.

### Tests and documents that follow the extension

The unit tests under `src/test/` run with `node:test` against a stub of `vscode` and a small DOM stand-in (`fakePage.ts`), and the runner's pytest tests under `runner_tests/` run in both of the repository's suite runs, at Python 3.9 too; nothing runs inside an editor. `USAGE.md` is the full reference of the views, recipes, runner, and bridge, `README.md` the listing, and `CHANGELOG.md` is written by the release skill alone. The listing's three stills and the demo GIF are recorded by `scripts/capture_demo.js` against a stand-in `claude`, and show the side bar and the mission page as they are. The VSIX packages every root file `.vscodeignore` does not name.

### Record and work in flight

No other mission is live, so nothing holds `gurita-vscode/`, and every extension mission before this one is finished. No queue, schedule, or dependency between runs exists in the extension, the runner, or the plugin; the first version decided that a second click on a running mission starts nothing and queues nothing, and that has stood since. `ideas/kepala.md` drafts an orchestrator above the plugin that would create and run missions by itself; it is undecided and binds nothing. The repository's own extension missions all share the scope `gurita-vscode/`, so here their task work runs one mission at a time.

## Decisions

### Held scope at start

When the turn comes of an action that derives, adds, or completes tasks, the queue reads its mission's scope gate first, once, ahead of the whole action. While another started mission holds the scope, the action is not started: it stays waiting in its place for as long as the hold lasts, whether or not the holder's Finish mission is queued, and its box names the holder. It starts by itself once the holder's finish commit has landed and the gate reads free. The queue tells such an action by the skills its lines run, so reviews, alternatives, picks, answers, and Finish mission are never kept back by a held scope.

### Limit on parallel runs

The queue sets no limit on how many of its runs go at the same time. Every row whose next action waits for nothing starts it at once, however many runs already go, as runs started by hand do today, so four queued idea reviews start together. This mission adds no setting for a limit; one can be added later if use proves it needed.

### Runs started by hand

A run started by hand on a row's mission or idea counts as part of that row from its start, whichever action it is and whether it began before or after the waiting actions were queued. The row's next action starts once that run has finished, and an end that would hold the row for a queued run holds it here too, so nothing queued builds on a step that failed.

### Reach of a stopped run

A stopped run holds every action behind it in its own row, and every action of another row that waits for the stopped action or for a held one, on through further waits. Actions that depend on none of these start as planned. The rule has no exception by kind of action.

### Rounds after convergence

When a queued round of Approve picks and review again finishes and leaves no open question standing, judged from the question document it left behind, the rounds directly behind it are skipped, up to the row's next different action. The first round of such a group always runs, and so does a round queued behind a different action, whatever the open questions.

### Actions offered ahead

The queue offers every action of a row's idea or mission at any place in the row, in one plain list in the recipes' own order, whatever step the mission stands at and whatever is queued before it. Nothing is refused, sorted, or marked for not fitting the step: the extension makes no forecast of where a row will lead, and the skills' own stops guard the order.

### Opening the queue window

A Queue icon stands beside the Settings gear everywhere that gear stands in a title bar: in the side-bar view's, and in the editor title bar of every mission's and every idea's window. A Command Palette command opens the same single window. The window never opens by itself, also not when an action is queued.

### Places to queue from

What can be started from a spot can be queued from it. An action can be added inside the queue's window, from every action button of a mission's page and an idea's window, their question cards included, and from the side bar's rows for what those rows start today, which is the promotion on an idea's row. A mission's side-bar row, which starts no action today, gets none to queue.

### Finished work in the window

Finished actions and completed rows stay in place in the queue's window at full size, marked done, until the user removes them with a control that clears one completed row or everything done. Nothing done leaves by itself. A row whose mission's directory was removed by its finish keeps its noted title and path, and can open that finished mission's window.

### Interactive actions queued

An action can be queued only in a variant without an interactive line. One whose chosen variant holds such a line, a project's own recipe included, is refused with the reason and is started by hand as today. The test reads the variant's lines through the existing `isInteractive`, not the action's name, so an action whose line the user has switched to a headless form in the Settings window can be queued.

### Claude Desktop variants queued

A variant whose last line goes to Claude Desktop cannot be queued, since the extension never learns of its end. The queue leaves it out of the variants it offers, as a page already leaves out a variant on a disabled harness, and an action whose selected variant is such a one is queued only once another variant is chosen for it. Started by hand, the variant is sent to Claude Desktop as today.

### Variant of a queued action

A queued action keeps the name of the variant chosen as it was queued, whatever is selected for that action elsewhere afterwards. The variant's lines are read from the recipes when the action starts, with every edit made in the Settings window by then. A kept variant that was deleted or renamed meanwhile falls back on the recipe's default, as a remembered selection does today.

### Where the queue is kept

The whole queue, its rows, actions, waits, and typed answers and inputs, is kept in the extension's `workspaceState`, under a key of its own and read back through a check of its form. It belongs to the open workspace on this machine and is reached only by the extension; nothing of it is written into the project's tree or the user's home.

### Telling of a waiting task

From the moment a task's session is reopened for the user, VS Code tells of it in several places. One notification names the mission and the task, with a button that brings the terminal forward. Until the task ends, the mission's side-bar row shows the bell in place of its spinner and counts in the view's badge, its page's status area says that the task waits, and its action in the queue's window is marked as waiting. The notification, the bell, and the page's line hold for every task run, started by hand or queued, on every project; the mark is the queue's own.

### Remote Control without Discord

A task session reopened for the user, in a queued run as in one started by hand, is started with Remote Control only on a project connected to Discord, as today. On any other project the extension adds nothing to the session's line, and the user handles the waiting task in its interactive session.

### Rows beside a waiting task

A task that waits for the user holds only its own row and the rows that wait for that row. Every other row goes on starting its actions, of any kind, exactly as if the task were still running headless. The queue treats the waiting run as a run that is still going and has no special rule for it.

### Notifications of queued runs

Of the ends of queued runs, the user gets a notification of each run that stopped, and one notification that the whole queue is done, shown when its last run has finished and nothing is left waiting, however many rows it held. Runs that finished before that, and the end of a single row, show none; they are read in the queue's window.

### Queue on Discord

This mission leaves the Discord bridge as it is. A queued run appears there exactly as one started by hand does: a mission's post shows its run line, its last-run line, and its state, `needs-you` gets a message for a stopped run or a task handed to the user, and an idea's post shows no run at all. Nothing there says that a run came from the queue or that more waits behind it. Showing the queue on Discord can be a later mission of its own.

### Queue in the listing media

The listing, `gurita-vscode/README.md`, gets a section on the queue with a fourth still, taken by `gurita-vscode/scripts/capture_demo.js` in its one session, of the queue's window holding several rows with actions lined up and a wait between two of them. The GIF keeps its six stops, started by hand, and its 45-second bound, and is recorded again with the stills, as the script writes all its files together.

### Waits between rows

Only a wait the user sets makes an action wait for another row. The queue works out no wait between rows by itself, from overlapping scopes or anything else, and two rows for which nothing was set are independent and may run side by side. Task work of two overlapping missions with no wait set is still kept apart by the scope gate the queue reads when such an action's turn comes.

### Ends that count as done

The queue goes on to the next action after a finished run, after an Auto-assign run that took at least one task, and after a run made of one interactive line whose terminal the user closed. A closed terminal of any other run, a task run paused on request, and an Auto-assign run that took nothing hold the row as a stopped run does.

### Unfit action at its turn

Before each start the queue reads afresh whether the action still has its subject and, if not, how that subject ended. If the mission has its `Mission-finish:` commit, or the idea was handed over, the action is skipped with a note and the row goes on. If the mission or the idea was removed without that, the row is held with the cause. On a subject that still stands the action always starts, whatever step the mission has reached.

### Buttons on a busy page

The action buttons of a mission's page and an idea's window stay enabled, and a click on one means as soon as possible. While nothing of that mission or idea is running, the action starts at once, ahead of what is queued. While a run goes, it is placed directly behind that run, ahead of the actions already waiting, and several clicked during one run keep the order of their clicks. Only the button of a conversation, an action holding an interactive line, stays disabled while a run goes. The end of the row is reached only through the queue itself.

### Queue shown elsewhere

What is queued on a mission or an idea shows outside the queue's window in two places. Its side-bar row carries a short count of the waiting actions, which its hover text lists, and its page carries one line at the status area naming the next action, how many stand behind it, and what it waits for. A mission or an idea with nothing queued looks exactly as before.

### Answer without its question

Just before a queued answer, chosen alternative, or idea input would start, the queue looks its Short Title up in the mission's or idea's open questions, and for a chosen alternative its id too. Where either is missing, the action is passed over without a run and the row goes on. The action is marked as not recorded, with the question it named, the reason, and its typed text or chosen alternative, which the user can read, copy, or use for a new action until they dismiss it.

### Ends of a wait

A wait holds between two single chosen actions: the waiting action, and with it those behind it in its row, starts only once the one chosen action of the other row is done. Everything ahead of the waiting action runs freely, so a mission can be promoted and reviewed while another's tasks are completed and only its Derive and complete tasks waits for the other's Finish mission. A whole row is made to wait by choosing its first action; there is no separate wait between whole rows.

### Changes to queued actions

A waiting action can be changed in every way: it can be removed, moved within its row, and have another inserted before it, its variant and its typed text can be changed in place, the text in the prefilled input panel, and what it waits for can be changed. Once an action runs it is fixed and its box offers no change; a task run is still paused from its mission's page, and any run is ended by closing its terminal, as today.

### Going on after a stop

The queue never runs a stopped action again by itself; only the user sets its row going. The stopped action offers three choices: Run again, which starts it from its first line; Count as done, which marks it done, lets the row go on, and ends any wait another row has on it; and Remove, which takes it out and lets its own row go on, while a row that waited for it stays held until the user changes that wait.

### Row of a promoted idea

The actions on a mission that a queued Promote to mission is still to make stand further along the idea's own row, behind the promotion. The row stands for one piece of work: it carries the idea's name until the promotion lands, then goes on as the mission's row under the mission's name, with every action staying where it was placed. The mission never gets a second row, and another row can wait for any single action of this one.

### Arranging by drag or controls

Nothing in the queue's window can be dragged. Each box carries small buttons or a menu that move its action earlier or later in its row and set or remove what it waits for, the other end of a wait being picked from a list that names its mission or idea beside the action. The marks between rows are drawn by the window from the waits set and take no input themselves. Every arrangement therefore works by keyboard.

### Content of an action box

A box holds the action's name, its state, the shortened subject where it has one (the question's Short Title and Alternative Id, or the typed text's opening words), and one further line that follows the state: the variant's name while the action waits, the clock while it runs, with the task in flight during a task run, and the outcome once it has ended, such as the recipe line it stopped on. The variant's lines and the whole typed text stand in the hover text. Every box has the same short fixed shape, and the window has no details area.

### Adding a series at once

Beside adding actions singly, one step takes one or several ideas and missions in an order the user gives. It adds to each row the fixed normal flow (Promote to mission, Review requirements, Derive and complete tasks, Finish mission) from that row's present step on, as separate actions, and makes each row's first added action wait for the Finish mission of the row before it. There is no form for choosing the steps and there are no saved flows; what was added is changed like any other queued action.

### Run cut off by a reload

A queued run ends with the editor, as every run does today, on a window reload, a restart, and a close alike. The queue keeps a note that the action was started, and an action so noted that has no recorded end when the project is next open is counted as stopped, whatever the run had done. It is neither run again by itself nor judged by the commits it left; the user counts it as done where its work had landed. No persistent terminal and no outside tool is relied on to keep a run alive.

### Starting and pausing

The queue runs by default, so an added action whose waits are done starts at once. One control pauses the whole queue: runs already going go on to their end, nothing new starts, and actions can still be added and arranged until the user resumes it. A row cannot be paused alone.

### Queue after a restart

Whenever the project is open again, after a reload, a restart, or a close alike, the queue goes on without being asked: once the extension has activated and read the project's missions and ideas, every waiting action whose waits are done starts as it would have before. A row whose run was cut off stays held, with the rows that depend on it, and a queue the user had paused stays paused.

### Waits in a circle

The queue never holds a circle of waits. Before it takes a new or changed wait, a move of an action within its row, or the waits that adding a series would set, it follows the order of the waiting actions and their waits through all rows. A change that would make rows wait for each other, directly or through further rows, is refused: the queue stays as it was, and the user is told which rows and actions would wait for each other. A wait on an action already done counts for nothing in this check.

### Wait on a skipped action

An action the queue passed over without a run counts as done for every action of another row that waits for it, whatever the cause: a review round skipped after convergence, an action on a mission already finished or an idea already promoted, or an answer, chosen alternative, or input whose question no longer stands. The waiting action starts as soon as nothing else holds it, just as the skipped action's own row goes on.

### Variant unfit at its start

When the turn comes of an action whose kept variant can no longer be queued, the action starts with another variant of its recipe wherever one can be queued: the recipe's default where it fits, and otherwise the first one that does. This holds for a variant edited meanwhile to hold an interactive line or a last line for Claude Desktop as well as for one deleted, renamed, or put on a disabled harness, and the box names the variant that ran in place of the chosen one. Where no variant of the recipe can be queued, or the recipe itself is gone, the action stays waiting in its place with the cause shown and starts by itself once one can.

### Page buttons while paused

A pause of the queue gives the page buttons no rule of its own. A click on an action button of a mission's page or an idea's window with nothing running starts the action at once as a run started by hand, ahead of whatever its row holds, exactly as while the queue runs. The pause holds back only the actions that stand in the queue, so the row's waiting actions still do not start after that run until the user resumes the queue.

### Telling of a held row

Each time a row becomes held without a run stopping at that moment, as when its run was cut off by a reload or its mission's directory was removed unfinished, one notification names the row and the cause, with a button that opens the queue's window; rows found held together as the project opens share one notification. Beside it, the side-bar row of the mission or idea shows the bell, counted in the view's badge and with the cause in its hover text, for as long as its queue row is held, by a stop or by a cause of its own, wherever the mission or idea has such a row, also after a stopped run's terminal was closed. A hold that began with a stopped run keeps that run's one notification and gets no second. Whether a hold was announced is kept with the queue, so a reload does not repeat the notification.

### Terminal of a queued run

A run the queue starts never shows its terminal by itself: the terminal panel, the terminal shown in it, and the keyboard focus stay as they are. The terminal is listed in the panel under its usual name, icon, and colour, and comes forward when the user picks it there, clicks Show terminal on the page of its mission or idea, or uses the button of a waiting task's notification; a mission's terminal also comes forward without the focus when its window next becomes the active editor, as today.

### Window of a promoted mission

A promotion the queue runs never opens the new mission's window. The mission appears as its side-bar row and as its row in the queue, and the user opens its window when they want it, from the side bar or from Open mission on the handed-over idea's page. Only a promotion started by hand opens the window by itself.

### Mission actions without a promotion

The user may remove a queued Promote to mission or move it behind the mission actions that stand after it in the idea's row. Both changes are allowed and touch only the action the user changed. The mission actions stay in place, and when the turn of one comes with no mission made, the row is held with that cause until the user puts a promotion ahead of it, promotes the idea by hand, or removes the action.

### Series on derived tasks

For a mission whose tasks are already derived but not all completed, the step that adds a series begins the flow with the step the mission's page shows, as `nextStep` works it out. With tasks remaining and no open question, that step is execute tasks, so the row gets Complete tasks, then Finish mission, with no Auto-assign. With tasks remaining beside open questions that all carry a pick, that step is derive tasks, so the row gets Derive and complete tasks, then Finish mission, which records the picks and derives the list anew.

### Series on unpicked questions

For a mission that was already reviewed but holds an open question without a recommended pick, the step that adds a series gives the row Approve picks and review again, Derive and complete tasks, Finish mission. The added round records the picks that do stand, reviews the requirements again, and gives every question still open its alternatives and a recommended pick; Derive and complete tasks then records those picks and derives.

### Series on a row in use

Given an idea or a mission whose row already holds actions, the step that adds a series looks for the furthest action of the flow that the row holds, waiting or running, and adds only what follows it in the flow, behind everything the row holds. A row holding Review requirements and two answers gets Derive and complete tasks and Finish mission; one holding Finish mission gets nothing. A row holding no action of the flow gets the flow from its present step on. The next row of the series waits for the row's one Finish mission, whether the row held it or the step added it.

### Overlapping derivations at once

Beside the scope gate, the queue checks one more thing before it starts an action that derives, adds, or completes tasks: whether a run is going, queued or started by hand from the extension, whose lines enter tasks into a mission of an overlapping scope that holds nothing yet, the overlap being read from the plugin's `missions.py live <path>`. While one is, the action is not started and stays waiting in its place, its box naming that mission, as under a held scope. The check is repeated when that run commits its task list or ends: after the commit the gate itself reads held and the action waits on until that mission is finished, and after an end without tasks it starts. Of two such actions whose turns come at the same moment, the one in the upper row starts first. Only the queue's own starts are kept back, never a run the user starts by hand.

### Hand run on a held row

A run the user starts by hand on a mission or an idea whose row is held by a stopped action leaves that action as it is, whatever the run was and however it ended. When it finishes, the row stays held, with the rows that wait for it, until the user picks Run again, Count as done, or Remove on the stopped action.

## Out of Scope

