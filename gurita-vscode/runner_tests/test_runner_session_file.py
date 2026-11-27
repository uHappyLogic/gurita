"""The session file of the task run, `runner.py loop --session-file FILE`: each time a task's session
id is known the run writes FILE whole afresh, at once, as one JSON object whose `sessions` field holds
every task's title, harness, session id, and `started` moment the run has known, in the order known, a
task known again taking the place of its earlier entry; with the runner's clock replaced, `started` is
`timed_lines.FIXED_MOMENT`, and `test_runner_task_times.py` shows each task's own. On Claude Code the id is known as soon as the runner has
chosen the UUID, before the session starts; on Antigravity and Codex as soon as the print's first
event names it, the runner looking at the session's run-local print file for that event while the
session stands, or, when it was not read meanwhile, once the session has ended. A headless retry
reopens the session by the same id and adds nothing, a session that left no id is not written, a file
that cannot be written is reported in one line and the run goes on, and with no `--session-file`
nothing is written.

No real CLI is run. The driver is run through `runner.main` with the function that starts a task's
headless session, its first one and its headless retry alike, `run_task_session`, replaced by a stub
that does, while the session "runs", what the test scripts: reading the session file as it stands
when the session starts, writing the first event of a structured print into the run-local print file
a real session's `tee` writes and waiting for the session file to name its id, and completing the task
as the complete-task skill does, its section taken out of the list. The stub returns each harness's
print in the form the hands-on checks recorded in the mission's `requirements.md`. The runner's git
reads are stubbed to read nothing, `wait_for_key` to record nothing, and `subprocess.Popen` is refused
outright."""

import json
import os
import time

import pytest

from timed_lines import FIXED_MOMENT, untimed

COMPLETED = "Task completed."
NO_MATCH = "No task matches the given name."
DEFAULT = ["--default", "claude", "opus", "high"]
CLOSE = ["--close-when-finished"]

# How long a stub waits, at most, for the session file to name the id its print's first event named.
WAIT_SECONDS = 5.0


def section(title):
    return f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n"


def jsonl(*events):
    return "".join(json.dumps(event) + "\n" for event in events)


def agy_first(conversation_id):
    return jsonl({"event": "init", "conversation_id": conversation_id})


def agy_print(conversation_id, response):
    """Antigravity's `--output-format stream-json` print: its `init` event, then its `result` event."""
    return agy_first(conversation_id) + jsonl(
        {"event": "result", "result": {"conversation_id": conversation_id, "status": "SUCCESS", "response": response}}
    )


def codex_first(thread_id):
    return jsonl({"type": "thread.started", "thread_id": thread_id})


def codex_print(thread_id, message):
    """Codex's `exec --json` print: its `thread.started` event, then the turn."""
    return codex_first(thread_id) + jsonl(
        {"type": "turn.started"},
        {"type": "item.completed", "item": {"id": "item_0", "type": "agent_message", "text": message}},
        {"type": "turn.completed", "usage": {"input_tokens": 1, "output_tokens": 1}},
    )


@pytest.fixture
def mission(tmp_path):
    path = tmp_path / "mission_sample"
    path.mkdir()
    return path


@pytest.fixture
def session_file(tmp_path):
    """The session file's path, in a directory of its own outside the project, not standing."""
    directory = tmp_path / "gurita-sessions"
    directory.mkdir()
    return directory / "sessions.json"


@pytest.fixture(autouse=True)
def no_shell(runner, monkeypatch, fixed_lines_file):
    """Refuse every process start, point the runner at the fixture's fixed-line file, read nothing
    from git, and wait for no keypress."""

    def refuse(*args, **kwargs):
        raise AssertionError("a test started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "git_output", lambda arguments: None)
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)


@pytest.fixture(autouse=True)
def chosen_ids(runner, monkeypatch):
    """The ids the runner chooses for Claude Code sessions, `session-1`, `session-2`, ... in order."""
    chosen = []

    def choose():
        chosen.append(f"session-{len(chosen) + 1}")
        return chosen[-1]

    monkeypatch.setattr(runner, "new_session_id", choose)
    return chosen


def read_sessions(path):
    """The sessions the file holds, or None while it does not stand."""
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as handle:
        document = json.load(handle)
    assert list(document) == ["sessions"], "the file holds one JSON object of one field"
    return document["sessions"]


def entry(title, harness, session_id, started=FIXED_MOMENT):
    return {"title": title, "harness": harness, "session_id": session_id, "started": started}


