# TASKS TODO

## Stored Form of the Canvas Queue

Add the stored form of the canvas's queue to `gurita-vscode/src/`: kept in `workspaceState` under a new key of its own, in a form free of today's rows and empty at first, it holds whether the queue is paused and, for every node, its idea or mission, its state, what it runs with its values, every node it waits for, its place on the surface, whether it is released, and its turn among the nodes as they were added, and nothing in it reads, converts, tells of, or removes the old value under `gurita.queue`. The mission needs it because a row can hold neither a node dragged anywhere, nor a wait for several others, nor a line between two nodes of one mission; the present queue's modules stay beside it and go on running until the engine and the window move over. It is verified by unit tests under `src/test/` showing that a stored value not in form, or a wait naming a node the queue does not hold, only ever holds work back, and that a pause not in form reads as paused.

---

## Due Rule for the Canvas Nodes

Work out from the canvas's stored queue alone which waiting nodes are due: a node is due once it is released and every node it waits for counts as done; of two nodes of one idea or mission free at the same moment the one added first goes first, and a free node is not kept back by an earlier-added one still waiting for something else; none is due while another node of its idea or mission runs, a stopped node holds what stands behind it, and a paused queue has none. The mission needs it so that the lines set the order wherever they are drawn while the actions of one mission still run one after another, and it tells too whether the whole queue is done, beside the present rule, which goes on running until the engine moves over. It is verified by unit tests over laid-out queues, a node waiting for several others and two unjoined nodes of one mission among them.

---

## User Changes to Single Nodes

Add the changes the user makes to one node of the canvas's queue, each giving the next queue or a refusal with its reason: a node is added, waiting and only laid out, with a free place from the extension where none is given; its place is moved, which changes nothing that runs; a waiting node is removed or has its variant, its selected values, or its typed text changed; a stopped one is run again, counted as done, or removed; and what is done is cleared, and a node not recorded dismissed, with the waits on them. The mission needs them as the one way every control of the canvas alters a node, a done node never running again and what is done staying until the user clears it. It is verified by unit tests of each change and each refusal.

---

## Lines, Circles, and Starting a Flow

Add the changes that join the nodes of the canvas's queue: a line drawn from one node to another has the second wait for the first, between any two nodes, those of one idea or mission included, and as many to one node as the user draws; a line is cut again; a line that would close a circle is refused with the nodes of the circle named; and starting a flow, meaning all nodes joined by lines, releases the nodes it holds at that moment, the release kept on each node whatever lines are drawn, joined, or cut afterwards, so a node added to the flow later is only laid out until the flow is started again. The mission needs them because the lines set the order, every flow only leads onward, and nodes start only once the user has started them. It is verified by unit tests of each change and refusal, a circle through nodes of two missions and a node added to a started flow among them.

---

## Changes the Queue Makes by Itself

Add the changes to the canvas's queue that nobody asks for on the canvas: a run started by hand gets a running node directly ahead of the nodes of its idea or mission that come next, only where something of that one waits, and an action clicked during a run gets a released node directly behind that run, several in the order of their clicks, the line that led to the next nodes now leading through the new one and no standing node moved, the new one going to the nearest free spot beside the run or the next node, or to a free spot below everything on the canvas where nothing of its idea or mission stood before. Beside these, the nodes of an idea go on as those of the mission made of it, every node still running as the project is opened is stopped as cut off, and the rounds of Approve picks and review again joined directly behind a round that left no open question are skipped, up to the first other node. The mission needs them so that the engine can go on doing on nodes what it does on rows today, and they are verified by unit tests of each change.

---

## Queued Work Outside the Queue Window

Work out from the canvas's queue what shows outside the queue's window, as `queuedWork.ts` does from rows today: for the side-bar row of a mission or an idea a count such as `2 queued` and the list of its waiting actions, for its page's status area the one line naming the next action and all it waits for, a flow still to be started among that, and which idea or mission is held, by what, and whether that is still to be told of. The mission needs it because the side bar, the pages, the bell, and the notifications read the stored queue and the causes the engine holds actions for, never the window, and must go on doing so once the rows are gone. It is verified by unit tests of the words and the holds over laid-out queues, with nothing given for a mission or an idea that has no node waiting.

