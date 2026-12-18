"""The progress file: with `--progress-file FILE`, which the extension hands only on the runs of a
project connected to Discord, each of the runner's three commands writes into its end file, beside
the four fields it holds, `ended_on`, the line a stopped run ended on as the terminal prints it (a
chain's `Run ended on: ` text, the line a stopped task's last headless session is reported as having
ended on), or null; a chain writes FILE as each of its lines starts, whole at once, holding the
step it has reached; and the task run writes FILE as it reopens a stopped task's session for the
person, holding the task's title, its harness, and the line its session ended on, and removes it
when that task ends. Without the option the end file holds its four fields alone and no progress
file is written, and either way the terminal, the session file, and the reopened session's line and
values are the same.

The chains here run for real through `runner.main`: the session shell is `/bin/sh`, `SHELL` being
unset, running the composed script, whose check steps are this runner started as `runner.py check`.
The headless line is a stand-in, a `/bin/sh` script under `tmp_path` holding a `gurita:` invocation
as its argument, which copies the progress file as it stands when the line runs, counts its runs,
and prints the print scripted for each; a shell step copies the progress file in the same way. The
task run is driven through `runner.main` with the function that starts each task's headless
session, `run_task_session`, replaced by a stub returning the print a real session would, the one
that reopens a session for the person, `start_resumed_session`, by a stand-in process the person
leaves at once, and the one reading the answer to the question after an interrupt, `read_answer`,
by a stub; git alone is started, in a directory holding no repository, so no `HEAD` is recorded and
no completion commit counts. The tests of a reopened task, on each of the three harnesses, record
the progress file as it stands when each headless session and each reopened session starts, and
stub the completion check where the person completes the task in the reopened session. Auto-assign's session is a stub returning a canned print."""

import json
import shlex

import pytest

from as_written import as_written
from timed_lines import untimed

STOP_LINE = "No task matches the given name."
SUCCESS_LINE = "Task completed."
NO_FIXED_LINE = "The session ended before its message."

MISSION = "mission_sample/"
ASSIGN_LINE = "claude -p 'Assign the tasks.' --model opus --effort high"
ENABLED = ["--harness", "claude", "--model", "claude", "opus", "--effort", "claude", "high"]

# The four fields the end file holds without the option.
TODAYS_FIELDS = ["outcome", "line", "total", "skill"]

STAND_IN = """#!/bin/sh
dir=$(dirname "$0")
echo run >> "$dir/runs"
count=$(wc -l < "$dir/runs" | tr -d ' ')
cp "$dir/files/progress.json" "$dir/seen-1-$count" 2>/dev/null
cat "$dir/print-$count"
"""


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def files(tmp_path):
    """The directory the end file and the progress file stand in, as the extension makes one per run."""
    directory = tmp_path / "files"
    directory.mkdir()
    return directory


# The chain, run for real under /bin/sh with a stand-in line.


class Chain:
    """A chain of a stand-in headless line and the shell steps given after it, run through
    `runner.main`; each line copies the progress file as it stands when the line runs."""

    def __init__(self, runner, tmp_path, files, capfd):
        self.runner = runner
        self.dir = tmp_path
        self.files = files
        self.capfd = capfd
        self.cli = tmp_path / "stand-in.sh"
        self.cli.write_text(STAND_IN, encoding="utf-8")
        self.headless = f'/bin/sh {shlex.quote(str(self.cli))} -p "/gurita:derive-tasks --mission m/"'
        self.progress = files / "progress.json"
        self.end = files / "end.json"

    def step(self, number, then=""):
        """A shell step copying the progress file as line `number`, then running `then`."""
        seen = shlex.quote(str(self.dir / f"seen-{number}"))
        return f"cp {shlex.quote(str(self.progress))} {seen} 2>/dev/null; {then or ':'}"

    def run(self, lines, prints=(), progress=True):
        """Run the chain with the stand-in printing `prints`, one per run, its earlier records taken
        away first; the exit status and everything the run wrote to the terminal, its standard
        output and then its standard error."""
        assert self.runner.line_kind(self.headless) == self.runner.HEADLESS
        for path in [*self.dir.glob("seen-*"), self.dir / "runs", *self.files.iterdir()]:
            if path.exists():
                path.unlink()
        for number, text in enumerate(prints, start=1):
            (self.dir / f"print-{number}").write_text(text, encoding="utf-8")
        handed = ["--end-file", str(self.end)] + (["--progress-file", str(self.progress)] if progress else [])
        status = self.runner.main(["chain", *handed, "--", *lines])
        captured = self.capfd.readouterr()
        return status, captured.out + captured.err

    def seen(self, name):
        """The progress file as the line that copied it to `name` found it, None when none stood."""
        path = self.dir / name
        return read_json(path) if path.exists() else None


