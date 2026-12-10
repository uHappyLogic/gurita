"""The end-session request: with `--end-session-file FILE` the runner's `loop` looks for FILE while a
stopped task's session reopened on Claude Code is open, and on finding it sends SIGTERM to that
session's process group, then SIGKILL once the grace has passed with the group still standing, the run
going on as when the person leaves the session: stopped at the task where its completion commit does
not stand, on with the next task where it does. A FILE already standing as the session is reopened is
removed and ends nothing, none is looked for on a session reopened on Antigravity or Codex, a run
handed no such file looks for nothing and starts the session as it always did, and `chain` does not
take the option.

The ending tests run the whole task run for real: the runner, started through `runner.main` by a fresh
interpreter on a pseudo-terminal of its own as the run's terminal, runs each session under an
interactive shell of the sh, bash, zsh family named by `$SHELL`, each one found on the machine, with
`HOME` and `ZDOTDIR` an empty directory so no startup file of the person's is read, in a git
repository of the test's own. `claude` is a stand-in `/bin/sh` script placed first on `PATH`: its
headless run prints a stop line, so its task is reopened for the person at once, and its interactive
run records its process group, starts a child that stays in that group, marks its start in a file,
then sleeps in a loop until it is ended, either marking SIGTERM in a file and exiting or ignoring
SIGTERM. The grace before SIGKILL is shortened in the started interpreter alone, so a test waits a
moment rather than five seconds."""

import json
import os
import select
import shlex
import shutil
import signal
import subprocess
import sys
import textwrap
import time
from pathlib import Path

import pytest

pty = pytest.importorskip("pty")

EXTENSION_DIR = Path(__file__).resolve().parent.parent
GRACE = 1.5
DEADLINE = 30.0
FIRST = "Add The Parser"
SECOND = "Write The Docs"

# The interpreter started on the pseudo-terminal: the runner imported from the extension's
# directory, its fixed lines and its grace before SIGKILL replaced, run through its `main` with the
# arguments given.
DRIVER = textwrap.dedent(
    """
    import os, sys
    sys.dont_write_bytecode = True
    sys.path.insert(0, os.environ["GURITA_TEST_EXTENSION_DIR"])
    import runner
    runner.CLOSE_GRACE_SECONDS = float(os.environ["GURITA_TEST_GRACE"])
    runner.FIXED_LINES_FILE = os.environ["GURITA_TEST_FIXED_LINES"]
    sys.exit(runner.main(sys.argv[1:]))
    """
)

SHELLS = [name for name in ("sh", "bash", "zsh") if shutil.which(name)]


class Ran:
    """A finished run on its pseudo-terminal: its exit status and everything it printed."""

    def __init__(self, status, printed):
        self.status = status
        self.printed = printed


class Run:
    """A task run going on a pseudo-terminal of its own: the runner's id, the terminal's master side,
    and what it printed so far."""

    def __init__(self, pid, master):
        self.pid = pid
        self.master = master
        self.printed = []

    def drain(self):
        """Read what the terminal holds now, without blocking."""
        while select.select([self.master], [], [], 0)[0]:
            try:
                chunk = os.read(self.master, 4096)
            except OSError:
                return
            if not chunk:
                return
            self.printed.append(chunk)

    def text(self):
        return b"".join(self.printed).decode("utf-8", "replace")

    def until(self, holds, what):
        """Wait until `holds()`, reading the terminal meanwhile."""
        deadline = time.monotonic() + DEADLINE
        while time.monotonic() < deadline:
            self.drain()
            if holds():
                return
            time.sleep(0.05)
        os.kill(self.pid, signal.SIGKILL)
        os.waitpid(self.pid, 0)
        os.close(self.master)
        pytest.fail(f"{what}:\n{self.text()}")

    def finish(self):
        """Wait for the runner to exit, reading its terminal meanwhile; the finished run."""
        left = []

        def exited():
            done, status = os.waitpid(self.pid, os.WNOHANG)
            if done:
                left.append(status)
            return bool(done)

        self.until(exited, "the runner did not exit")
        self.drain()
        os.close(self.master)
        status = left[0]
        return Ran(os.WEXITSTATUS(status) if os.WIFEXITED(status) else -os.WTERMSIG(status), self.text())


