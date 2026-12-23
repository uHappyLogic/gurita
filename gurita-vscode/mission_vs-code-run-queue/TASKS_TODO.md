# TASKS TODO

## Keep The Queue In Workspace State

Add a module importing nothing from `vscode` that holds the whole queue, its rows, one per idea or mission, each row's actions in their order with their state, kept variant name, and typed answers and inputs, the waits between actions, and whether the queue is paused, and keeps it in the extension's `workspaceState` under a key of its own, read back through a check of its form. Every later queue task builds on it, and nothing of it is written into the project's tree or the user's home. Verified by unit tests that a stored queue is read back whole and that a stored value not in form is passed over.

---

## Change Waiting Actions And Their Waits

On the queue's model, let a waiting action be removed, moved within its row, have another inserted before it, have its variant and its typed text changed, and have what it waits for set, changed, or removed, a wait holding between two single chosen actions of different rows and standing only where the user set one, while an action that runs is fixed. A new or changed wait or a move that would make rows wait for each other, directly or through further rows, is refused with the queue left as it was and the rows and actions of the circle named, a wait on an action already done counting for nothing. Verified by unit tests of each change and of direct and indirect circles.

---

## Work Out Which Queued Actions Start

Add the queue's rule, with no editor in it, for which waiting actions are due: a row's actions go one after another, an action with a wait and those behind it only once the one chosen action of the other row is done while everything ahead of it runs freely, rows with no wait set are independent and any number start together, and a paused queue gives nothing due. A stopped action holds every action behind it in its row and every action of another row that waits for it or for a held one, on through further waits, with no exception by kind of action, and an action passed over without a run counts as done for whatever waits for it. Verified by unit tests of each rule.

---

## Open And Draw The Queue Window

Add the queue's single window, opened by a Queue icon beside the Settings gear in the side-bar view's title bar and in the editor title bar of every mission's and every idea's window and by a Command Palette command, and never by itself: it draws lanes, one row per idea or mission with its actions as boxes from left to right in their order, no time scale, a drawn mark that takes no input where one row waits for another, and a row scrolling along its length, with one control that pauses and resumes the whole queue. Every box has the same short fixed shape, with no details area: the action's name, its state, the shortened subject (the question's Short Title and Alternative Id, or the typed text's opening words), and one line following the state (the variant's name while it waits, the clock and the task in flight while it runs, the outcome once it has ended, such as the recipe line it stopped on), the variant's lines and the whole typed text standing in the hover text. Verified by page tests against the DOM stand-in and window tests against the `vscode` stub.

---

## Tell Which Variants Can Be Queued

Add the queue's test of whether an action can be queued in a variant: one holding an interactive line, read from the variant's lines through the existing `isInteractive` and never from the action's name, is refused with the reason, a project's own recipe included, and one whose last line goes to Claude Desktop is left out of the variants the queue offers, as a page leaves out a variant on a disabled harness, since the extension never learns of its end. An action switched to a headless form in the Settings window can therefore be queued, and both kinds are still started by hand as today. Verified by unit tests over shipped, project, and edited variants.

---

## Add Actions Inside The Queue Window

In the queue's window, let the user add a row for an idea or a mission and add an action at any place in a row, picked from one plain list of every action of that idea or mission in the recipes' own order, whatever step the mission stands at and whatever is queued before it, with nothing refused, sorted, or marked for not fitting the step. The action keeps the name of the variant chosen as it is queued, among those that can be queued, whatever is selected for it elsewhere afterwards, and an answer, a chosen alternative, or an input takes its question and its typed text as it is added. Verified by window tests against the `vscode` stub and page tests against the DOM stand-in.

---

## Arrange Waiting Actions In The Window

Give each waiting action's box small buttons or a menu, nothing in the window being draggable, that move it earlier or later in its row, remove it, insert another before it, change its variant in place and its typed text in the prefilled input panel, and set or remove what it waits for, the other end of a wait picked from a list that names its mission or idea beside the action. A change refused for making rows wait for each other tells the user which rows and actions would, the box of an action that runs offers no change, and every arrangement works by keyboard. Verified by page tests against the DOM stand-in and window tests against the `vscode` stub.