@pytest.fixture
def chain(runner, monkeypatch, fixed_lines_file, tmp_path, files, capfd):
    monkeypatch.delenv("SHELL", raising=False)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    return Chain(runner, tmp_path, files, capfd)


def test_a_finished_chain_writes_each_line_s_step_as_it_starts_and_a_null_ended_on(chain):
    lines = [chain.headless, chain.step(2)]
    status, out = chain.run(lines, [f"Working.\n{SUCCESS_LINE}\n"])
    assert status == 0, out
    assert chain.seen("seen-1-1") == {"line": 1, "total": 2, "skill": "derive-tasks"}
    assert chain.seen("seen-2") == {"line": 2, "total": 2, "skill": None}
    assert read_json(chain.progress) == {"line": 2, "total": 2, "skill": None}, "left as the last line wrote it"
    assert read_json(chain.end) == {"outcome": "finished", "line": None, "total": None, "skill": None, "ended_on": None}
    assert sorted(path.name for path in chain.files.iterdir()) == ["end.json", "progress.json"], "nothing left beside"


def test_a_stopped_chain_s_end_file_holds_the_line_its_report_prints_after_run_ended_on(chain):
    lines = [chain.step(1), chain.headless, chain.step(3)]
    status, out = chain.run(lines, [f"{STOP_LINE}\n", f"{NO_FIXED_LINE}\n"])
    assert status == 1, out
    assert f"Run ended on: {NO_FIXED_LINE}" in out.splitlines()
    assert read_json(chain.end) == {
        "outcome": "stopped",
        "line": 2,
        "total": 3,
        "skill": "derive-tasks",
        "ended_on": NO_FIXED_LINE,
    }
    assert chain.seen("seen-1") == {"line": 1, "total": 3, "skill": None}
    assert chain.seen("seen-1-1") == chain.seen("seen-1-2") == {"line": 2, "total": 3, "skill": "derive-tasks"}
    assert chain.seen("seen-3") is None, "the later line never ran"
    assert read_json(chain.progress) == {"line": 2, "total": 3, "skill": "derive-tasks"}


def test_a_line_that_printed_nothing_is_named_as_the_report_names_it(chain):
    status, out = chain.run([chain.headless], ["", ""])
    assert status == 1, out
    assert read_json(chain.end)["ended_on"] == "(the line printed nothing)"


def test_a_chain_ended_early_names_the_last_line_read_or_none_read(chain):
    status, out = chain.run([chain.step(1, "exit 3"), chain.step(2)])
    assert status == 1, out
    assert "Run ended on: (no headless line read)" in out.splitlines()
    assert read_json(chain.end) == {
        "outcome": "stopped",
        "line": 1,
        "total": 2,
        "skill": None,
        "ended_on": "(no headless line read)",
    }
    status, out = chain.run([chain.headless, chain.step(2, "exit 3")], [f"{SUCCESS_LINE}\n"])
    assert status == 1, out
    assert read_json(chain.end)["ended_on"] == SUCCESS_LINE
    assert read_json(chain.progress) == {"line": 2, "total": 2, "skill": None}


def test_without_the_option_the_end_file_is_today_s_and_no_progress_file_is_written(chain):
    status, out = chain.run([chain.step(1), chain.headless], [f"{STOP_LINE}\n", f"{STOP_LINE}\n"], progress=False)
    assert status == 1, out
    assert list(read_json(chain.end)) == TODAYS_FIELDS
    assert read_json(chain.end) == {"outcome": "stopped", "line": 2, "total": 2, "skill": "derive-tasks"}
    assert [path.name for path in chain.files.iterdir()] == ["end.json"]
    assert chain.seen("seen-1") is None and chain.seen("seen-1-1") is None


