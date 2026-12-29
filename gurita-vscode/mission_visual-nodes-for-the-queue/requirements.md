# Visual nodes for the queue

## Goal

Give the run queue of the Gurita VS Code extension the system of visual nodes described in `ideas/visual-nodes-for-the-queue/idea.md`, in the manner of n8n: a free canvas on which the user lays out the actions on a project's ideas and missions as nodes, drags them anywhere, and connects them by drawing lines. It is for a user whose other interfaces are all drag-and-drop and node-based, who does not know how to use the queue's present window and finds it confusing what each of its buttons does. Nodes are added and edited on the canvas itself and show the work as it moves through them, and a flow can branch, can have one node wait for several others, and can be saved and used again on any mission. The flow it is for first is the normal one, saved once and dropped on any idea: Promote to mission, Review requirements, Derive and complete tasks, Finish mission. The actions of one mission always run one after another, as they do today.

## Relevant starting state

### The idea behind the goal

`ideas/visual-nodes-for-the-queue/idea.md` holds what the goal calls the system of visual nodes. Under **What it should be like** it names four things: a free canvas that is panned and zoomed, with nodes dragged anywhere and a wait set by drawing a line from one node to another; a `+` on a node's edge that adds the next node, and a click on a node that opens its settings; nodes and lines that change colour as the work moves through them; and branches, one node waiting for several others, and a saved flow used again on any mission. Under **What must stay** it names one thing only, that the actions of one mission run one after another. Under **Decisions to be made during delivery** it leaves five entries to this mission: **Present window**, **Drawing the nodes**, **Branches**, **Saved flows**, and **Starting a flow**. It was handed over with no open question, none of the five was carried into `open_questions.xml`, which is empty, and nothing edits the idea until this mission's finish removes it.

### The queue as it is kept

`src/canvasQueue.ts` holds the whole queue, its nodes and whether it is paused, in the project's `workspaceState` under `gurita.canvasQueue`; the rows once kept under `gurita.queue` are neither read nor removed. A node holds its id, its idea or mission, one of six states (`waiting`, `running`, `done`, `stopped`, `skipped`, `notRecorded`), what it runs (a recipe by name in a kept variant, Auto-assign, or a condition, which runs nothing), its selected and typed values, every node it waits for, its place on the surface, and whether the user released it. A line on the canvas is such a wait and nothing else, it may join any two nodes, and one leaving a condition is kept with the exit it leaves by. The stored value is read back by `readCanvasQueue`, which passes over by itself a node not in form and then reads the queue as paused, and of two unjoined nodes free at once the one standing first in the list goes first.

### What starts an action

`src/canvasDue.ts` gives a released node once every node it waits for counts as done, at most one of each idea or mission, and none while another of that one runs; different ideas and missions run side by side in any number. `src/queueEngine.ts` alone starts a due node, through the functions the page buttons start with, after it has looked afresh at the node's mission or idea, at its open question, and for task work at the scope gate. A node added is only laid out until the user starts its flow, all nodes joined to it by lines, which releases the nodes the flow holds at that moment (`startFlow` in `src/canvasLines.ts`); beside that one control pauses every start. A run's end is told by the `runs` listener of `src/runs.ts` as done or not. A stopped node holds what waits for it until the user picks Run again, Count as done, or Remove, and a run cut off by a reload counts as stopped.

### Conditions the queue acts on

The user sets one condition, a node of its own that asks whether its idea or mission holds an open question and has the exits Yes and No. It is decided as the run before it ends as done, and the waiting nodes of the same idea or mission that only the way not taken leads to are marked `skipped` (`src/canvasUpkeep.ts`). By itself the queue also marks `skipped` the rounds of Approve picks and review again joined directly behind a round that left no open question, passes over an action whose mission is finished or whose idea is handed over, and marks an answer or an input `notRecorded` where its question is gone. Beside its open questions with their alternatives and picks, the extension reads of a mission whether it is started, its remaining tasks, and its review commits, from which `nextStep` in `src/workflow.ts` chooses its step.