class Sessions:
    """A stand-in for `run_task_session`, scripted by call: each script entry is a tuple of the print
    to return, whether to complete the task, and, for a structured print, the first event to write
    into the run-local print file while the session "runs" and the id to wait for the session file to
    name before returning. It records, by call, the sessions the file held as the session started and,
    where it waited, as soon as the file named the id."""

    def __init__(self, runner, mission, session_file, script):
        self.runner = runner
        self.mission = mission
        self.session_file = str(session_file)
        self.script = list(script)
        self.at_start = []
        self.while_running = []
        self.lines = []

    def __call__(self, line, values, run_dir, kept=None):
        self.lines.append(line)
        self.at_start.append(read_sessions(self.session_file))
        left, completes, first, waited_id = self.script.pop(0)
        if first is not None:
            with open(self.runner.print_file(run_dir, 1), "w", encoding="utf-8") as handle:
                handle.write(first)
            self.while_running.append(self.wait_for(values["GURITA_TASK_TITLE"], waited_id))
        if completes:
            path = self.mission / "TASKS_TODO.md"
            text = path.read_text(encoding="utf-8")
            title = values["GURITA_TASK_TITLE"]
            assert section(title) in text
            path.write_text(text.replace(section(title), "", 1), encoding="utf-8")
        return left

    def wait_for(self, title, session_id):
        """The sessions the file holds once it names `session_id` for `title`, while the session is
        still running; fails when it names none within `WAIT_SECONDS`."""
        deadline = time.monotonic() + WAIT_SECONDS
        while time.monotonic() < deadline:
            try:
                sessions = read_sessions(self.session_file)
            except ValueError:
                sessions = None
            if sessions is not None and any(each["title"] == title and each["session_id"] == session_id for each in sessions):
                return sessions
            time.sleep(0.02)
        raise AssertionError(f"the session file never named {session_id} for {title} while its session ran")


def write_tasks(mission, *titles):
    (mission / "TASKS_TODO.md").write_text("# TASKS TODO\n\n" + "".join(section(title) for title in titles), encoding="utf-8")


def run(runner, capsys, mission, extra):
    status = runner.main(["loop", "--mission", f"{mission}/", *extra])
    return status, untimed(capsys.readouterr().out)


def claude_done(runner):
    return runner.SessionPrint(0, True, f"Working.\n\n{COMPLETED}\n", None)


def test_a_claude_code_session_is_written_as_soon_as_the_runner_chose_its_id_before_the_session_starts(
    runner, capsys, monkeypatch, mission, session_file
):
    write_tasks(mission, "Add The Parser", "Write The Docs")
    sessions = Sessions(runner, mission, session_file, [(claude_done(runner), True, None, None)] * 2)
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE, "--session-file", str(session_file)])
    assert status == 0, out
    assert sessions.at_start == [
        [entry("Add The Parser", "claude", "session-1")],
        [entry("Add The Parser", "claude", "session-1"), entry("Write The Docs", "claude", "session-2")],
    ], "each session stands in the file, beside the earlier ones, before its session starts"
    assert all("--session-id session-" in line for line in sessions.lines)
    assert read_sessions(session_file) == sessions.at_start[-1]
    assert "could not be written" not in out


@pytest.mark.parametrize(
    "harness, model, first, whole, session_id",
    [
        ("antigravity", "claude-opus-5-5", agy_first("conversation-7"), agy_print("conversation-7", COMPLETED), "conversation-7"),
        ("codex", "gpt-6-luna", codex_first("thread-7"), codex_print("thread-7", COMPLETED), "thread-7"),
    ],
)
def test_an_antigravity_or_codex_session_is_written_as_soon_as_its_print_names_the_id_while_it_runs(
    runner, capsys, monkeypatch, mission, session_file, harness, model, first, whole, session_id
):
    write_tasks(mission, "Add The Parser")
    left = runner.SessionPrint(0, True, whole, COMPLETED if harness == "codex" else None)
    sessions = Sessions(runner, mission, session_file, [(left, True, first, session_id)])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    task = ["--task", "Add The Parser", harness, model, "high", "pick"]
    status, out = run(runner, capsys, mission, [*task, *DEFAULT, *CLOSE, "--session-file", str(session_file)])
    assert status == 0, out
    assert sessions.at_start == [None], "nothing is known of the session before its print names it"
    assert sessions.while_running == [[entry("Add The Parser", harness, session_id)]], (
        "the file names the session while it still runs, once its print's first event is written"
    )
    assert read_sessions(session_file) == [entry("Add The Parser", harness, session_id)]
    assert f"Task session id: {session_id}" in out


