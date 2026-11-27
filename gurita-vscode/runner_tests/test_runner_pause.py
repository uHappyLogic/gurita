"""A pause of the task run on request, `runner.py loop --pause-file FILE`: each time the run is
about to start a task, once re-reading the task list has found one and so only after the task
before it has fully ended, its headless retry and its interactive resume included, the run checks
whether FILE stands, and when it does ends there, before that task, on
`Loop paused on request before task: <Task Title>`, the number of tasks completed and the notices
beneath it, with exit status 1, a heading remaining. A pause never interrupts the task in flight,
a request withdrawn before the check counts for nothing, a run that re-reads no heading finishes on
`Loop finished: no task remains` whether FILE stands or not, the run never writes or removes FILE,
and under `--close-when-finished` a paused run exits without waiting for a keypress, as a finished
run does, while without it it waits.

No real CLI is run. The driver is run through `runner.main` with the function that starts a
task's headless session, its first one and its headless retry alike, `run_task_session`, replaced
by a stub returning a Claude Code session's plain print and doing, while the session "runs", what
the test scripts (writing or removing the pause-request file, and completing the task as the
complete-task skill does, its section out of the list and its `Task-completion:` commit made); the
one that starts the interactive session reopened for the person, `start_resumed_session`, by a
stand-in for its process that the person leaves after doing what the test scripts; the one reading
the answer to the question an interrupt leads to, `read_answer`, by a stub refusing to be asked;
and `wait_for_key` by a recorder of each wait. The log is a real git repository under `tmp_path`,
the working directory the runner is started in, for the commit a reopened session's task is judged
by, and every process start but git's is refused."""

import os
import subprocess

import pytest

from timed_lines import untimed

COMPLETED = "Task completed."
NO_MATCH = "No task matches the given name."

MISSION = "mission_sample/"
TASK_LIST = "mission_sample/TASKS_TODO.md"
DEFAULT = ["--default", "claude", "opus", "high"]
CLOSE = ["--close-when-finished"]

GIT_ENVIRONMENT = {
    "GIT_CONFIG_NOSYSTEM": "1",
    "GIT_CONFIG_GLOBAL": os.devnull,
    "GIT_AUTHOR_NAME": "Gurita Test",
    "GIT_AUTHOR_EMAIL": "test@example.invalid",
    "GIT_COMMITTER_NAME": "Gurita Test",
    "GIT_COMMITTER_EMAIL": "test@example.invalid",
}


def git(*args):
    """Run one git command in the working directory, asserting it exited 0; its stdout as text."""
    result = subprocess.run(["git", *args], capture_output=True, check=False)
    assert result.returncode == 0, result.stderr.decode("utf-8", "replace")
    return result.stdout.decode("utf-8")


def section(title):
    return f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n"


def write_tasks(*titles):
    with open(TASK_LIST, "w", encoding="utf-8") as handle:
        handle.write("# TASKS TODO\n\n" + "".join(section(title) for title in titles))


def remaining():
    with open(TASK_LIST, encoding="utf-8") as handle:
        return [line[3:] for line in handle.read().splitlines() if line.startswith("## ")]


def complete(title):
    """Complete the task as the complete-task skill does: its section out, its commit made."""
    with open(TASK_LIST, encoding="utf-8") as handle:
        text = handle.read()
    assert section(title) in text
    with open(TASK_LIST, "w", encoding="utf-8") as handle:
        handle.write(text.replace(section(title), "", 1))
    git("add", "-A")
    git("commit", "-q", "-m", f"Task-completion: {title}")


@pytest.fixture
def project(runner, tmp_path, monkeypatch, fixed_lines_file):
    """A fresh git repository under tmp_path holding the mission directory, made the working
    directory under an isolated git environment; every process start but git's is refused."""
    real_popen = subprocess.Popen

    def only_git(args, *rest, **kwargs):
        if isinstance(args, (list, tuple)) and args and args[0] == "git":
            return real_popen(args, *rest, **kwargs)
        raise AssertionError(f"a test started a process other than git: {args!r}")

    monkeypatch.setattr(runner.subprocess, "Popen", only_git)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    for name, value in GIT_ENVIRONMENT.items():
        monkeypatch.setenv(name, value)
    monkeypatch.setenv("GIT_CEILING_DIRECTORIES", str(tmp_path))
    root = tmp_path / "project"
    (root / MISSION).mkdir(parents=True)
    monkeypatch.chdir(root)
    git("init", "-q")
    return root


