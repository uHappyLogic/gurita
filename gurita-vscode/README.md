# Gurita for VS Code

Gurita for VS Code (`gurita-vscode`) puts the Gurita plugin's live missions in a side-bar view
behind its own activity-bar entry and in a window per mission in the editor area: each mission's page with its question view and remaining tasks, and buttons that
run the plugin's skills as recipes in a terminal. It drives the `claude` and `agy` command-line tools with the
Gurita plugin installed in them; it does not replace the plugin.

## The side-bar view

![The Gurita side-bar view: Bootstrap the workflow, New mission, and Define mission, each described by its variant's model and effort, above a live mission's row with its short step name and its question and task counts, and the Finished missions row](media/sidebar-view.png)

The **Missions** view, behind the Gurita entry in the activity bar, is where you start: it lists
every live mission with its next workflow step and its counts of open questions and remaining
tasks, starts a new mission from **New mission** or **Define mission**, offers the workflow
bootstrap while the project lacks it, and keeps the finished missions one row away.

## A mission page

![A mission's page: the directory it will hold beneath its title, its workflow diagram with derive tasks filled, the status area saying how the last run ended, the Actions list with the step's one primary button and the mission-wide actions, each with its note, and the question view on its first open question with its recommended alternative first](media/mission-page.png)

A click on a mission's row opens its page, where the work on that mission is done: the workflow
diagram fills the step to run next, the actions that fit that step run their recipes in a
terminal with one click, and the question view walks the open questions one card at a time, each
with its pick, its alternatives, and the buttons that discuss or answer it, beside the mission's
remaining and completed tasks. Each remaining task shows the harness, model, and effort it runs
under, picked by you, else assigned by **Auto-assign** following the project's assignment
guideline, or else your default, and **Complete tasks** starts the task run: one terminal
that completes the remaining tasks one at a time, each in a session of its own under that
assignment, and hands a task that stops to you in that task's own session. **Derive and complete
tasks** derives the tasks, runs **Auto-assign** over them while the project has an assignment
guideline, and then starts that same task run.

## The Settings window

![The Gurita Settings window: the links to its collapsible sections, the harness check for Claude Code, Antigravity, Codex, and Claude Desktop, and each harness's models and efforts as chips, the blocks of the harnesses that cannot run dimmed](media/settings-window.png)

The Settings window, behind the gear in the view's title bar, is where you set up how runs are
made: it checks that each harness has the Gurita plugin installed and up to date and installs or
updates it, enables or disables each harness, keeps each harness's models and efforts, and lets
you duplicate, rename, and re-point every variant of every recipe onto another harness, model, or
effort. Its **Discord** section, if you want it, connects the project to a Discord server through a
bot of its own, which keeps three channels in a category there: an `active-missions` forum with
one post per live mission, whose first message is the mission's status, edited in place and
tagged by the mission's state; a `needs-you` inbox with one message per thing waiting on you,
mentioning the people you list and removed once it is settled; and a `finished-missions` forum
with one post per mission finished from then on. An interactive session is opened for Claude
Code's Remote Control, so you can carry it on from claude.ai/code or the Claude app away from the
machine. The one thing taken back from Discord is **End session**, a button on the inbox message
of a task handed to you in a Claude Code session, which only the people you list may click:
nothing in Discord starts a run or answers a question. **Rebuild** removes, once you confirm what
it names, everything standing in the project's category and makes the three channels anew from
the live missions alone.

## See it run

![A sample mission opened from the Gurita side-bar view, and its Review requirements recipe running in a terminal while the mission's status area follows it, until the page reports the run finished and fills derive tasks](media/demo.gif)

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