### Saved flows

A flow is saved from marked nodes of one idea or mission (`src/flowSaving.ts`) into `~/.gurita/flows.json`, which `src/savedFlows.ts` alone reads and writes. It keeps each node's recipe and variant or its condition, the lines between them, and how they stood to each other, with no idea, mission, or value, so a node that takes a typed or picked value is left out. The flows stand in a palette at the canvas's left edge and are dragged onto an idea or a mission, whose nodes are then added only laid out (`addFlow` in `src/canvasLines.ts`). The extension ships no flow, and Add a series with its fixed flow is gone. Derive and complete tasks is one action made of three runs that follow one another, an action is queued only in a variant with no interactive line and no last line for Claude Desktop (`src/queueVariants.ts`), and `nodeActions` in `src/queueActions.ts` offers every action of an idea or mission.

### Nodes of ideas and missions

An idea's nodes may hold actions on the mission its promotion is still to make, and after the handover they go on as that mission's, keeping their ids, places, and lines (`goOnAsMission` in `src/canvasUpkeep.ts`). A run started by hand on an idea or mission with something waiting is given a running node ahead of what comes next there, and a page button clicked while a run goes puts its action, released, directly behind that run. The queue draws the lines of the nodes it sets in by itself and moves no standing node. Ids are never used again.

### The queue's window

The queue has one window, the webview panel `gurita.queue` titled Gurita Queue, opened only by the user through `gurita.openQueue`: a numbered-list icon in the side-bar view's title bar and in the title bar of every mission's and idea's window, a Command Palette command, and the **Open queue** button of notifications. `src/queueWindow.ts` posts the stored queue, worded by `src/canvasPosted.ts`, to the page script `src/webview/queue.ts`, which draws the canvas, panned and zoomed as one surface. Its head holds Pause queue, Add an action, Clear everything done, and Save as flow; the palette stands at the left edge and one node's settings at the right side. Every node has one size and five lines, title, action, state, subject, and a line on the state, with its controls on its edges, and the lines between nodes tell by colour how far the work has come. The lanes, their boxes, and the buttons beneath them are gone.

### Rules the queue's window stands under

`gurita-vscode/src/README.md` holds the queue's rules in force, each with its reason. Among them: nodes are placed by dragging alone while every line can also be drawn and cut by key, colour on the canvas tells the state alone, the settings stand beside the canvas and never over it, only the user opens the window, the page draws and cuts no line itself, and what is done stays until the user clears it. What is lost of the stored queue may only hold work back, every change that adds a wait to a standing node is checked for a circle, and what is held is worked out from the states and lines. `notes/extension.md` adds that the canvas is told once, in its section of `USAGE.md`.

### Pages and the build

Each window is a module in `src/` with one page script in `src/webview/`, compiled by `tsc` one file per source with no bundler, and loaded as plain scripts by `pageShell` in `src/pane.ts`, which also holds the one stylesheet of all pages, the canvas's rules among them. Its content policy is `default-src 'none'`, with styles by nonce alone and scripts by nonce or from the webview's own source, and a panel reads files from `out/webview` only. `package.json` holds `devDependencies` only, `.vscodeignore` drops `node_modules/`, and `notes/extension.md` states as a rule that the VSIX carries no library. The queue's page alone draws with SVG, its lines, and alone is dragged, panned, and zoomed. Its panel is created without `retainContextWhenHidden` and its page saves only which node's settings stand open, so pan, zoom, and marks start afresh each time its tab is shown.

### Where the extension keeps things

What belongs to one project on one machine is kept in `workspaceState`, each part under a key of its own and read back through a check of its form: the queue, the variant selections, the colours, the icons, the task picks, and the task sessions. What belongs to the user is kept in `~/.gurita/`: `variants.json` and `flows.json`, which the extension alone writes, and the own recipe file `recipes.md`, which it only reads and whose path `gurita.ownRecipesFile` sets. A project's own recipes are read from `gurita_recipes.md` in its root, and nothing of the queue is written into a project's tree. A recipe is a named chain of lines with its variants and runs as one action; a saved flow is what spans several.

