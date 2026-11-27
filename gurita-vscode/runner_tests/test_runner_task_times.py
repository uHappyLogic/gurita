"""The times of the task run, `runner.py loop`: it takes each task's time for display and for its
commit, setting no limit and cutting nothing off. It notes the moment it reaches a task, where it
records `HEAD`, and counts wall clock from there until the task ends for the run, its headless retry
and the person's interactive resume included. It prints that moment beneath the `Task: <title>`
line as `Task started: <local time and UTC offset>`, a line such as `Task took 12m 34s` when the
task ends, completed or stopped, and the whole run's time as `Run took ...` beneath
`Tasks completed: N`. It sets `GURITA_STARTED` to that moment, whole seconds since the Unix epoch, in
the task's first session, its headless retry, and the resumed session alike, so the plugin's commit
tool writes `Gurita-Duration:`, and adds the same moment as a `started` field to the task's entry in
the session file.

No real CLI is run and no process is started. The driver is run through `runner.main` with the
runner's wall clock replaced by a clock each stubbed session moves on, the function that starts a
task's headless session, its first one and its retry alike, `run_task_session`, replaced by a stub,
the reopened session's process replaced by a stand-in the person leaves, and the runner's git reads
replaced: `current_head` names a fixed commit and `completion_committed` reads what the stubbed
person did. The local time zone is pinned to UTC, so the printed moment is known."""

import json
import os
import time

import pytest

COMPLETED = "Task completed."
NO_MATCH = "No task matches the given name."
DEFAULT = ["--default", "claude", "opus", "high"]
CLOSE = ["--close-when-finished"]
# The moment the run starts, a fraction of a second past 2027-01-15 08:00:00 UTC.
START = 1_800_000_000
START_SHOWN = "2027-01-15 08:00:00 +0000"


def section(title):
    return f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n"


class Clock:
    """A stand-in for the runner's wall clock, reading `now` until a stub moves it on."""

    def __init__(self, now):
        self.now = float(now)

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


@pytest.fixture(autouse=True)
def utc():
    """The local time zone pinned to UTC for the test, restored after it."""
    before = os.environ.get("TZ")
    os.environ["TZ"] = "UTC"
    time.tzset()
    yield
    if before is None:
        del os.environ["TZ"]
    else:
        os.environ["TZ"] = before
    time.tzset()


@pytest.fixture
def clock(runner, monkeypatch):
    replaced = Clock(START + 0.4)
    monkeypatch.setattr(runner, "wall_clock", replaced)
    return replaced


@pytest.fixture
def mission(tmp_path):
    path = tmp_path / "mission_sample"
    path.mkdir()
    return path


@pytest.fixture(autouse=True)
def no_process(runner, monkeypatch, fixed_lines_file):
    """Refuse every process start, point the runner at the fixture's fixed-line file, name a fixed
    HEAD, and wait for no keypress."""

    def refuse(*args, **kwargs):
        raise AssertionError("a test started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "current_head", lambda: "0" * 40)
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)


def write_tasks(mission, *titles):
    (mission / "TASKS_TODO.md").write_text("# TASKS TODO\n\n" + "".join(section(title) for title in titles), encoding="utf-8")


def remove_task(mission, title):
    path = mission / "TASKS_TODO.md"
    text = path.read_text(encoding="utf-8")
    assert section(title) in text
    path.write_text(text.replace(section(title), "", 1), encoding="utf-8")


class Headless:
    """A stand-in for `run_task_session`, scripted by call: each entry the seconds the session takes
    on the clock, the message it ends on, and whether it completes the task, its section then taken
    out of the list. It records each session's values."""

    def __init__(self, runner, mission, clock, script):
        self.runner = runner
        self.mission = mission
        self.clock = clock
        self.script = list(script)
        self.values = []

    def __call__(self, line, values, run_dir, kept=None):
        self.values.append(dict(values))
        seconds, message, completes = self.script.pop(0)
        self.clock.advance(seconds)
        if completes:
            remove_task(self.mission, values["GURITA_TASK_TITLE"])
        return self.runner.SessionPrint(0, True, f"Working.\n\n{message}\n" if message else "", None)


