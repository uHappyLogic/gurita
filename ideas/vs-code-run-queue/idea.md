# VS Code run queue

## Goal

Add to the Gurita VS Code extension the queue described in `ideas/vs-code-run-queue/idea.md`: a place where the user lines up the actions to run on a project's ideas and missions, one after another and across several of them, so that each starts once what it waits for is done, without the user starting it by hand. The actions within one idea or mission always run one after another, while the runs of two missions that do not depend on each other can be planned in parallel. The queue does not wait for the user, except where a task requires their presence, and goes on as normal once they have handled it. It carries a series of ideas through to finished missions: completing one mission's tasks, finishing it, preparing and completing the next, promoting the next idea to a mission, and going on with that one the same way.

## What it is for

The author has several ideas and missions in one project at a time and wants to queue the work on them, rather than start each action by hand once the one before it has ended.

One use case, and not the only one the queue is for, is the project `/Users/lucask/workspace/bottom_up_kingdom`, whose ideas are sequential because their scopes conflict and follow an ordered plan, the section *The plan to the great ship* of `/Users/lucask/workspace/bottom_up_kingdom/ideas/README.md`. There the author wants to queue, each step starting once the one before it is done:

1. **Derive and complete tasks** on `bottom_up_kingdom_game/Assets/mission_great-ship-puts-in-and/`.
2. **Finish mission** on `bottom_up_kingdom_game/Assets/mission_great-ship-puts-in-and/`.
3. **Review requirements** on `bottom_up_kingdom_game/Assets/mission_ridges-raids-met/`.
4. **Derive and complete tasks** on `bottom_up_kingdom_game/Assets/mission_ridges-raids-met/`.
5. **Finish mission** on `bottom_up_kingdom_game/Assets/mission_ridges-raids-met/`.
6. **Promote to mission** on the next idea, then go on with the mission it makes, and so on.

This is the normal flow of a mission, one mission after another.

## What it should be like

- The queue belongs to the Gurita VS Code extension, and what is queued are the extension's actions on ideas and missions.
- The author imagines a new window of the extension, holding the interface in which such work is queued.
- The queue supports planning the runs of two missions in parallel, where the missions do not depend on each other.
- The actions within one idea or mission are always sequential.
- The queue does not wait for the author, neither over the picks standing after **Review requirements** nor over the open questions of an idea it promotes. The one exception is a task that requires the author's presence: the author handles it through the interactive or Remote Control session, and the queue then progresses as normal.

## Decisions to be made during delivery

The idea holds what the queue is for, what the author wants to line up in it, and what it should be like. How the queue works inside the extension is its mission's to decide.

- **Parallel runs** How the queue tells which queued actions may run at the same time and which wait for another
- **Stopped runs** What the queue does with the actions behind a run that stopped
- **Missions not made yet** How actions are queued on the mission that a queued promotion is still to make
- **Queue window** What the queue's window shows and how work is added to it and changed in it