@pytest.fixture
def started(project):
    """Start the project's history with the given tasks committed as derived."""

    def start(*titles):
        write_tasks(*titles)
        git("add", "-A")
        git("commit", "-q", "-m", f"Task-derivation: {MISSION}")

    return start


@pytest.fixture
def pause_file(tmp_path):
    """The pause-request file's path, in a directory of its own outside the project, not standing."""
    directory = tmp_path / "gurita-pause"
    directory.mkdir()
    return str(directory / "pause")


@pytest.fixture(autouse=True)
def waits(runner, monkeypatch):
    """The keypress waits the run made, each recorded as one entry."""
    recorded = []
    monkeypatch.setattr(runner, "wait_for_key", lambda: recorded.append("wait"))
    return recorded


@pytest.fixture(autouse=True)
def chosen_ids(runner, monkeypatch):
    """The ids the runner chooses for Claude Code sessions, `session-1`, `session-2`, ... in order."""
    chosen = []

    def choose():
        chosen.append(f"session-{len(chosen) + 1}")
        return chosen[-1]

    monkeypatch.setattr(runner, "new_session_id", choose)
    return chosen


def request(path):
    """Ask for a pause, as the extension does: write the pause-request file."""
    with open(path, "w", encoding="utf-8") as handle:
        handle.write("pause\n")


def withdraw(path):
    """Withdraw the request, as the extension does: remove the pause-request file."""
    os.remove(path)


class Session:
    """One scripted headless session: what is done while it runs (`during`, given the task's title),
    whether it completes its task, and the message it ends on, empty for a session that ends on no
    fixed line."""

    def __init__(self, message, completes=False, during=()):
        self.message = message
        self.completes = completes
        self.during = during


def done(*during):
    return Session(COMPLETED, completes=True, during=during)


def stopped(*during):
    return Session(NO_MATCH, during=during)


def silent(*during):
    return Session("", during=during)


class Headless:
    """A stand-in for `run_task_session`: by call, does what its scripted `Session` does while it
    runs, completes the task when it says so, and returns the plain print a Claude Code session
    ending on its message leaves; records each session's title and whether it was a headless retry.
    A run that starts a session none is scripted for fails its test."""

    def __init__(self, runner, sessions):
        self.runner = runner
        self.sessions = list(sessions)
        self.calls = []

    def __call__(self, line, values, run_dir, kept=None):
        assert self.sessions, "the run started a headless session none was scripted for"
        scripted = self.sessions.pop(0)
        title = values["GURITA_TASK_TITLE"]
        self.calls.append((title, values.get("GURITA_RESUME") == "headless"))
        for action in scripted.during:
            action(title)
        if scripted.completes:
            complete(title)
        said = f"Working on the task.\n\n{scripted.message}\n" if scripted.message else ""
        return self.runner.SessionPrint(0, True, said, None)

    @property
    def titles(self):
        return [title for title, _ in self.calls]

    @property
    def retried(self):
        return [retry for _, retry in self.calls]


class Left:
    """The process of a reopened session the person leaves at the run's first wait on it, after
    doing what its `leaving` actions do with the task's title; its process exits with status 0."""

    pid = 4242

    def __init__(self, title, leaving):
        self.title = title
        self.leaving = list(leaving)
        self.exited = None

    def wait(self, timeout=None):
        if self.exited is None:
            for action in self.leaving:
                action(self.title)
            self.exited = 0
        return self.exited


class Resumed:
    """A stand-in for `start_resumed_session`: by call, a `Left` process doing the scripted actions."""

    def __init__(self, sessions):
        self.sessions = list(sessions)
        self.titles = []

    def __call__(self, line, values):
        assert self.sessions, "the run reopened a session none was scripted for"
        title = values["GURITA_TASK_TITLE"]
        self.titles.append(title)
        return Left(title, self.sessions.pop(0))