class Project:
    """A git repository holding a mission of two tasks, the stand-in `claude`, and the run's files."""

    def __init__(self, tmp_path, fixed_lines_file):
        self.root = tmp_path / "project"
        self.mission = self.root / "mission_m"
        self.mission.mkdir(parents=True)
        self.fixed_lines = fixed_lines_file
        self.home = tmp_path / "home"
        self.home.mkdir()
        self.bin = tmp_path / "bin"
        self.bin.mkdir()
        exchange = tmp_path / "gurita-exchange"
        exchange.mkdir()
        self.request = exchange / "end-session"
        self.end = exchange / "end.json"
        self.progress = exchange / "progress"
        self.started = tmp_path / "started"
        self.group = tmp_path / "group"
        self.child = tmp_path / "child"
        self.terminated = tmp_path / "terminated"
        self.reached = tmp_path / "reached"
        self.list_tasks(FIRST, SECOND)
        self.git("init", "-q")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "start")

    def environ(self, shell):
        return {
            "PATH": f"{self.bin}{os.pathsep}{os.environ.get('PATH', '/usr/bin:/bin')}",
            "SHELL": shell,
            "HOME": str(self.home),
            "ZDOTDIR": str(self.home),
            "TERM": "dumb",
            "GIT_CONFIG_GLOBAL": os.devnull,
            "GIT_CONFIG_NOSYSTEM": "1",
            "GURITA_TEST_EXTENSION_DIR": str(EXTENSION_DIR),
            "GURITA_TEST_GRACE": str(GRACE),
            "GURITA_TEST_FIXED_LINES": str(self.fixed_lines),
        }

    def git(self, *arguments):
        identity = ("-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false")
        environ = {**os.environ, "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1"}
        subprocess.run(["git", *identity, *arguments], cwd=self.root, env=environ, check=True, capture_output=True)

    def list_tasks(self, *titles):
        sections = "".join(f"## {title}\n\nA brief.\n\n---\n\n" for title in titles)
        (self.mission / "TASKS_TODO.md").write_text(f"# TASKS TODO\n\n{sections}", encoding="utf-8")

    def complete_first(self):
        """The first task's completion, as its session commits it: its section gone, its commit made."""
        self.list_tasks(SECOND)
        self.git("commit", "-q", "-a", "-m", f"Task-completion: {FIRST}")

    def stand_in(self, ignoring=False, suspending=False):
        """Write `claude`: headless it notes the task it runs and prints a stop line, interactive it
        records its group, its child, and its start, then sleeps until it is ended."""
        def to(path):
            return shlex.quote(str(path))

        trap = "trap '' TERM" if ignoring else f"trap 'echo term >> {to(self.terminated)}; exit 143' TERM"
        script = f"""\
            #!/bin/sh
            case " $* " in
              *" --resume "*) ;;
              *) echo "$GURITA_TASK_TITLE" >> {to(self.reached)}; echo "No task matches the given name."; exit 0 ;;
            esac
            {trap}
            (while :; do sleep 0.1; done) &
            echo $! > {to(self.child)}
            ps -o pgid= -p $$ > {to(self.group)}
            {"kill -TSTP $$" if suspending else ":"}
            echo "$GURITA_TASK_TITLE" >> {to(self.started)}
            while :; do sleep 0.1; done
        """
        path = self.bin / "claude"
        path.write_text(textwrap.dedent(script), encoding="utf-8")
        path.chmod(0o755)

    def run(self, shell, *extra):
        """Start the task run on a pseudo-terminal of its own, its session leader and controlling
        terminal, `$SHELL` naming `shell`."""
        arguments = [
            "loop",
            "--mission",
            "mission_m/",
            "--default",
            "claude",
            "opus",
            "high",
            "--close-when-finished",
            "--end-file",
            str(self.end),
            "--progress-file",
            str(self.progress),
            "--end-session-file",
            str(self.request),
            *extra,
        ]
        environ = self.environ(shutil.which(shell))
        pid, master = pty.fork()
        if pid == 0:
            try:
                os.chdir(self.root)
                os.execve(sys.executable, [sys.executable, "-c", DRIVER, *arguments], environ)
            finally:
                os._exit(127)
        return Run(pid, master)

    def opened(self):
        """The titles whose session stood open for the person, in order."""
        return self.started.read_text(encoding="utf-8").splitlines() if self.started.exists() else []

    def end_document(self):
        return json.loads(self.end.read_text(encoding="utf-8"))


@pytest.fixture
def project(tmp_path, fixed_lines_file):
    return Project(tmp_path, fixed_lines_file)


def dismiss(run):
    """Close a stopped run's terminal as the person does, on the keypress it waits for."""
    run.until(lambda: "Press any key to close this terminal." in run.text(), "the run never waited for a key")
    os.write(run.master, b"x")


