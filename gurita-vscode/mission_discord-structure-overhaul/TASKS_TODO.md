# TASKS TODO

## Run The Recommendation Pass Headless

The closing `recommend-all-open-questions` line of `Review requirements` and `Approve picks and review again` in `gurita-vscode/shipped_recipes.md`, and of `First run` and `Approve all standing recommendations and review again` in `snippets/GURITA_USAGE.md`, becomes a `claude -p` line with its `# interactive` mark removed, model and effort unchanged, because the mission makes the shipped sessions headless unless a person's input is needed. The four shipped lines that exist to talk with a person and the `capture-mission-principle-updates` line keep their interactive form. It is verified by the extension's tests that read or pin the shipped file passing against the headless line, and by `USAGE.md` describing the pass as headless under The shipped recipe file and The alternatives pass's gap check.

---

## Turn The Hand-Use Execute Lines Headless

The Normal difficulty and Critical tasks lines under `Execute tasks` in `snippets/GURITA_USAGE.md` both become `claude -p "/gurita:complete-all-tasks --mission <path>" …` with their closing `# interactive` mark removed, model and effort unchanged, so the hand-use document carries no interactive form of the task run. Nothing checks the file, so it is verified by reading the two lines against the skill's Usage fence and finding no other line of the document changed.

---

## Move End Session To Reopened Tasks

The runner's `loop` command takes `--end-session-file` and, when the request file stands while a stopped task's session reopened on Claude Code is open, ends that session by signalling its process group as the chain's is signalled today, the run going on as when the person leaves the session at the machine; the `chain` command stops taking the option. The extension hands the file to a connected project's task runs alone, and `requestEndSession` writes it for a reopened task, because End session is the one action still taken from Discord and stands only on a task handed over. It is verified by the runner's end-session tests under both pytest runs and by `runs.test.ts`, with Ending an interactive session on request in `USAGE.md` rewritten to match.

---

## Read A Reopened Session's Id From Its Transcript

While a task reopened on Claude Code is open, the extension reads the remote session's id also from that session's own Claude Code transcript, from the `bridge-session` and `bridge_status` records written as Remote Control connects, and tells the session linked from whichever of the transcript and the runner's id file gives the id first. It is needed so that a handed-over task's `needs-you` message can carry the direct link within its hold. It is verified in `runs.test.ts` with a scripted transcript and id file, each giving the id first in turn and the link told once.

---

## Drop The New-Mission Channel

The bridge stops making and keeping `new-mission`: its standing message, its three buttons, and the posted end of a run of no mission go with `discordNewMission.ts` and its tests, the setup and the Check stop making and reporting the channel, the store stops remembering it, and a run of no mission is handed no end file. It is needed because the new layout starts a mission at the machine alone and posts nothing for a run of no mission. It is verified by `npm test` passing with no source file naming the channel, and by the root `CLAUDE.md` rule on what a connected project's runs get no longer naming an end file for no mission.

---

## Serve Forum Posts In The Request Layer

The request layer gains the forum's requests the new layout rests on: starting a post with its first message, flagged silent by `silentBody` when it mentions no one, editing that first message, setting a post's tags, reopening an archived post in the request that changes its tag, and removing a post, each refusal handed back to its caller as today. It is needed because nothing in the bridge yet makes a forum post, sets a tag, or reopens an archived post. It is verified in `discordRest.test.ts` with scripted replies, a post started silently and an archived post's refusal among them.

---

## Make The Three Standing Channels

Functions the setup and the repairs call take or create in the category, as the standing channels are taken or created today and each only where it is of its kind, `active-missions` as a forum with list view as its default layout, an archive time of a week, and five ordinary state tags never marked moderated (waiting on you, running, stopped, idle, and not checked out), `needs-you` as a text channel, and `finished-missions` as a forum, the store remembering the three ids and the tags' ids. `active-missions` and `needs-you` are created with the category's permission overwrites as they stand plus Send Messages denied to everyone and allowed to the bot, and under the category's overwrites alone where Discord refuses that, a channel already standing keeping what it has. The setup goes on making the old layout until the switch, so it is verified in tests of these functions with scripted replies, the refused overwrite among them.

---

## Hold Run Facts For The Run Line

From the `RunReporting` callbacks, with nothing new written into the runner's progress file, the bridge holds for each mission what its status message says of its run: one line for a going run, such as `Complete tasks · 3 of 11 done · on Write the parser`, composed from a chain's line, total, and skill, the task in flight, the part of `Derive and complete tasks`, and the counts `readProgressLine` reads; one line saying how the last run ended; the task handed to a person; and each open session's link, its name and the session list link, then the direct link once the id is known, taken away when the session is left. It replaces the per-message run reports as the source of the status message's run line and way in. It is verified by unit tests driving the callbacks for a chain, a task run, `Derive and complete tasks`, and a chain's interactive line.

---

## Compose A Mission's State And Status Text

