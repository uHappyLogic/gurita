"""The kept prints of the task run, `runner.py loop --print-dir DIR`: each Antigravity task session's
headless `stream-json` print is teed, appended, to a file in DIR as well as to the run-local file the
runner reads, so it outlives the session and the run. The first session's print goes to a fresh file
opening on a dot, renamed to `CONVERSATION_ID.jsonl` as soon as the print's first event names the id
and before the session file names it; the headless retry's print is appended to that same file. A
session that left no id has its fresh file taken away, a Claude Code or Codex session keeps nothing
there, a directory that cannot be written is reported in one line and the run goes on, and with no
`--print-dir` nothing is kept.

No real CLI is run. The driver is run through `runner.main` with the function that starts a task's
headless session, its first one and its headless retry alike, `run_task_session`, replaced by a stub
that does what the session's `tee` would: it opens the run-local print file and the kept file it is
handed once, at its start, appending, writes the print into both, and completes the task as the
complete-task skill does. The prints are in Antigravity's real `stream-json` form, as `agy` 1.5.18 printed them on this
machine. The runner's git reads are stubbed to read nothing, `wait_for_key` to record nothing, and
`subprocess.Popen` is refused outright; the one process started is `/bin/sh` running the composed
script of a session whose line is a `printf`, to show its `tee` writing both files."""

import json
import os
import subprocess
import time

import pytest

from timed_lines import FIXED_MOMENT, untimed

COMPLETED = "Task completed."
DEFAULT = ["--default", "claude", "opus", "high"]
CLOSE = ["--close-when-finished"]
TASK = ["--task", "Add The Parser", "antigravity", "claude-opus-5-5", "high", "pick"]
CONVERSATION = "aaf05b79-4f79-45f3-93f3-9832b16bbd64"

# How long a stub waits, at most, for the kept print to take the id's name.
WAIT_SECONDS = 5.0


def section(title):
    return f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n"


def write_tasks(mission, *titles):
    (mission / "TASKS_TODO.md").write_text("# TASKS TODO\n\n" + "".join(section(title) for title in titles), encoding="utf-8")


def jsonl(*events):
    return "".join(json.dumps(event, separators=(",", ":")) + "\n" for event in events)


def agy_init(conversation):
    return jsonl({"event": "init", "conversation_id": conversation, "init": {"model": "claude-opus-5-5", "cwd": "/home/user/project"}})


def agy_rest(conversation, response):
    """The events of Antigravity's `stream-json` print after its `init` one: the steps, then the result."""
    steps = [
        {"conversation_id": conversation, "step_index": 0, "state": "DONE", "step_type": "user_input"},
        {
            "conversation_id": conversation,
            "step_index": 1,
            "state": "ACTIVE",
            "step_type": "tool",
            "tool_name": "run_command",
            "tool_info": {"name": "run_command", "parameters": {"CommandLine": "cat note.txt"}},
        },
        {"conversation_id": conversation, "step_index": 2, "state": "ACTIVE", "step_type": "agent_response", "text_delta": response},
    ]
    return jsonl(
        *({"event": "step_update", "step_update": step} for step in steps),
        {"event": "result", "result": {"conversation_id": conversation, "status": "SUCCESS", "response": response}},
    )


@pytest.fixture
def mission(tmp_path):
    path = tmp_path / "mission_sample"
    path.mkdir()
    return path


@pytest.fixture
def print_dir(tmp_path):
    """The print directory the extension names, outside the project, not standing yet."""
    return tmp_path / "home" / ".gurita" / "antigravity-prints"