---

## Name Each Run's Start And End

Have `runs.ts` tell a listener, on every project, of each run's start and end by its subject and whether the end counts as done: a finished run, an Auto-assign run that took at least one task, and a run made of one interactive line whose terminal the user closed count as done, while a closed terminal of any other run, a task run paused on request, and an Auto-assign run that took nothing count as stopped. The queue needs it because today's `ended` listener names neither the run nor its outcome and `RunReporting` is called only on a project connected to Discord. Verified by run tests against the `vscode` stub for each kind of end.

---

## Start Queued Actions As They Fall Due

Add the queue's engine: it starts each due action as the run its button starts today, by the path of its mission or idea, with its typed values and with the kept variant's lines read from the recipes at that moment, every edit made in the Settings window by then included and a kept variant deleted or renamed meanwhile falling back on the recipe's default, then marks the action running and, from the run's end, done or stopped, keeping every change in the stored queue. The queue runs by default with no limit on its runs and no setting for one, so an added action whose waits are done starts at once and four queued idea reviews start together, while under a pause runs already going go on to their end and nothing new starts. Verified by tests against the `vscode` stub of actions on two rows starting together, following one another, and holding the row behind a stopped run.

---

## Keep A Queued Run's Terminal Back

A run the queue starts never shows its terminal by itself: the terminal panel, the terminal shown in it, and the keyboard focus stay as they are, so the queue can work while the user does something else. The terminal is listed in the panel under its usual name, icon, and colour and comes forward when the user picks it there or clicks Show terminal on the page of its mission or idea, a mission's also without the focus when its window next becomes the active editor, and a run started by hand shows its terminal as today. Verified by run tests against the `vscode` stub.

---

## Count Hand Runs Into Their Row

A run started by hand on a row's mission or idea counts as part of that row from its start, whichever action it is and whether it began before or after the waiting actions were queued: the row's next action starts once it has finished, and an end that would hold the row for a queued run holds it here too, so nothing queued builds on a step that failed. On a row already held by a stopped action a hand run leaves that action as it is, however it ended, the row and the rows waiting for it staying held until the user picks Run again, Count as done, or Remove on the stopped action, and under a paused queue a hand run still starts at once while the row's waiting actions stay back until the queue is resumed. Verified by engine tests against the `vscode` stub.

---

## Queue From Page Buttons And Side Bar

Keep the action buttons of a mission's page and an idea's window, their question cards included, enabled while a run of that mission or idea goes, a click meaning as soon as possible: with nothing of it running the action starts at once, ahead of what is queued, and while a run goes it is placed directly behind that run, ahead of the actions already waiting, several clicked during one run keeping the order of their clicks, where today the click is refused. Only the button of a conversation, an action holding an interactive line, stays disabled while a run goes, the promotion on an idea's side-bar row can be queued as from its window, a mission's side-bar row gets nothing to queue, and the end of a row is reached only through the queue's window. Verified by page, window, and tree tests against the DOM stand-in and the `vscode` stub.

---

## Show Queued Work Outside The Window

Show what is queued on a mission or an idea in two places outside the queue's window, so its state reads where the user already looks: its side-bar row carries a short count of the waiting actions, which its hover text lists, and its page carries one line at the status area naming the next action, how many stand behind it, and what it waits for. A mission or an idea with nothing queued looks exactly as before. Verified by tree tests against the `vscode` stub and page tests against the DOM stand-in.

---

## Offer Three Choices On A Stopped Action

The queue never runs a stopped action again by itself, and only the user sets its row going, from three choices on the stopped action's box: Run again, which starts it from its first line; Count as done, which marks it done, lets the row go on, and ends any wait another row has on it; and Remove, which takes it out and lets its own row go on, while a row that waited for it stays held until the user changes that wait. Verified by engine and page tests of each choice.

---

## Keep And Clear Finished Queue Work

