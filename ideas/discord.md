# Discord control for Gurita for VS Code

A draft, written 2026-12-07, of a bridge between the VS Code extension and a Discord server: the extension reports what its missions and runs are doing into the server, and a person away from the machine fires from Discord the same actions a mission page offers, and opens an interactive session over the network where a run needs a conversation. It is a potential shape of the work, not a plan, and none of it is decided. The draft uses the extension's words as `gurita-vscode/USAGE.md` has them today (recipe, variant, run, chain, headless line, interactive line, task run, end file, mission page, question card) and points at that document's sections for how each of them works, restating none of it. It calls the new part **the bridge**.

## Why

A mission's work is mostly waiting. A chain of headless lines runs for minutes and a task run for hours, and between them stand the moments only a person can settle: picks to approve, a question to answer by hand, a discussion, a task whose session stopped. Today every one of those moments is settled at the machine: the run-end notification is a VS Code notification, the question card is a page in an editor tab, and an interactive line is a session in a terminal of that window. A person who steps away learns nothing until they come back, and the mission stands idle meanwhile.

The extension already knows exactly when a mission needs its person. `USAGE.md` (The mission rows) defines the two states in which a mission waits on you, and its run-end notification and status area say how every run ended. The bridge carries those same facts to a place the person carries with them, and carries their answer back.

## The shape

Six statements hold the design together, and everything below follows from them.

- **The bridge is optional.** The extension works without it exactly as `gurita-vscode/USAGE.md` describes it today, and a project gets a bridge only when its owner connects it by hand in the Settings window (see Setting it up). Until then no credential is asked for, no connection is opened, nothing is posted, and no run differs by a word: what the bridge adds to a run, the Remote Control flag and its hook among them, is added only while the project is connected, and **Disconnect** ends it.
- **Discord is a second surface of the extension, never a second runner.** A button in Discord does what the same button on the mission page does: the extension resolves the recipe and its selected variant, starts the bundled runner in a terminal of the VS Code window, and tracks the run to its end file. The bridge starts no process of its own, composes no line, and reads no skill's output. A click from Discord is refused wherever a click on the page is refused, for the same reason and in the same words.
- **Discord holds no state.** Every message the bridge posts is drawn from the read the side-bar view and the mission windows are drawn from, and is redrawn on every re-read. A button that outlived the state it was drawn for, such as an alternative of a question already answered, starts nothing: the bridge says the message is stale and redraws it.
- **The machine only dials out.** The extension host opens the connection to Discord, and Remote Control (below) dials out to Anthropic. No port is opened on the machine and no relay service stands between it and Discord, so there is nothing to host.
- **Whoever may act in Discord is the person at the keyboard.** The shipped recipes' lines carry `--dangerously-skip-permissions`, and a value typed in Discord becomes prompt text of such a line. The bridge therefore takes actions only from Discord users the machine's owner has listed (see Who may act).
- **An interactive session is reached one way, `claude --remote-control`.** Where a run needs a conversation, the bridge opens the session for Claude Code's Remote Control and posts the way in, and it has no other means: no conversation is carried through Discord, no terminal is shared, and no other harness's session is reached. An action fired from Discord that would open an interactive session opens it that way or is refused (see The session over the network).

```mermaid
flowchart LR
    subgraph Machine["The machine, VS Code window open on the project"]
        Ext["Extension<br/>(side-bar view, mission pages)"]
        Bridge["The bridge<br/>(inside the extension host)"]
        Runner["runner.py in a terminal<br/>chain · loop · assign"]
        Session["Interactive session<br/>claude --remote-control"]
        Ext --- Bridge
        Ext -->|starts, reads end file| Runner
        Runner --> Session
    end
    Discord["Discord server<br/>one channel per live mission"]
    Anthropic["claude.ai/code<br/>Claude apps"]
    Person(("Person<br/>away"))

    Bridge -->|"Gateway, outbound WebSocket<br/>posts over HTTPS"| Discord
    Session -->|"Remote Control, outbound HTTPS"| Anthropic
    Person -->|"reads, clicks, types"| Discord
    Person -->|"opens the session link"| Anthropic
```

