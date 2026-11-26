# TASKS TODO

## Add Host Tests For Directed Knowledge

Add host-suite coverage of both halves of the new behaviour under `host_tests/`, each test naming no host and running against a seeded repository whose context file states placement and reading rules: one drives a finish and asserts from the git log that the `Mission-finish:` commit edits the directed document and not the context file, the other runs a task completion and asserts from the tool-call records that the directed document was read. No test of the skills' wording and none of a project stating no rules is added, and `host_tests/README.md` covers the new tests within its 12,000 bytes. Verified by each seeded history's assertions holding before the host runs, and by the host suite run the change owes under the trigger-set rule of `host_tests/README.md` passing with both tests.

---
