# TASKS TODO

## Correct The User Pages

Correct `docs/workflow.md`, `docs/skill-reference.md`, and `docs/ways-of-using.md` wherever they say that `/finish-mission` updates the context file for lasting changes or that the skills read the project's environment from that file alone, explaining in the same edit that a project's context file may state where lasting knowledge is recorded and what to read before working in an area, and that a context file stating neither behaves as today. The pages keep to user content, naming no `core/` file, shared procedure, or tool mechanic. Verified by reading each changed passage against the skills and shared procedures under `core/` as they then stand, by every link into and between the pages still resolving, and by both pytest runs passing.

---

## Correct The Root And Host READMEs

Correct the root `README.md` and the three host README templates under `scripts/hosts/claude/`, `scripts/hosts/antigravity/`, and `scripts/hosts/codex/` where they say the skills read the project's environment from the context file alone, explaining in the same edit that a project's context file may state where lasting knowledge is recorded and what to read before working in an area, and that a context file stating neither behaves as today; each definition's `CONTEXT_FILE` slot comment in `settings.toml` is brought in line where it says `finish-mission` updates that file. Each template names only its own host's mechanism. Verified by reading each changed passage against the skills under `core/` as they then stand, by each rebuilt `hosts/<host>/README.md` carrying its template's change, and by `uv run scripts/build_hosts.py --check` and both pytest runs passing.

---

## Add Host Tests For Directed Knowledge

Add host-suite coverage of both halves of the new behaviour under `host_tests/`, each test naming no host and running against a seeded repository whose context file states placement and reading rules: one drives a finish and asserts from the git log that the `Mission-finish:` commit edits the directed document and not the context file, the other runs a task completion and asserts from the tool-call records that the directed document was read. No test of the skills' wording and none of a project stating no rules is added, and `host_tests/README.md` covers the new tests within its 12,000 bytes. Verified by each seeded history's assertions holding before the host runs, and by the host suite run the change owes under the trigger-set rule of `host_tests/README.md` passing with both tests.

---
