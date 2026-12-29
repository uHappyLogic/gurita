## Purpose

For maintainers of `core/shared/`, the shared procedures, each the one source of a unit of work two or more runners reference, and each procedure's text its exact behaviour.

## Rules

- → `notes/tool-calls.md` — The form of a tool and of every shell call shown to a runner. Read it before changing either.
- → `notes/skill-invocation.md` — The `--mission` and `--idea` flags and the hand-use lines. Read it before changing how a skill is invoked.
- → `notes/starting-state.md` — The starting state, its anchor, and its refresh. Read it before changing how it is written or checked.
- → `notes/mission-scope.md` — The definition tool, the promotion's placement, and the scope gate. Read it before changing any of them.
- → `notes/task-completion.md` — Briefs, the bar, the past-work read, and the completion agent's return. Read it before changing how a task is written or completed.
- → `notes/answer-recording.md` — The fold tool, the answer sweep, and the hand answers. Read it before changing how a decision is recorded.
- → `notes/question-document.md` — The open-question tool, the elements of `open_questions.xml`, and what `remove` reconciles. Read it before changing any of them.
- → `notes/alternatives-and-picks.md` — What an alternative set is and how the two annotating passes divide the work. Read it before changing a pass or its procedure.
- → `notes/idea-skills.md` — What an idea is kept in, who edits it, and when it leaves. Read it before changing an idea skill or an idea.
- → `notes/context-file.md` — Who reads the project's context file and what the bootstrap writes there. Read it before changing either.
- → `notes/missions-tool.md` — The ten queries of the missions tool. Read it before changing one or a use of its print.
- → `notes/commits.md` — Who commits what, and the commit tool. Read it before changing a commit step, a subject, or `commit.py`.
- → `notes/host-build.md` — What the build renders and what a change in `core/` owes. Read it before adding, moving, or excluding a file or a slot, or committing a change to an agent.
- → `notes/host-wording.md` — Slots, host-neutral wording, and frontmatter. Read it before wording anything that differs per host or changing frontmatter.
- **How wide a task checks is stated in `complete-procedure.md` alone.** Its section "How wide a task checks" holds over the bar of step 2 and over the project's way of verifying in steps 3 and 4, each of which only refers to it, and it is worded for any kind of work, naming no test, build, or suite. `task-format.md` carries only the limit that serves it, that a brief asks for no check of the whole unless that is what the task is for, and does not ask a brief to name the narrow check. That a check which passed is not run again is a rule of this repository, in `folder-notes/README.md`, and stands in no skill or procedure here. Reason: the completer alone knows what its change turned out to touch, so a width fixed in the brief would be a guess, while a brief asking for the whole would widen the bar derived from it. Retired forms: none recorded.
- **The task that carries out a mission's closing check corrects every finding itself.** Step 4 of `complete-procedure.md` states it for the skill and the agent alike: whatever a finding's size, it is corrected within the task and the check made again, with no limit on the rounds, until nothing is found, and the task stops, staying on the list with the mission left open, only at a finding that cannot be corrected at all. Reason: the check is the last task, so a finding put on the list as a task would come after it and leave the whole unchecked again, and a limit on the rounds would end the mission on a known fault. Retired forms: none recorded.