### The queue outside its window

`src/canvasWork.ts` works out from the stored queue what shows elsewhere: a count such as `2 queued` on the side-bar row of a mission or an idea, with its waiting actions in the hover text, and one line in the status area of its page naming the next action and what it waits for. Notifications tell of each queued run that stopped, of a mission or idea held with no run stopping, and of the whole queue being done, the last two with an **Open queue** button, and a held one shows the bell on its side-bar row. All of these read the stored queue and the causes the engine holds nodes for, never the window. The Discord bridge shows nothing of the queue.

### One-way doors in the mission windows

The question document can carry a `<one-way-door>` element on an open question, the mark of an answer hard to undo with one sentence as its reason, which `src/questions.ts` reads. `drawCard` in `src/webview/page.ts` draws it as a `One-way door` badge with the reason in a slot between the question text and the alternatives, on marked cards alone, and `missionRow` in `src/missionRows.ts` counts the marked questions in the side-bar row. The step, the recipes, and the queue, its condition included, ignore the mark. `fitQuestion` in `page.ts` gives the question text the height of the mission's longest one on every card and does not measure the mark's slot, so what follows that slot stands lower on a marked card.

### Tests, documents, and captures

Fifteen test files under `src/test/` cover the queue with `node:test`, `canvas*.test.ts`, `queue*.test.ts`, and `savedFlows.test.ts`, `queueEngine.test.ts` alone holding 2,510 lines, and `queuePage.test.ts` runs the compiled page script against `fakePage.ts`, a small stand-in for the DOM with no layout beyond the sizes a test gives it. `USAGE.md` has the section `## The queue's canvas`, to which its other sections refer. The listing, `README.md`, has a section `## The queue` with the still `media/queue-window.png` of the canvas, which `scripts/capture_demo.js` takes last in its session, finding the page's controls by their classes and `data-asks`. The latest release tag, `gurita-vscode-1.0.1` of 2026-12-21, precedes every commit of the queue, and `CHANGELOG.md` holds no entry on it, so neither the lanes nor the canvas has been published in a release.

### Record and work in flight

No other mission is live, so nothing holds `gurita-vscode/`, the scope all extension missions of this repository share. `gurita-vscode/mission_vs-code-run-queue/` was finished on 2026-12-28, directly before this mission was defined, and its 48 decisions stand in its `Mission-finish:` commit, read back with `missions.py show`. `core/skills/mission_one-way-door-questions/` was finished on 2026-12-29 and changed the extension in three of its tasks, reading the mark, its badge on the cards, and its count on the side-bar row. This mission's derived tasks are all completed, the canvas and its saved flows standing in the tree, and its `TASKS_TODO.md` holds no task.

## Decisions

### Fate of the present window

The canvas takes the place of the lanes. It becomes the whole content of the one Gurita Queue panel, opened by the same queue icon and the same Command Palette command, and the lanes, their boxes, and the buttons beneath the boxes are removed from the extension. What those buttons do beyond arranging, such as Pause queue, Clear everything done, and the three choices on a stopped action, is offered on the canvas instead. No other view of the queue is kept: the lanes were published in no release, and no part of the queue is built, tested, and explained twice.

### Keyboard arranging on the canvas

Whatever changes what runs and when can be done by keyboard alone, through commands on a focused node: a list of the other nodes from which a wait is picked or taken away, with a circle refused as today, and a command that fixes the order. Where a node stands, which changes nothing that runs, is changed by dragging only, and a node added by keyboard gets its place from the extension. Of the rule in force only the ban on dragging is lifted; the keyboard keeps reaching every arrangement that bears on a run.

### Drawing means and library

The canvas is written in the extension itself, with no library, so the rule that the VSIX carries no library stands. Each node is an HTML element placed by a transform on one surface that is panned and zoomed as a whole, and the lines are paths in one SVG layer lying on the same surface. Dragging, panning, zooming, and drawing a line are pointer and wheel handlers in the queue's page script, compiled by `tsc` as today and within the page's content policy. The nodes stay ordinary page elements, so focus, the theme's colours, the page tests, and the capture script go on working as on every other page.

