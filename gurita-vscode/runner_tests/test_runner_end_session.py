"""The end-session request: with `--end-session-file FILE` the runner's `chain` looks for FILE while
its session shell runs, and on finding it while an interactive line runs as the terminal's
foreground job sends SIGTERM to that line's process group, then SIGKILL once the grace has passed
with the group still standing, the shell going on to its end mark and the run reported finished, as
a leave at the machine is; found while no interactive line runs, FILE is taken and ends nothing, and
a run handed no such file looks for nothing.

The ending tests run the whole chain for real: the runner, started through `runner.main` by a fresh
interpreter on a pseudo-terminal of its own as the run's terminal, runs its composed script under an
interactive shell of the sh, bash, zsh family named by `$SHELL`, each one found on the machine, with
`HOME` and `ZDOTDIR` an empty directory so no startup file of the person's is read, and the line
ended is a stand-in `/bin/sh` script that marks its start in a file, then sleeps in a loop until it is
ended, either marking SIGTERM in a file and exiting or ignoring SIGTERM. The grace before SIGKILL is
shortened in the started interpreter alone, so a test waits a moment rather than five seconds."""

import json
import os
import select
import shlex
import shutil
import signal
import sys
import textwrap
import time
from pathlib import Path

import pytest

pty = pytest.importorskip("pty")

EXTENSION_DIR = Path(__file__).resolve().parent.parent
GRACE = 1.5
DEADLINE = 30.0

# The interpreter started on the pseudo-terminal: the runner imported from the extension's
# directory, its grace before SIGKILL shortened, run through its `main` with the arguments given.
DRIVER = textwrap.dedent(
    """
    import os, sys
    sys.dont_write_bytecode = True
    sys.path.insert(0, os.environ["GURITA_TEST_EXTENSION_DIR"])
    import runner
    runner.CLOSE_GRACE_SECONDS = float(os.environ["GURITA_TEST_GRACE"])
    sys.exit(runner.main(sys.argv[1:]))
    """
)

SHELLS = [name for name in ("sh", "bash", "zsh") if shutil.which(name)]


class Ran:
    """A finished run on its pseudo-terminal: its exit status and everything it printed."""

    def __init__(self, status, printed):
        self.status = status
        self.printed = printed


def start_runner(arguments, shell, home):
    """Fork the runner on a pseudo-terminal of its own, its session leader and controlling terminal,
    `$SHELL` naming `shell`; the child's id and the terminal's master side."""
    environ = {
        "PATH": os.environ.get("PATH", "/usr/bin:/bin"),
        "SHELL": shell,
        "HOME": str(home),
        "ZDOTDIR": str(home),
        "TERM": "dumb",
        "GURITA_TEST_EXTENSION_DIR": str(EXTENSION_DIR),
        "GURITA_TEST_GRACE": str(GRACE),
    }
    pid, master = pty.fork()
    if pid == 0:
        try:
            os.execve(sys.executable, [sys.executable, "-c", DRIVER, *arguments], environ)
        finally:
            os._exit(127)
    return pid, master


def drain(master, printed):
    """Read what the terminal holds now, without blocking; False once its slave side is gone."""
    while select.select([master], [], [], 0)[0]:
        try:
            chunk = os.read(master, 4096)
        except OSError:
            return False
        if not chunk:
            return False
        printed.append(chunk)
    return True


def finish(pid, master, printed):
    """Wait for the runner to exit, reading its terminal meanwhile; the finished run."""
    deadline = time.monotonic() + DEADLINE
    while time.monotonic() < deadline:
        drain(master, printed)
        done, status = os.waitpid(pid, os.WNOHANG)
        if done:
            drain(master, printed)
            os.close(master)
            return Ran(os.waitstatus_to_exitcode(status), b"".join(printed).decode("utf-8", "replace"))
        time.sleep(0.05)
    os.kill(pid, signal.SIGKILL)
    os.waitpid(pid, 0)
    os.close(master)
    pytest.fail("the runner did not exit:\n" + b"".join(printed).decode("utf-8", "replace"))


def wait_for(path, pid, master, printed):
    """Wait until `path` stands, reading the terminal meanwhile."""
    deadline = time.monotonic() + DEADLINE
    while time.monotonic() < deadline:
        drain(master, printed)
        if path.exists():
            return
        time.sleep(0.05)
    os.kill(pid, signal.SIGKILL)
    os.waitpid(pid, 0)
    os.close(master)
    pytest.fail(f"{path.name} never stood:\n" + b"".join(printed).decode("utf-8", "replace"))


@pytest.fixture
def run_files(tmp_path):
    """The run's files: an empty home, the request file and the end file in a directory of their
    own, neither standing, and the stand-in's marks."""
    home = tmp_path / "home"
    home.mkdir()
    exchange = tmp_path / "gurita-exchange"
    exchange.mkdir()

    class Files:
        pass

    files = Files()
    files.home = home
    files.request = exchange / "end-session"
    files.end = exchange / "end.json"
    files.started = tmp_path / "started"
    files.terminated = tmp_path / "terminated"
    files.released = tmp_path / "released"
    files.done = tmp_path / "done"
    files.stand_in = tmp_path / "stand-in.sh"
    return files


