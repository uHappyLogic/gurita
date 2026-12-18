"""A composed script with the session ids the runner chose taken out. Each copy of a chain's headless
Claude Code line runs as `claude --session-id UUID ...`, under a fresh UUID; the tests of everything
else about a composed script read it through `as_written`, so the line stands in it as its recipe wrote
it, while `test_runner_step_sessions.py` reads the ids."""

import re

# A UUID, or the `session-N` the `chosen_ids` fixture of the task run's tests has the runner choose.
CHOSEN_ID = re.compile(
    r"^(\s*claude) --session-id (?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|session-\d+)(?=\s)", re.MULTILINE
)


def as_written(script):
    """The script with every id the runner added after a line's `claude` taken out."""
    return CHOSEN_ID.sub(r"\1", script)