The bridge lives only while a VS Code window stands open on the project and the machine is awake. It is not a daemon and does not run missions with the editor closed; that is the orchestrator's ground, drafted in `ideas/kepala.md`, for which the server laid out here could later be the place its team is asked.

## What Discord shows

Discord has three levels, a category holding channels and a channel holding threads, and the layout gives each of them one thing of the project's: the project is a category, a mission is a channel, and a stage of the mission is a thread. It is one possibility, chosen so that Discord's own structure carries the extension's and the bridge invents none.

- **One category per project**, under the name the settings give it (see Setting it up). It is the side-bar view in Discord's terms: the channels standing in it are the live missions, with two standing channels beside them.
- **One channel per live mission**, named by the mission's slug, the scope added where two live missions share one, as the mission windows' tabs add it, with the mission's title and path as its topic. The bridge makes the channel on the first re-read that lists the mission, however it came to be: defined from Discord, defined at the machine, or arriving with a pull.
- **The channel's own timeline holds what belongs to no stage.** One pinned status message carries the mission's facts as its row's hover text spells them out (the path, the directory it holds, the next step, the counts of open questions and remaining tasks, whether a run is going), the buttons the mission page lists for that step, the mission-wide actions, and a link to the current stage's thread. It is edited in place on every re-read. Beneath it the timeline gets one line each time the mission moves to another stage, and nothing else.
- **One thread per stage**, named by the step's full name. A thread is made when the mission first reaches its stage, never ahead of it, so a channel shows as many threads as its mission has seen stages. What a thread holds depends on its stage:

| Stage | What its thread holds |
|---|---|
| First review round | The run of `Review requirements` as it passes its lines, the link to its recommendation session, and, once picks stand, the open questions as cards |
| Additional review round | One thread for every further round, each round opened by a line of its own: the answers the round recorded, as the last run's report lists them, how its review ended, and the cards of the questions it raised |
| Derive tasks | The run, then the derived task list by title, and what Auto-assign assigned |
| Execute tasks | One message per task, edited from in flight with its timer to completed with its time; a task that went to the person, with its session's link; a pause requested or withdrawn; the run's end |
| Finish | The finish run, and why it stopped when it did. When it finishes, the channel goes with it (see When a mission finishes) |

- **A run reports where it belongs.** A run whose recipe declares a step with its `Stage:` line reports in that step's thread. A run whose recipe declares none reports where it was started: an answer or a discussion fired from a question card beneath that card, and a mission-wide action in the thread of the step the mission stands at.
- **The bridge never closes a thread.** Discord archives a thread nobody writes in, after the time the thread was made with, and opens it again by itself when a message is sent into it. The thread of a stage a mission has passed so fades from the channel by itself and comes back when the mission steps back into that stage, such as from execution back into a review round.
- **Two standing channels.** `new-mission` holds what belongs to no mission: the two rows that start a mission, as buttons, and the bootstrap offer while the project is not bootstrapped. `finished-missions` holds the finished ones (see When a mission finishes).
- **The bot's presence is the bridge's.** A project has a bot of its own (see Setting it up), and it shows online exactly while that project's window has its bridge connected, so a person sees at a glance whether a click on the project would reach a machine. The mission windows show the same fact at the machine (see What the mission window shows).

A person is mentioned, so that their phone rings, only when a mission enters one of the two states in which it waits on you, and the mention is made in the thread holding what waits, so that it opens on the thing to act on. Everything else is posted silently.

### When a mission finishes

A finished mission keeps no channel. Its description is posted into `finished-missions` and its channel is removed.

- **What tells the bridge.** The mission is listed among the finished ones, by its `Mission-finish:` commit, as the Finished missions row learns it. Nothing else counts as a finish.
- **What is posted.** One message per mission in `finished-missions`: its title, its path, the day it was finished, and the summary the commit's body holds, a summary longer than a message continued in the next. Each carries **Capture principles**, as a finished mission's window does. The channel holds the missions finished since the project was connected; the earlier ones stand in the git log and under the Finished missions row.
- **What is removed.** The mission's channel, with every thread in it, once its description stands in `finished-missions` and never before.
- **What is lost.** Discord cannot undo a channel's removal, and whatever people wrote in its threads goes with it. That is accepted for two reasons. A category holds at most 50 channels, so finished missions' channels kept in it, or in an archive beside it, would fill it. And it is how the plugin itself treats a mission: its directory is removed and its record is the commit, so the channels standing are the live missions and `finished-missions` holds the finished ones.
- **Only a finish removes a channel.** A mission that leaves the live read without a finish commit, on a branch switch, a pull, or a reset, keeps its channel: its status message says the mission is not in the checked-out tree and carries no button, and is redrawn when the mission returns. A channel whose mission never returns is left for the owner to remove in Discord.