A module importing nothing from `vscode` gives a mission its one state, the first that holds of waiting on you in a run, running, stopped, waiting on you for picks, and idle, and composes the status message's text with no button: the state in words first, then the step, the open questions, and the tasks done of all, the run line, and the link of any session open. A going run that has handed a task to a person is waiting on you and any other going run is running, picks standing meanwhile not counting; with no run going, a stopped run whose terminal is still open is stopped even when picks stand, and picks wait once that terminal is closed or no run stopped; a mission gone from the live missions without a finish shows not checked out and says it is not in the checked-out tree. It is verified by unit tests walking the order and each state's text.

---

## Compose The Goal Embed And Requirements Link

The status message's embed holds the mission's goal, cut at the last whole word within 1,100 characters and ended with `(...)` when longer, coloured by the mission's state, with the link `https://github.com/<owner>/<repo>/blob/<local branch>/<mission path>/requirements.md` beneath it, the repository always read from the remote named `origin` and the branch the one checked out, by its local name. Where a local check finds no GitHub `origin` or the mission's `requirements.md` not yet pushed, one line holding the file's repo-relative path as plain text stands in the link's place, such as `Whole goal at the machine: gurita-vscode/mission_x/requirements.md`, until a later re-read finds the file pushed. It is verified by unit tests of the cut, the link's parts, and both fallbacks against temporary git repositories.

---

## Keep One Post Per Live Mission

A keeper holds one post per live mission in `active-missions`, named by the mission's title and never renamed, its first message the status text and the goal embed, made with the silent flag and no mention, edited in place only where it changed, and given an archive time of a week; its tag is set only when the mission's state changes, never in one request with a name, and a post found archived is reopened in the request that changes its tag before its message is edited. A mission gone from the live missions without a finish keeps its post under the not checked out tag and is drawn again with its real state when it returns, and a post gone whole or left without its first message is removed with what is left of it and made anew, the new id replacing the old in the store. The bridge adds nobody to a post and writes nothing beneath its first message; it is verified in the keeper's tests with scripted replies, an archived post and a deleted first message among them.

---

## Keep The Needs-You Inbox

A keeper holds in `needs-you` one message per open wait, mentioning every user under Who may act and removed once the wait is settled, never edited down, so the channel is empty exactly when nothing waits. Standing recommendations get a message saying only how many open questions carry a pick and that they are settled at the machine, with no list and no button, and a stopped run one saying what stopped and that it is settled at the machine, with the runner's `ended_on` text on one further line, cut only where the message would pass 2,000 characters and left out where the runner reports none; no interactive session of a chain is a wait, so none is posted for one. It is verified in the keeper's tests with scripted replies: each wait posted once, remembered by id, and removed when settled.

---

## Hand A Task Over Through The Inbox

A task handed to a person gets a `needs-you` message of its own, removed once the task ends: reopened on Claude Code it is held until the session's id is known, for at most about 15 seconds from the reopening, then posted with the session's name and the session list link and edited once if the id comes later, a wait settled during the hold never posted, and it carries End session whether or not its direct link was ever written; reopened on Antigravity or Codex it is posted at once, with no button, saying its session waits at the machine, where it is both entered and left. Each carries the `ended_on` line as a stopped run's message does, and a click on End session from a listed user writes the task run's end-session request and is answered to whoever clicked, an unlisted or stale click ending nothing. It is verified with scripted replies under mock timers: the hold's two ends, both harness kinds, and the click.

---

## Keep Finished Missions As Forum Posts

When a mission whose post is kept is listed finished and no run of it is going, the bridge makes it one post in `finished-missions`, named by its title, whose first message holds the finished mission's description in one embed, cut at the embed description's 4,096 characters and ended with `(...)` when longer, made silently with no button and nothing written beneath it, and then removes the mission's post from `active-missions`. Only a mission finished while its post was kept is posted, so none finished before the connection appears. It is verified in the keeper's tests with scripted replies, a description past the limit and a refused post among them.

---

## Switch The Bridge To The New Layout

The setup's channel step makes the three standing channels and a setup that passed keeps every live mission's post, the Check's row reports the category with its three standing channels, and every keeping after a re-read or a run's start or end keeps the mission posts, the inbox, and the finished posts through the new keepers, the run reports feeding the run facts and End session on a handed-over task the one click answered. From this task on the old layout's keepers, reports, and buttons are no longer called, which is what puts the drafted shape in place of today's layout. It is verified by the tests exercising the bridge through the extension (`pane.test.ts`, `runs.test.ts`, `settingsWindow.test.ts`, `startupActivation.test.ts`) passing against scripted forum replies, no request sent for a mission channel, a pin, a thread, or a card.

---

## Remove The Old Layout's Modules

The modules of the per-mission channels, the pinned goal and status messages, the stage threads, the question cards with `fullCardParts`, the old `finished-missions` keeping, and the per-message run, task, pause, and session reports are deleted with their tests, together with what the store remembers for them and the request layer's `pin`, anything the new layout still uses moved to where it is used. It is needed because the mission removes the old layout with its code and tests, no code handling two layouts. It is verified by `npm test` passing and no source file left that makes a mission's channel, a stage thread, a pin, or a question card.

---

## Remove The Actions Started From Discord