---

## Engine on the Canvas Queue

Move `queueEngine.ts`, and with it everything that shows the queue outside its window, onto the canvas's queue: it starts each due node through the functions the page buttons start with, after the same fresh looks as today, marks each run's end on its node, places runs started by hand and actions clicked during a run as nodes, an action clicked on a mission's or an idea's page counting as released, follows a promotion, skips rounds, stops what was cut off, and tells of holds and of the whole queue being done, and it reads the old value no more, so no old action can start unseen. The mission needs it because the engine alone starts what the canvas lays out; the present window is left drawing the old value, which nothing starts any more, until the canvas takes its place. It is verified by `queueEngine.test.ts` and the tests of the side bar and the pages run against the canvas's queue, no node starting before its flow is started and none while a run of its idea or mission goes.

---

## What the Canvas Page Is Posted

Word the canvas's queue for its page, as `queueBoxes.ts` words the rows today: every node with its name, its state, the title of its idea or mission, its shortened subject, the line following its state, and its hover text; every line with the nodes it joins and how far the work has come along it; the nodes of each flow and whether it holds any not yet started; whether anything can be cleared; and the words of each refused change, the nodes of a circle named. The mission needs it because the window draws the stored queue and knows nothing of its own, so all a node or a line shows is worked out on the extension's side. It is verified by unit tests of the posted nodes, lines, and flows and of the refusal words.

---

## Canvas in Place of the Lanes

Make the canvas the whole content of the one Gurita Queue panel, opened as before by the queue icon and `gurita.openQueue` and by the user alone: written in the extension itself with no library, it draws each node as an HTML element placed by a transform on one surface that is panned and zoomed as a whole by pointer and wheel handlers in the queue's page script, and the lines as paths in one SVG layer lying on the same surface, node and line coloured by their state alone, each node carrying the title of its idea or mission as a line of its own cut to one line, pointing at or selecting a node bringing out the other nodes of the same idea or mission and dimming the rest, and Pause queue and Clear everything done offered on the page. In the same change the lanes, their boxes, the buttons beneath the boxes, Add a series with its button, its pick lists, and its fixed flow, and every module and test of the row form and its stored value are removed, so that no other view of the queue is kept, while what asks for a mission or an idea, an action, a variant, a text, or a wait stays for the canvas's coming controls. It is verified by the page tests running the compiled page script against `fakePage.ts`, by the window's tests, and by `tsc` compiling the page within the content policy of `pageShell`.

---

## Dragging Nodes on the Canvas

Let a node be dragged anywhere on the canvas by the pointer, its lines following it, and keep the place it is dropped at in the stored queue, so that it stands there again after a redraw, a hidden tab, and a reload. The mission needs it because the user lays a flow out freely, in the manner of n8n, and where a node stands is changed by dragging only: moving a node never changes what runs. It is verified by page tests that drag a node across the surface at more than one zoom and by the window's tests of the place kept.

---

## Adding and Removing Nodes on the Canvas

Offer on the canvas a control that adds a node for a live mission or an idea not handed over, picked from the list the queue already asks with, its action and all that needs asked for as today, and a `+` on each node's edge that adds the next node behind it, joined to it by a line and standing on the same idea or mission; a waiting node is removed on the canvas too. The mission needs it because nodes are added and edited on the canvas itself: every node so added waits and is only laid out, every action of its idea or mission is offered whatever step that one stands at, and only a variant the queue takes is accepted. It is verified by page tests of the controls and by the window's tests of what each adds to and takes out of the stored queue.

---

## Drawing and Cutting Lines by Pointer

Let the user set a wait by drawing a line with the pointer from a node's single plain exit to another node, any two nodes being joined so and a node waiting for as many others as lines lead to it, and cut a line again on the canvas; a line that would close a circle is refused as it is drawn, with the nodes of the circle named, and the canvas stays as it was. The mission needs it because connecting nodes by drawing lines is how the user sets what runs after what, also from the end of one mission's flow to the start of the next, which takes the place of a series. It is verified by page tests that draw, refuse, and cut a line and by the window's tests of the waits kept.