## What the mission window shows

The bridge is seen in the editor in two places: the Settings window, where it is set up (see Setting it up), and every mission window, which says whether the connection is active.

- **A mark while the connection is active.** While the project's bridge holds its Gateway connection to Discord, each open mission window carries a mark saying so on its mission's page. It is the fact the bot's presence shows in Discord, shown at the machine: a person about to step away sees, on the page they are leaving, that the mission will reach them and that a click from Discord will reach it.
- **Nothing while the project is not connected.** The bridge being optional, a project without one draws its mission page as today, with no mark and no place kept for one.
- **The mark follows the connection, not the re-read.** It is drawn when the connection comes up and taken away when it goes down, at that moment, since a connection can drop and return between two re-reads of the missions.
- **What is left open.** Where on the page the mark stands and what it looks like, and whether a connected project whose connection is down says so in words or by the mark's absence alone, are left to the mission that builds it.

## Setting it up

Connecting a project is four values in the Settings window and one click. The values are a credential, a target server, a category name, and the list of who may act; the click makes the category, where none stands yet, and everything in it.

- **The credential is a bot's token, one bot per project.** The machine's owner registers an application of their own in Discord's developer portal for each project they connect, and hands its bot token to the extension. As everything typed in the Settings window is, it is asked for in VS Code's own input box, drawn as a password, and it is kept in VS Code's secret storage for that project alone, never for the machine: a second project connected on the same machine holds the token of a second application. The window never shows it again: it shows that a credential is held and the name of the application it belongs to, read from Discord with it, with **Replace** and **Remove** beside it.
- **The target is a server's id, kept in the settings.** A bot cannot join a server by itself: a member holding Manage Server adds it through an authorization link. The extension composes that link from the application's id, with exactly the permissions the bridge uses and nothing more, and the window offers it as **Add the bot to a server**, opened in the browser. Once the bot is in, the target is picked among the servers it was added to, or its id is typed.
- **The category's name is a setting of the project**, a name of up to 100 characters as Discord has it, the project folder's name until it is changed. Several projects connected to one server so stand side by side, a category and a bot each, every bot added to the server through its own link.
- **One instance of a project is connected.** The bridge assumes that a project is connected to its server from one clone on one machine, and that this instance is the one that set the server up. A second clone, or the same project on a second machine, is never connected beside it, and the bridge neither looks for one nor guards against it.
- **Who may act** is the fourth value, a list of Discord user ids, without which the setup posts and nothing can be clicked (see Who may act).

**Set up Discord** is then the one click. It runs these steps in order and stops at the first that fails, naming it:

```mermaid
sequenceDiagram
autonumber
actor Owner as Owner, in the Settings window
participant Ext as Extension
participant Discord

Owner->>Ext: Click "Set up Discord"
Ext->>Discord: Read the application the token belongs to
Ext->>Discord: Is the bot in the target server, holding its permissions?
Ext->>Discord: Does a category stand under the configured name?
Ext->>Discord: Where none stands, create it, visible to the bot and administrators alone
Ext->>Discord: Create new-mission and finished-missions in it, where missing
Ext->>Discord: Create a channel for every live mission that has none: its status message, pinned, and its current stage's thread
Ext->>Ext: Remember the category's and the channels' ids for this project
Ext->>Discord: Open the Gateway connection
Ext->>Owner: Every check passes, the category's name shown
```