@pytest.mark.parametrize(
    "prints",
    [[f"Working.\n{SUCCESS_LINE}\n"], [f"{STOP_LINE}\n", f"{NO_FIXED_LINE}\n"]],
    ids=["finished", "stopped"],
)
def test_the_terminal_is_shown_the_same_with_the_option_and_without_it(chain, prints):
    lines = [chain.step(1), chain.headless, chain.step(3)]
    with_it = chain.run(lines, prints)
    without_it = chain.run(lines, prints, progress=False)
    assert with_it == without_it
    assert ".gurita-progress-" not in with_it[1]


def test_a_progress_file_that_cannot_be_written_changes_nothing_the_terminal_shows(chain, tmp_path):
    lines = [chain.step(1), chain.headless]
    chain.progress = tmp_path / "missing" / "progress.json"
    with_it = chain.run(lines, [f"{SUCCESS_LINE}\n"])
    without_it = chain.run(lines, [f"{SUCCESS_LINE}\n"], progress=False)
    assert with_it == without_it
    assert with_it[0] == 0
    assert not chain.progress.parent.exists()


# The composed script.


def test_the_script_writes_the_progress_file_whole_before_each_line_s_marker(runner, tmp_path):
    lines = ["echo one", 'claude -p "/gurita:finish-mission --mission m/"']
    target = tmp_path / "files" / "progress.json"
    script = runner.compose_script(lines, str(tmp_path), "fixed_lines.tsv", progress_file=str(target))
    rows = script.splitlines()
    steps = [index for index, row in enumerate(rows) if " command mv -f " in row]
    assert len(steps) == 2
    beside = shlex.split(rows[steps[0]].split(" && ")[1])[3]
    assert beside.startswith(f"{target.parent}/.gurita-progress-")
    for number, index in enumerate(steps, start=1):
        assert rows[index + 1].startswith(f"printf '%s\\n' {number} >| ")
        assert rows[index + 2].startswith(f"printf '%s\\n' 'Step {number} of 2: ")
        assert shlex.quote(beside) in rows[index] and shlex.quote(str(target)) in rows[index]
        assert rows[index].endswith("2>/dev/null")
    written = shlex.split(rows[steps[1]].split(" >| ")[0].lstrip("{ "))[2]
    assert written == '{"line": 2, "total": 2, "skill": "finish-mission"}', "one line, written whole"


def test_without_a_progress_file_the_script_is_the_same(runner, tmp_path):
    lines = ["echo one", 'claude -p "/gurita:derive-tasks --mission m/"', 'claude "/gurita:ask"; # interactive']
    assert as_written(runner.compose_script(lines, str(tmp_path), "f.tsv", progress_file=None)) == as_written(
        runner.compose_script(lines, str(tmp_path), "f.tsv")
    )
    assert "progress.json" not in runner.compose_script(lines, str(tmp_path), "f.tsv")


# The task run.


class Process:
    """A stand-in for a session reopened for the person, which the person leaves at once."""

    pid = 4242

    def wait(self, timeout=None):
        return 0


def session(runner, message, ran_to_end=True, status=0, interrupted=False, harness="claude"):
    """What a headless session leaves: on Claude Code its plain print, whose id the runner chose; on
    Antigravity a stream-json print whose result event carries the message and which names no
    conversation, so the session left no id."""
    said = f"Working on the task.\n\n{message}\n" if message else ""
    if harness == "antigravity":
        said = json.dumps({"event": "result", "result": {"response": said}}) + "\n" if ran_to_end else ""
    return runner.SessionPrint(status, ran_to_end, said, None, interrupted)


@pytest.fixture
def loop(runner, monkeypatch, tmp_path, files, fixed_lines_file, capsys):
    """Run the task run over one task with the scripted headless sessions; git alone is started, in
    a directory holding no repository."""
    real_popen = runner.subprocess.Popen

    def only_git(args, *rest, **kwargs):
        if isinstance(args, (list, tuple)) and args and args[0] == "git":
            return real_popen(args, *rest, **kwargs)
        raise AssertionError(f"a test started a process other than git: {args!r}")

    monkeypatch.setattr(runner.subprocess, "Popen", only_git)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    monkeypatch.setattr(runner, "start_resumed_session", lambda line, values: Process())
    monkeypatch.setenv("GIT_CEILING_DIRECTORIES", str(tmp_path))
    root = tmp_path / "project"
    (root / MISSION).mkdir(parents=True)
    monkeypatch.chdir(root)

    def run(prints, harness="claude", answer=None, progress=True, tasks=("Add The Parser",), default=True):
        body = "".join(f"## {title}\n\nWork on it.\n\n---\n\n" for title in tasks)
        (root / MISSION / "TASKS_TODO.md").write_text("# TASKS TODO\n\n" + body, encoding="utf-8")
        for path in files.iterdir():
            path.unlink()
        scripted = list(prints)
        monkeypatch.setattr(runner, "run_task_session", lambda line, values, run_dir, kept=None: scripted.pop(0))
        monkeypatch.setattr(runner, "read_answer", lambda: answer)
        handed = ["--default", harness, "opus", "high"] if default else []
        handed += ["--end-file", str(files / "end.json")]
        handed += ["--progress-file", str(files / "progress.json")] if progress else []
        status = runner.main(["loop", "--mission", MISSION, *handed])
        assert not scripted, "every scripted session ran"
        return status, untimed(capsys.readouterr().out)

    return run