---

## Starting a Flow on the Canvas

Give each flow on the canvas, meaning all nodes joined by lines, a control that starts it by itself and releases the nodes it holds at that moment, and show a node that is only laid out apart from a released one; a node added to a started flow stays laid out until the user starts the flow again, and the pause of the whole queue stays beside it. The mission needs it because the queue no longer starts at once whatever is added: nodes start only once the user has started them. It is verified by page tests of the control and the two looks and by the window's and the engine's tests that nothing laid out starts before its flow is started.

---

## Canvas Choices Beyond Arranging

Offer on the canvas what the lanes' buttons did beyond arranging and the canvas does not offer yet: on a stopped node Run again, Count as done, and Remove, which alone set going what it holds; on a node not recorded Copy, Use again, and Dismiss; the clearing of what is done of one idea or mission; and the opening of a finished mission's window from its nodes. The mission needs it because the canvas is the one view of the queue left, so nothing the lanes could do may go with them. It is verified by page tests of each control in the state that offers it and by the window's tests of each change, a choice no longer possible being told and changing nothing.

---

## Node Settings Area Beside the Canvas

Open, at a click on a node, an area at the side of the canvas's page that stays open from node to node with the flow still in view and shows everything the node holds; the variant and the selected values of a waiting node are changed in it, while the typed text is only shown there, with a button that opens it in the input panel. The mission needs it because a node is edited on the canvas itself, which withdraws for the canvas the rule that the window has no details area. It is verified by page tests of the area opening, staying open, and following the node clicked, and by the window's tests of each change made from it.

---

## Keyboard Commands on a Focused Node

Make whatever changes what runs and when possible by keyboard alone, through commands on a focused node: a list of the other nodes from which a wait is picked or taken away, with a circle refused as when a line is drawn, and a command that fixes the node's order against another node of its idea or mission, as a line drawn between the two does, while adding, removing, and starting are reached by keyboard too and a node added by keyboard gets its place from the extension. The mission needs it because of the rule in force only the ban on dragging is lifted: the keyboard keeps reaching every arrangement that bears on a run, and only where a node stands is changed by dragging alone. It is verified by page tests that make each change with key presses alone, the focus staying on the node through the redraw.

---

## Condition Nodes in the Stored Queue

Add the condition node to the canvas's stored queue and to its changes: a node of its own that runs nothing, stands behind the node whose outcome is asked about with one way in, and has two exits, one for each outcome, so that a line drawn from it names the exit it leaves and the two ways cannot be given the same outcome, its one condition being whether its idea or mission holds an open question. The mission needs it because a flow can branch, on that one condition only, while action nodes keep a single plain exit. It is verified by unit tests of the reader, in which a condition node or an exit not in form only holds work back, of the changes that add a condition node and draw a line from each exit, and of the circle check through a condition node.

---

## Deciding a Branch as a Run Ends

Have the engine decide a condition node once the run before it has ended as done, by whether its mission or idea then holds an open question, the check it already makes from the question document at a review round's end: every node of the same idea or mission that can be reached only through the way not taken is marked skipped with a note naming the branch, also one that has a further wait on something outside that way, the node where both ways meet starts once the way taken has reached it, and a node of another idea or mission is never skipped but takes its wait for a skipped node as done. A run that stopped takes no way on, and the skipping of rounds stays as it is beside this, so that a branch steers its own idea or mission alone: a condition node set behind a round ends the group of rounds that rule skips, and a round on either of its ways is not skipped by it. It is verified by unit tests of the way not taken and by engine tests of a branch decided each way, of one behind a stopped run, and of one behind a round that left no open question.

---

## Condition Nodes on the Canvas

