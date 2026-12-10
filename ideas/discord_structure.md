# Discord structure overhaul

A draft, started 2026-12-10, of a second layout for what the extension's Discord bridge posts. The bridge shipped with the mission finished on 2026-12-09 (`Mission-finish: gurita-vscode/mission_discord-bridge/`), from the draft `ideas/discord.md`, removed since and read at the parent of the commit that removed it. What the bridge posts today is described in `gurita-vscode/USAGE.md`, Discord under The Settings window, and every statement here about the current layout is read from that section, not from a live server. The draft evaluates the layout and proposes a shape, which is the owner's direction for the overhaul. The shape rests on a forum, which was tried on a live server on 2026-12-10 and holds up, as reported under The forum trial. What the draft leaves to the mission is said in the section it belongs to and settled there as the mission's open questions; nothing here binds work until a mission records it.

## Why

In use the server is hard to read. Each mission's channel holds pinned messages, a thread per stage, and in the threads a long run of messages, most of them saying that work was done. The owner's aim for the overhaul is three statements:

1. **Status first.** Discord says clearly how each mission stands.
2. **Every wait has its way in.** Where a mission needs a person, Discord gives the link to a remote session in which it is settled.
3. **No log.** Discord does not produce a series of messages about tasks done.

## Evaluation

### Where the messages come from

The current layout gives each level of Discord one thing of the project's, a category for the project, a channel for a mission, a thread for a stage, and then posts into them what the mission page shows. Counted from the section named above, one mission posts roughly:

| Where | What is posted | Grows with |
|---|---|---|
| The mission's channel | The goal and the status message, both pinned, each pin followed by Discord's own notice that a message was pinned; one line per stage entered, each starting a thread | Stages entered |
| A review round's thread | The run's message and its end report; the session's message and, once left, what it changed; one card per open question; the mention that picks stand; for every answer fired from a card, a run message and an end report as replies, and the mention again | Open questions, answers |
| Derive tasks thread | The run's message, the derived task list, Auto-assign's message | Runs |
| Execute tasks thread | The run's message, one message per task, a line per pause, a reply and a session message per task handed over, the end report, what each session changed | Tasks |
| Finish thread | The run's message and its end | Runs |

A mission with six open questions answered one by one, one further review round, and twelve tasks comes to about seventy messages in five threads, all of it removed with the channel when the mission finishes. The figure is an estimate from the document. A count of one finished mission's messages, pins, and threads on the live server would check it; the shape does not rest on it, and it can be taken only before the first rebuild removes the channels.

### What is wrong with it

- **Status has no place of its own.** How a mission stands is one pinned message inside that mission's channel. Reading three missions means opening three channels and their pins, and the channel list, the first thing seen, shows only slugs. The marks on thread names say how a stage's last run ended, not how the mission stands.
- **The layout copies the page.** The first draft chose it "so that Discord's own structure carries the extension's". A page is redrawn in place; a Discord timeline only grows. Copying the page into a timeline turns every state the page passes through into a message that stays.
- **What happens is posted, what holds is edited.** The status message is edited in place, and that part works. Everything else is posted: a stage entered, a run started, a run ended, a task started, a question raised, an answer recorded, a session left. So the volume follows the mission's work, which is the log the owner does not want.
- **Pins repair what the log breaks.** Because the timeline scrolls, the two messages that matter are pinned, the goal apart from the status and ahead of it, continued over further pinned messages where it is long. Each pin adds Discord's notice line to the timeline, which the bridge does not remove, and the pins are read in a panel of their own.
- **The way in is at the deepest level.** A session's link is a message in a stage's thread, for a task a reply to that task's message. The status message links the thread, never the session. The mention that brings the person lands between routine reports.
- **Some waits have no way in.** Standing picks are settled on cards and open no session. A chain stopped on a headless line posts that the mission waits and holds no link, its terminal waiting at the machine. A session on Antigravity or Codex is reached at the machine alone.
- **Controls outweigh information.** The status message carries up to five rows of buttons and each card up to five more, so the largest things in a channel are button grids.
- **The channel list churns.** A channel is made per mission and removed at its finish, and a **Disconnect** leaves the old ones standing beside the new.

## Principles