Finished actions and completed rows stay in place in the queue's window at full size, marked done, and nothing done leaves by itself: the user removes them with a control that clears one completed row or everything done. A row whose mission's directory was removed by its finish keeps its noted title and path and can open that finished mission's window. Verified by page and window tests of a done row kept, cleared, and opened.

---

## Check A Queued Action's Subject First

Before each start the queue reads afresh whether the action still has its mission or idea and, if not, how that subject ended: where the mission has its `Mission-finish:` commit or the idea was handed over, the action is skipped with a note and the row goes on, and where the mission or the idea was removed without that, the row is held with the cause. On a subject that still stands the action always starts, whatever step the mission has reached, since the skills' own stops guard the order. Verified by engine tests of each of the three cases.

---

## Carry A Promoted Idea's Row On

Let the actions on a mission that a queued Promote to mission is still to make be queued further along the idea's own row, behind the promotion: the row carries the idea's name until the promotion lands, then goes on as the mission's row under the mission's name, the mission found by the idea's `Handed over as` mark, with every action where it was placed, the mission never getting a second row and another row able to wait for any single action of this one. A promotion the queue runs never opens the new mission's window, only one started by hand doing so, and the user may remove the promotion or move it behind the mission actions: when the turn of a mission action comes with no mission made, the row is held with that cause until the user puts a promotion ahead of it, promotes the idea by hand, or removes the action. Verified by engine and window tests against the `vscode` stub.

---

## Pass Over Answers Without Their Question

Just before a queued answer, chosen alternative, or idea input would start, the queue looks its Short Title up in the mission's or idea's open questions, and for a chosen alternative its id too; where either is missing the action is passed over without a run and the row goes on, since such a run would only stop. The action is marked as not recorded, with the question it named, the reason, and its typed text or chosen alternative, which the user can read, copy, or use for a new action until they dismiss it. Verified by engine tests and page tests of the mark.

---

## Fall Back On A Variant That Fits

When the turn comes of an action whose kept variant can no longer be queued, edited meanwhile to hold an interactive line or a last line for Claude Desktop, deleted, renamed, or put on a disabled harness, the action starts with another variant of its recipe wherever one can be queued, the recipe's default where it fits and otherwise the first one that does, and the box names the variant that ran in place of the chosen one. Where no variant of the recipe can be queued, or the recipe itself is gone, the action stays waiting in its place with the cause shown and starts by itself once one can. Verified by engine tests of each case.

---

## Hold Task Work Behind A Held Scope

When the turn comes of an action that derives, adds, or completes tasks, told by the skills its lines run, the queue reads its mission's scope gate first, once, ahead of the whole action: while another started mission holds the scope the action is not started and stays waiting in its place for as long as the hold lasts, its box naming the holder, whether or not the holder's Finish mission is queued, and it starts by itself once the holder's finish commit has landed and the gate reads free. Reviews, alternatives, picks, answers, and Finish mission are never kept back by a held scope, and the gate is what keeps apart the task work of two overlapping missions with no wait set. Verified by engine tests with the gate's read stubbed.

---

## Keep Overlapping Derivations Apart

Beside the scope gate, before it starts an action that derives, adds, or completes tasks the queue checks whether a run is going, queued or started by hand from the extension, whose lines enter tasks into a mission of an overlapping scope that holds nothing yet, the overlap read from the plugin's `missions.py live <path>`: while one is, the action stays waiting in its place, its box naming that mission, and the check is repeated when that run commits its task list or ends, the gate holding the action on after the commit and the action starting after an end without tasks. Of two such actions whose turns come at the same moment the one in the upper row starts first, and only the queue's own starts are kept back, never a run the user starts by hand. Verified by engine tests with the missions tool's reads stubbed.

---

## Skip Review Rounds After Convergence

When a queued round of Approve picks and review again finishes and leaves no open question standing, judged from the question document it left behind, the rounds directly behind it are skipped, up to the row's next different action, so several queued rounds end once the requirements have converged. The first round of such a group always runs, and so does a round queued behind a different action, whatever the open questions, and a skipped round counts as done for any action of another row that waits for it. Verified by engine tests.

