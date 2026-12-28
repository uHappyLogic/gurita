# Gurita for VS Code

Gurita for VS Code (`gurita-vscode`) puts the Gurita plugin's live missions, and the ideas
they start from, in a side-bar view behind its own activity-bar entry and in a window per mission and
per idea in the editor area: each with its open questions, a mission's with its remaining tasks too,
and buttons that run the plugin's skills as recipes in a terminal. It drives the `claude` and `agy` command-line tools with the
Gurita plugin installed in them; it does not replace the plugin.

## The side-bar view

![The Gurita side-bar view: Bootstrap the workflow and New idea, each described by its variant's model and effort, above a live mission's row, its own icon a red flame, with its short step name and its question and task counts, the Ideas group holding one idea, its own icon a green beaker, with its count of open questions, and the Finished missions row](media/sidebar-view.png)

The **Missions** view, behind the Gurita entry in the activity bar, is where you start: it lists
every live mission with its next workflow step and its counts of open questions and remaining
tasks, offers the workflow bootstrap while the project lacks it, and keeps the finished missions one
row away. Every mission starts from an idea, a document under `ideas/` saying what you want done:
**New idea** opens one from the description you type, in a conversation about it, and the **Ideas**
group lists the project's ideas, each with where it stands: no review recorded, its count of open
questions, or reviewed. **Promote to Mission** on an idea's row turns the idea into a mission, working
out by itself where in the project that mission belongs; an idea handed over to a live mission leaves
the group, the mission's own row standing for it.

Every live mission and every idea has an icon of its own, such as a flame, a beaker, or a squirrel, in
a colour taken from your theme's terminal colours, so you can match what belongs together at a glance:
the icon stands in that colour on the row in the side bar, on the window's editor tab (in VS Code 1.108
or later), and on every terminal a run of it opens. A mission keeps the icon and the colour of the idea
it was promoted from.

## An idea's window

A click on an idea's row opens its window, where the idea is shaped before any mission exists. It
shows the idea's goal on request and opens its `idea.md` in an ordinary editor tab, and its three
actions review the idea for what only you can give, ask a question about it or tell it something new,
and promote it to a mission. Its open questions stand one card at a time, each with its samples and
the button **Give input**, which each sample carries too, starting your input from that sample's text,
and a tab beside them lists the decisions to be made
during delivery as cards, each with its own **Give input**. While a run of the idea goes, the window
names it, with **Show terminal** and **Show thinking** beside it, and queues what you click directly
behind it. Once the idea is handed over, its window stays to read, names the mission it became,
and opens from that mission's page with **Open idea**.

## A mission page

![A mission's page, its tab carrying the same yellow squirrel icon as the tab of the idea it was promoted from beside it: the directory it will hold beneath its title, its workflow diagram with derive tasks filled, the status area saying the last run finished, the Actions list with its buttons all of one width, the step's one primary button among them, each recipe's button with its variant's name, the steps of a chain such as answer, derive or a model and effort such as fable high, a dropdown, a gear, and a note, and the question view on the first of three open questions with its recommended alternative first](media/mission-page.png)

A click on a mission's row opens its page, where the work on that mission is done: the workflow
diagram fills the step to run next, the actions that fit that step run their recipes in a
terminal with one click, and the question view walks the open questions one card at a time, each
with its pick, its alternatives, and the buttons that discuss or answer it, beside the mission's
remaining and completed tasks. Beneath its name each shipped recipe's button says what a click runs, such
as the steps of a chain or the model and effort of a single line, and the small gear beside a button,
here as in an idea's window, opens the Settings window at that action's entry. While a run goes, the status area
names it and carries **Show terminal** and **Show thinking**, which opens the session of the running
task, or of the running Claude Code step, in a window that follows what the model thinks and does.
Each remaining task shows the harness, model, and effort it runs under, picked by you, else assigned by **Auto-assign** following the project's assignment
guideline, or else your default, and **Complete tasks** starts the task run: one terminal
that completes the remaining tasks one at a time, each in a session of its own under that
assignment, and hands a task that stops to you in that task's own session. **Derive and complete
tasks** derives the tasks, runs **Auto-assign** over them while the project has an assignment
guideline, and then starts that same task run.

## The queue

![The Gurita Queue window: a canvas of nodes joined by lines, each node naming its mission or idea, its action, and its state. At the top Pocket Ledger Foundations, with Review requirements running and Derive and complete tasks and Finish mission waiting behind it; from that Finish mission a line leads down to Monthly Budgets, with Promote to mission, Review requirements, Derive and complete tasks, and Finish mission waiting one behind the other; and beneath them Recurring Expenses, with Review idea running, a rounded condition, Open questions left?, with the exits Yes and No, and Promote to mission waiting on No. The running nodes and the lines leading from them are blue, at the left edge the palette Saved flows holds one flow, Idea to finish, and above stand the buttons Pause queue, Add an action, Clear everything done, and Save as flow](media/queue-window.png)

The queue, behind the numbered list in the view's title bar, is where you line up what is to run next,
across all your missions and ideas, so that each action starts by itself once all it waits for is
done. It is a free canvas: every action is a node you drag wherever you like, and a line you draw from one
node to another has the second wait for the first. The `+` on a node adds the next action behind it, and a
click on a node opens its settings beside the canvas. The actions of one mission or idea run one at a
time, while different ones run side by side unless a line joins them, such as an idea's promotion waiting
for the finish of the mission before it. A node can wait for several others, and a condition, **Open
questions left?**, has the flow go on one way or the other. Nothing you lay out runs until you click
**Start flow**, and from then on the colours of the nodes and lines show how far the work has come.