def test_an_id_read_only_once_the_session_ended_is_written_then(runner, capsys, monkeypatch, mission, session_file):
    write_tasks(mission, "Add The Parser")
    left = runner.SessionPrint(0, True, codex_print("thread-9", COMPLETED), COMPLETED)
    sessions = Sessions(runner, mission, session_file, [(left, True, None, None)])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    task = ["--task", "Add The Parser", "codex", "gpt-6-luna", "high", "pick"]
    status, out = run(runner, capsys, mission, [*task, *DEFAULT, *CLOSE, "--session-file", str(session_file)])
    assert status == 0, out
    assert read_sessions(session_file) == [entry("Add The Parser", "codex", "thread-9")]


def test_the_headless_retry_reopens_the_same_session_and_adds_nothing(runner, capsys, monkeypatch, mission, session_file):
    write_tasks(mission, "Add The Parser")
    stopped = runner.SessionPrint(0, True, agy_print("conversation-3", "Working on it."), None)
    retried = runner.SessionPrint(0, True, agy_print("conversation-3", COMPLETED), None)
    sessions = Sessions(
        runner,
        mission,
        session_file,
        [(stopped, False, agy_first("conversation-3"), "conversation-3"), (retried, True, None, None)],
    )
    monkeypatch.setattr(runner, "run_task_session", sessions)
    task = ["--task", "Add The Parser", "antigravity", "claude-opus-5-5", "high", "pick"]
    status, out = run(runner, capsys, mission, [*task, *DEFAULT, *CLOSE, "--session-file", str(session_file)])
    assert status == 0, out
    assert "resumed once headless by its id: conversation-3" in out
    assert sessions.at_start[1] == [entry("Add The Parser", "antigravity", "conversation-3")]
    assert read_sessions(session_file) == [entry("Add The Parser", "antigravity", "conversation-3")]


def test_a_session_that_left_no_id_is_not_written(runner, capsys, monkeypatch, mission, session_file):
    write_tasks(mission, "Add The Parser")
    sessions = Sessions(runner, mission, session_file, [(runner.SessionPrint(1, False, "", None), False, None, None)])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    task = ["--task", "Add The Parser", "codex", "gpt-6-luna", "high", "pick"]
    status, out = run(runner, capsys, mission, [*task, *DEFAULT, "--session-file", str(session_file)])
    assert status == 1
    assert "No session id was left" in out
    assert read_sessions(session_file) is None


def test_a_session_file_handed_no_path_reports_nothing(runner):
    unhanded = runner.SessionFile(None)
    assert unhanded.report("A", "claude", "s-1", FIXED_MOMENT) is None and unhanded.sessions == []


def test_a_task_reported_again_moves_to_the_end_with_its_new_id(runner, session_file):
    sessions = runner.SessionFile(str(session_file))
    assert sessions.report("First Task", "claude", "s-1", 1_800_000_000) is None
    assert sessions.report("Second Task", "codex", "t-1", 1_800_000_060) is None
    assert sessions.report("First Task", "antigravity", "c-2", 1_800_000_120) is None
    assert read_sessions(session_file) == [
        entry("Second Task", "codex", "t-1", 1_800_000_060),
        entry("First Task", "antigravity", "c-2", 1_800_000_120),
    ]
    assert [name for name in os.listdir(session_file.parent)] == ["sessions.json"], (
        "the file is written beside itself and renamed over, leaving nothing else"
    )


def test_a_file_that_cannot_be_written_is_reported_in_one_line_and_the_run_goes_on(
    runner, capsys, monkeypatch, mission, tmp_path
):
    write_tasks(mission, "Add The Parser")
    missing = tmp_path / "no-such-directory" / "sessions.json"
    sessions = Sessions(runner, mission, missing, [(claude_done(runner), True, None, None)])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out = run(runner, capsys, mission, [*DEFAULT, *CLOSE, "--session-file", str(missing)])
    assert status == 0, out
    assert out.count(f"The session file {missing} could not be written") == 1
    assert "Loop finished: no task remains" in out


def test_with_no_session_file_nothing_is_written(runner, capsys, monkeypatch, mission, tmp_path):
    write_tasks(mission, "Add The Parser")
    before = sorted(os.listdir(tmp_path))
    left = runner.SessionPrint(0, True, codex_print("thread-1", COMPLETED), COMPLETED)
    sessions = Sessions(runner, mission, tmp_path / "unused.json", [(left, True, None, None)])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    task = ["--task", "Add The Parser", "codex", "gpt-6-luna", "high", "pick"]
    status, out = run(runner, capsys, mission, [*task, *DEFAULT, *CLOSE])
    assert status == 0, out
    assert sorted(os.listdir(tmp_path)) == before


def test_the_option_is_listed_in_the_loop_help(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["loop", "--help"])
    assert "--session-file FILE" in capsys.readouterr().out