def stand_in(files, ignoring):
    """The stand-in session: marks its start, then sleeps in a loop until it is ended, marking
    SIGTERM and exiting, or ignoring SIGTERM, so only SIGKILL ends it."""
    trap = "trap '' TERM" if ignoring else f"trap 'echo term >> {shlex.quote(str(files.terminated))}; exit 143' TERM"
    files.stand_in.write_text(
        f"{trap}\necho started >> {shlex.quote(str(files.started))}\nwhile :; do sleep 0.1; done\n",
        encoding="utf-8",
    )
    return f"/bin/sh {shlex.quote(str(files.stand_in))} # interactive"


def chain_arguments(files, lines, *extra):
    return [
        "chain",
        "--close-when-finished",
        "--end-file",
        str(files.end),
        "--end-session-file",
        str(files.request),
        *extra,
        "--",
        *lines,
    ]


def end_document(files):
    return json.loads(files.end.read_text(encoding="utf-8"))


@pytest.mark.parametrize("shell", SHELLS)
def test_the_request_ends_the_interactive_line_by_sigterm_and_the_run_is_reported_finished(run_files, shell):
    line = stand_in(run_files, ignoring=False)
    pid, master = start_runner(chain_arguments(run_files, [line]), shutil.which(shell), run_files.home)
    printed = []
    wait_for(run_files.started, pid, master, printed)
    run_files.request.write_text("", encoding="utf-8")
    ran = finish(pid, master, printed)
    assert run_files.terminated.read_text(encoding="utf-8") == "term\n", "the line's group was sent SIGTERM"
    assert ran.status == 0, ran.printed
    assert "Chain finished after recipe line 1 of 1" in ran.printed
    assert end_document(run_files) == {"outcome": "finished", "line": None, "total": None, "skill": None}
    assert not run_files.request.exists(), "the request is taken once acted on"


@pytest.mark.parametrize("shell", SHELLS)
def test_a_line_ignoring_sigterm_is_killed_once_the_grace_has_passed(run_files, shell):
    line = stand_in(run_files, ignoring=True)
    pid, master = start_runner(chain_arguments(run_files, [line]), shutil.which(shell), run_files.home)
    printed = []
    wait_for(run_files.started, pid, master, printed)
    requested = time.monotonic()
    run_files.request.write_text("", encoding="utf-8")
    ran = finish(pid, master, printed)
    took = time.monotonic() - requested
    assert took >= GRACE, "SIGTERM alone did not end the line; SIGKILL came after the grace"
    assert ran.status == 0, ran.printed
    assert "Chain finished after recipe line 1 of 1" in ran.printed
    assert end_document(run_files)["outcome"] == "finished"


@pytest.mark.parametrize("shell", SHELLS)
def test_the_shell_goes_on_to_the_next_line_after_the_ended_one(run_files, shell):
    line = stand_in(run_files, ignoring=False)
    after = f"echo after >> {shlex.quote(str(run_files.done))}"
    pid, master = start_runner(chain_arguments(run_files, [line, after]), shutil.which(shell), run_files.home)
    printed = []
    wait_for(run_files.started, pid, master, printed)
    run_files.request.write_text("", encoding="utf-8")
    ran = finish(pid, master, printed)
    assert run_files.done.read_text(encoding="utf-8") == "after\n"
    assert ran.status == 0, ran.printed
    assert "Chain finished after recipe line 2 of 2" in ran.printed


@pytest.mark.parametrize("shell", SHELLS)
def test_a_request_found_while_a_shell_step_runs_is_taken_and_ends_nothing(run_files, shell):
    step = (
        f"echo started >> {shlex.quote(str(run_files.started))};"
        f" while [ ! -e {shlex.quote(str(run_files.released))} ]; do sleep 0.1; done;"
        f" echo done >> {shlex.quote(str(run_files.done))}"
    )
    pid, master = start_runner(chain_arguments(run_files, [step]), shutil.which(shell), run_files.home)
    printed = []
    wait_for(run_files.started, pid, master, printed)
    run_files.request.write_text("", encoding="utf-8")
    deadline = time.monotonic() + DEADLINE
    while run_files.request.exists() and time.monotonic() < deadline:
        drain(master, printed)
        time.sleep(0.05)
    assert not run_files.request.exists(), "the request is taken"
    run_files.released.write_text("", encoding="utf-8")
    ran = finish(pid, master, printed)
    assert run_files.done.read_text(encoding="utf-8") == "done\n", "the shell step ran to its end"
    assert ran.status == 0, ran.printed
    assert end_document(run_files)["outcome"] == "finished"


# A run handed no request file.


def test_a_chain_handed_no_request_file_looks_for_nothing(runner, monkeypatch):
    waited = []

    class Shell:
        def __init__(self, argv, env=None):
            self.pid = 0

        def wait(self, timeout=None):
            waited.append(timeout)
            return 0

    def looked(*args, **kwargs):
        raise AssertionError("no request file is looked for")

    monkeypatch.setattr(runner.subprocess, "Popen", Shell)
    monkeypatch.setattr(runner, "wait_ending_session_on_request", looked)
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    assert runner.main(["chain", "--", "echo one"]) == 1, "the stand-in shell wrote no end mark"
    assert waited == [None], "the shell is waited on with no polling"


def test_the_option_is_the_chains_alone(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["loop", "--mission", "m/", "--end-session-file", "f"])
    assert "unrecognized arguments: --end-session-file" in capsys.readouterr().err
