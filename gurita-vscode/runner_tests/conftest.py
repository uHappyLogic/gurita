"""Fixtures for the tests of the extension's runner, gurita-vscode/runner.py.

The runner is imported in process as the module `runner` from the extension's directory, and
no test starts a shell session or a host command: the tests drive line-kind inference, the
step marker the composed script prints before each line, the fixed-line verdict, the check step
through `runner.main`, and the task run's composed lines, handed assignments, and verdict, its
driver run through `runner.main` with the function that would start each task's session, its
headless retry's included, replaced by a stub, the interactive resume of a stopped task with the
one that would reopen its session stubbed too, and auto-assign's check of every entry of a canned print, run through
`runner.main` with the function that would start the assigning line's session stubbed, the only
processes any of them starts being git, in a repository under
`tmp_path`, for the commits the resume is judged by, `/bin/sh` running the notify program a
resumed Codex session is given, as Codex would run it, with a sample payload, `/bin/sh` running
the composed script of a task session whose line is a `printf`, to show its `tee` keeping the print,
and, for the chain's retry, the alternatives pass's gap check, and the progress file, `/bin/sh`
running a whole composed chain through `runner.main`, its headless line a stand-in `/bin/sh` script
that prints what each of its runs is scripted to, for the gap check writes the question document
scripted for it, and for the progress file copies that file as it stands, and its check steps this
runner started as `runner.py check`, and, for Remote Control on a chain's interactive line, `/bin/sh`
running the id hook's command with `CLAUDE_CODE_BRIDGE_SESSION_ID` set and unset, and one chain whose
interactive line's `claude` is a stand-in placed first on `PATH` that records the arguments it is
handed, and, for the sessions a chain's steps and auto-assign's line report, `/bin/sh` running a whole
composed chain or the assigning line, its `claude`, `agy`, and `codex` one stand-in placed first on
`PATH` that records its arguments and the session file as it stands, and, for Remote Control on the
task run's reopened session, `/bin/sh` running every hook its resume line's `--settings` JSON registers, as the stand-in for the session's process runs them at its
turn, and, for the end-session request, a fresh interpreter running `runner.main` on a
pseudo-terminal of its own, whose whole task run runs under each interactive shell of the sh, bash, zsh
family found on the machine, its `claude` a stand-in `/bin/sh` script placed first on `PATH` that
stops headless and, reopened for the person, sleeps until it is ended.
The runner's wall clock is replaced for every test by one that reads `timed_lines.FIXED_MOMENT`, so
the moment a task's sessions hold as `GURITA_STARTED` and its session-file entry holds as `started`
is known; a test of the task run's times replaces it with a clock of its own.
"""

import sys
from pathlib import Path

import pytest

# The extension's directory is packaged into the VSIX, so importing the runner from it must
# leave no __pycache__ behind there.
sys.dont_write_bytecode = True

EXTENSION_DIR = Path(__file__).resolve().parent.parent
if str(EXTENSION_DIR) not in sys.path:
    sys.path.insert(0, str(EXTENSION_DIR))

import runner as runner_module  # noqa: E402
from timed_lines import FIXED_MOMENT  # noqa: E402

FIXED_LINE_ROWS = (
    ("success", "Task completed."),
    ("success", "Requirements reviewed."),
    ("no-op", "No task completed — no file changed."),
    ("stop", "No task matches the given name."),
    ("stop", "Scope gate closed — the scope is held or could not be checked."),
    ("verdict", "Requirements converged — ready for task derivation."),
)


@pytest.fixture
def runner():
    """The runner module."""
    return runner_module


@pytest.fixture(autouse=True)
def fixed_clock(monkeypatch):
    """The runner's wall clock replaced by one that always reads `FIXED_MOMENT`."""
    monkeypatch.setattr(runner_module, "wall_clock", lambda: float(FIXED_MOMENT))
    return FIXED_MOMENT


@pytest.fixture
def fixed_lines_file(tmp_path):
    """A fixed-line file in the bundled `kind<TAB>line` form, at least one row of each kind."""
    path = tmp_path / "fixed_lines.tsv"
    path.write_text("".join(f"{kind}\t{line}\n" for kind, line in FIXED_LINE_ROWS), encoding="utf-8")
    return path


@pytest.fixture
def fixed_lines(runner, fixed_lines_file):
    """The fixture file's lines mapped to their kinds, as the runner reads them."""
    return runner.read_fixed_lines(str(fixed_lines_file))