def test_a_task_whose_session_left_no_id_names_the_line_its_session_ended_on(runner, loop, files):
    status, out = loop([session(runner, STOP_LINE, harness="antigravity")], harness="antigravity")
    assert status == 1, out
    assert f"Task session ended on: {STOP_LINE}" in out.splitlines()
    assert read_json(files / "end.json") == {
        "outcome": "stopped",
        "line": None,
        "total": None,
        "skill": None,
        "ended_on": STOP_LINE,
    }
    assert [path.name for path in files.iterdir()] == ["end.json"], "a task not reopened writes no progress file"


def test_a_task_whose_session_ended_early_names_its_ended_early_line_whole(runner, loop, files):
    status, out = loop([session(runner, "", ran_to_end=False, status=2, harness="antigravity")], harness="antigravity")
    assert status == 1, out
    ended = "Task session ended early, its shell exiting with status 2"
    assert ended in out.splitlines()
    assert read_json(files / "end.json")["ended_on"] == ended


def test_a_task_the_person_left_without_its_commit_names_its_headless_retry_s_line(runner, loop, files):
    status, out = loop([session(runner, NO_FIXED_LINE), session(runner, STOP_LINE)])
    assert status == 1, out
    assert f"Task session ended on: {NO_FIXED_LINE}" in out.splitlines()
    assert f"Headless retry ended on: {STOP_LINE}" in out.splitlines()
    assert "No commit Task-completion: Add The Parser was made after the run reached it." in out.splitlines()
    assert read_json(files / "end.json")["ended_on"] == STOP_LINE


def test_a_task_the_person_left_without_its_commit_names_its_session_s_line(runner, loop, files):
    status, out = loop([session(runner, STOP_LINE)])
    assert status == 1, out
    assert "Task session reopened for you by its id: " in out
    assert read_json(files / "end.json")["ended_on"] == STOP_LINE


def test_an_interrupted_task_stopped_at_the_question_names_its_ended_early_line(runner, loop, files):
    status, out = loop([session(runner, "", ran_to_end=False, status=130, interrupted=True)], answer="s")
    assert status == 1, out
    assert "Its session was interrupted, and the run was stopped at the question." in out.splitlines()
    assert read_json(files / "end.json")["ended_on"] == "Task session ended early, its shell exiting with status 130"


def test_a_finished_task_run_and_one_stopped_before_any_session_name_no_line(runner, loop, files):
    status, out = loop([], tasks=())
    assert status == 0, out
    assert read_json(files / "end.json") == {"outcome": "finished", "line": None, "total": None, "skill": None, "ended_on": None}
    status, out = loop([], default=False)
    assert status == 1, out
    assert "It has no assignment." in out.splitlines()
    assert read_json(files / "end.json")["ended_on"] is None


def test_without_the_option_a_stopped_task_run_writes_today_s_end_file_and_the_same_terminal(runner, loop, files):
    with_it = loop([session(runner, STOP_LINE, harness="antigravity")], harness="antigravity")
    assert read_json(files / "end.json")["ended_on"] == STOP_LINE
    without_it = loop([session(runner, STOP_LINE, harness="antigravity")], harness="antigravity", progress=False)
    assert with_it == without_it
    assert list(read_json(files / "end.json")) == TODAYS_FIELDS
    assert read_json(files / "end.json") == {"outcome": "stopped", "line": None, "total": None, "skill": None}
    assert [path.name for path in files.iterdir()] == ["end.json"]