- **The category is made whole.** The two standing channels and every live mission's channel are made in the same click, each mission's with its status message and the thread of the stage it stands at; the threads of stages it has passed are not made up afterwards. Nothing is left to arrange by hand in Discord.
- **A category already standing under the configured name is the project's.** While no id is held for the project, on the first click and after a Disconnect, the setup looks in the target server for a category of the configured name. One it finds it takes as the project's, with the channels standing in it under the names the bridge gives, and creates only what is missing; where none stands it creates the category. Since one instance of the project is ever connected and it set the server up, such a category is its own from an earlier connection or one the owner prepared for it, never someone else's. Discord lists to a bot only the channels it can view, so a category the owner prepared is found only once the bot was admitted to it.
- **The category is made private.** The setup creates it visible to the bot and to the server's administrators alone: the request creating it denies View Channels to everyone and allows it to the bot, and Discord lets an administrator past every overwrite. The bridge sets visibility at no other time and keeps no list of readers. Admitting anyone else is the owner's, done afterwards on the category in Discord's own interface, and a category the setup found standing keeps the visibility it has. Every channel the bridge makes is meant to stay synced with the category, as Discord calls a channel whose overwrites equal its category's, so that what the owner changes on the category reaches every mission's channel, and a thread is seen by whoever sees its channel. What a channel made under a category starts with was not found stated; where it starts with none, the bridge passes the category's overwrites in the request creating the channel, which Discord allows for the permissions the bot itself holds.
- **From then on the bridge keeps it.** A channel is made when a mission appears in the live read and removed when the mission finishes, with no click, for as long as the project is connected.
- **The click can be repeated.** After the first run the category and each channel are known by their ids, kept in VS Code's storage for the open workspace beside the mission path each channel belongs to, never by their names, so renaming or moving one in Discord breaks nothing. A second click creates no second category: it repairs what is missing, a standing channel, a live mission's channel, a status message, creates the category afresh where it was deleted, and renames it where the configured name was changed since.
- **A check stands beside it**, drawn as the harness check is, one line per fact with its icon: the credential reads, the bot is in the target server, it holds each permission, the category and its standing channels stand, the connection is up. A failed line says what to do, such as adding the bot through the link. The category's line only reports: either that a category stands under the configured name, holding its two standing channels and open to the bot, or that it is missing, and then **Set up Discord** beside it is the way to create it. The check itself takes and creates nothing.
- **Disconnect** forgets the ids for the project and closes the connection. It deletes nothing in Discord, where the category and its channels stand until the owner removes them, and where a later **Set up Discord** finds them again by the category's name.

The permissions the link asks for are the ones Discord's documentation names for what the bridge does: View Channels, Send Messages, Send Messages in Threads, Create Public Threads, for a stage's thread, Embed Links, Attach Files, Pin Messages, for the status message, and Manage Channels. Manage Channels is held for good, not for the setup alone, since every mission's channel is made and removed under it. Manage Roles is not among them: the category's visibility is set in the request that creates it, where Discord lets a bot allow and deny the permissions it holds itself, and the bridge edits no overwrite afterwards, which is the request that takes Manage Roles.

The owner's own bot is asked for, where a bot shipped with Gurita would spare the portal, because a shipped bot's token cannot be packaged in an extension anyone can unpack: it would have to be held by a service between the machine and Discord, which The shape rules out.

A bot is asked for per project, where one for the machine would spare all but the first walk through the portal, because of what several windows would do under one token. Each window's bridge holds a Gateway session of its own, and Discord's documentation allows a token several sessions without saying whether each of them receives every interaction. With a token per project, and one instance of a project ever connected, a token holds exactly one session: nothing rests on what Discord does with several, no window knows of another, the bot's presence is the project's alone, and a token that leaks opens one project's posts. The price is the portal, the heaviest step of the setup, walked once for every project, and each bot added to the server by itself.

## How each flow is handled

The extension has a small number of kinds of run, and each meets the bridge differently. `USAGE.md` (The runner; Recipes; Complete tasks and the task run) describes what each one is; the table says only what the bridge adds, and What Discord shows says in which thread each of them reports.