### Order within one mission

The lines set the order wherever they are drawn, and every drawing is accepted. Where two nodes of one idea or mission are free at the same moment, the queue runs them one after another, the one added to the canvas first going first; a node that is free is not kept back by an earlier-added one still waiting for something else. The user fixes a different order by drawing a line between the two. No node starts while a run of the same idea or mission goes, and moving a node never changes what runs.

### Mission shown on nodes

Each node carries the title of its idea or mission as a line of its own, cut to one line, so it names its subject in words wherever it is dragged. Pointing at or selecting a node also brings out all the other nodes of the same idea or mission and dims the rest. No standing colour or frame marks the group, and colour on a node is left to tell its state alone.

### Branch conditions

A flow branches on one condition only: whether the node's mission or idea holds an open question once the run before the branch has ended as done, the check the extension already makes from the question document at a review round's end. Nothing else can be asked. A run that stopped takes no way on: it holds what stands behind it until the user picks Run again, Count as done, or Remove, as today.

### Setting a branch

The condition is a node of its own, added with the `+` or by drawing a line like any other node, with a look that tells it from an action. It stands behind the node whose outcome is asked about, runs nothing, and shows its condition in words, such as "Open questions left?", chosen in its settings. It has one way in and two exits on its edge, each with its outcome in words beside it, such as Yes and No, and the user draws a line from each exit to the node that follows on that outcome. Both exits belong to the one condition, so the two ways cannot be given the same outcome. Action nodes keep a single plain exit.

### Way not taken

As a branch is decided, every node of the same idea or mission that can be reached only through the way not taken is marked skipped with a note naming the branch, also one that has a further wait on something outside the way. The node where both ways meet starts once the way taken has reached it. A node of another idea or mission is never skipped by the branch: it takes its wait for a skipped node as done. So a branch steers its own idea or mission alone, and the skipped state is used with its note and its clearing as they stand.

### Lines leading back

Every flow only leads onward. No line may lead back and no node repeats itself: a line that would close a circle is refused as it is drawn, with the nodes of the circle named, and a node that is done never runs again. This is a standing rule of the canvas, not a postponement. A part that may be needed several times is laid out as that many nodes, for example three nodes of Approve picks and review again one behind the other, and a further round is a further node the user adds.

### Round skipping beside branches

The queue goes on skipping by itself as today: when a round of Approve picks and review again ends as done and leaves no open question, the rounds joined directly behind it are skipped, up to the first other node. A branch the user set behind a round ends that group just as a different action does, so from there on the branch alone decides, and a round on either of its ways is not skipped by this rule. The rule is not a setting and cannot be turned off.

### When nodes start

Nodes start only once the user has started them. Each flow, meaning all nodes joined by lines, is started by itself, and the start releases the nodes it holds at that moment. The release is kept on each node: a node added to the flow later is laid out only, until the user starts the flow again, while the released ones go on, whatever lines are drawn, joined, or cut meanwhile. An action clicked on a mission's or an idea's page counts as released. The pause of the whole queue stays.

### Where node settings open

A click on a node opens an area at the side of the canvas's page that stays open from node to node, with the flow still in view. It shows everything the node holds, and the variant and the selected values are changed in it. The typed text is only shown there, with a button that opens it in the input panel, the editor tab with one large text field used today, which keeps a long text through a hidden tab and which no redraw of the queue's page touches. The rule that the window has no details area is withdrawn for the canvas.

### Saved flow storage

A saved flow is kept in a new file of the extension's own in `~/.gurita/`, such as `flows.json`, beside `variants.json` and written by the extension alone. It can be used in every project of the user on this machine, and by nobody else, and nothing of it is written into a project's tree. A node whose recipe a project lacks is held there as the queue already holds one.

### What a saved flow keeps