class Person:
    """A stand-in for the reopened session's process: at the run's first wait on it the person
    spends `seconds` on the clock, completes the task when `commits`, its section taken out of the
    list and its completion commit made, and leaves."""

    pid = 4242

    def __init__(self, resumed, title):
        self.resumed = resumed
        self.title = title

    def wait(self, timeout=None):
        self.resumed.clock.advance(self.resumed.seconds)
        if self.resumed.commits:
            remove_task(self.resumed.mission, self.title)
            self.resumed.committed.append(self.title)
        return 0


class Resumed:
    """A stand-in for `start_resumed_session`, recording each reopened session's values and handing
    back the person's process."""

    def __init__(self, mission, clock, seconds, commits):
        self.mission = mission
        self.clock = clock
        self.seconds = seconds
        self.commits = commits
        self.values = []
        self.committed = []

    def __call__(self, line, values):
        self.values.append(dict(values))
        return Person(self, values["GURITA_TASK_TITLE"])


def stub(runner, monkeypatch, mission, clock, script, resumed=None):
    headless = Headless(runner, mission, clock, script)
    monkeypatch.setattr(runner, "run_task_session", headless)
    if resumed is not None:
        monkeypatch.setattr(runner, "start_resumed_session", resumed)
        monkeypatch.setattr(runner, "completion_committed", lambda reached, title: title in resumed.committed)
    return headless


def run(runner, capsys, mission, extra):
    status = runner.main(["loop", "--mission", f"{mission}/", *extra])
    return status, capsys.readouterr().out


def lines(out):
    return out.splitlines()


# The printed lines.


def test_the_start_is_printed_beneath_the_task_line_and_each_task_s_time_when_it_ends(
    runner, capsys, monkeypatch, mission, clock
):
    write_tasks(mission, "Add The Parser", "Write The Docs")
    stub(runner, monkeypatch, mission, clock, [(754, COMPLETED, True), (3723, COMPLETED, True)])
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE])
    assert status == 0, out
    printed = lines(out)
    first = printed.index("Task: Add The Parser")
    assert printed[first + 1] == f"Task started: {START_SHOWN}"
    assert printed[first + 2] == "Assignment: claude, opus, high (by default)"
    second = printed.index("Task: Write The Docs")
    assert printed[second + 1] == "Task started: 2027-01-15 08:12:34 +0000", "each task's moment is its own"
    assert printed[second - 1] == "", "the task's time closes its block, before the next task's"
    assert printed[second - 2] == "Task took 12m 34s"
    assert printed.count("Task took 1h 2m 3s") == 1
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\nRun took 1h 14m 37s\n")


def test_the_run_s_time_stands_beneath_the_count_and_above_the_notices(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission, "Add The Parser")
    stub(runner, monkeypatch, mission, clock, [(34, COMPLETED, True)])
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE, "--notice", "First.", "--notice", "Second."])
    assert status == 0, out
    assert out.endswith("Task took 34s\n\nLoop finished: no task remains\nTasks completed: 1\nRun took 34s\nFirst.\nSecond.\n")


def test_a_task_that_stops_the_run_prints_its_time_too(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission, "Add The Parser")
    resumed = Resumed(mission, clock, 300, commits=False)
    stub(runner, monkeypatch, mission, clock, [(60, NO_MATCH, False)], resumed)
    status, out = run(runner, capsys, mission, DEFAULT)
    assert status == 1
    assert (
        "Reopened session ended, its process exiting with status 0\n"
        "Task took 6m 0s\n"
        "\nLoop stopped after task: Add The Parser\n"
    ) in out, "the headless session and the person's resume both count"
    assert out.endswith("Tasks completed: 0\nRun took 6m 0s\n")


def test_the_time_counts_the_headless_retry_and_the_person_s_resume(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission, "Add The Parser")
    resumed = Resumed(mission, clock, 600, commits=True)
    headless = stub(runner, monkeypatch, mission, clock, [(100, "I could not finish.", False), (200, NO_MATCH, False)], resumed)
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE])
    assert status == 0, out
    assert len(headless.values) == 2 and len(resumed.values) == 1
    assert "Task completed by the commit: Task-completion: Add The Parser\nTask took 15m 0s\n" in out
    assert out.endswith("Tasks completed: 1\nRun took 15m 0s\n")


def test_a_task_with_no_assignment_prints_no_time_of_its_own(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission, "Add The Parser")
    stub(runner, monkeypatch, mission, clock, [])
    status, out = run(runner, capsys, mission, [])
    assert status == 1
    assert "Task started:" not in out and "Task took" not in out
    assert out.endswith("It has no assignment.\nTasks completed: 0\nRun took 0s\n")