| Run | Its lines | Started from Discord | While it goes | At its end |
|---|---|---|---|---|
| A chain of headless lines: `Derive tasks`, `Finish mission`, the card's **Answer** and **Answer with this alternative**, **Define mission**, the bootstrap | headless only | yes | one message, edited as each step's marker passes | the run-end notification's text, and what the run answered |
| A chain ending in an interactive line: `Review requirements`, `Approve picks and review again` | headless, then one interactive | yes, its interactive line on Claude Code | as above, then the session's link when the interactive line is reached | as above, once the session is left |
| One interactive line alone: **Discuss**, **New task**, **Ask in mission context**, **New mission**, **Capture principles** | one interactive | yes, on Claude Code | the session's link at once | that the session was left, and what it changed |
| The task run: `Complete tasks` | one headless session per task | yes | the task in flight and its timer; a link when a task goes to the person | the tasks completed, the run's time, and where it stopped |
| Auto-assign | headless | yes | one message | each task's assignment, or what it left |
| `Derive and complete tasks` | chain, Auto-assign, task run | yes | one message under its own name throughout | one report at its task run's end |
| A variant whose last line goes to Claude Desktop | not a run | no | nothing | nothing |

### A click from Discord

Every action takes the same path, whatever it starts.

```mermaid
sequenceDiagram
autonumber
actor Person
participant Discord
participant Bridge as Bridge (extension)
participant Runner as runner.py
participant Git as Project and git

Person->>Discord: Click "Derive tasks" on the mission's status message
Discord->>Bridge: The interaction, naming the user and the button
Bridge->>Bridge: Is the user listed? Is the button current?<br/>Is a run of this mission going?
Bridge->>Discord: Acknowledge within three seconds: started, or refused and why
Bridge->>Runner: Start the selected variant's chain, as a click on the page does
loop each line
    Runner->>Git: The line's session works and commits
    Bridge->>Discord: Edit the run's message in the stage's thread: step 2 of 2, elapsed time
end
Runner->>Bridge: The end file stands: finished, or stopped at a line
Bridge->>Git: Re-read the live missions
Bridge->>Discord: Post how the run ended, redraw the status message
```

Three of Discord's rules shape the path. An interaction must be answered within three seconds and its token serves follow-up messages for fifteen minutes, far less than a run takes, so the answer to a click only acknowledges it, and everything a run reports afterwards is posted as the bot's own message into the stage's thread. A button's `custom_id` holds at most 100 characters, too few for a mission path with a question's Short Title, so a button carries a short key the bridge resolves against the current read, which is also what makes a stale button harmless. And interactions reach the bridge over the Gateway, the WebSocket the bot opens outward, which is the alternative Discord offers to a public endpoint URL; the two are mutually exclusive, and the answers go out over HTTPS.

A click runs the variant selected for that recipe, as a click on the side-bar view's row does. Choosing among variants from Discord is left out of the first shape.

### Values typed before a run

`USAGE.md` (The mission windows) fixes that every value a button needs is typed before its run starts: an answer, an issue, a goal, a question, a discussion note, a scope. In Discord the button opens a modal, Discord's own form, holding the same prompts, and its **Submit** is the input panel's **Run**: a submission of nothing but blanks is refused, and dismissing the modal starts nothing. The text reaches the run exactly as typed, through the terminal's environment as for any run.

A modal's text input holds at most 4,000 characters and a modal at most five inputs, where the input panel has no limit. A goal past that is the one value that may not fit, and how it is then taken is left to the mission that builds the modals.

### Headless chains

A chain of headless lines needs no person while it goes, so Discord only watches it. The bridge posts one message into the stage's thread when the run starts, naming the action and its variant as the status area's headline does, and edits it as the run passes each line. At the end file it posts what the run-end notification says, with the questions the run answered as the last run's report lists them.

A run that stopped is the second state in which a mission waits on you, so the person is mentioned. What they need then is why it stopped, and that stands today only in the run's terminal: the end file names the outcome, the line, and the skill, not the line the run ended on (see What the bridge needs). Starting the same action again from Discord closes the waiting terminal first, as a new run from the page does.

### Interactive lines

An interactive line is a conversation, and it is the one place where reporting is not enough: the person has to be in the session. The bridge does not carry the conversation through Discord. It makes the session reachable where Claude's own remote client is, and posts the way in (see The session over the network).

