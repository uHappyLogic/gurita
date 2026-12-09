# TASKS TODO

## Number The Stage Threads

A stage thread's name in a mission's Discord channel opens with its number, counted from 1 in the order the mission's threads were made, such as `1. First review round` and `2. Derive tasks`, so that Discord sorts the threads in order, which the step's full name alone does not give. Threads already standing for a connected mission are renamed to their numbers at the next re-read. It is verified by the bridge's tests pinning the names on creation, on a thread made again after a deletion, and on the rename of standing threads, with `gurita-vscode/USAGE.md` following.

---

## Open And Mark Stage Threads By Run

A stage's thread in a mission's Discord channel is made only when a run whose recipe declares that stage starts, from the page or from Discord, and no longer when the mission merely stands at the stage, so that a thread shows work that began; until a stage has a thread, the status message links the last stage that has one, and whatever would have been posted into a missing thread goes to the mission's channel. The thread's name carries a status mark after its number and name: in progress while a run of the stage goes, done once that run ends finished, stopped where it stopped, and back to in progress when a later run of the same stage starts, the renames staying within Discord's limit on how often a thread can be renamed. It is verified by the bridge's tests pinning no thread for a stage only stood at, the thread made at the run's start, and each rename, with `gurita-vscode/USAGE.md` following.

---