---

## Go On After A Reload Or Restart

A queued run ends with the editor, with no persistent terminal and no outside tool relied on to keep it alive: the queue keeps a note that an action was started, and an action so noted with no recorded end when the project is next open is counted as stopped, whatever the run had done, neither run again by itself nor judged by the commits it left. Whenever the project is open again, after a reload, a restart, or a close alike, the queue goes on without being asked once the extension has activated and read the project's missions and ideas: every waiting action whose waits are done starts, a row whose run was cut off stays held with the rows that depend on it, and a paused queue stays paused. Verified by tests of an activation over a stored queue against the `vscode` stub.

---

## Report A Reopened Task On Every Project

Have the runner's task run report, on every project, the task whose session it reopens for the user, from the moment it is reopened until that task ends, through a file every task run is handed, with the progress file and Remote Control left to a project connected to Discord as today. The extension needs it to tell of a waiting task, of which it learns nothing today on a project not connected. Verified by runner tests under `gurita-vscode/runner_tests/` in both suite runs.

---

## Tell Of A Task Waiting For The User

From the moment a task's session is reopened for the user, for every task run, started by hand or queued, on every project, show one notification that names the mission and the task with a button that brings the terminal forward, and until the task ends show the bell in place of the spinner on the mission's side-bar row, counted in the view's badge, and say in its page's status area that the task waits. Mark its action in the queue's window as waiting while the queue treats the run as still going, so the task holds only its own row and the rows that wait for it, and add nothing to the reopened session's line on a project not connected to Discord. Verified by run, tree, and page tests against the `vscode` stub and the DOM stand-in.

---

## Notify Of Queued Runs' Ends

Of the ends of queued runs, show a notification of each run that stopped and one notification that the whole queue is done, shown when its last run has finished and nothing is left waiting, however many rows it held. A queued run that finished before that and the end of a single row show none, being read in the queue's window, and a run started by hand notifies as today. Verified by engine tests against the `vscode` stub counting the notifications shown.

---

## Tell Of A Held Row

Each time a queue row becomes held without a run stopping at that moment, as when its run was cut off by a reload or its mission's directory was removed unfinished, show one notification that names the row and the cause with a button that opens the queue's window, rows found held together as the project opens sharing one, a hold that began with a stopped run keeping that run's one notification, and whether a hold was announced kept with the queue so a reload does not repeat it. For as long as its queue row is held, by a stop or by a cause of its own, the side-bar row of the mission or idea shows the bell, counted in the view's badge and with the cause in its hover text, also after a stopped run's terminal was closed. Verified by engine and tree tests against the `vscode` stub.

---

## Add A Series In One Step

Add to the queue's window one step, with no form for choosing steps and no saved flows, that takes one or several ideas and missions in an order the user gives and adds to each row, as separate actions, the fixed normal flow (Promote to mission, Review requirements, Derive and complete tasks, Finish mission) from that row's present step on, each row's first added action waiting for the one Finish mission of the row before it and the step refused where those waits would make a circle. A mission with tasks derived but not all completed begins with the step `nextStep` gives, Complete tasks then Finish mission with no Auto-assign, or, with remaining tasks beside open questions that all carry a pick, Derive and complete tasks then Finish mission; a reviewed mission holding an open question without a recommended pick gets Approve picks and review again, Derive and complete tasks, Finish mission; and a row already holding actions gets only what follows the furthest action of the flow it holds, waiting or running, behind everything it holds, so one holding Finish mission gets nothing. Verified by unit tests of each case and a window test of the step.

---

## Show The Queue In The Listing

Give the listing, `gurita-vscode/README.md`, a section on the queue with a fourth still, taken by `gurita-vscode/scripts/capture_demo.js` in its one session, of the queue's window holding several rows with actions lined up and a wait between two of them. The GIF keeps its six stops, started by hand, and its 45-second bound and is recorded again with the stills, as the script writes all its files together. Verified by a run of the capture script that writes all its files and by the listing showing the new section with its still.

---