The status message's and the cards' action buttons, the modals for typed values, Capture principles, and the action and `shows` kinds of click are deleted with `discordActions.ts`, `discordModals.ts`, and their tests, as is whatever `src/pane.ts` offers for the bridge alone to start a page's action, leaving End session on a handed-over task the one click `discordInteractions.ts` takes. It is needed because every action taken from Discord but that one is removed with its code and tests. It is verified by `npm test` passing with the mission page's own actions unchanged, and by the root `CLAUDE.md` description of the bridge no longer saying it takes the page's actions back.

---

## Ask The Bot For Five Permissions

`BOT_PERMISSIONS` drops Pin Messages, Create Public Threads, and Attach Files, so the authorization link, the setup's permission step, and the Check ask for View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels alone, the one list serving all three places and neither Manage Roles nor Manage Threads ever asked for. It is needed because the new layout pins nothing and starts no thread from a message, while reopening an archived post requires Send Messages in Threads. It is verified by the settings, setup, and check tests expecting five permissions and five permission rows.

---

## Keep The Ids Across A Disconnect

Disconnect closes the connection and marks the project disconnected in `workspaceState`, a mark read inside the store's `connected` test, forgetting no id and deleting nothing in Discord; a later setup in the same server clears the mark and takes up every post and message by its remembered id, editing, removing, and posting as any keeping does, while a setup holding no ids leaves what stands beside the new. It is needed so a Disconnect no longer leaves a second set of channels behind it. It is verified by the store's, the setup's, and the Settings window's tests: a disconnected project sends nothing and hands its runs no option, and after a setup its remembered posts are edited and none is made twice.

---

## Build The Rebuild Procedure

A rebuild procedure importing nothing from `vscode` first runs the setup's checks, reading the application and the bot's membership and permissions, and stops there with the failed step named and nothing removed; it then lists the server's channels and removes every one standing in the project's category, whoever made it, with any remembered channel moved out of it, keeps the category with its name, place, and permission overwrites, makes the new layout in it from the live missions alone, `finished-missions` holding no mission finished before, and ends by opening the Gateway connection or keeping the one standing. Apart from running, it works out what a rebuild would remove, the category, the channels by name, and how many mission posts and finished posts go with them, reporting a list that cannot be worked out and removing nothing then. It is verified with scripted replies: the checks' stop, the list, the removals whatever the bridge remembers, and the layout made.

---

## Start The Rebuild From The Settings Window

The Discord section's Connection row gains a Rebuild control beside Set up Discord and Disconnect, enabled while the project is set up, its token held, its server set, and its category's id remembered, whatever the Gateway connection's state, and disabled before a setup and after a Disconnect. Every click first works out what the rebuild would remove and opens VS Code's modal warning naming the category, the channels by name, and how many mission posts and finished posts go with them, with the line that Discord cannot undo it; only the confirming button starts the removal, the row then showing the rebuild's steps as the setup's are shown. It is verified in the Settings window's and its page's tests: the control's enabling, a dismissed dialog and an unworkable list removing nothing, and a confirmed click running the procedure.

---

## Rest A Project Holding An Earlier Layout

The setup and the rebuild store the number of the layout they made beside the ids in `workspaceState`, and a project holding a category id with another number, or with none as every project connected before the overhaul, is at rest until its rebuild: no Gateway connection is opened, nothing is posted, edited, or removed in Discord, and its runs are handed none of the options of a connected project. One notification opening the Settings window, and the Connection row for as long as the rest lasts, say that the layout has changed and a rebuild is needed. It is verified by tests of the store, the activation, the runs, and the Settings window for a state holding no number, another number, and the current one.

---

## Describe The New Layout In USAGE.md

Discord under The Settings window in `gurita-vscode/USAGE.md` is rewritten to describe the new layout: the three channels, a mission's post and status message with its states and tags, the three waits of the inbox, the finished posts, End session, the rebuild and its confirmation, Disconnect keeping the ids, the rest until a rebuild, the five permissions, the Check, and the repairs, saying that who a person's message in a post notifies is left to Discord and how to follow a post. The sections on the mission windows, the end file, the progress file, and Remote Control on interactive lines are brought in line with it. It is verified by reading the document against the code and finding no description left of a mission's channel, a stage thread, a pin, a question card in Discord, `new-mission`, or an action started from Discord other than End session.

---

## Bring The Other Documents To The New Layout

The bridge's paragraph and the list of what the extension needs in `gurita-vscode/README.md`, the account of what the bridge's tests cover in `gurita-vscode/BUILDING.md`, and the `### gurita-vscode/` description in the root `CLAUDE.md` are brought to the new layout: missions as forum posts, the inbox, the finished posts, the rebuild, and End session as the one action taken from Discord. It is needed because the mission is done only once the extension's documents describe the new layout. It is verified by reading each against the code and by `uv run pytest tests/test_knowledge_tree.py` passing, the root file staying within its 20,000 bytes.

---

## Remove The Carried-Out Draft From Ideas

`ideas/discord_structure.md` is removed, its text standing in git history, and `ideas/README.md` no longer names it in its Purpose or points at it under its Pointers, because a carried-out draft leaves `ideas/`. It is verified by `uv run pytest tests/test_knowledge_tree.py` passing and by no tracked file outside the mission's own directory pointing at the draft.

---