def test_a_paused_task_run_names_no_line(runner, loop, files, monkeypatch):
    monkeypatch.setattr(runner, "pause_requested", lambda path: True)
    status, out = loop([])
    assert status == 1, out
    assert "Loop paused on request before task: Add The Parser" in out.splitlines()
    assert read_json(files / "end.json")["ended_on"] is None


# A stopped task reopened for the person.


HARNESSES = ("claude", "antigravity", "codex")
TITLE = "Add The Parser"
NEXT = "Add The Printer"


def jsonl(*events):
    return "".join(json.dumps(event) + "\n" for event in events)


def left_id(runner, harness, message, ran_to_end=True, status=0, interrupted=False):
    """What a headless session on `harness` leaves when its print names its id: Claude Code's plain
    print, whose id the runner chose, Antigravity's stream-json events naming `conversation-1`, and
    Codex's JSONL events naming `thread-1`, with its last message in the `-o` file."""
    said = f"Working on the task.\n\n{message}\n" if message else ""
    if harness == "claude":
        return runner.SessionPrint(status, ran_to_end, said, None, interrupted)
    if harness == "antigravity":
        events = [{"event": "init", "conversation_id": "conversation-1"}]
        if ran_to_end:
            events.append({"event": "result", "result": {"conversation_id": "conversation-1", "response": said}})
        return runner.SessionPrint(status, ran_to_end, jsonl(*events), None, interrupted)
    events = [{"type": "thread.started", "thread_id": "thread-1"}]
    if ran_to_end:
        events.append({"type": "item.completed", "item": {"type": "agent_message", "text": said}})
    return runner.SessionPrint(status, ran_to_end, jsonl(*events), said if ran_to_end else None, interrupted)


class Reopen:
    """The task run over the tasks given, each headless session's print scripted, every session the
    run reopens for the person recorded with its line, its values, and the progress file as it
    stood when the session was started, the person leaving it at once; the person completes the task
    in it when `completes` says so, its section taken out of the task list and its commit counted."""

    def __init__(self, runner, monkeypatch, root, files, capsys):
        self.runner = runner
        self.monkeypatch = monkeypatch
        self.root = root
        self.files = files
        self.capsys = capsys
        self.progress = files / "progress.json"
        self.sessions = files / "sessions.json"

    def write_tasks(self, titles):
        body = "".join(f"## {title}\n\nWork on it.\n\n---\n\n" for title in titles)
        (self.root / MISSION / "TASKS_TODO.md").write_text("# TASKS TODO\n\n" + body, encoding="utf-8")

    def run(self, prints, harness="claude", tasks=(TITLE,), completes=False, answer=None, progress=True, handed=None):
        self.write_tasks(tasks)
        for path in self.files.iterdir():
            path.unlink()
        scripted = list(prints)
        self.headless_saw = []
        self.resumed = []
        left = list(tasks)

        def headless(line, values, run_dir, kept=None):
            self.headless_saw.append(self.standing())
            printed = scripted.pop(0)
            if printed.output.count("Task completed."):
                left.remove(values["GURITA_TASK_TITLE"])
                self.write_tasks(left)
            return printed

        def reopened(line, values):
            self.resumed.append((line, dict(values), self.standing()))
            return Process()

        def committed(reached, title):
            if not completes:
                return False
            if title in left:
                left.remove(title)
                self.write_tasks(left)
            return True

        ids = iter(f"session-{number}" for number in range(1, 10))
        self.monkeypatch.setattr(self.runner, "new_session_id", lambda: next(ids))
        self.monkeypatch.setattr(self.runner, "run_task_session", headless)
        self.monkeypatch.setattr(self.runner, "start_resumed_session", reopened)
        self.monkeypatch.setattr(self.runner, "completion_committed", committed)
        self.monkeypatch.setattr(self.runner, "read_answer", lambda: answer)
        arguments = ["--default", harness, "opus", "high", "--end-file", str(self.files / "end.json")]
        arguments += ["--session-file", str(self.sessions)]
        if progress:
            arguments += ["--progress-file", str(handed or self.progress)]
        status = self.runner.main(["loop", "--mission", MISSION, *arguments])
        assert not scripted, "every scripted session ran"
        return status, untimed(self.capsys.readouterr().out)

    def standing(self):
        """The progress file's text as it stands now, None when none stands."""
        return self.progress.read_text(encoding="utf-8") if self.progress.exists() else None

    @property
    def seen(self):
        """The progress file as each reopened session found it at its start, parsed."""
        return [None if text is None else json.loads(text) for _, _, text in self.resumed]