def stands(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


@pytest.mark.parametrize("shell", SHELLS)
def test_the_request_ends_the_reopened_session_by_sigterm_and_the_run_stops_as_when_the_person_leaves(project, shell):
    project.stand_in()
    run = project.run(shell)
    run.until(lambda: project.opened() == [FIRST], "the session never opened")
    group = int(project.group.read_text(encoding="utf-8"))
    assert group != os.getpgid(run.pid), "the session stands in a group of its own, apart from the runner's"
    assert os.tcgetpgrp(run.master) == group, "which holds the terminal while the session is open"
    project.request.write_text("", encoding="utf-8")
    run.until(lambda: not project.request.exists(), "the request was never taken")
    dismiss(run)
    ran = run.finish()
    assert project.terminated.read_text(encoding="utf-8") == "term\n", "the session was sent SIGTERM"
    assert not stands(int(project.child.read_text(encoding="utf-8"))), "and so was a process it started"
    assert ran.status == 1, ran.printed
    assert "Reopened session ended, its process exiting with status 143" in ran.printed
    assert f"No commit Task-completion: {FIRST} was made after the run reached it." in ran.printed
    assert "Tasks completed: 0" in ran.printed
    assert project.end_document()["outcome"] == "stopped"
    assert project.reached.read_text(encoding="utf-8").splitlines() == [FIRST], "no later task was started"


@pytest.mark.parametrize("shell", SHELLS)
def test_with_the_completion_commit_standing_the_run_goes_on_and_one_request_ends_one_session(project, shell):
    project.stand_in()
    run = project.run(shell)
    run.until(lambda: project.opened() == [FIRST], "the first session never opened")
    project.complete_first()
    project.request.write_text("", encoding="utf-8")
    run.until(lambda: project.opened() == [FIRST, SECOND], "the run never went on to the next task")
    assert not project.request.exists(), "the request was taken"
    time.sleep(1.2)
    run.drain()
    assert "Run took" not in run.text(), "the next session stays open, the request being the first's alone"
    project.request.write_text("", encoding="utf-8")
    dismiss(run)
    ran = run.finish()
    assert f"Task completed by the commit: Task-completion: {FIRST}" in ran.printed
    assert "Tasks completed: 1" in ran.printed
    assert f"Loop stopped after task: {SECOND}" in ran.printed


@pytest.mark.parametrize("shell", SHELLS)
def test_a_session_ignoring_sigterm_is_killed_once_the_grace_has_passed(project, shell):
    project.stand_in(ignoring=True)
    run = project.run(shell)
    run.until(lambda: project.opened() == [FIRST], "the session never opened")
    requested = time.monotonic()
    project.request.write_text("", encoding="utf-8")
    dismiss(run)
    assert time.monotonic() - requested >= GRACE, "SIGTERM alone did not end it; SIGKILL came after the grace"
    ran = run.finish()
    assert "Reopened session ended, its process exiting with status -9" in ran.printed
    assert ran.status == 1, ran.printed


@pytest.mark.parametrize("shell", SHELLS)
def test_a_request_standing_before_the_session_is_reopened_is_removed_and_ends_nothing(project, shell):
    project.stand_in()
    project.request.write_text("", encoding="utf-8")
    run = project.run(shell)
    run.until(lambda: project.opened() == [FIRST], "the session never opened")
    assert not project.request.exists(), "the request meant for an earlier session is removed"
    time.sleep(1.2)
    run.drain()
    assert "Reopened session ended" not in run.text(), "and the session stays open"
    project.request.write_text("", encoding="utf-8")
    dismiss(run)
    run.finish()


@pytest.mark.parametrize("shell", SHELLS)
def test_a_suspend_never_stops_the_session_in_its_own_group(project, shell):
    project.stand_in(suspending=True)
    run = project.run(shell)
    run.until(lambda: project.opened() == [FIRST], "the session stopped on SIGTSTP, nothing continuing it")
    project.request.write_text("", encoding="utf-8")
    dismiss(run)
    run.finish()


# What is looked for, and for which session.


def chosen(runner, harness):
    return runner.Assignment(harness, "model", "high", "default")


def test_the_request_is_looked_for_only_on_a_session_reopened_on_claude_code(runner, tmp_path):
    request = tmp_path / "end-session"
    request.write_text("", encoding="utf-8")
    for harness in (runner.ANTIGRAVITY, runner.CODEX):
        assert runner.request_to_look_for(str(request), chosen(runner, harness)) is None
        assert request.exists(), "left as it stands"
    assert runner.request_to_look_for(str(request), chosen(runner, runner.CLAUDE)) == str(request)
    assert not request.exists(), "one standing from before is removed"
    assert runner.request_to_look_for(None, chosen(runner, runner.CLAUDE)) is None


def test_a_request_that_cannot_be_removed_is_not_looked_for(runner, tmp_path):
    request = tmp_path / "end-session"
    request.mkdir()
    assert runner.request_to_look_for(str(request), chosen(runner, runner.CLAUDE)) is None


def test_a_run_handed_no_request_file_starts_the_session_as_before_and_looks_for_nothing(runner, monkeypatch):
    started = []

    class Session:
        pid = 1
        returncode = 0

        def wait(self, timeout=None):
            return 0

    def start(line, values, **more):
        started.append(more)
        return Session()

    monkeypatch.setattr(runner, "start_resumed_session", start)
    monkeypatch.setattr(runner, "give_terminal", lambda group: pytest.fail("the terminal is not touched"))
    monkeypatch.setattr(runner, "end_session_group", lambda process: pytest.fail("nothing is ended"))
    resumed = runner.resume_task("m/", FIRST, chosen(runner, runner.CLAUDE), "c-1", 1, lambda: False)
    assert (resumed.closed, resumed.status, started) == (False, 0, [{}])


def test_the_option_is_the_task_runs_alone(runner, capsys):
    for arguments in (["chain", "--end-session-file", "f", "--", "echo one"], ["assign", "--line", "x", "--result-file", "r", "--end-session-file", "f"]):
        with pytest.raises(SystemExit):
            runner.main(arguments)
        assert "--end-session-file" in capsys.readouterr().err
