# TASKS TODO

## Report A Stopped Line And Chain Progress

In `gurita-vscode/runner.py`, give every command that writes an end file one new option naming a progress file beside it, which the extension will pass only on a connected project's runs: with it the end file also holds the line a stopped run ended on, the text the terminal prints as `Run ended on: …` or as the line a stopped task's session ended on, and a chain writes the step it has reached into the progress file, whole at once, as each line starts. Without the option the runner writes today's end file and no progress file, and either way the terminal prints exactly what it prints today, since both reports serve Discord alone, which cannot show a terminal. Verified by runner tests under `gurita-vscode/runner_tests/` reading both files after finished and stopped runs with the option and pinning today's end file without it, with both pytest runs passing and `gurita-vscode/USAGE.md` following.

---

## Report A Task Reopened For The Person

Have the task run write into the progress file a connected project's run hands it that the task in flight was reopened for the person, with its title, its harness, and the line its session ended on, written whole at once when the interactive resume starts and taken back when that task ends, so Discord can say that a task waits on the person while the run still goes and its end file does not yet stand. A run handed no progress file writes nothing new, and the session file, the terminal's print, and the resume itself stay as they are. Verified by runner tests of a stopped task reopened on each of the three harnesses with and without the option, with both pytest runs passing and `gurita-vscode/USAGE.md` following.

---

## Add Remote Control To Interactive Chain Lines