def stub(runner, monkeypatch, sessions, resumed=()):
    headless = Headless(runner, sessions)
    reopened = Resumed(resumed)
    monkeypatch.setattr(runner, "run_task_session", headless)
    monkeypatch.setattr(runner, "start_resumed_session", reopened)

    def refuse():
        raise AssertionError("the run asked the question with no interrupt to ask after")

    monkeypatch.setattr(runner, "read_answer", refuse)
    return headless, reopened


def run_loop(runner, capsys, extra):
    status = runner.main(["loop", "--mission", MISSION, *DEFAULT, *extra])
    return status, untimed(capsys.readouterr().out)


def paused_before(title, completed):
    return f"\nLoop paused on request before task: {title}\nTasks completed: {completed}\n"


# The check before each task.


def test_a_pause_requested_before_the_run_starts_ends_it_before_its_first_task(
    runner, capsys, monkeypatch, started, pause_file, waits
):
    started("Add the Parser", "Write the README")
    request(pause_file)
    headless, _ = stub(runner, monkeypatch, [])
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 1
    assert headless.calls == []
    assert out == paused_before("Add the Parser", 0)
    assert remaining() == ["Add the Parser", "Write the README"]
    assert waits == ["wait"]


def test_a_pause_requested_while_a_task_runs_lets_it_finish_and_ends_the_run_before_the_next(
    runner, capsys, monkeypatch, started, pause_file
):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    headless, reopened = stub(runner, monkeypatch, [done(pausing)])
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 1
    assert headless.titles == ["Add the Parser"]
    assert reopened.titles == []
    assert out.endswith(
        "Task session ended on: Task completed.\n"
        "Task session id: session-1\n" + paused_before("Write the README", 1)
    )
    assert "Task: Write the README" not in out, "the paused task's assignment is never shown"
    assert remaining() == ["Write the README"]
    assert git("log", "--format=%s").splitlines()[0] == "Task-completion: Add the Parser"


def test_the_run_never_writes_or_removes_the_pause_request_file(runner, capsys, monkeypatch, started, pause_file):
    started("Add the Parser", "Write the README")
    request(pause_file)
    stub(runner, monkeypatch, [])
    run_loop(runner, capsys, ["--pause-file", pause_file])
    with open(pause_file, encoding="utf-8") as handle:
        assert handle.read() == "pause\n"
    assert os.listdir(os.path.dirname(pause_file)) == ["pause"]


def test_the_request_is_checked_afresh_before_each_task(runner, capsys, monkeypatch, started, pause_file):
    started("Add the Parser", "Write the README", "Tag the Release")
    pausing = lambda title: request(pause_file)  # noqa: E731
    headless, _ = stub(runner, monkeypatch, [done(), done(pausing)])
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 1
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert out.endswith(paused_before("Tag the Release", 2))
    assert remaining() == ["Tag the Release"]


# The task in flight ends fully before the check.


@pytest.mark.parametrize("requested_in", ["the first session", "the headless retry"])
def test_a_pause_requested_before_a_headless_retry_ends_waits_for_the_retry(
    runner, capsys, monkeypatch, started, pause_file, requested_in
):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    if requested_in == "the first session":
        sessions = [silent(pausing), done()]
    else:
        sessions = [silent(), done(pausing)]
    headless, reopened = stub(runner, monkeypatch, sessions)
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 1
    assert headless.titles == ["Add the Parser", "Add the Parser"]
    assert headless.retried == [False, True]
    assert reopened.titles == []
    assert out.endswith(f"Headless retry ended on: {COMPLETED}\n" + paused_before("Write the README", 1))


@pytest.mark.parametrize("requested_in", ["the first session", "the interactive resume"])
def test_a_pause_requested_before_an_interactive_resume_ends_waits_for_the_resume(
    runner, capsys, monkeypatch, started, pause_file, requested_in
):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    if requested_in == "the first session":
        sessions, resumed = [stopped(pausing)], [[complete]]
    else:
        sessions, resumed = [stopped()], [[complete, pausing]]
    headless, reopened = stub(runner, monkeypatch, sessions, resumed)
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 1
    assert headless.titles == ["Add the Parser"]
    assert reopened.titles == ["Add the Parser"]
    assert out.endswith(
        "Task completed by the commit: Task-completion: Add the Parser\n" + paused_before("Write the README", 1)
    )
    assert remaining() == ["Write the README"]