A saved flow keeps each node's action and the name of its variant, and holds only actions that need no typed or picked value. Nodes such as Answer or Give input cannot be saved in a flow and are added by hand on the idea or mission they are for. So a flow is put on any idea or mission with nothing asked for its nodes and can carry no text to the wrong place.

### Placing a saved flow

The saved flows stand in a palette at the canvas's edge, and the user drags one onto the canvas. Dropped on a node, or among the nodes, of an idea or a mission, it goes to that one. Dropped on empty canvas, it opens a QuickPick of the live missions and the ideas not handed over, the list the queue already asks with, and the flow lands where it was dropped once one is picked.

### Tie to the saved flow

Putting a saved flow on an idea or a mission makes nodes like any others, and nothing is kept of where they came from. A later change of the saved flow counts only for the times it is put somewhere from then on. A node already placed is changed on the canvas by itself, so what stands on the canvas is exactly what will run and only the user's own hand changes it.

### Queue kept before the canvas

Nothing is done for the old queue, which was published in no release. The canvas's queue is kept under a new key, in a form free of today's rows, and starts empty, and the old value is neither read, told of, nor removed: no conversion, reader, or message is kept for it, and no old action can start unseen. Whoever has such a queue lets it finish or notes what it holds before updating.

### Canvas in the usage reference

`USAGE.md` gets a section on the canvas with parts beneath it, as the mission windows and the Settings window have: how nodes are added, joined, branched, saved as a flow, and started, and beside that every control, every state of a node and a line, what holds a node back and how it is freed, what is kept over a reload, and which actions cannot be queued. The rules on the queue now spread over other sections are corrected and refer to it.

### Add a series afterwards

Add a series goes, with its button, its pick lists, and its fixed flow. Saved flows take the place of the fixed flow: to carry several ideas and missions through one after another, the user puts a saved flow on each and draws a line from the end of one to the start of the next. The canvas stays the one way to do this, and no second notion of a flow is kept.

### Saving a flow

A flow is saved only from nodes that already stand on the queue's canvas for some idea or mission. The user marks them, all that stand there for it or only some, whatever state they are in, and saves them under a name; the saved flow takes the actions and lines without the idea or mission. There is no other place to draw one, and every node on the canvas belongs to an idea or mission. A saved flow is changed by altering such nodes and saving them again under the same name.

### Subjects of a saved flow

A saved flow holds the nodes of one idea or mission and only the lines between them. It is given that one idea or mission when it is used, and an idea's flow goes on over the mission its promotion makes, as a row does today. A line to a node of another idea or mission is no part of the flow: it is left out when the flow is saved, and the user draws it by hand on the canvas once the flow has been put there.

### Normal flow ready-made

The extension ships no flow and offers no example. The list of saved flows is empty at first, and the user adds the four nodes of the normal flow, connects them, and saves the flow once before using it. So the extension has no flow to keep in step with the recipes, and every saved flow is one the user made.

### Flow on work under way

Every node of the flow is added, waiting, exactly as the flow was saved, whatever step the idea or mission stands at and whatever the canvas already holds for it. The extension makes no forecast of where a mission will lead and leaves nothing out for not fitting the step; the user removes the nodes not wanted.

### Nodes the queue places

The extension sets a node the user did not place into the way of its idea or mission and draws its lines itself: a run started by hand directly ahead of the nodes that come next, an action clicked during a run directly behind that run, several in the order of their clicks, with the line that led to the next nodes now leading through the new one. No standing node is moved: the new one goes to the nearest free spot beside the run or the next node, such as just below the line it was set into. As today, a run by hand gets a node only where something of its idea or mission waits; where nothing stood there before, the nodes go to a free spot below everything on the canvas.

### Listing still of the canvas

`scripts/capture_demo.js` takes `media/queue-window.png` again, now of the canvas holding several ideas and missions with nodes running and waiting and lines between them. Its `fillQueue` step, which presses the present window's buttons and waits for its lanes and boxes, is rewritten to fill the canvas and wait for its nodes. The listing's section on the queue, the still's description, and `BUILDING.md`'s account of the still are reworded to match. The listing keeps its four stills and its one GIF.

## Out of Scope

