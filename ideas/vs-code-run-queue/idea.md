# VS Code run queue

## Goal

Add to the Gurita VS Code extension the queue described in `ideas/vs-code-run-queue/idea.md`: a place where the user lines up the actions to run on a project's ideas and missions, one after another and across several of them, so that each starts once what it waits for is done, without the user starting it by hand. Pieces of work that do not depend on each other, such as missions independent of one another, can run in parallel. The queue carries a series of ideas through to finished missions: completing one mission's tasks, finishing it, preparing and completing the next, promoting the next idea to a mission, and going on with that one the same way.

## What it is for

The author has several ideas and missions in one project at a time and wants to queue the work on them, rather than start each action by hand once the one before it has ended.

The case at hand is the project `/Users/lucask/workspace/bottom_up_kingdom`, whose ideas and missions follow an ordered plan, the section *The plan to the great ship* of `/Users/lucask/workspace/bottom_up_kingdom/ideas/README.md`. There the author wants to queue, each step starting once the one before it is done:

1. **Derive and complete tasks** on `bottom_up_kingdom_game/Assets/mission_great-ship-puts-in-and/`.
2. **Finish mission** on `bottom_up_kingdom_game/Assets/mission_great-ship-puts-in-and/`.
3. **Review requirements** on `bottom_up_kingdom_game/Assets/mission_ridges-raids-met/`.
4. **Derive and complete tasks** on `bottom_up_kingdom_game/Assets/mission_ridges-raids-met/`.
5. **Review requirements** on `bottom_up_kingdom_game/Assets/mission_ridges-raids-met/`.
6. **Promote to mission** on the next idea, then go on with the mission it makes, and so on.

## What it should be like

- The queue belongs to the Gurita VS Code extension, and what is queued are the extension's actions on ideas and missions.
- The author imagines a new window of the extension, holding the interface in which such work is queued.
- The queue allows for parallelism, for example where missions do not depend on each other.

## Decisions to be made during delivery

The idea holds what the queue is for, what the author wants to line up in it, and what it should be like. How the queue works inside the extension is its mission's to decide.

- **Parallel runs** How the queue tells which queued actions may run at the same time and which wait for another
- **Missions not made yet** How actions are queued on the mission that a queued promotion is still to make
- **Queue window** What the queue's window shows and how work is added to it and changed in it
