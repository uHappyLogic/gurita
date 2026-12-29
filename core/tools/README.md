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
- **The one-way-door mark lives and dies with its pick.** `<one-way-door>` is an optional child of a question's block in `open_questions.xml`, at most one and never empty, its text the one sentence naming what cannot be undone and its presence the whole mark. It enters only in the fragment of `embed --recommendation`, and `strip_recommendation` in `open_questions.py`, the one primitive behind both `strip` forms and `remove`'s reconciliation, deletes it with the rest of the recommendation half; `lift` and `list` never show it. Reason: the mark judges the recommended answer alone, so one left beside a cleared or new pick would speak of another answer. Retired forms: none recorded.
- **The recommendation fragment's slice runs on to a mark standing below the pick.** `extract_fragment` ends at the last `</recommendation>` line or at a `<one-way-door>` tag further down, whichever comes later, and `</recommendation>` alone is required. Reason: the canonical order puts the mark after the pick, and a slice ending at the pick would drop the mark without an error, leaving a one-way door that reads as a two-way one. Retired forms: none recorded.
- **The marked questions lead the one order `walk` prints and `sort` writes, never ahead of what they depend on.** `walk_order` in `open_questions.py` places the front first, the picked blocks carrying a `<one-way-door>` with every picked block they reach over `<depends-on>`, and then the other picked blocks, each group in dependency order; `sort_order` takes that order as it is and puts the blocks without a pick last. A document holding no mark keeps the plain dependency order. Reason: a reader meets the questions that matter most first, while the answer sweep, which records in this same order, still records a pick only after the picks it assumed. Retired forms: none recorded.

## Commands

- `python3 core/tools/<tool>.py --help` — the tool's contract.
