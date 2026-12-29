## Purpose

This repository is `gurita`, a plugin for Claude Code, Antigravity, and Codex that brings a mission's important questions up to be decided before work starts, so execution can be handed to agents. Its skills, three dispatched agents, shared procedures, and stdlib-only Python tools are authored once, host-neutrally, under `core/`, and one generic build renders them into a tree per host under `hosts/`; the VS Code extension stands beside them in `gurita-vscode/`. The skills form a linear pipeline moving a project, mission by mission, from a vague idea through discussion, planning, completion, and archival, as `docs/` narrates. The repository runs its own missions with the plugin. Outside contributions are proposal-first, as `CONTRIBUTING.md` states.

## Rules

- **Every node is written in one form.** It holds only `## Purpose`, `## Rules`, `## Commands`, and
  `## Pointers`, in that order, and leaves out a part it has nothing for. It neither lists its
  folder's files one by one nor repeats what a file says of itself. Reason: a part is found at
  once, and all work that reads a node pays for the whole of it. Retired forms: a per-file
  section, a heading outside the set, a layout block restating each file.
- **A rule is one bullet of one shape and is stated once.** Its shape is
  `- **Statement.** Detail. Reason: why it holds. Retired forms: what must not return.`, with
  `none recorded` where the project gives none. A rule of a line or two that binds everything under
  a folder stands in that folder's node. Every other rule stands whole in the document that owns
  its subject, in `notes/`, and each node whose folder it binds has a pointer line to that
  document. Work writes a new rule into a leaf, and the next run of the `optimize-knowledge-tree`
  skill moves it on; such a run may change every document in `notes/`. Reason: who changes
  a subject finds its rules together, and nobody else pays for them. Retired forms: a rule
  restated in a second node, a rule changed in passing while it is moved or compressed, reading this
  file alone as the whole of the rules, and one root file holding all rationale, which every session
  read whole and which grew back to 172 KB after one compression.
- **A pointer is a line of its own in one form.** It reads
  ``- → `path#anchor` — What it holds. Read it before changing X.``, the path running from the
  repository root and the anchor, a heading's slug, being optional. Pointer lines lead only to what
  lies below the node and to the documents that bind its folder. Anything else is named in prose, by
  its path and when to read it. Reason: a fixed form can be checked. Retired forms: a pointer
  written as free prose, a cross-reference by name.