The three statements, written so a layout can be checked against them:

- **Status first.** How every live mission stands is read in one place, without opening a thread or a pin and without scrolling past anything else.
- **Every wait carries its way in.** The message that tells a person a mission waits holds the link that settles it, or says plainly that it is settled at the machine.
- **Posts are bounded by missions, not by work.** A message is posted only when a person is needed or a mission is finished. Whatever else changes is an edit of a message already standing. At any moment a project's messages are one per live mission, one per wait still open, and one per finished mission.

## The two structures

Each tree names, after `—`, the kind of thing Discord holds at that level: a category, a text channel, a forum channel, a public thread, a forum's post, a message, a reply to a message, Discord's own system message, or a reply seen only by whoever clicked. A name in `<…>` stands for one such thing per project, mission, question, or task.

### The current structure

Read from `gurita-vscode/USAGE.md`, Discord under The Settings window. Five levels deep, category, channel, thread, message, reply, with a channel per mission and a thread per stage run.

```
<project>                                      — category
├── new-mission                                — text channel
│   ├── what the channel is for                — message, pinned · buttons: Bootstrap the workflow, New mission, Define mission
│   ├── "pinned a message"                     — system message
│   └── <run of no mission> ended              — message, one per run
├── finished-missions                          — text channel
│   └── <finished mission>                     — message, continued where long · button: Capture principles
└── <mission slug>                             — text channel, one per live mission, removed at its finish
    ├── Goal                                   — message, pinned, continued in further pinned messages where long
    ├── Status                                 — message, pinned, edited in place · buttons: the step's recipes, the mission-wide actions
    ├── "pinned a message"                     — system message, one per pin
    ├── "Moved to First review round."         — message
    │   └── 1. First review round ✅           — public thread, started from the line above
    │       ├── the run                        — message, edited as it passes its lines
    │       ├── the run's end                  — message
    │       ├── the session's way in           — message, mentions · button: End session
    │       ├── what each session changed      — message
    │       ├── the run stopped                — message, mentions
    │       ├── Open question: <Short Title>   — message with an embed, one per question · buttons: one per alternative, Answer, Discuss, Show full card
    │       │   ├── the answer's or discussion's run — reply
    │       │   ├── that run's end             — reply
    │       │   ├── its session's way in       — reply
    │       │   └── the full card              — reply seen only by whoever clicked
    │       └── the recommendations stand      — message, mentions, again after each run that leaves them standing
    ├── "Moved to Additional review round."    — message
    │   └── 2. Additional review round ⏳      — public thread, shared by every further round
    │       ├── "Round <n> … opens here."      — message, one per round
    │       └── as the first review round      — messages and replies
    ├── "Moved to Derive tasks."               — message
    │   └── 3. Derive tasks ✅                 — public thread
    │       ├── the run, the run's end         — messages
    │       ├── the derived task list          — message
    │       └── Auto-assign                    — message, edited at its end
    ├── "Moved to Execute tasks."              — message
    │   └── 4. Execute tasks ⛔                — public thread
    │       ├── the run                        — message, edited as each task ends
    │       ├── <task>                         — message, one per task, edited at its end
    │       │   ├── the task waits on you      — reply, mentions
    │       │   └── its session's way in       — reply
    │       ├── a pause requested or withdrawn — message, one per click
    │       ├── the run's end                  — message
    │       ├── what each session changed      — message
    │       └── the run stopped                — message, mentions
    ├── "Moved to Finish."                     — message
    │   └── 5. Finish ⏳                       — public thread
    │       └── the run, the run's end         — messages
    └── "Moved back to <stage>:"               — message, one each time a stage is run again after another
```

### The new structure

The bridge keeps three channels whatever the number of missions, two of them forum channels, and pins nothing. A mission is one post, named by its title and tagged by its state: the bridge writes the post's first message and nothing beneath it, where people talk. The one button in the layout is **End session**, on the inbox message of a task handed over.