Give the runner's `chain` command one extra input as new options, the session name plus the file an id hook writes to, which the extension will pass only while the project is connected: building the chain's script, the runner adds `--remote-control NAME` and a `--settings` hook to every interactive line whose command is `claude`, the hook registered on `SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, and the subagent, permission, and compaction events in that span, each event running the same command and the first to find `CLAUDE_CODE_BRIDGE_SESSION_ID` set writing it into that file. Handed nothing, the runner builds every line exactly as it does today, an interactive line on another harness stands as written either way, no shipped, project, or stored variant is edited, and no trial by hand is made of which event first sees the variable. Verified by runner tests pinning the composed script with and without the input and running the hook's command under `/bin/sh` with the variable set and unset, with both pytest runs passing and `gurita-vscode/USAGE.md` following.

---

## Add Remote Control To Reopened Task Sessions

Give the `loop` command the same input as the chain's and, when it is handed, add `--remote-control NAME` and the id hook to the `claude --resume` line the runner builds for a stopped task's reopened session, in that line's one `--settings` JSON beside the `Stop` hook marking a turn's end, so a task that goes to the person on Claude Code can be reached over the network. A task reopened on Antigravity or Codex is reopened as today, and handed nothing the runner builds the line exactly as it does today. Verified by runner tests pinning the resume line of each harness with and without the input and the id the hook's command writes, the turn-end marker still written, with both pytest runs passing and `gurita-vscode/USAGE.md` following.

---

## End An Interactive Chain Line On Request

Give `chain` an end-session request file, handed as `--pause-file` is handed to the task run: while the session shell runs the runner polls for that file, and on finding it sends SIGTERM to the interactive line's process group, the terminal's foreground group under the `-i` shell's job control, then SIGKILL five seconds later, as it closes a stopped task's reopened session. The shell goes on to its end mark and the run is reported finished, as a leave at the machine is, nothing is typed into the run's terminal, and a run handed no such file polls for nothing. Verified by runner tests ending a stand-in interactive line through the file, one that ignores SIGTERM among them, and pinning the finished end file, with both pytest runs passing and `gurita-vscode/USAGE.md` following.

---

## Confirm The WebSocket Floor Of The Engine

Confirm from VS Code's release record which Node the `1.107.0` floor ships and whether it exposes the global `WebSocket` the Gateway client is to be written against: keep `engines.vscode` at `^1.107.0` if it does, and otherwise raise it to the first version whose Node does, the `@types/vscode` pin and `BUILDING.md`'s requirements following the floor. State the confirmed version and its Node where `BUILDING.md` states the floor, `package.json` keeping `devDependencies` only. Verified by the release record named in the task's verified bar, and by `npm ci`, `npm test`, and `npm run package` passing on Node 22.

---

## Write The Discord Gateway Client

Add to the extension host a Gateway client written against the editor's built-in `WebSocket`, bringing no library and no bundler: it takes its socket factory as a parameter, the global `WebSocket` by default, writes the Gateway's hello, identify, heartbeat, resume, and reconnect itself, shows the project's bot online for exactly as long as it is connected, and tells its listeners each change among up, reconnecting (the network gone or the Gateway closed, the client retrying by itself), and refused (Discord rejected the token or the bot's access, which needs the person). Verified by `node:test` tests in which a fake socket delivers the Gateway messages the test scripts and records what the client sends, mock timers driving the heartbeat interval, covering a withheld ACK, Reconnect, and Invalid Session and Resume without waiting and with no network connection opened, with `npm test` passing.

---

## Write The Discord Request Layer

Add the bridge's request layer over Discord's HTTP API, taking its request function as a parameter, the global `fetch` by default: every read, post, edit, pin, and removal the bridge makes goes out through it under the bot's token, a 429 is waited out for its `retry_after` and sent again, and a 403 or 404 comes back to the caller as a refusal naming what was refused, neither retried nor dropped. Verified by `node:test` tests in which a fake request function returns the HTTP replies the test scripts and mock timers drive `retry_after`, covering a 429 and a 403 or 404 without waiting and with no network connection opened, with `npm test` passing.

---

## Keep The Bridge Credential And Settings

Add the store of a project's bridge: the bot's token in VS Code's secret storage (`context.secrets`) for that project alone, never for the machine, and the server id, the category name, and the list of Discord user ids that may act under one `workspaceState` key of the bridge's own, beside the category's and channels' ids with the mission path each channel belongs to, nothing written into a settings file or the project's tree. The store answers whether this project is connected, from the token and those values, and a disconnect clears the ids from that same key and nothing else. Verified by tests against the `vscode` stub pinning what each storage holds after a value is set, replaced, removed, and disconnected, with the six present `workspaceState` keys untouched and `npm test` passing.

---

## Add The Discord Section To Settings

Add **Discord** to the Settings window as a seventh section with its anchor and its one fixed opening line, holding a connection's four values: the bot's token, asked for in VS Code's input box drawn as a password and never shown again, the section showing only that a credential is held and the name of the application it belongs to, read from Discord with it, with **Replace** and **Remove**; the target server, picked among the servers the bot was added to or typed as an id; the category's name, up to 100 characters, the project folder's name until changed; and the list of Discord user ids that may act. **Add the bot to a server** opens in the browser the authorization link composed from the application's id with exactly View Channels, Send Messages, Send Messages in Threads, Create Public Threads, Embed Links, Attach Files, Pin Messages, and Manage Channels, Manage Roles never among them. Verified by settings window and settings page tests pinning the section with and without each value, the password box, and the composed link, against scripted Discord replies, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Set Up Discord In One Click

Add **Set up Discord** and **Disconnect** to the Discord section, the click running these steps in order and stopping at the first that fails, naming it: read the application the token belongs to; check the bot is in the target server holding its permissions; while no id is held, take the category standing under the configured name or create it with View Channels denied to everyone and allowed to the bot; create `new-mission` and `finished-missions` in it where missing, each request passing the category's permission overwrites verbatim; remember the ids; open the Gateway connection; and show that every check passes, with the category's name. A repeated click creates no second category but repairs what is missing, creates the category afresh where it was deleted, and renames it where the configured name changed, while **Disconnect** forgets the ids and closes the connection, deleting nothing in Discord. Verified by tests scripting Discord's replies for a first click, a category found by name, a failure at each step, a repeated click after a deletion and after a rename, and a Disconnect followed by a second setup, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Draw The Discord Check

Draw a check in the Discord section as the harness check is drawn, one row per fact with `✓` or `✗` before its text: the credential reads, the bot is in the target server, it holds each permission, the category and its two standing channels stand and are open to the bot, and the connection is up, a failed row saying what to do, such as adding the bot through the link, and the category's row only reporting that it stands or is missing, **Set up Discord** beside it being the way to create it. The check itself takes and creates nothing in Discord and carries no row for Remote Control. Verified by settings tests pinning every row passing and each failing in turn against scripted replies, no creating request sent, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Activate With The Window Where Connected

Add `onStartupFinished` beside the three present activation events in `package.json` and have `activate` check whether this project is connected, from the token in secret storage and the values kept outside the project: only where it is connected does it start the live read and bring up the bridge with its Gateway connection, so the bridge is up from the moment the window opens. Anywhere else the extension registers what it registers today and leaves the live read to wait for the side-bar view's first showing or a Gurita command's first run, native Windows staying inert. Verified by activation tests against the `vscode` stub pinning the live read started and the connection opened for a connected project and neither for one not connected, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Show The Connection On Mission Pages

On every open mission page, draw the label `Connected to Discord` as a muted tag in the title row after **Show goal** while the project's bridge holds its Gateway connection, and where the mark stands say in words which of two down states a connected project is in: Reconnecting, the network gone or the Gateway closed and the client retrying by itself, or Refused, Discord having rejected the token or the bot's access, its line pointing to the Settings window's Discord section. Each is drawn and taken away in place at the moment the connection's events show it, not at a re-read, moving nothing else on the page and needing no icon font the page does not load, and a project never connected draws its title row as today. Verified by page and pane tests pinning the title row in each of the four states and its redraw on each connection event, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Keep A Channel Per Live Mission

While the project is connected, at **Set up Discord** and on every re-read, have the bridge make a channel in the project's category for each live mission that has none, named by the mission's slug with the scope added where two live missions share one, as the mission windows' tabs add it, its topic the mission's title and path, and its id kept beside the mission's path so it is known by id and never by name. Every request creating a channel passes the category's permission overwrites verbatim as they stand at that moment, read afresh from the category by its kept id, a request refused over an overwrite outside the bot's permissions being a refusal the owner is told of and never masked, and a mission that leaves the live read without a finish keeps its channel. Verified by tests scripting the replies for a first mission, two missions sharing a slug, a channel renamed in Discord, a refused creation, and a mission gone from the read, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Pin The Goal And Status Messages

When the bridge makes a mission's channel, post the mission's goal as a message of its own and then the status message, pinning both: the status message carries the mission's facts as its row's hover text spells them out (the path, the directory it holds, the next step, the counts of open questions and remaining tasks, whether a run is going) and is edited in place on every re-read, while the goal's message is edited in place when a re-read finds the goal changed, a goal longer than one message continued in the next. A mission that left the live read without a finish has its status message say that it is not in the checked-out tree, carrying no button, and redrawn when the mission returns. Verified by tests pinning both messages and their pins for a new channel, a changed goal, a goal past one message's 2,000 characters, a status message restored by a repeated **Set up Discord**, and a mission gone and returned, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Open A Thread Per Stage

Have the bridge make one thread per stage in a mission's channel, named by the step's full name (First review round, Additional review round, Derive tasks, Execute tasks, Finish), when the mission first reaches that stage and never ahead of it, at **Set up Discord** only the thread of the stage the mission stands at, and post one line into the channel's timeline each time the mission moves to another stage, the status message linking to the current stage's thread. Every further review round shares the Additional review round thread, each round opened there by a line of its own, and the bridge never closes or reopens a thread, a mission stepping back into a stage posting into the thread it already has. Verified by tests walking a mission through its stages and back from execution into a review round, pinning the threads made, the timeline's lines, and the status message's link, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Post Open Questions As Cards

Once a mission's recommendations stand to be approved, post its open questions into the review round's thread, one message per question: the question, the recommended alternative first with the pick's rationale, and the other alternatives' what-it-is texts, each cut with a mark only where it passes its share of the message, within a message's 2,000 characters and an embed description's 4,096. Each card is redrawn from the read, and once its question is gone from it, answered or pruned alike, the message is edited down to the question and one line saying it is no longer open, its alternatives and buttons removed, never deleted and never saying how the question was answered. Verified by tests pinning a card for short and over-long alternatives, its redraw on a changed pick, and the bare line after an answer and after a prune, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Start Page Actions Without A Window

Open the mission page's action handlers in `src/pane.ts` to a caller holding no window, so that Discord is a second surface and never a second runner: given a mission of the current read, an action (a listed recipe, a card's **Answer**, **Answer with this alternative**, or **Discuss**, **New task**, **Ask in mission context**, Auto-assign, a pause or its withdrawal, either row that starts a mission, the bootstrap, **Capture principles**), and its typed values already in hand, the new entry resolves the recipe and the variant selected exactly as a click does, starts the run through the same `startAction`, `startChainThen`, `startAssignRun`, `startTaskRun`, and `setPause`, closing a waiting terminal first as a new run from the page does, and returns that it started or the refusal in the page's own words. The page's own clicks keep their path, their check against the latest answer posted, and VS Code's input UI. Verified by pane tests starting each action through the new entry and pinning each refusal's words against the page's, with `npm test` passing.

---

## Take Interactions From Listed Users Only

Have the bridge take Discord's interactions over the Gateway and answer each within three seconds over HTTPS, the answer only acknowledging that the action started or refusing and saying why: an interaction from a user id not on the list of who may act is refused whatever the server's roles say, and every button carries in its `custom_id`, within 100 characters, a short key the bridge resolves against the current read, so a button that outlived the state it was drawn for starts nothing, the bridge saying that the message is stale and redrawing it. Whatever a run reports afterwards is posted as the bot's own message, never through the interaction's token. Verified by tests scripting an interaction from a listed user, from an unlisted one, and on a stale button, mock timers pinning the three seconds, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Run Step Actions From The Status Message

Draw on a mission's status message the buttons the mission page lists for its step and the mission-wide actions taking no typed value, Auto-assign and, while a task run goes, **Pause execution** and **Cancel pause**, a click running the variant selected for that recipe through the page's own start and refused wherever a click on the page is refused, for the same reason and in the same words, a run of the mission already going among them. Two refusals are Discord's own, each said with its reason: a variant whose last line goes to Claude Desktop, and an action whose selected variant holds an interactive line on Antigravity or Codex, an action of that one line and a chain ending in it alike. Verified by tests pinning the buttons at each step, a started run for a chain, the task run, Auto-assign, and a pause, and each refusal's words, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Take Typed Values Through Modals

For every button whose run needs a typed value, an answer, an issue, a goal, a question, a discussion note, or a scope, have the click open a Discord modal holding the same prompts the page asks, its **Submit** being the input panel's **Run**: a submission of nothing but blanks is refused, dismissing the modal starts nothing, and the text reaches the run exactly as typed, through the terminal's environment as for any run, **New task** and **Ask in mission context** standing on the status message with it. The goal's modal holds one paragraph input whose maximum length is set to Discord's 4,000 characters, its label saying that a longer goal is defined at the machine, and nothing else is built for a longer goal: no inputs are joined and no message or attached file is read. Verified by tests pinning each modal's inputs, a blank submission refused, and a submitted value reaching the started run's environment unchanged, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Answer And Discuss From A Question Card

Give each question card its buttons: **Answer with this alternative** once per alternative, **Answer**, opening the answer's modal, **Discuss**, opening the optional note's modal, and **Show full card**. A click on **Show full card** is answered with the whole card, its advantages, drawbacks, dependencies, and applied principles included, as a reply seen only by whoever clicked, continued in follow-up replies where it passes one message's limit, nothing more being posted into the thread. Verified by tests pinning a card's buttons, the run each starts with its Short Title and Alternative Id, and the full card's replies for a card past one message, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Start Missions From The New-Mission Channel

Fill the standing `new-mission` channel with what belongs to no mission: the two rows that start a mission, as buttons, each opening the goal's modal, and the bootstrap offer while the project is not bootstrapped. A run started for no mission is handed `--end-file` only when its project is connected to Discord at the run's start, whether the click came from `new-mission` or from the machine, the bridge reporting the end in that channel when the file stands, while the extension's own handling of such a run stays on the terminal's close in either case and a project not connected starts it exactly as today, with no end file. Verified by tests pinning the channel's message with and without the bootstrap offer, the runner's arguments for a no-mission run on a connected and an unconnected project, and the end reported from the file, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Report A Chain In Its Thread

On a connected project, pass the runner its progress file with every run and have the bridge post one message when a chain starts, naming the action and its variant as the status area's headline does and carrying the start as Discord's relative timestamp (`<t:UNIX:R>`), written once: the message is edited only as the run passes each line and, at the end file, to replace the timestamp with the finished duration as the page's `shownDuration` gives it, the bridge then posting what the run-end notification says, the questions the run answered as the last run's report lists them, and for a stopped run the line it ended on. A run whose recipe declares a step reports in that step's thread, an answer or a discussion fired from a card beneath that card, and a mission-wide action in the thread of the step the mission stands at, while the mission page reads neither new report and an unconnected project's runs are started exactly as today. Verified by tests driving a finished and a stopped chain through scripted progress and end files, pinning each post, edit, and thread and the runner's arguments with and without a connection, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Report The Task Run Per Task

In the Execute tasks thread, show what the page's Tasks pane shows: one message per task, posted in flight with its assignment and its start as `<t:UNIX:R>` and edited at its end to completed with the time it took, the progress line, a pause requested or withdrawn, and at the run's end the tasks completed, the run's time, and where it stopped. A task reopened for the person, read from the runner's progress file, is posted as stopped and waiting with the line its session ended on, every listed user mentioned, with the word that its session waits at the machine where the task was assigned to Antigravity or Codex, and its message later says that the task was completed by a person's resume. Verified by tests driving a task run through scripted session, progress, and end files, with a completed task, a task handed to the person on each harness, a pause, and a stopped run, pinning each post and edit, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Report Derived Tasks And Auto-Assign

In the Derive tasks thread, follow the run's own report with the derived task list by title and with what Auto-assign assigned: an Auto-assign run reports in one message, edited at its end to each task's assignment or what it left, and `Derive and complete tasks` reports in one message under its own name throughout its chain, its Auto-assign step, and its task run, with one report at its task run's end. Verified by tests pinning the thread after a `Derive tasks` run, after an Auto-assign run that took some tasks and left others, and after a `Derive and complete tasks` run finished and stopped at each of its three parts, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Post The Way Into An Interactive Session

While the project is connected, pass the runner at each run's start the Remote Control input, the session's name, made of the mission's title and the action, plus the file the id hook writes to, to a chain and to the task run alike, and read that file as the session file is read; an unconnected project passes nothing, so the runner builds every line exactly as today. When a run reaches an interactive line on Claude Code, a chain's or a stopped task's reopened session, the bridge posts the session's name and the link to the session list, and once the remote session's id is written it posts the link composed from that id beside them, the message carrying both ways in for as long as the session lasts; every listed user is mentioned when a chain reaches its closing interactive line, and at the run's end the bridge posts that the session was left and what it changed. Verified by tests pinning the runner's arguments with and without a connection and the message before the id is written, after it, and where it never is, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## End A Session From Discord

Put **End session** on the message of a run standing at an interactive line: on a connected project the extension hands the runner an end-session request file with each run holding such a line, and the click writes that file, so the runner ends the session and the run is reported finished, as a leave at the machine is, the extension typing nothing into the run's terminal. Verified by tests pinning the button drawn only while the session lasts, the request file handed at the start and written on the click, and the finished report that follows, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Mention Every Listed User When Waiting

When a mission enters either of the two states in which it waits on you, recommendations standing to be approved and a run that stopped, mention every Discord user id on the list of who may act, once, in the thread holding what waits, whoever started the run and wherever the state was entered from, keeping no starter beside a run and no further value for it. Beside the mentions a session's link and a task handed to the person carry, everything else the bridge posts is posted silently. Verified by tests pinning one mention on entering each state from Discord and from the machine, none on a re-read that leaves the state standing, and every other post silent, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Post Finished Missions And Remove Channels

Tell the bridge of a mission's finish, with its summary, at the re-read that first lists it finished by its `Mission-finish:` commit, nothing else counting as a finish: the bridge posts one message into `finished-missions` holding the mission's title, its path, the day it was finished, and the summary, a summary longer than a message continued in the next, with **Capture principles** on it, started as a finished mission's window starts it, and only once that description stands does it remove the mission's channel with every thread in it. The description is posted once and the channel removed once, and only for missions finished since the project was connected. Verified by tests pinning the post and the removal for a finished mission, a long summary, a refused post leaving the channel standing, a second re-read doing nothing, and a mission finished before the connection, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Repair What A Refused Request Shows Gone

When a post or an edit is refused between clicks, have the bridge recreate by itself what the refusal shows gone, messages, threads, and mission and standing channels, but never the category, and for what it cannot repair, a withdrawn permission, the bot removed from the server, a deleted category, or a repair that is itself refused, show one VS Code notification per fault, naming the fault and opening the Settings window's Discord section, where the check and **Set up Discord** stand. The mission page's notices stay those of what would stop a run. Verified by tests scripting a 404 for a deleted message, thread, mission channel, and standing channel, each recreated and redrawn, and a 403, a removed bot, and a deleted category each raising exactly one notification, with `npm test` passing and `gurita-vscode/USAGE.md` following.

---

## Bring The Documents Up To The Bridge

Read `gurita-vscode/USAGE.md`, `BUILDING.md`, and the listing `README.md` against the extension as this mission leaves it and bring each to follow the change: `USAGE.md` describing the bridge whole, in its own words and pointing at no draft, `BUILDING.md` the tests against the scripted fakes of Discord's transport and the confirmed engine floor, the listing README what connecting a project needs, and the root `CLAUDE.md`'s `### gurita-vscode/` description the bridge and its lasting rules, compressed to stay within that file's 20,000 bytes. No extension release is made and `CHANGELOG.md` is left as it stands. Verified by a read of the three documents against the mission's completed tasks finding nothing of the bridge undescribed, and by `uv run pytest tests/test_knowledge_tree.py` passing.

---

## Re-Record The Screenshots And The Demo

Re-record `gurita-vscode/media/demo.gif`, `sidebar-view.png`, `mission-page.png`, and `settings-window.png` together by running `gurita-vscode/scripts/capture_demo.js` as it stands, and commit the four files it writes together, so the Settings window's still shows its row of anchors with **Discord** among them. The capture shows no Discord section beyond the new anchor, and no other media is added. Verified by the script ending with every step succeeded and the four files written, `settings-window.png` showing the seventh anchor.

---

## Delete The Carried-Out Discord Draft

Delete `ideas/discord.md` once each of its sections is confirmed carried out against this mission's completed tasks and the extension as it stands, or left out by the mission's recorded decisions, and take the draft out of `ideas/README.md`'s Purpose and Pointers, its text standing in git history as that node rules for a carried-out draft. Verified by the file gone from the tree, a search of the tracked tree finding no pointer to it outside this mission's directory, and `uv run pytest tests/test_knowledge_tree.py` passing.

---