def test_an_empty_list_prints_the_run_s_time_alone(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission)
    stub(runner, monkeypatch, mission, clock, [])
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE])
    assert status == 0
    assert out == "\nLoop finished: no task remains\nTasks completed: 0\nRun took 0s\n"


@pytest.mark.parametrize(
    "seconds, shown",
    [(0, "0s"), (34, "34s"), (60, "1m 0s"), (754, "12m 34s"), (3600, "1h 0m 0s"), (3723, "1h 2m 3s"), (90061, "25h 1m 1s"), (-5, "0s")],
)
def test_a_time_is_shown_in_hours_minutes_and_seconds(runner, seconds, shown):
    assert runner.shown_duration(seconds) == shown


def test_a_clock_that_reads_earlier_shows_no_negative_time(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission, "Add The Parser")
    stub(runner, monkeypatch, mission, clock, [(-30, COMPLETED, True)])
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE])
    assert status == 0
    assert "Task took 0s\n" in out and out.endswith("Run took 0s\n")


# The variable in each of the three sessions.


def test_every_session_of_a_task_holds_the_moment_the_run_reached_it(runner, capsys, monkeypatch, mission, clock):
    write_tasks(mission, "Add The Parser", "Write The Docs")
    resumed = Resumed(mission, clock, 600, commits=True)
    headless = stub(
        runner,
        monkeypatch,
        mission,
        clock,
        [(100, "I could not finish.", False), (200, NO_MATCH, False), (45, COMPLETED, True)],
        resumed,
    )
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE])
    assert status == 0, out
    first, retry, later = headless.values
    (person,) = resumed.values
    assert "GURITA_RESUME" not in first and retry["GURITA_RESUME"] == "headless" and person["GURITA_RESUME"] == "person"
    assert first["GURITA_STARTED"] == retry["GURITA_STARTED"] == person["GURITA_STARTED"] == str(START), (
        "the first session, the retry, and the resumed session hold the one moment, whole seconds"
    )
    assert later["GURITA_STARTED"] == str(START + 900), "the next task holds the moment the run reached it"


def test_a_started_value_the_runner_was_started_with_is_replaced(runner, capsys, monkeypatch, mission, clock):
    monkeypatch.setenv("GURITA_STARTED", "12345")
    write_tasks(mission, "Add The Parser")
    headless = stub(runner, monkeypatch, mission, clock, [(10, COMPLETED, True)])
    status, _ = run(runner, capsys, mission, [*DEFAULT, *CLOSE])
    assert status == 0
    assert headless.values[0]["GURITA_STARTED"] == str(START)


# The session file's field.


def test_each_task_s_entry_in_the_session_file_holds_its_moment(runner, capsys, monkeypatch, mission, clock, tmp_path):
    session_file = tmp_path / "sessions.json"
    write_tasks(mission, "Add The Parser", "Write The Docs")
    seen = []

    class Recording(Headless):
        def __call__(self, line, values, run_dir, kept=None):
            seen.append(json.loads(session_file.read_text(encoding="utf-8"))["sessions"])
            return super().__call__(line, values, run_dir, kept)

    monkeypatch.setattr(runner, "run_task_session", Recording(runner, mission, clock, [(754, COMPLETED, True), (5, COMPLETED, True)]))
    monkeypatch.setattr(runner, "new_session_id", iter(["session-1", "session-2"]).__next__)
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE, "--session-file", str(session_file)])
    assert status == 0, out
    first = {"title": "Add The Parser", "harness": "claude", "session_id": "session-1", "started": START}
    second = {"title": "Write The Docs", "harness": "claude", "session_id": "session-2", "started": START + 754}
    assert seen == [[first], [first, second]], "the entry holds the moment as soon as it is written"
    assert json.loads(session_file.read_text(encoding="utf-8")) == {"sessions": [first, second]}


# The docstring and the help.


def test_the_docstring_and_the_help_describe_the_times(runner, capsys):
    doc = runner.__doc__
    for text in ("GURITA_STARTED", "Task started:", "Task took", "Run took", '"started"', "Gurita-Duration:"):
        assert text in doc, text
    with pytest.raises(SystemExit):
        runner.main(["loop", "--help"])
    loop_help = " ".join(capsys.readouterr().out.split())
    for text in ("GURITA_STARTED", "Task took", "Run took", "started"):
        assert text in loop_help, text
