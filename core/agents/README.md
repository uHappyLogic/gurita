## Purpose

For maintainers of `core/agents/`: the three dispatched subagents, `complete-task`, dispatched once per task by `complete-all-tasks`, `provide-alternatives-to-open-question`, dispatched once per bare question block by the alternatives pass, and `digest-mission-answers`, dispatched once per finished mission by the principle training. Each agent reads only its own file (the completion agent also the procedure it follows), and that text is its exact behaviour.

## Rules

- → `notes/agent-dispatch.md` — What a dispatch prompt carries. Read it before changing a prompt or adding an agent.
- → `notes/task-completion.md` — Briefs, the bar, the past-work read, and the completion agent's return. Read it before changing how a task is written or completed.
- → `notes/alternatives-agent.md` — The alternatives agent's file, its batch and repair, and their host slots. Read it before changing that agent or its dispatch.
- → `notes/alternatives-and-picks.md` — What an alternative set is and how the two annotating passes divide the work. Read it before changing a pass or its procedure.
- → `notes/question-document.md` — The open-question tool, the elements of `open_questions.xml`, and what `remove` reconciles. Read it before changing any of them.
- → `notes/principle-training.md` — The training and the digest agent. Read it before changing either.
- → `notes/tool-calls.md` — The form of a tool and of every shell call shown to a runner. Read it before changing either.
- → `notes/host-wording.md` — Slots, host-neutral wording, and frontmatter. Read it before wording anything that differs per host or changing frontmatter.
- → `notes/host-build.md` — What the build renders and what a change in `core/` owes. Read it before adding, moving, or excluding a file or a slot, or committing a change to an agent.