@pytest.fixture
def reopen(runner, monkeypatch, tmp_path, files, fixed_lines_file, capsys):
    real_popen = runner.subprocess.Popen

    def only_git(args, *rest, **kwargs):
        if isinstance(args, (list, tuple)) and args and args[0] == "git":
            return real_popen(args, *rest, **kwargs)
        raise AssertionError(f"a test started a process other than git: {args!r}")

    monkeypatch.setattr(runner.subprocess, "Popen", only_git)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    monkeypatch.setenv("GIT_CEILING_DIRECTORIES", str(tmp_path))
    root = tmp_path / "project"
    (root / MISSION).mkdir(parents=True)
    monkeypatch.chdir(root)
    return Reopen(runner, monkeypatch, root, files, capsys)


@pytest.mark.parametrize("harness", HARNESSES)
def test_a_reopened_task_stands_in_the_progress_file_until_the_person_leaves_it(runner, reopen, files, harness):
    status, out = reopen.run([left_id(runner, harness, STOP_LINE)], harness=harness)
    assert status == 1, out
    assert f"Task session ended on: {STOP_LINE}" in out.splitlines()
    assert reopen.seen == [{"title": TITLE, "harness": harness, "ended_on": STOP_LINE}]
    assert len(reopen.resumed[0][2].splitlines()) == 1, "one JSON object on one line"
    assert not reopen.progress.exists(), "taken back when the task ended"
    assert read_json(files / "end.json")["ended_on"] == STOP_LINE
    assert sorted(path.name for path in files.iterdir()) == ["end.json", "sessions.json"], "nothing left beside"


@pytest.mark.parametrize("harness", HARNESSES)
def test_a_task_completed_in_its_reopened_session_is_taken_back_before_the_next_task(runner, reopen, harness):
    prints = [left_id(runner, harness, STOP_LINE), left_id(runner, harness, SUCCESS_LINE)]
    status, out = reopen.run(prints, harness=harness, tasks=(TITLE, NEXT), completes=True)
    assert status == 0, out
    assert f"Task completed by the commit: Task-completion: {TITLE}" in out.splitlines()
    assert reopen.seen == [{"title": TITLE, "harness": harness, "ended_on": STOP_LINE}]
    assert reopen.headless_saw == [None, None], "no task's headless session finds it standing"
    assert not reopen.progress.exists()


@pytest.mark.parametrize("harness", HARNESSES)
def test_a_reopened_task_after_its_headless_retry_names_the_retry_s_line(runner, reopen, harness):
    status, out = reopen.run([left_id(runner, harness, NO_FIXED_LINE), left_id(runner, harness, STOP_LINE)], harness=harness)
    assert status == 1, out
    assert f"Headless retry ended on: {STOP_LINE}" in out.splitlines()
    assert reopen.seen == [{"title": TITLE, "harness": harness, "ended_on": STOP_LINE}]
    assert not reopen.progress.exists()


@pytest.mark.parametrize("harness", HARNESSES)
def test_an_interrupted_task_opened_at_the_question_names_its_ended_early_line(runner, reopen, harness):
    cut = left_id(runner, harness, "", ran_to_end=False, status=130, interrupted=True)
    status, out = reopen.run([cut], harness=harness, answer="o")
    assert status == 1, out
    assert "Answered: open the session interactively." in out.splitlines()
    ended = "Task session ended early, its shell exiting with status 130"
    assert reopen.seen == [{"title": TITLE, "harness": harness, "ended_on": ended}]
    assert not reopen.progress.exists()


