## Purpose

For maintainers of `core/skills/`, one skill per directory, each `SKILL.md` its exact behaviour. The user pages under `docs/` are updated with a skill's invocation: read `docs/README.md` for that.

## Rules

- → `notes/skill-reports.md` — The fixed first lines and what may stand beside them. Read it before changing anything a skill prints.
- → `notes/commits.md` — Who commits what, and the commit tool. Read it before changing a commit step, a subject, or `commit.py`.
- → `notes/tool-calls.md` — The form of a tool and of every shell call shown to a runner. Read it before changing either.
- → `notes/skill-invocation.md` — The `--mission` and `--idea` flags and the hand-use lines. Read it before changing how a skill is invoked.
- → `notes/requirements-review.md` — What the review pass and a goal revision may change. Read it before changing either skill.
- → `notes/alternatives-and-picks.md` — What an alternative set is and how the two annotating passes divide the work. Read it before changing a pass or its procedure.
- → `notes/alternatives-agent.md` — The alternatives agent's file, its batch and repair, and their host slots. Read it before changing that agent or its dispatch.
- → `notes/question-document.md` — The open-question tool, the elements of `open_questions.xml`, and what `remove` reconciles. Read it before changing any of them.
- → `notes/answer-recording.md` — The fold tool, the answer sweep, and the hand answers. Read it before changing how a decision is recorded.
- → `notes/mission-scope.md` — The definition tool, the promotion's placement, and the scope gate. Read it before changing any of them.
- → `notes/starting-state.md` — The starting state, its anchor, and its refresh. Read it before changing how it is written or checked.
- → `notes/task-list.md` — The task-list tool and how `derive-tasks` settles a conflicting pair. Read it before changing either.
- → `notes/task-completion.md` — Briefs, the bar, the past-work read, and the completion agent's return. Read it before changing how a task is written or completed.
- → `notes/agent-dispatch.md` — What a dispatch prompt carries. Read it before changing a prompt or adding an agent.
- → `notes/idea-skills.md` — What an idea is kept in, who edits it, and when it leaves. Read it before changing an idea skill or an idea.
- → `notes/discuss-skills.md` — How the four discuss skills ask at their wrap-up. Read it before changing one.
- → `notes/principle-training.md` — The training and the digest agent. Read it before changing either.
- → `notes/context-file.md` — Who reads the project's context file and what the bootstrap writes there. Read it before changing either.
- → `notes/host-wording.md` — Slots, host-neutral wording, and frontmatter. Read it before wording anything that differs per host or changing frontmatter.
- → `notes/host-build.md` — What the build renders and what a change in `core/` owes. Read it before adding, moving, or excluding a file or a slot, or committing a change to an agent.