@pytest.fixture(autouse=True)
def no_shell(runner, monkeypatch, fixed_lines_file):
    def refuse(*args, **kwargs):
        raise AssertionError("a test started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "git_output", lambda arguments: None)
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    monkeypatch.setattr(runner, "new_session_id", lambda: "session-1")


class Tee:
    """A stand-in for `run_task_session`, scripted by call: each entry is the print's first part, the
    rest of it, whether the session completes the task, and, when the first part names an id, the id
    whose kept print to wait for before the rest is written. It writes each part into the run-local
    print file and into the kept file it is handed, appending as the session's `tee -a` does, and
    records, by call, the kept file handed, whether the run-local directory stood, and the kept prints
    the directory held while the session ran."""

    def __init__(self, runner, mission, print_dir, script):
        self.runner = runner
        self.mission = mission
        self.print_dir = print_dir
        self.script = list(script)
        self.kept = []
        self.while_running = []
        self.run_dirs = []

    def __call__(self, line, values, run_dir, kept=None):
        self.kept.append(kept)
        self.run_dirs.append(run_dir)
        first, rest, completes, waited = self.script.pop(0)
        # Each file is opened once, at the start, as `tee` opens it, so a kept print renamed while the
        # session runs is written on into under its new name.
        handles = [open(path, "a", encoding="utf-8") for path in (self.runner.print_file(run_dir, 1), kept) if path is not None]
        try:
            for handle in handles:
                handle.write(first)
                handle.flush()
            if waited is not None:
                self.while_running.append(self.wait_for(waited))
            for handle in handles:
                handle.write(rest)
        finally:
            for handle in handles:
                handle.close()
        if completes:
            path = self.mission / "TASKS_TODO.md"
            title = values["GURITA_TASK_TITLE"]
            path.write_text(path.read_text(encoding="utf-8").replace(section(title), "", 1), encoding="utf-8")
        print_text = self.runner.read_text(self.runner.print_file(run_dir, 1)) or ""
        return self.runner.SessionPrint(0, True, print_text, None)

    def wait_for(self, session_id):
        """The names in the print directory once the kept print of `session_id` stands, while the session
        still runs; fails when it does not within `WAIT_SECONDS`."""
        named = self.print_dir / f"{session_id}.jsonl"
        deadline = time.monotonic() + WAIT_SECONDS
        while time.monotonic() < deadline:
            if named.is_file():
                return sorted(os.listdir(self.print_dir))
            time.sleep(0.02)
        raise AssertionError(f"the kept print never took the name of {session_id} while its session ran")


def run(runner, capsys, mission, extra):
    status = runner.main(["loop", "--mission", f"{mission}/", *extra])
    return status, untimed(capsys.readouterr().out)


def test_an_antigravity_print_is_kept_under_its_conversation_id_and_outlives_the_session_and_the_run(
    runner, capsys, monkeypatch, mission, print_dir, tmp_path
):
    write_tasks(mission, "Add The Parser")
    session_file = tmp_path / "sessions.json"
    tee = Tee(runner, mission, print_dir, [(agy_init(CONVERSATION), agy_rest(CONVERSATION, COMPLETED), True, CONVERSATION)])
    monkeypatch.setattr(runner, "run_task_session", tee)
    status, out = run(runner, capsys, mission, [*TASK, *DEFAULT, *CLOSE, "--session-file", str(session_file), "--print-dir", str(print_dir)])
    assert status == 0, out
    (handed,) = tee.kept
    assert os.path.dirname(handed) == str(print_dir), "the print is teed into the directory handed, made by the runner"
    assert os.path.basename(handed).startswith(".gurita-print-") and handed.endswith(".jsonl")
    assert tee.while_running == [[f"{CONVERSATION}.jsonl"]], "renamed to the id's name while the session still runs"
    assert not os.path.exists(tee.run_dirs[0]), "the run-local directory is gone once the session has ended"
    kept = print_dir / f"{CONVERSATION}.jsonl"
    assert kept.read_text(encoding="utf-8") == agy_init(CONVERSATION) + agy_rest(CONVERSATION, COMPLETED), (
        "the whole print, unchanged, outlives the session and the run"
    )
    assert sorted(os.listdir(print_dir)) == [f"{CONVERSATION}.jsonl"]
    assert json.loads(session_file.read_text(encoding="utf-8"))["sessions"] == [
        {"title": "Add The Parser", "harness": "antigravity", "session_id": CONVERSATION, "started": FIXED_MOMENT}
    ]
    assert "Loop finished: no task remains" in out


def test_the_kept_print_takes_its_name_before_the_session_file_names_the_session(runner, monkeypatch, mission, print_dir, tmp_path):
    order = []
    prints = runner.KeptPrints(str(print_dir))
    started, failure = prints.start()
    assert failure is None and os.path.isfile(started) and os.path.getsize(started) == 0
    sessions = runner.SessionFile(str(tmp_path / "sessions.json"))
    real_report = sessions.report

    def report(title, harness, session_id, started):
        order.append(("reported", (print_dir / f"{session_id}.jsonl").is_file()))
        return real_report(title, harness, session_id, started)

    monkeypatch.setattr(sessions, "report", report)
    monkeypatch.setattr(prints, "start", lambda: (started, None))
    write_tasks(mission, "Add The Parser")
    tee = Tee(runner, mission, print_dir, [(agy_init("c-1"), agy_rest("c-1", COMPLETED), True, "c-1")])
    monkeypatch.setattr(runner, "run_task_session", tee)
    chosen = runner.Assignment("antigravity", "claude-opus-5-5", "high", "pick")
    fixed = runner.read_fixed_lines(runner.FIXED_LINES_FILE)
    end = runner.run_task(str(mission) + "/", "Add The Parser", chosen, FIXED_MOMENT, fixed, sessions, prints)
    assert end.completed and end.session_id == "c-1"
    assert order == [("reported", True)], "the session file names the session only once its kept print stands under the id"
    assert not os.path.exists(started)


def test_the_headless_retry_appends_its_print_to_the_same_kept_print(runner, capsys, monkeypatch, mission, print_dir):
    write_tasks(mission, "Add The Parser")
    first = agy_init(CONVERSATION)
    stopped = agy_rest(CONVERSATION, "Working on it.")
    retried = agy_init(CONVERSATION) + agy_rest(CONVERSATION, COMPLETED)
    tee = Tee(runner, mission, print_dir, [(first, stopped, False, CONVERSATION), (retried, "", True, None)])
    monkeypatch.setattr(runner, "run_task_session", tee)
    status, out = run(runner, capsys, mission, [*TASK, *DEFAULT, *CLOSE, "--print-dir", str(print_dir)])
    assert status == 0, out
    assert f"resumed once headless by its id: {CONVERSATION}" in out
    kept = print_dir / f"{CONVERSATION}.jsonl"
    assert tee.kept[1] == str(kept), "the retry is teed to the kept print of the id it reopens"
    assert kept.read_text(encoding="utf-8") == first + stopped + retried, "the retry's print beneath the first session's"
    assert sorted(os.listdir(print_dir)) == [f"{CONVERSATION}.jsonl"]


def test_a_session_that_left_no_id_has_its_fresh_file_taken_away(runner, capsys, monkeypatch, mission, print_dir):
    write_tasks(mission, "Add The Parser")
    tee = Tee(runner, mission, print_dir, [("", "", False, None)])
    monkeypatch.setattr(runner, "run_task_session", tee)
    status, out = run(runner, capsys, mission, [*TASK, *DEFAULT, "--print-dir", str(print_dir)])
    assert status == 1
    assert "No session id was left" in out
    assert tee.kept[0] is not None
    assert os.listdir(print_dir) == [], "nothing could find a print of no id, so none is left"


@pytest.mark.parametrize(
    "task, first",
    [
        (["--task", "Add The Parser", "claude", "opus", "high", "pick"], f"Working.\n\n{COMPLETED}\n"),
        (["--task", "Add The Parser", "codex", "gpt-6-luna", "high", "pick"], jsonl({"type": "thread.started", "thread_id": "thread-1"})),
    ],
)
def test_a_claude_code_or_codex_session_keeps_nothing_in_the_print_directory(runner, capsys, monkeypatch, mission, print_dir, task, first):
    write_tasks(mission, "Add The Parser")
    tee = Tee(runner, mission, print_dir, [(first, "", True, None)])

    def session(line, values, run_dir, kept=None):
        left = tee(line, values, run_dir, kept)
        return runner.SessionPrint(left.status, left.ran_to_end, left.output, COMPLETED)

    monkeypatch.setattr(runner, "run_task_session", session)
    status, out = run(runner, capsys, mission, [*task, *DEFAULT, *CLOSE, "--print-dir", str(print_dir)])
    assert status == 0, out
    assert tee.kept == [None]
    assert not print_dir.exists(), "their harnesses keep their own transcripts"


def test_a_print_directory_that_cannot_be_written_is_reported_in_one_line_and_the_run_goes_on(
    runner, capsys, monkeypatch, mission, tmp_path
):
    write_tasks(mission, "Add The Parser")
    blocker = tmp_path / "a-file"
    blocker.write_text("", encoding="utf-8")
    unwritable = blocker / "antigravity-prints"
    tee = Tee(runner, mission, unwritable, [(agy_init("c-1"), agy_rest("c-1", COMPLETED), True, None)])
    monkeypatch.setattr(runner, "run_task_session", tee)
    status, out = run(runner, capsys, mission, [*TASK, *DEFAULT, *CLOSE, "--print-dir", str(unwritable)])
    assert status == 0, out
    assert tee.kept == [None], "the print is not kept"
    assert out.count(f"The print directory {unwritable} could not be written, so this print is not kept.") == 1
    assert "Loop finished: no task remains" in out


def test_an_id_that_is_not_one_plain_file_name_keeps_no_print(runner, print_dir):
    prints = runner.KeptPrints(str(print_dir))
    started, _ = prints.start()
    assert prints.path_of("../escape") is None
    assert prints.name(started, "../escape") == f"The print of session ../escape could not be kept in {print_dir}."
    assert os.listdir(print_dir) == []


def test_with_no_print_directory_nothing_is_kept(runner, capsys, monkeypatch, mission, tmp_path):
    write_tasks(mission, "Add The Parser")
    before = sorted(os.listdir(tmp_path))
    tee = Tee(runner, mission, tmp_path / "unused", [(agy_init("c-1"), agy_rest("c-1", COMPLETED), True, None)])
    monkeypatch.setattr(runner, "run_task_session", tee)
    status, out = run(runner, capsys, mission, [*TASK, *DEFAULT, *CLOSE])
    assert status == 0, out
    assert tee.kept == [None]
    assert sorted(os.listdir(tmp_path)) == before


def test_a_task_session_script_tees_its_print_appended_to_both_files(runner, tmp_path, monkeypatch):
    run_dir = tmp_path / "run"
    run_dir.mkdir()
    kept = tmp_path / "kept.jsonl"
    kept.write_text("earlier\n", encoding="utf-8")
    line = "printf '%s\\n' '{\"event\":\"init\",\"conversation_id\":\"c-1\"}'"
    script = runner.compose_script([line], str(run_dir), "unused", {}, checked=False, kept=str(kept))
    assert f"| command tee -a {runner.print_file(str(run_dir), 1)} {kept}" in script
    monkeypatch.undo()
    subprocess.run(["/bin/sh", "-c", script], check=True, stdout=subprocess.DEVNULL)
    printed = '{"event":"init","conversation_id":"c-1"}\n'
    assert (run_dir / "out-1.txt").read_text(encoding="utf-8") == printed
    assert kept.read_text(encoding="utf-8") == "earlier\n" + printed
    unkept = runner.compose_script([line], str(run_dir), "unused", {}, checked=False)
    assert "tee -a" not in unkept and f"| command tee {runner.print_file(str(run_dir), 1)}" in unkept


def test_the_option_is_listed_in_the_loop_help(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["loop", "--help"])
    assert "--print-dir DIR" in capsys.readouterr().out