Mark the nodes of a mission or an idea and **Save as flow** keeps them under a name in the palette at the
canvas's edge, from where you drag them onto any other mission or idea, in every project on your machine.
**Pause queue** lets what runs go on to its end and starts nothing new. An action that stops holds
what waits for it until you run it again, count it as done, or remove it, and everything else goes on.
Conversations and actions sent to Claude Desktop cannot be queued, and the queue's runs go only while the
project is open in VS Code: one cut off by closing or reloading the window counts as stopped, and the rest
of the queue goes on once the project is open again.

## The Settings window

![The Gurita Settings window: the links to its collapsible sections, the harness check for Claude Code, Antigravity, Codex, and Claude Desktop, and each harness's models and efforts as chips, the blocks of the harnesses that cannot run dimmed, beside the side-bar view with a finished mission's row under Finished missions, and the tabs of that mission and its idea with the one icon they share](media/settings-window.png)

The Settings window, behind the gear in the view's title bar, is where you set up how runs are
made: it checks that each harness has the Gurita plugin installed and up to date and installs or
updates it, enables or disables each harness, keeps each harness's models and efforts, and lets
you duplicate, rename, and re-point every variant of every recipe onto another harness, model, or
effort. Under **Variants** each recipe a button runs is found by the name that button carries, a pick
changes the variant itself, a shipped one included, and **Reset** returns a variant's lines to the
default the extension proposes, or to those of the recipe file or the variant it comes from. Its **Discord** section, if you want it, connects the project to a Discord server through a
bot of its own, which keeps four channels in a category there: an `active-missions` forum with
one post per live mission, whose first message is the mission's status, edited in place and
tagged by the mission's state; a `needs-you` inbox with one message per thing waiting on you,
mentioning the people you list and removed once it is settled; a `finished-missions` forum
with one post per mission finished from then on; and a `development-ideas` forum with one post per
idea, holding its state, its count of open questions, and its goal, tagged by that state, marked once
the idea is handed over, and removed once the idea is gone from the project. An interactive session
on a mission or on an existing idea is opened for Claude Code's Remote Control, so you can carry it on from claude.ai/code or the Claude app away from the
machine. The one thing taken back from Discord is **End session**, a button on the inbox message
of a task handed to you in a Claude Code session, which only the people you list may click:
nothing in Discord starts a run or answers a question. **Rebuild** removes, once you confirm what
it names, everything standing in the project's category and makes the four channels anew from
the live missions and the ideas alone.

## See it run

![One idea, Savings Goals, carried from New idea to Finish mission in VS Code, the runs' terminal standing between the Gurita side bar and the idea's or mission's window: the idea is typed in and opened, Promote to mission turns it into a mission that keeps its yellow squirrel icon, Review requirements raises three open questions with alternatives and picks, Answer with this alternative settles the first, Derive and complete tasks records the remaining picks, derives three tasks, and completes them one by one, and Finish mission leaves the mission's summary and completed tasks to read under Finished missions](media/demo.gif)

The extension runs only on macOS, Linux, or through Remote-WSL. On native Windows it shows one
message saying so and leaves its view, windows, and runner inert; in a Remote-WSL window it runs
on the Linux side and works as it does on Linux.

Everything the extension does, view by view and window by window, is documented in
[USAGE.md](https://github.com/uHappyLogic/gurita/blob/main/gurita-vscode/USAGE.md). To build the
extension from a checkout of the Gurita repository instead, see
[BUILDING.md](https://github.com/uHappyLogic/gurita/blob/main/gurita-vscode/BUILDING.md).

## What the extension needs

- VS Code 1.107.0 or later, or an editor built on VS Code 1.107.0 or later.
- `python3`, 3.9 or later, on `PATH`: the extension runs the bundled missions tool and its own
  runner with it. No Node install is needed.
- `git`: the project root is the top level of a git work tree.
- `claude` and, for the `agy` lines, `agy`, each with the Gurita plugin installed, on the
  `PATH` of the shell the runner starts. The Settings window can install or update the plugin
  for you (see
  [Installing and updating the plugin](https://github.com/uHappyLogic/gurita/blob/main/gurita-vscode/USAGE.md#installing-and-updating-the-plugin)
  in USAGE.md).
- macOS or Linux. On Windows only through Remote-WSL, where the extension runs on the Linux side.
- To connect a project to Discord, which is optional: a Discord application of the project's own
  with a bot, whose token you give the Settings window; a server the bot is added to by a member
  holding Manage Server, with the five permissions its link asks for (View Channels, Send
  Messages, Send Messages in Threads, Embed Links, and Manage Channels); the Discord user ids of
  the people the inbox mentions, who alone may click **End session**; and a VS Code window of
  the project open, since the connection runs in the extension. Reaching an interactive session
  through Remote Control also needs a `claude` recent enough to offer it, with Remote Control not
  turned off in its settings (`disableRemoteControl`). See
  [Discord](https://github.com/uHappyLogic/gurita/blob/main/gurita-vscode/USAGE.md#discord) in
  USAGE.md.

## Installing

Install the extension from the Extensions view by searching for **Gurita for VS Code**, or from
the command line:

```
code --install-extension BusyMinds.gurita-vscode
```

The installed extension's id is `BusyMinds.gurita-vscode`, and its version is the extension's
own, independent of the Gurita plugin's. To remove it, run
`code --uninstall-extension BusyMinds.gurita-vscode`.