def test_a_task_that_stops_the_run_stops_it_whatever_the_request(runner, capsys, monkeypatch, started, pause_file):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    headless, reopened = stub(runner, monkeypatch, [stopped(pausing)], [[]])
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 1
    assert out.endswith(
        "\nLoop stopped after task: Add the Parser\n"
        "No commit Task-completion: Add the Parser was made after the run reached it.\n"
        "Tasks completed: 0\n"
    )
    assert "paused" not in out


# A withdrawn request, and no task remaining.


@pytest.mark.parametrize("withdrawn_in", ["the same session", "the interactive resume"])
def test_a_request_withdrawn_before_the_check_counts_for_nothing(
    runner, capsys, monkeypatch, started, pause_file, withdrawn_in
):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    withdrawing = lambda title: withdraw(pause_file)  # noqa: E731
    if withdrawn_in == "the same session":
        sessions, resumed = [done(pausing, withdrawing), done()], []
    else:
        sessions, resumed = [stopped(pausing), done()], [[withdrawing, complete]]
    headless, _ = stub(runner, monkeypatch, sessions, resumed)
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file])
    assert status == 0
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert out.endswith("\nLoop finished: no task remains\nTasks completed: 2\n")
    assert "paused" not in out


@pytest.mark.parametrize("requested", ["before the run", "during its last task"])
def test_with_no_task_remaining_the_run_finishes_as_it_does_without_a_request(
    runner, capsys, monkeypatch, started, pause_file, waits, requested
):
    started("Add the Parser")
    pausing = lambda title: request(pause_file)  # noqa: E731
    if requested == "before the run":
        write_tasks()
        request(pause_file)
        sessions, completed = [], 0
    else:
        sessions, completed = [done(pausing)], 1
    stub(runner, monkeypatch, sessions)
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file, *CLOSE])
    assert status == 0
    assert out.endswith(f"\nLoop finished: no task remains\nTasks completed: {completed}\n")
    assert "paused" not in out
    assert waits == []


def test_without_a_pause_file_handed_no_pause_is_checked(runner, capsys, monkeypatch, started, pause_file):
    started("Add the Parser", "Write the README")
    request(pause_file)
    headless, _ = stub(runner, monkeypatch, [done(), done()])
    status, out = run_loop(runner, capsys, [])
    assert status == 0
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert out.endswith("\nLoop finished: no task remains\nTasks completed: 2\n")


# The paused run's end.


def test_the_pause_is_checked_before_the_task_s_assignment_is_read(runner, capsys, monkeypatch, started, pause_file):
    started("Add the Parser")
    request(pause_file)
    stub(runner, monkeypatch, [])
    status = runner.main(["loop", "--mission", MISSION, "--pause-file", pause_file])
    out = untimed(capsys.readouterr().out)
    assert status == 1
    assert out == paused_before("Add the Parser", 0)
    assert "It has no assignment." not in out


def test_a_paused_run_prints_its_notices_beneath_the_count(runner, capsys, monkeypatch, started, pause_file):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    stub(runner, monkeypatch, [done(pausing)])
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file, "--notice", "First.", "--notice", "Second."])
    assert status == 1
    assert out.endswith(paused_before("Write the README", 1) + "First.\nSecond.\n")


@pytest.mark.parametrize("extra, expected", [(CLOSE, []), ((), ["wait"])])
def test_a_paused_run_closes_without_a_keypress_only_under_the_flag(
    runner, capsys, monkeypatch, started, pause_file, waits, extra, expected
):
    started("Add the Parser", "Write the README")
    pausing = lambda title: request(pause_file)  # noqa: E731
    stub(runner, monkeypatch, [done(pausing)])
    status, out = run_loop(runner, capsys, ["--pause-file", pause_file, *extra])
    assert status == 1
    assert out.endswith(paused_before("Write the README", 1))
    assert waits == expected


def test_the_help_names_the_pause_file(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["loop", "--help"])
    out = capsys.readouterr().out
    assert "--pause-file FILE" in out
    assert "paused on request" in out