@pytest.mark.parametrize("harness", HARNESSES)
def test_without_the_option_a_reopened_task_writes_nothing_new_and_changes_nothing_else(runner, reopen, files, harness):
    prints = [left_id(runner, harness, NO_FIXED_LINE), left_id(runner, harness, STOP_LINE)]
    with_it = reopen.run(prints, harness=harness)
    with_sessions, with_resumed = reopen.sessions.read_text(encoding="utf-8"), reopen.resumed
    assert reopen.seen == [{"title": TITLE, "harness": harness, "ended_on": STOP_LINE}]
    prints = [left_id(runner, harness, NO_FIXED_LINE), left_id(runner, harness, STOP_LINE)]
    without_it = reopen.run(prints, harness=harness, progress=False)
    assert without_it == with_it, "the terminal's print is the same"
    assert reopen.seen == [None]
    assert reopen.sessions.read_text(encoding="utf-8") == with_sessions, "the session file is the same"

    def resume(resumed):
        line, values, _ = resumed[0]
        hook_dir = values.get("GURITA_TURN_MARKER", "")
        run_dir = hook_dir.rsplit("/", 1)[0]
        return line.replace(run_dir, "<run dir>"), {key: value.replace(run_dir, "<run dir>") for key, value in values.items()}

    assert resume(reopen.resumed) == resume(with_resumed), "the resume's line and values are the same"
    assert sorted(path.name for path in files.iterdir()) == ["end.json", "sessions.json"]
    assert list(read_json(files / "end.json")) == TODAYS_FIELDS


def test_a_progress_file_that_cannot_be_written_changes_nothing_the_terminal_shows_on_a_task_run(runner, reopen, tmp_path):
    prints = [left_id(runner, "claude", STOP_LINE)]
    without_it = reopen.run(prints, progress=False)
    prints = [left_id(runner, "claude", STOP_LINE)]
    missing = tmp_path / "missing" / "progress.json"
    assert reopen.run(prints, handed=missing) == without_it
    assert len(reopen.resumed) == 1, "the session was reopened all the same"
    assert not missing.parent.exists()


# Auto-assign and a refusal.


def run_assign(runner, monkeypatch, tmp_path, files, output, progress=True):
    monkeypatch.setattr(runner, "run_assign_session", lambda line, run_dir: runner.AssignPrint(0, "0\n", output))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    for path in files.iterdir():
        path.unlink()
    handed = ["--end-file", str(files / "end.json")]
    handed += ["--progress-file", str(files / "progress.json")] if progress else []
    return runner.main(
        ["assign", "--line", ASSIGN_LINE, "--title", "Add The Parser", *ENABLED, "--result-file", str(tmp_path / "r.json"), *handed]
    )


@pytest.mark.parametrize(
    "output, outcome",
    [
        ('Task assignment: {"title": "Add The Parser", "harness": "claude", "model": "opus", "effort": "high"}\n', "finished"),
        ("I could not decide.\n", "stopped"),
    ],
)
def test_an_assign_run_names_no_line_and_writes_no_progress_file(runner, monkeypatch, tmp_path, files, capsys, output, outcome):
    status = run_assign(runner, monkeypatch, tmp_path, files, output)
    with_it = capsys.readouterr().out
    assert status == (0 if outcome == "finished" else 1)
    assert read_json(files / "end.json") == {"outcome": outcome, "line": None, "total": None, "skill": None, "ended_on": None}
    assert [path.name for path in files.iterdir()] == ["end.json"]
    run_assign(runner, monkeypatch, tmp_path, files, output, progress=False)
    assert capsys.readouterr().out == with_it
    assert list(read_json(files / "end.json")) == TODAYS_FIELDS


def test_a_refused_run_handed_the_option_names_no_line(runner, files, capsys):
    status = runner.main(
        ["loop", "--mission", MISSION, "--default", "claude", "", "high", "--end-file", str(files / "end.json"), "--progress-file", str(files / "progress.json")]
    )
    assert status == 1
    assert capsys.readouterr().err.startswith("Error: ")
    assert read_json(files / "end.json") == {"outcome": "stopped", "line": None, "total": None, "skill": None, "ended_on": None}


# The help and the docstring.


@pytest.mark.parametrize("command", ["chain", "loop", "assign"])
def test_every_command_s_help_lists_the_progress_file(runner, capsys, command):
    with pytest.raises(SystemExit):
        runner.main([command, "--help"])
    assert "--progress-file FILE" in capsys.readouterr().out


def test_the_module_docstring_gives_the_option_in_every_usage_line_and_both_forms(runner):
    doc = runner.__doc__
    for command in ("chain", "loop", "assign"):
        usage = next(line for line in doc.splitlines() if line.strip().startswith(f"runner.py {command} "))
        assert "[--progress-file FILE]" in usage
    assert '"skill": SKILL or null, "ended_on": TEXT or null}' in doc
    assert '{"line": N, "total": M, "skill": SKILL or null}' in doc
    assert '{"title": TITLE, "harness": HARNESS, "ended_on": TEXT or null}' in doc