- **Every top-level folder has a node.** It is the folder's `README.md`, or the index a pointer line
  names in its place. A deeper folder needs none, and a deeper node is pointed at from the nearest
  node above it. Exceptions: `core/` (the build maps its four folders alone), `.github/` (GitHub
  would show its `README.md` as the front page), and `gurita-vscode/` (its `README.md` is the listing,
  and the VSIX packages any further file outside `src/`, `scripts/`, and `runner_tests/`) have nodes
  only below them; `hosts/` (build output) and every `mission_*/` directory at any depth (its
  mission's record) are left as they are; each `scripts/hosts/<host>/README.md` is a template the
  build renders and no node. Reason: what is known of a folder without a node has no
  place to go, and a node nothing points at is never read. Retired forms: a node nothing points at.
- **Before working in a folder, read every node on the way down to it.** Start with this file and
  follow the pointer lines from node to node down to that folder. A node is the `README.md` of a
  folder, or the index a pointer line names in its place. Before touching a file that lies
  directly in a folder, read that folder's `folder-notes/README.md` too, where there is one; for a
  file at the root it is `folder-notes/README.md`. Reason: a node holds only its own folder's
  knowledge, and nothing loads one below this file by itself. Retired forms: none recorded.
- **Only a leaf takes new knowledge: an upper node is closed to it, and so is every document that
  is no node.** An upper node is one with a pointer line to another node below it, this file
  included, and is closed also to knowledge about its own folder's files. Every other node is a
  leaf. Work changes an upper node only to add, retarget, or drop a pointer line, or to correct a
  statement the same change made untrue. In any other document that tells how the project works,
  such as a note, a guide, or a skill, it makes only such corrections, also where that document is
  the one that covers the subject. A correction puts true words in the place of the untrue ones, or
  adds the bare entry to a list the document keeps complete. A new paragraph, a reason, or a warning
  is new knowledge and goes into the leaf, which may name the document. Text that the request itself
  orders written into a document is the work and goes there. Only a run of the
  `optimize-knowledge-tree` skill, which a person starts, moves knowledge up or into such a
  document. Reason: all work below an upper node reads it whole, so one that takes in what each
  task learned grows until it costs more than it gives. Retired forms: a rule added to an upper
  node because it is about that folder's files or seems to bind everywhere, and an explanation added
  to the document on its subject.
- **New knowledge is written into a leaf, in the same change that makes it true.** Before ending a
  change, ask what a later edit could break without knowing it. Each such rule or fact is new
  knowledge and is written down with its reason, whether the work brought it out or the request
  told it in passing. Neither a comment or docstring in the changed file nor the document on its
  subject stands in for the leaf. Take the folder whose files the knowledge is chiefly about or,
  when it seems to bind everywhere, the folder whose change gave rise to it, and go down to it from
  node to node. If the last node on the way is a leaf, write into that leaf. If it is an upper node,
  the leaf is the folder's own `README.md`, or `folder-notes/README.md` inside the folder where that
  `README.md` is itself the upper node, serves another use, or must not exist. For the root it is
  `folder-notes/README.md`. Where the leaf does not stand yet, create it and add one pointer line
  for it to the upper node. A folder the project has the tree leave alone gets no leaf, and the
  folder above stands in for it. Reason: a leaf is read only by the work that needs it, and
  knowledge left out of the tree is found by nobody. Retired forms: none recorded.
- **A run of `optimize-knowledge-tree` corrects the tree to the repository, never the reverse.** It
  changes the nodes and `notes/`, and no runtime file, tool, test, page, skill, or other document.
  Reason: each of these has another reader or writer. Retired forms: none recorded.
- → `notes/mission-record.md` — The mission's names, three files, and commits. Read it before changing how a mission is named, kept, or finished.
- → `folder-notes/README.md#rules` — The checks a task, a change outside a mission, and a mission's end owe. Read it before checking a change, settling a mission's requirements, deriving its tasks, or checking its whole at the end.

## Commands

- `uv run scripts/build_hosts.py` — rebuild `hosts/` after any change under `core/` or `scripts/hosts/`, committing the rebuilt trees with that change.
- `uv run scripts/build_hosts.py --check` — the drift gate: fails if a committed host tree differs from a fresh build.
- `uv run pytest` and `uv run --no-project --python 3.9 --with pytest --with pytest-xdist pytest` — the pinned run and the 3.9 floor run; run both whole before committing a tool change made outside a mission.

## Pointers

- → `.claude-plugin/README.md` — The maintainer's marketplace. Read it before changing it.
- → `.claude/README.md` — Project settings and the release skills. Read it before a release or a skill change there.
- → `.github/workflows/README.md` — CI, publish, and traffic workflows. Read it before changing one.
- → `.github/folder-notes/README.md` — The issue forms and pull request template. Read it before changing one.
- → `assets/README.md` — The banner and icon drawings. Read it before editing one.
- → `core/agents/README.md` — The three dispatched agents. Read it before changing one or its dispatch.
- → `core/shared/README.md` — The shared procedures. Read it before changing one.
- → `core/skills/README.md` — The skills. Read it before changing one.
- → `core/tools/README.md` — The six tools. Read it before changing one or a call to it.
- → `docs/README.md` — The user pages. Read it before editing one or changing what a user runs.
- → `folder-notes/README.md` — The files lying at the root. Read it before changing one.
- → `gurita-vscode/runner_tests/README.md` — The tests of the extension's Python files. Read it before changing one.
- → `gurita-vscode/src/README.md` — The extension's TypeScript. Read it before changing it.
- → `notes/extension.md` — The extension's package. Read it before changing any other file in `gurita-vscode/`.
- → `host_tests/README.md` — The on-demand host suite. Read it before running or changing it.
- → `ideas/README.md` — Drafts and ideas preceding a mission. Read it before changing one.
- → `notes/README.md` — The owner documents. Read it before adding or splitting one.
- → `scripts/README.md` — The host build, version, and render scripts. Read it before changing one or `hosts/`.
- → `snippets/README.md` — The hand-use chains. Read it when a skill's invocation changes.
- → `tests/README.md` — The pytest suite. Read it before changing a test.

## Mission Workflow

This project uses the mission-driven workflow. Each mission lives at
`<scope>/mission_<slug>/`, directly in the directory holding the core of its work, with
`requirements.md`, `open_questions.xml`, and `TASKS_TODO.md`. No mission is current: every
skill working inside one is given its path as `--mission <path>`, exactly as printed when
the mission was created, trailing slash included.
A mission directory is removed only by `/finish-mission`, whose `Mission-finish: <path>`
commit carries the mission's record, so the directories standing are the live missions and
the git log holds the finished ones.
