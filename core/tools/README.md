## Purpose

`core/tools/` holds the six stdlib-only Python 3.9+ tools every host tree carries byte-identical: the open-question, task-list, fold (`requirements.py`), mission-definition, commit, and read-only missions tools. Each is its document's one writer or the one tool running git. Each tool's `--help` and docstring state its contract, and `tests/` pins it, one file per subcommand or concern: change both together.

## Rules

- → `notes/tool-calls.md` — The form of a tool and of every shell call shown to a runner. Read it before changing either.
- → `notes/question-document.md` — The open-question tool, the elements of `open_questions.xml`, and what `remove` reconciles. Read it before changing any of them.
- → `notes/task-list.md` — The task-list tool and how `derive-tasks` settles a conflicting pair. Read it before changing either.
- → `notes/answer-recording.md` — The fold tool, the answer sweep, and the hand answers. Read it before changing how a decision is recorded.
- → `notes/mission-scope.md` — The definition tool, the promotion's placement, and the scope gate. Read it before changing any of them.
- → `notes/missions-tool.md` — The ten queries of the missions tool. Read it before changing one or a use of its print.
- → `notes/commits.md` — Who commits what, and the commit tool. Read it before changing a commit step, a subject, or `commit.py`.
- → `notes/host-build.md` — What the build renders and what a change in `core/` owes. Read it before adding, moving, or excluding a file or a slot, or committing a change to an agent.

## Commands

- `python3 core/tools/<tool>.py --help` — the tool's contract.