Draw the condition node on the canvas with a look that tells it from an action: it shows its condition in words, such as "Open questions left?", chosen in its settings, has two exits on its edge, each with its outcome in words beside it, such as Yes and No, from each of which the user draws a line to the node that follows on that outcome, and is added with the `+` or by drawing a line like any other node, the keyboard reaching both exits as it reaches a plain one. The mission needs it because the user sets a branch on the canvas itself and reads from it which way the work went, the nodes of the way not taken showing as skipped. It is verified by page tests that add a condition node, draw a line from each exit by pointer and by keyboard, and draw it decided each way.

---

## Saved Flows File in the Home Directory

Keep the saved flows in a new file of the extension's own in `~/.gurita/`, such as `flows.json`, beside `variants.json`: written by the extension alone, read back through a check of its form, holding no flow at first, since the extension ships no flow and offers no example, and holding for each named flow its nodes, each an action with the name of its variant or a condition, and the lines between them, with no idea, mission, typed value, or picked value in it. The mission needs it so that a flow saved once can be used in every project of the user on this machine, and by nobody else, with nothing of it written into a project's tree. It is verified by unit tests that write and read the file in a temporary home, a missing file and one not in form reading as no flow.

---

## Saving a Flow From Marked Nodes

Let the user mark nodes that stand on the canvas for one idea or mission, all of them or only some, whatever state they are in, and save them under a name: the saved flow takes their actions with the names of their variants, a condition node among them too, and only the lines between them, a line to a node of another idea or mission being left out, as is a node that needs a typed or picked value, such as Answer or Give input, and a flow saved again under the same name takes the place of the one kept. The mission needs it because a flow is saved only from nodes that already stand on the canvas, there being no other place to draw one. It is verified by page tests of the marking and by the window's tests of what is written for marked nodes of one mission, a line to another mission and a node holding typed text among them.

---

## Palette and Placing of Saved Flows

Show the saved flows in a palette at the canvas's edge, from which the user drags one onto the canvas: dropped on a node, or among the nodes, of an idea or a mission it goes to that one, dropped on empty canvas it opens a QuickPick of the live missions and the ideas not handed over, the list the queue already asks with, and lands where it was dropped once one is picked, and from the keyboard it is put through the same QuickPick, its nodes placed by the extension. Every node of the flow is then added, waiting and only laid out, exactly as the flow was saved, whatever step the idea or mission stands at and whatever the canvas already holds for it, with nothing asked for its nodes and nothing kept of where they came from, so that a later change of the saved flow leaves them as they are, an idea's flow goes on over the mission its promotion makes, and a node whose recipe the project lacks is held as the queue already holds one. The mission needs it so that the normal flow, Promote to mission, Review requirements, Derive and complete tasks, Finish mission, saved once, is dropped on any idea, and it is verified by page tests of the drag and the drop and by the window's tests of the nodes and lines added on a mission, on an idea, and on one that already holds nodes.

---

## Canvas Section in the Usage Reference

Give `gurita-vscode/USAGE.md` a section on the canvas with parts beneath it, as the mission windows and the Settings window have: how nodes are added, joined, branched, saved as a flow, and started, and beside that every control, every state of a node and a line, what holds a node back and how it is freed, what is kept over a reload, and which actions cannot be queued, the rules on the queue now spread over other sections being corrected and referring to it. The mission needs it because the reference has no section on the queue's window and still tells of rows wherever it mentions the queue. It is verified by reading each statement of the section against the extension as it stands and by finding no row, lane, or series of the queue left anywhere in the file.

---

## Listing Still of the Canvas

Rewrite the `fillQueue` step of `gurita-vscode/scripts/capture_demo.js`, which presses the present window's buttons and waits for its lanes and boxes, to fill the canvas and wait for its nodes, and take `media/queue-window.png` again with it, of the canvas holding several ideas and missions with nodes running and waiting and lines between them; the listing's section on the queue in `README.md`, the still's description, and `BUILDING.md`'s account of the still are reworded to match. The mission needs it because the listing still shows the lanes, which the canvas has replaced, and the listing keeps its four stills and its one GIF. It is verified by a capture session ending in the new still, taken last and while its runs go, and by the three texts telling what that still shows.

---