```mermaid
sequenceDiagram
autonumber
actor Person
participant Discord
participant Bridge as Bridge (extension)
participant Runner as runner.py
participant Claude as Interactive session<br/>on the machine
participant App as claude.ai/code,<br/>Claude app

Person->>Discord: Click "Discuss" on a question, type an optional note
Discord->>Bridge: The interaction and the note
Bridge->>Runner: Start the discuss-open-question recipe
Runner->>Claude: The recipe's interactive line, started with --remote-control and a name
Claude->>App: Registers the session, outbound
Claude->>Bridge: The remote session's id, through a hook's file
Bridge->>Discord: Post the session's link and its name
Person->>App: Open the link, carry the conversation
App->>Claude: Each turn, relayed to the session on the machine
Person->>Discord: Click "End session"
Bridge->>Claude: Leave the session in the run's terminal
Runner->>Bridge: The end file stands
Bridge->>Discord: The session was left; redraw the status message
```

For a chain ending in an interactive line the first half is the headless flow above and the second half is this one: the link is posted when the chain reaches its last line, and the person is mentioned then, since the recommendation pass that closes `Review requirements` is where the chain waits for them.

### The task run

The task run is headless for as long as every task ends on `Task completed.`, and for that stretch Discord shows what the mission page's Tasks pane shows: the task in flight with its assignment and its timer, each completed task with the time it took, and the progress line. **Pause execution** and **Cancel pause** stand on the mission's status message while the run goes and write or remove the pause-request file exactly as the page's button does.

A task goes to the person when its session stopped and its one headless retry did not complete it: `USAGE.md` (The task run) has the runner reopen that same session interactively in the run's terminal. With the bridge on, a task assigned to Claude Code has that reopened session started for Remote Control as any interactive line is, its link is posted, and the person is mentioned. A task assigned to Antigravity or Codex is reopened as today, and the person is mentioned with the word that its session waits at the machine.

```mermaid
sequenceDiagram
autonumber
actor Person
participant Discord
participant Bridge as Bridge (extension)
participant Runner as runner.py loop
participant Claude as Task session

Runner->>Claude: Task 3, headless
Claude-->>Runner: Ended on a stop line
Runner->>Claude: Reopen the same session interactively, for Remote Control
Bridge->>Discord: Task 3 stopped and waits on you: the line it ended on, the link
Person->>Claude: Carries on in the session, over the network
Claude->>Runner: A turn ends with the Task-completion commit standing
Runner->>Claude: Closes the session itself
Runner->>Runner: Task 4, headless
Bridge->>Discord: Task 3 completed by a person's resume; task 4 in flight
```

Nothing is added to end such a session: the runner already closes it at the end of the turn that leaves the task's `Task-completion:` commit, and goes on headless. The person closes nothing, at the machine or away from it.

The runner's own question after an interrupt, whether to open the session or stop the run, is asked and answered in the terminal, and interrupting a session that seems to hang is a Ctrl+C there. Neither is offered from Discord in the first shape.

### A mission that waits on you

The other state in which a mission waits on you is recommendations standing to be approved. The bridge then posts the open questions into the review round's thread, one message per question: its text, the recommended alternative first with the pick's rationale, the other alternatives beneath it, and the card's buttons, **Answer with this alternative** once per alternative, **Answer**, which opens a modal, and **Discuss**, which starts the interactive flow above. The recipe buttons of the step stand on the status message as always, so `Approve picks and review again` and `Derive tasks` are one click each, and the common case, every pick accepted, is settled from a phone in that one click.

A message's text holds 2,000 characters and an embed's description 4,096, less than a card whose alternatives carry their advantages and drawbacks in full. How much of a card Discord shows is left to the mission that builds the cards.

### What stays at the machine

- **A variant sent to Claude Desktop.** The send opens a session in an application on the machine's screen and tracks no run, so there is nothing for Discord to report or reach. Its button in Discord is refused with that reason.
- **An interactive line on Antigravity or Codex.** An interactive session is reached through `claude --remote-control` alone, so an action whose selected variant holds an interactive line on either harness is refused from Discord with that reason, an action of that one line and a chain ending in it alike: it would open a session no one away can enter, and hold the mission's run meanwhile. At the machine such a variant runs as it always has. The one such session a run started from Discord can still come to is a stopped task's, which the runner reopens in its terminal as today when the task was assigned to either harness (see The task run).
- **Settings.** Variants, the model and effort lists, the harness check, the guideline run, and each task's pick stay in the editor. Discord fires what is configured and configures nothing.
- **Seeing a task's thinking and opening a commit.** Both open documents in the editor and have no place in a chat.