```
<project>                                      — category
├── active-missions                            — forum channel, shown as a list, closed to people's own posts where the bridge can set it
│   └── <mission title>                        — post, one per live mission, tagged by state, removed at its finish
│       ├── the status message                 — the post's first message, edited in place
│       │   ├── status: state, step, counts, run line, session link — the message's text
│       │   └── the goal up to a cap, then `(...)` and the link to its `requirements.md` on GitHub — the message's embed, coloured by state
│       └── what people write: notes, mentions, questions — messages, people's only
├── needs-you                                  — text channel, the inbox
│   └── <wait>                                 — message, mentions, one per open wait, removed once settled
│       ├── what waits, and its way in or that it is settled at the machine — the message's text
│       └── End session                        — button, on a task handed over alone
└── finished-missions                          — forum channel
    └── <mission title>                        — post, one per finished mission, made at its finish
        └── the finished mission's description — the post's first message
```

## Proposed shape

### A forum and an inbox

The category holds a fixed set of channels however many missions are live:

- **`active-missions`, a forum.** One post per live mission, made when the mission is first read, named by its title, and tagged by its state. The bridge makes the forum with list view as its default layout. The forum's list shows every live mission with its tag, so the project is read from the list without opening a post, and a post's first message holds the rest. The post is removed at the mission's finish.
- **`needs-you`, the inbox.** One message per wait, mentioning who may act, holding what waits and its way in. It is removed once the wait is settled, never struck or edited down, so the channel is empty exactly when nothing waits and its unread mark means a mission needs someone.
- **`finished-missions`, a forum too.** One post per finished mission, made at its finish and holding the finished mission's description (see A mission's post at its finish).

No mission has a channel, no stage has a thread, and no message is pinned. The `new-mission` channel is dropped with nothing in its place: a mission is started at the machine alone, and so is the bootstrap, so the bridge shows and acts on the missions that stand and starts none.

### A mission's status message

The post's first message, edited in place, holding the mission's status in a few lines and its goal beneath them:

- **How it stands**, first and in words: waiting on you, running, stopped, or idle at its next step. The same state is the post's tag, which is what the forum's list shows.
- **Where it is**: the step, the open questions, the tasks done of all.
- **What runs**: the run and its progress on one line, as **Derive and complete tasks** already reports itself in one message, such as `Complete tasks · 3 of 11 done · on Write the parser`. A finished or stopped run leaves one line saying how the last run ended. The session file and the progress file already give the task in flight and the counts; whether the line needs more of the progress file is left to the mission, checked against The progress file under The runner in `gurita-vscode/USAGE.md`.
- **The way in**: the link of any session open for the mission, and of its wait while one stands.
- **The goal, up to a cap**: the Goal section of the mission's `requirements.md`, its own formatting kept, beneath the lines above, so the status is still read first. A goal past the cap is cut there and ends with `(...)`. Beneath it stands a link to the mission's `requirements.md` on GitHub, where the whole of it is read. Discord holds no way to see the goal whole. It is edited in place when a re-read finds the goal changed. Left to the mission: the cap's length, weighed against keeping the first message on one screen, and the link's parts, the remote it reads, the branch or commit it names, and what stands in its place for a project with no GitHub remote or a mission not yet pushed.
- **No buttons**: nothing is done from the status message for now. The step's recipes and the mission-wide actions are clicked at the machine.

### A mission's post

A forum post is a thread whose first message carries the thread's own id, so the status message and the mission's place to talk are one thing. It gives a mission the place its channel is today: a note for the others, a person tagged, a question about the work.

- **Beneath the first message the post is people's.** The bridge posts nothing there, no report, no wait, and no mention, so a post's unread mark means a person wrote. Status stays on the first message and waits stay in the inbox. What a person's reply notifies, and whether the bridge's edits of the first message stay silent, is left to the mission.
- **The bridge makes it, once.** It is named by the mission's title and never renamed, so Discord's rename limit is not met by the name. Its state changes as a tag, which the trial found is not held to that limit; a request changing a name and a tag together is, so the bridge never sends the two in one (see The forum trial).
- **The forum takes no post of a person's own, where the bridge can set that.** In a forum Discord's Send Messages permission is what starts a post and Send Messages in Threads is what replies in one, so the forum is made denying the first to everyone and allowing it to the bot, in its creating request, the way the category is made private today. People still write inside every post. The bot never holds Manage Roles, so it sets this only as it creates the forum: a forum already standing keeps what it has, and where Discord refuses the overwrite the forum is made without it and stays open, which is acceptable. A forum made closed no longer carries the category's overwrites unchanged, as every channel does today.
- **An idle post is archived after a week, and reopened by the bridge.** Discord archives a post once nobody has written in it for its archive time, three days unless set and a week at most. The bridge sets a week on the forum and on each post, a mission rarely taking more than three days. An archived post refuses an edit of its first message and a change of its tag, so the bridge reopens a post it finds archived, in the request that changes its tag, before it edits (see The forum trial). Whether the bridge's own edits count as writing, so that a post it keeps editing is never archived, is untried and matters little, a week being longer than a mission takes, and what the forum's list shows of an archived post is seen only in the client.

