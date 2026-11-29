# TASKS TODO

## Interactive Resume Line Bypasses Permissions

The interactive line by which `gurita-vscode/runner.py` reopens a task's session for the person (`resume_line`, used for a stopped session and for an interrupted one opened at the question) carries no permission-bypass flag, so the person's session asks for approvals the task's headless line and its headless retry never asked for. It carries the harness's own bypass flag, `--dangerously-skip-permissions` on `claude --resume` and on `agy --conversation` and `--dangerously-bypass-approvals-and-sandbox` on `codex resume`, with no `--dangerously-bypass-hook-trust` on Codex as today. It is verified by the resume-line expectations of `gurita-vscode/runner_tests/` (`test_runner_resume.py`, `test_runner_loop.py`) under both pytest runs, and by the three lines reading so in the runner's module docstring and in `gurita-vscode/USAGE.md`.

---