## The session over the network

Claude Code's Remote Control keeps a session running on the machine and lets claude.ai/code and the Claude iOS and Android apps drive it. It is the only way the bridge gives to an interactive session: the feature targets `claude --remote-control` and nothing else. No conversation is carried through Discord, by Claude Code's channels or otherwise, no terminal is shared over the network, and a session on Antigravity or Codex gets no counterpart, so the bridge has one way in to explain, to check, and to keep working (see Ruled out for the interactive session). What follows is what Remote Control's documentation states, as read on 2026-12-07, and then what the bridge would build on it.

- **Turning it on.** An interactive session is started for it with `claude --remote-control [name]` (`--rc`), or switched to it inside the session with `/remote-control`; a user setting turns it on for every session. The bridge would use the flag, on the interactive line alone, with a name made of the mission's title and the action.
- **What it needs.** A claude.ai login on a Pro, Max, Ultra, Team, or Enterprise plan, on Team and Enterprise switched on by an owner. It is not available under an API key, on Bedrock, Vertex, or Foundry, with a custom base URL, or under zero data retention. The bridge checks none of it: a machine it runs on is assumed to have Claude Code with Remote Control available, so nothing is probed before a run starts, no action is refused from Discord on that ground, and the setup's check carries no line for it. The other end is the person's own: whoever opens a session's link on a device without the Claude app installs it when redirected to it.
- **What it costs.** The session's transcript is stored on Anthropic's servers while it is connected. The machine must stay awake and the terminal open: closing it takes the session offline.
- **Approvals.** Permission prompts and the session's own questions are forwarded to the remote side and stay open until answered. The shipped interactive lines carry `--dangerously-skip-permissions`, so in practice only the session's questions arrive.
- **Headless sessions are not covered.** Nothing documents Remote Control under `-p`, and the bridge asks for none: a headless line needs no person.

The link is the bridge's own work: a hook of the session writes the remote session's id, and the bridge composes the link from it. The session shows its URL in the terminal, as an indicator linking to it and in full when `/remote-control` is typed again, and the documentation names no flag, file, or output format through which another program reads it; the status line's input holds nothing of Remote Control either. It does document an environment variable, `CLAUDE_CODE_BRIDGE_SESSION_ID`, visible to hooks while a session is connected, from Claude Code 2.1.199 on, and says the session's id is the part of the URL between `/code/` and `?`. The runner already hands one session a hook of its own through `--settings`, the `Stop` hook of a task's reopened session, writing into a file in a temporary directory outside the project. The id is carried by the same means: the runner hands the interactive session a hook on every event from the session's start to the end of a turn, the first that finds the variable set writes it into a file of the run's own, the extension reads that file as it reads the session file, and the bridge composes the link. Nothing between the person at the machine and the session changes, and no means is added that the runner does not already have.

Two things under it are untried and left to the mission that builds it: which hook event first sees the variable set, which may be a turn into the session, and whether a link composed from the id opens the session, its form being taken from that one sentence about where the id stands, not from a stated form. Until the id is written, and wherever it never is, on a Claude Code older than the variable among them, the bridge posts the session's name beside a link to the session list, where the person finds the session under that name, marked online. Wherever a flow above draws a link, the name stands in for it in that case.

Leaving is the other gap. A chain's interactive line ends when the person leaves the session, and the chain, its end file, and the mission's release all wait on that. Away from the machine there is no terminal to leave, so the run's message in Discord carries **End session**, on which the extension ends the session in the run's terminal. Whether the remote side can leave the session by itself was not checked, and how the extension ends it, by the leave command typed into the terminal or by ending the process, is left to the mission that builds it.

## Who may act