### A mission's post at its finish

The post is removed at the finish, for now, with what people wrote in it, as a mission's channel is removed today. The bridge then makes a post for the finished mission in `finished-missions`, named by its title, its first message the finished mission's description. **Capture principles** is clicked at the machine, like every other action.

The post itself is not moved to `finished-missions`, because Discord has no move: its Modify Channel request takes for a thread a name, the archived and locked marks, the archive duration, the slow mode, flags, and the applied tags, and no parent, and its client offers none either. The ways of keeping what people wrote without one stand under Alternatives.

Left to the mission: how a description longer than one message is held, cut as the goal is or continued beneath the first message, as it is continued over further messages today.

### What becomes of each thing posted today

| Today | Proposed |
|---|---|
| The goal, pinned | Part of the mission's status message, beneath its status, cut at a cap and linked to GitHub |
| The status message, pinned | The first message of the mission's post |
| The mission's channel as a place to talk | The mission's post, beneath its first message, removed at the finish as the channel is |
| Stage lines, stage threads, round lines | Gone; the stage is a line of the status message |
| A run's message and its end report | The status message's run line, then its last-run line |
| One message per task | The run line's progress and the task in flight |
| Derived task list, Auto-assign's result, `Answered:` lines, pause lines, what a session changed | Not posted; counts and state on the status message |
| Question cards | Not posted; see The picks below |
| The four mentioning messages | One inbox message per wait, removed once settled |
| A session's message, with **End session** | The link on the status message; where the session is the wait, the inbox message, carrying **End session** |
| A finished mission's message, with **Capture principles** | The first message of a post made for it in `finished-missions`, without the button |
| The status message's and the cards' buttons | Gone; every action but **End session** is taken at the machine |
| The `new-mission` message and its buttons | Gone with the channel; a mission is started at the machine |
| The end of a run of no mission, posted in `new-mission` | Not posted; such a run is handed no end file for Discord |

### The picks

Standing picks are the one wait whose content is long. Posted as cards they are the largest block in a channel. In this shape the inbox message says how many questions carry a pick and that they are settled at the machine: nothing is answered or approved from Discord for now, neither a single question nor the standing picks together. Whether the message still lists the questions and their recommended alternatives to whoever clicked, to be read and not acted on, is left to the mission.

### Sessions are headless unless a person is needed

Which session a wait opens reaches past the bridge: every session is headless by default, and only one that needs a person's input, such as a task handed over in mid-flight, is interactive by default. This changes the extension's shipped defaults, described under The shipped recipe file in `gurita-vscode/USAGE.md`, where the review chains close on an interactive recommendation pass: recommending all open questions runs headless. Which shipped lines turn headless beyond that pass is left to the mission: the discussion and question recipes exist to talk with a person, and `capture-mission-principle-updates` is interactive for one confirmation.

For Discord it removes a wait. A chain's closing session is one of the four mentioning messages today; with a headless recommendation pass a review round ends at standing picks, with no session open. The waits left are standing picks, a run that stopped, and a task handed to a person, and by default only the last has a session.

### Closing the gaps in the way in