- **A list of Discord users, kept on the machine.** The bridge takes an interaction only from a user id on the list, whatever the server's roles say, and answers every other with a refusal. The id comes from Discord with the interaction, over the connection the bot's token opened, so it cannot be claimed by a message's text.
- **The token is the project's secret, kept on the machine.** It is kept in VS Code's secret storage, for the one project its bot serves, never in a settings file or the project's tree, and the target, the category's name, and the list of users are settings, none of them written into the project. Someone holding it can read what that project's bridge posted and post as its bot, reaches no other project's category through it, and cannot press a button as a listed user.
- **What leaves the machine.** A mission's goal, its open questions with their alternatives, its task titles, and each run's outcome are posted to Discord and stored there. A project whose requirements may not leave the machine does not connect a bridge; nothing is posted until a project is connected by hand.
- **Who may read is the category's.** The list gates acting, never reading. Reading follows the category's visibility in Discord: the bot and the server's administrators from the setup on, and beyond them whoever the owner admits there (see Setting it up). An administrator not on the list reads everything and can click nothing.
- **The session's link.** Posting it in a server is safe only if the link opens for the session's own claude.ai account alone. That is assumed, not checked: a link that opened for anyone holding it would go to the person in a direct message, never into the server. Until the owner admits others to the category, the link is seen by the server's administrators alone.

## What the bridge needs

Things the extension and the runner do not give today, each small beside the bridge itself:

- **The line a stopped run ended on, in the end file.** The runner prints it in the terminal; the end file holds the outcome, the line's number, and the skill. Discord cannot show a terminal.
- **A run's progress outside the terminal.** The step a chain has reached is known from its marker in the terminal alone. A progress file beside the end file, written as each line starts, would serve Discord and the status area alike.
- **The Remote Control flag on interactive lines**, on a chain's line and on the line the runner composes for a task's reopened session, with the hook that reports the remote session's id. Whether the flag is a variant's own word or is added by the extension at the run's start, while a bridge is connected, is left to the mission that adds it; either way, a project not connected runs its lines without it.
- **Ending an interactive session from outside its terminal.**
- **A Gateway client.** A WebSocket with a heartbeat, written against the editor's own Node or brought by a library, where the extension today has no runtime dependency and no bundler.
- **A mission's finish told to the bridge**, with its summary, at the re-read that first lists it finished, so that the description is posted once and the channel removed once.
- **Activation with the window.** The extension activates when its view or a window of its own is shown. A connected bridge has to be up from the moment the window opens; a project not connected activates as today.
- **A mark on the mission page for an active connection**, redrawn as the connection comes up and goes down (see What the mission window shows).
- **A Settings section**, Discord, a seventh beside the six the window holds, with the credential, the target, the category's name, the list of users, **Set up Discord**, and its check (see Setting it up).

## Sources

- Remote Control: https://code.claude.com/docs/en/remote-control
- Hooks, the bridge session variable among them: https://code.claude.com/docs/en/hooks
- The status line's input and the CLI's flags: https://code.claude.com/docs/en/statusline , https://code.claude.com/docs/en/cli-reference
- Channels and the official plugins: https://code.claude.com/docs/en/channels , https://code.claude.com/docs/en/channels-reference
- Discord interactions, their timing and Gateway delivery: https://docs.discord.com/developers/interactions/receiving-and-responding
- Discord components and modals: https://docs.discord.com/developers/components/reference
- Discord messages and embeds: https://docs.discord.com/developers/resources/message
- Discord webhooks: https://docs.discord.com/developers/resources/webhook
- Discord channels, categories, and permission overwrites: https://docs.discord.com/developers/resources/channel
- Discord servers, their channels listed: https://docs.discord.com/developers/resources/guild
- Discord authorization link for a bot: https://docs.discord.com/developers/topics/oauth2
- Discord applications, and who may add one to a server: https://docs.discord.com/developers/resources/application
- Discord permissions: https://docs.discord.com/developers/topics/permissions
- Discord threads, their archiving and reopening: https://docs.discord.com/developers/topics/threads
- Discord Gateway, sessions and privileged intents: https://docs.discord.com/developers/topics/gateway
- Discord error codes: https://docs.discord.com/developers/topics/opcodes-and-status-codes