- **A task handed over.** Its session is the one interactive by default, started for Remote Control, and the inbox message carries its link and **End session**. It is the one wait handled from Discord.
- **A stopped chain and standing picks.** Neither has a session, and for now the inbox offers none and holds no action for them: only a task handed over is handled from Discord. Their inbox messages say plainly that the wait is settled at the machine. An offer to open a session from the inbox, started for Remote Control like any interactive line, is not part of this overhaul.
- **The link before the mention.** Today the mention is posted when the session opens and the direct link is edited in once its id is written, so the notification on the phone holds the session list alone. The inbox message can wait for the id, up to a short limit, so the notification carries the link itself.
- **Antigravity and Codex.** No remote way in exists; the inbox message says the session waits at the machine, as today.

### Rolling out a layout

A connected project's standing channels are not converted. One procedure serves this overhaul and every later change of layout: remove what the bridge has standing in Discord for the project, and make the new layout from the repository's state as it is read then. It is started from the Discord section of the Settings window, beside **Set up Discord** and **Disconnect**. Nothing of the old layout is read or carried over, so no code ever handles two layouts.

Discord cannot undo a removal, so a rebuild takes with it whatever people wrote in the missions' posts and whatever `finished-missions` held. Left to the mission: whether it removes the channels the bridge remembers or everything in the category, the channels an earlier **Disconnect** left unremembered among it; whether it posts the missions already finished from the git log or starts `finished-missions` empty, as the channel today holds only those finished since the connection; whether it asks before removing; and how it stands beside **Set up Discord** and **Disconnect**.

### What it removes

The bridge would no longer make a channel per mission or a thread per stage, pin anything, or rename under Discord's rename limit, and its repairs would be of a post and its first message rather than of channels, threads, and pins; what is left of a post whose first message is deleted in Discord, which that repair needs, is left to the mission. The permissions it asks for change with the forum, and which of today's eight go and whether Manage Threads joins them is left to the mission: Pin Messages would have no use; by Discord's threads page a post is started under Send Messages alone, leaving Create Public Threads without use; Send Messages in Threads is needed only if the bridge ever writes beneath a first message; and Manage Threads, not asked for today, is what locks or deletes another's thread and applies a tag only moderators may set, as the state tags could be marked so that nobody retags a mission; removing the bridge's own post at a finish does not need it, the trial's bot having deleted a post of its own in a forum that denied it (see The forum trial). The bridge would start no run: the status message's action rows, the cards' buttons, and the modals behind them go, and **End session** is the one click it still takes. Nothing would be made for a run of no mission, neither the goal's and the scope's modals nor the end file such a run is handed today. Most of `discordStages.ts`, `discordCards.ts`, `discordChannels.ts`, `discordNewMission.ts`, and the per-message reports in `discordRunReports.ts` would go, with their tests.

## Alternatives

- **A board in a text channel.** `active-missions` as a text channel, one message per live mission, each the root of a thread for people. It needs nothing the bridge does not already do, posting messages and starting threads from them, but its channel shows the messages whole, one under another, where the forum shows a list of titles with their states.
- **Waits inside the forum.** A wait as a reply in its mission's post, or as a post of its own, a forum holding no bare message. One channel fewer, at the cost of a post's unread mark no longer meaning that a person wrote, and of no place that is empty exactly when nothing waits.
- **Keeping a mission's post past its finish.** Discord having no move, there are three ways: a post made anew in `finished-missions` with what people wrote quoted beneath it under each author's name and time, which puts everything in one place as the bot's messages and has the bridge write beneath a first message; the post closed and locked in place with a new post in `finished-missions` linking it, which copies nothing but leaves the finished mission in two places; and one forum for both, the post tagged finished, closed, and locked, its first message edited to the description, which keeps the post whole under its authors and gives up `finished-missions` as a channel of its own. None is taken for now: the post is removed.
- **Trim the current layout.** Keep a channel per mission, drop the threads, the per-task messages, the stage lines, and the pins, and put the state as a mark on the channel's name. It is the smallest change, but status stays spread over one channel per mission, and a channel's name changes only twice in ten minutes, so the mark lags exactly when a mission comes to wait.

## What it gives up

The owner accepts each of these, some only for now.

- **The record of a mission's run in Discord.** Per-task times, the derived list, and what each answer was would stand only at the machine and in git, where they already are.
- **The whole goal in Discord.** A long goal is cut and read whole on GitHub.
- **What people wrote, at a finish and at a rebuild.** A mission's post is removed at its finish with its conversation, as its channel is today, for now, and a change of layout removes the posts standing.
- **A session for every wait.** A stopped line and standing picks open none for now; only a task handed over has its way into a session.
- **Acting on a mission from Discord.** The step's recipes, approving picks, a single answer, New task, Ask in mission context, Auto-assign, pause, and **Capture principles** are clicked at the machine alone for now. Discord acts only on a task handed over, through its session and **End session**.
- **Starting a mission from Discord.** **New mission**, **Define mission**, and **Bootstrap the workflow** are clicked at the machine alone: the channel holding them was of no use.

## The forum trial

The shape rests on a forum holding up on a live server. That was tried on 2026-12-10 through Discord's HTTP API, with the bot of a connected project, on a server without Community, in a private category made for the trial. No question stands before a mission is defined; whatever the sections above leave to the mission is raised and answered there as its open questions.

- **A server without Community holds a forum.** The server's feature list was empty, it held two forums already, and the bot made a third, with its four state tags, list view as its default layout, and its default archive time all set in the creating request. Each post's first message carried the post's own id.
- **A tag change is not held to the rename limit.** Twenty tag changes sent a second apart met only the ordinary limit on the request, ten in fifteen seconds. A third rename of a post was refused for ten minutes, and tag changes on that post went through while it was. A request changing a name and a tag together was refused whole.
- **An archived post refuses the bridge until it is reopened.** An edit of its first message and a change of its tag both fail with `Thread is archived`. A request that reopens the post takes the tag change with it, and the edit follows. A message sent into an archived post reopens it. While archived, a post is absent from the server's list of active threads.
- **A post is archived after three days unless told otherwise.** A post made with no archive time, in a forum setting none, was given three days. Discord took one week and refused two weeks, thirty days, and none, so no post is kept open for good.
- **The bridge's own post does not need Manage Threads.** In a second forum that denied the bot that permission, it changed the tag of a post it had made, archived it, reopened it, locked it, and deleted it.
- **The closed forum was accepted from a bot holding Manage Roles.** The creating request that denied Send Messages to everyone and allowed it to the bot went through. The trial's bot held Manage Roles on the server, which the bridge never asks for, so what Discord answers a bot without it is not confirmed.

Not settled by the trial: whether an edit of the first message or a tag change counts as writing in a post, of little weight beside an archive time of a week; what the client's list shows of an archived post; and a tag only moderators may set. What the trial made was removed from the server at its end.

## Sources

- `gurita-vscode/USAGE.md`, Discord under The Settings window, The shipped recipe file under Recipes, and The progress file and Remote Control on interactive lines under The runner.
- `ideas/discord.md` at the parent of the commit that removed it, for the first layout's reasons.
- The trial of 2026-12-10, reported under The forum trial: requests sent to Discord's HTTP API and their answers, on a server whose name and ids are not recorded here.
- Forum channels in servers without Community, checked by web search on 2026-12-10 and since confirmed by the trial: Discord's blog post of August 2025 says they are open to every server (https://discord.com/blog/introducing-the-community-server-cleanup-report-for-august-2025), while its Help Center article still says Community only (https://support.discord.com/hc/en-us/articles/6208479917079).
- Forum posts, read on 2026-12-10: that no message is sent into a forum outside a post, that a post's first message carries the thread's id, and that a post is started under Send Messages alone (https://docs.discord.com/developers/topics/threads); the fields Modify Channel takes for a thread, no parent among them, and the tags, twenty to a forum and five to a post, a moderated one set only under Manage Threads (https://docs.discord.com/developers/resources/channel); what Send Messages and Send Messages in Threads allow in a forum (https://docs.discord.com/developers/topics/permissions). No page read states the rename limit or what falls under it; the trial measured both.
- Permission overwrites in a channel's creating request, limited to the permissions the bot holds: Create Guild Channel at https://docs.discord.com/developers/resources/guild, read on 2026-12-10 in a summary only, its wording not confirmed.
- Moving a post between forums, asked for and not offered: https://support.discord.com/hc/en-us/community/posts/8539734449815-Forum-move-post-to-another-forum-channel
- The pin notice, a message of type 6 that Discord posts for each pin and that stays after an unpin: https://docs.discord.com/developers/resources/message
