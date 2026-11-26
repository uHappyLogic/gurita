"""The interactive resume of a stopped task in the task run, `runner.py loop`: when a task's
headless session ends on anything but `Task completed.`, the runner reopens that same session as
an interactive one by the id it left (`claude --resume <uuid>`, `agy --conversation <id>`, or
`codex resume <thread_id>`, under the task's model and effort), as a foreground child of the run's
own terminal the way a chain runs an interactive line, its environment holding the task's record
with `GURITA_RESUME` set to `person`. It records `HEAD` each time it reaches a task and, once the
reopened session's process has exited, judges the task by one thing, a commit whose subject is
exactly `Task-completion: <Task Title>` made after that `HEAD`: with it the run goes on headless
with the next task, and without it the run stops, whatever the session did to `TASKS_TODO.md`, a
commit made under the same title earlier in the run not counting. A stopped session that left no
id is not reopened, retried, or started afresh: the run stops on a notice naming the task, its
harness, model, and effort, and that no session id was left.

No real CLI is run. The driver is run through `runner.main` with the function that starts a
task's headless session, `run_task_session`, and the one that opens the interactive session,
`run_resumed_session`, replaced by stubs returning the prints and exits a real session would and
leaving the task-list and log states it would; the log is a real git repository under `tmp_path`,
the working directory the runner is started in and reads `HEAD` and the commits made after it
from, and every process start but git's is refused. The resume's own functions are driven with
`subprocess.Popen` replaced by a stand-in recording what it was started with."""

import json
import os
import subprocess

import pytest

COMPLETED = "Task completed."
NO_MATCH = "No task matches the given name."
NO_OP = "No task completed — no file changed."
SCOPE_CLOSED = "Scope gate closed — the scope is held or could not be checked."

MISSION = "mission_sample/"
TASK_LIST = "mission_sample/TASKS_TODO.md"

ASSIGNMENTS = {
    "claude": ("claude", "opus", "high"),
    "antigravity": ("antigravity", "claude-opus-5-5", "high"),
    "codex": ("codex", "gpt-6-luna", "high"),
}
# The interactive line reopening the first task session of a run on each harness.
RESUME_LINES = {
    "claude": "claude --resume session-1 --model opus --effort high",
    "antigravity": "agy --conversation conversation-1 --model claude-opus-5-5 --effort high",
    "codex": "codex resume thread-1 -m gpt-6-luna -c model_reasoning_effort=high",
}
HEADLESS_HEADS = {"claude": "claude -p ", "antigravity": "agy -p ", "codex": "codex exec "}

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


def remove_task(title, added=()):
    """Take the task's section out of the list, adding the sections of any tasks named to follow."""
    with open(TASK_LIST, encoding="utf-8") as handle:
        text = handle.read()
    assert section(title) in text
    text = text.replace(section(title), "", 1) + "".join(section(name) for name in added)
    with open(TASK_LIST, "w", encoding="utf-8") as handle:
        handle.write(text)


def commit(subject):
    git("add", "-A")
    git("commit", "-q", "--allow-empty", "-m", subject)


def subjects():
    return git("log", "--format=%s").splitlines()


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
    """Start the project's history: the given tasks committed as derived, after any commits named
    to stand before the run."""

    def start(*titles, before=()):
        write_tasks(*titles)
        commit(f"Task-derivation: {MISSION}")
        for subject in before:
            commit(subject)

    return start


@pytest.fixture(autouse=True)
def chosen_ids(runner, monkeypatch):
    """The ids the runner chooses for Claude Code sessions, `session-1`, `session-2`, ... in order."""
    chosen = []

    def choose():
        chosen.append(f"session-{len(chosen) + 1}")
        return chosen[-1]

    monkeypatch.setattr(runner, "new_session_id", choose)
    return chosen


def jsonl(*events):
    return "".join(json.dumps(event) + "\n" for event in events)


class Ending:
    """How one headless task session ends: the message it ends on, whether it ran to its end and
    its shell's status, whether its print names an id, and what it leaves in the task list and
    the log (completing the task as the complete-task skill does, its section out and its
    `Task-completion:` commit made, the tasks named to follow it added; or one commit of the
    subject given)."""

    def __init__(self, message, ran_to_end=True, status=0, leaves_id=True, completes=False, added=(), commits=None):
        self.message = message
        self.ran_to_end = ran_to_end
        self.status = status
        self.leaves_id = leaves_id
        self.completes = completes
        self.added = added
        self.commits = commits


def completed(added=()):
    return Ending(COMPLETED, completes=True, added=added)


def stopped(message=NO_MATCH, **kwargs):
    return Ending(message, **kwargs)


def left_print(runner, harness, number, ending):
    """What a session on `harness` that ended as `ending` leaves, its id numbered `number`: Claude
    Code's plain print, Antigravity's stream-json events, and Codex's JSONL events with its last
    message in the `-o` file, a session whose print names no id leaving its message alone."""
    said = f"Working on the task.\n\n{ending.message}" if ending.message else ""
    if harness == "claude" or not ending.leaves_id:
        return runner.SessionPrint(ending.status, ending.ran_to_end, said + "\n" if said else "", None)
    if harness == "antigravity":
        conversation = f"conversation-{number}"
        events = [{"event": "init", "conversation_id": conversation}]
        if ending.ran_to_end:
            events.append({"event": "result", "result": {"conversation_id": conversation, "response": said}})
        return runner.SessionPrint(ending.status, ending.ran_to_end, jsonl(*events), None)
    events = [{"type": "thread.started", "thread_id": f"thread-{number}"}]
    if ending.ran_to_end:
        events.append({"type": "item.completed", "item": {"type": "agent_message", "text": said}})
    return runner.SessionPrint(ending.status, ending.ran_to_end, jsonl(*events), said if ending.ran_to_end else None)


class Headless:
    """A stand-in for `run_task_session`: records each headless session's line and values and, by
    call, leaves what its scripted `Ending` says in the task list and the log and returns the print
    a real session on the task's harness would."""

    def __init__(self, runner, endings):
        self.runner = runner
        self.endings = list(endings)
        self.calls = []

    def __call__(self, line, values, run_dir):
        assert os.path.isdir(run_dir)
        self.calls.append((line, values))
        ending = self.endings.pop(0)
        title = values["GURITA_TASK_TITLE"]
        if ending.completes:
            remove_task(title, ending.added)
            commit(f"Task-completion: {title}")
        elif ending.commits is not None:
            remove_task(title)
            commit(ending.commits)
        return left_print(self.runner, values["GURITA_HARNESS"], len(self.calls), ending)

    @property
    def titles(self):
        return [values["GURITA_TASK_TITLE"] for _, values in self.calls]


def complete(title):
    """The person completes the task in the reopened session: its section out, its commit made."""
    remove_task(title)
    commit(f"Task-completion: {title}")


def leave(title):
    """The person leaves the reopened session having done nothing."""


class Resumed:
    """A stand-in for `run_resumed_session`: records each reopened session's line, values, and run
    directory, does to the task list and the log what its scripted action does, and returns its
    scripted exit status."""

    def __init__(self, actions, statuses=None):
        self.actions = list(actions)
        self.statuses = list(statuses or [0] * len(self.actions))
        self.calls = []

    def __call__(self, line, values, run_dir):
        assert os.path.isdir(run_dir)
        self.calls.append((line, values, run_dir))
        self.actions.pop(0)(values["GURITA_TASK_TITLE"])
        return self.statuses.pop(0)

    @property
    def lines(self):
        return [line for line, _, _ in self.calls]


def stub(runner, monkeypatch, endings, actions=(), statuses=None):
    headless = Headless(runner, endings)
    resumed = Resumed(actions, statuses)
    monkeypatch.setattr(runner, "run_task_session", headless)
    monkeypatch.setattr(runner, "run_resumed_session", resumed)
    return headless, resumed


def run_loop(runner, capsys, extra):
    status = runner.main(["loop", "--mission", MISSION, *extra])
    return status, capsys.readouterr().out


def default(harness):
    return ["--default", *ASSIGNMENTS[harness]]


def left_without_commit(title):
    return (
        f"\nLoop stopped after task: {title}\n"
        f"No commit Task-completion: {title} was made after the run reached it.\n"
    )


# Reopening a stopped session and going on.


@pytest.mark.parametrize("harness", ["claude", "antigravity", "codex"])
def test_each_harness_reopens_the_stopped_session_by_its_id_and_goes_on_headless_after_its_completion_commit(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], [complete])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert resumed.lines == [RESUME_LINES[harness]]
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert all(line.startswith(HEADLESS_HEADS[harness]) for line, _ in headless.calls)
    assert all("GURITA_RESUME" not in values for _, values in headless.calls)
    session_id = RESUME_LINES[harness].split()[2]
    assert (
        f"Task session ended on: {NO_MATCH}\n"
        f"Task session id: {session_id}\n"
        f"Task session reopened for you by its id: {session_id}\n"
        "The run goes on once you leave it only if the commit Task-completion: Add the Parser was made.\n"
        "Reopened session ended, its shell exiting with status 0\n"
        "Task completed by the commit: Task-completion: Add the Parser\n"
        "\nTask: Write the README\n"
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")
    assert subjects()[:2] == ["Task-completion: Write the README", "Task-completion: Add the Parser"]
    assert git("status", "--porcelain") == ""


def test_the_reopened_session_holds_the_task_record_with_the_resume_marked_as_the_persons(
    runner, capsys, monkeypatch, started
):
    monkeypatch.setenv("GURITA_RESUME", "headless")
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [stopped()], [complete])
    status, _ = run_loop(runner, capsys, ["--task", "Add the Parser", "codex", "gpt-6-luna", "xhigh", "auto-assign"])
    assert status == 0
    record = {
        "GURITA_PATH": MISSION,
        "GURITA_TASK_TITLE": "Add the Parser",
        "GURITA_HARNESS": "codex",
        "GURITA_MODEL": "gpt-6-luna",
        "GURITA_EFFORT": "xhigh",
        "GURITA_SOURCE": "auto-assign",
    }
    ((_, values),) = headless.calls
    assert values == record
    ((line, values, _),) = resumed.calls
    assert line == "codex resume thread-1 -m gpt-6-luna -c model_reasoning_effort=xhigh"
    assert values == {**record, "GURITA_RESUME": "person"}


@pytest.mark.parametrize(
    "ending",
    [
        stopped(NO_OP),
        stopped(NO_MATCH),
        stopped(SCOPE_CLOSED),
        stopped("I could not finish the task."),
        stopped(""),
        stopped(COMPLETED, ran_to_end=False, status=130),
        stopped(NO_MATCH, ran_to_end=False, status=1),
    ],
    ids=["no-op line", "stop line", "scope gate line", "no fixed line", "empty print", "interrupted", "ended early"],
)
@pytest.mark.parametrize("harness", ["claude", "antigravity", "codex"])
def test_any_ending_but_task_completed_reopens_the_session(runner, capsys, monkeypatch, started, harness, ending):
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [ending], [complete])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert len(headless.calls) == 1
    assert resumed.lines == [RESUME_LINES[harness]]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 1\n")


@pytest.mark.parametrize("status", [0, 1, 130])
def test_the_reopened_session_is_judged_by_the_commit_alone_never_by_its_exit(
    runner, capsys, monkeypatch, started, status
):
    started("Add the Parser", "Write the README")
    _, resumed = stub(runner, monkeypatch, [stopped(), completed()], [complete], [status])
    code, out = run_loop(runner, capsys, default("claude"))
    assert code == 0
    assert f"Reopened session ended, its shell exiting with status {status}\n" in out
    assert out.endswith("Tasks completed: 2\n")


def split(title):
    """The person splits the task in the reopened session: its section out, two tasks added in its
    place, committed as a submission."""
    remove_task(title, ["Lex Input", "Parse Tokens"])
    commit("Task-submission: Lex Input")


def drop_uncommitted(title):
    """The person takes the task's section out of the list and commits nothing."""
    remove_task(title)


def committed_as(subject):
    def action(title):
        remove_task(title)
        commit(subject)

    return action


@pytest.mark.parametrize(
    "action",
    [
        leave,
        drop_uncommitted,
        split,
        committed_as("Task-completion: add the parser"),
        committed_as("Task-completion: Add the Parser (part one)"),
        committed_as("Task-completion: Write the README"),
        committed_as("Answer: Add the Parser"),
    ],
    ids=[
        "left as it was",
        "section out, nothing committed",
        "split and submitted",
        "title in another case",
        "title with more after it",
        "another task's title",
        "another subject",
    ],
)
def test_without_the_completion_commit_the_run_stops_whatever_the_session_did_to_the_task_list(
    runner, capsys, monkeypatch, started, action
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [stopped()], [action])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 1
    assert headless.titles == ["Add the Parser"]
    assert len(resumed.calls) == 1
    assert out.endswith(left_without_commit("Add the Parser") + "Tasks completed: 0\n")


def test_a_completion_commit_made_earlier_in_the_run_or_before_it_does_not_count(runner, capsys, monkeypatch, started):
    started("Add the Parser", before=["Task-completion: Add the Parser"])
    headless, resumed = stub(runner, monkeypatch, [completed(added=["Add the Parser"]), stopped()], [leave])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 1
    assert headless.titles == ["Add the Parser", "Add the Parser"]
    assert resumed.lines == ["claude --resume session-2 --model opus --effort high"]
    assert subjects().count("Task-completion: Add the Parser") == 2
    assert out.endswith(left_without_commit("Add the Parser") + "Tasks completed: 1\n")


def test_a_completion_commit_the_task_s_own_headless_session_made_counts(runner, capsys, monkeypatch, started):
    started("Add the Parser", "Write the README")
    cut_off = stopped("", ran_to_end=False, status=130, commits="Task-completion: Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [cut_off, completed()], [leave])
    status, out = run_loop(runner, capsys, default("antigravity"))
    assert status == 0
    assert resumed.lines == [RESUME_LINES["antigravity"]]
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


def test_head_is_recorded_each_time_the_run_reaches_a_task(runner, capsys, monkeypatch, started):
    started("Add the Parser", "Write the README")
    recorded = []
    current_head = runner.current_head

    def record():
        recorded.append(current_head())
        return recorded[-1]

    monkeypatch.setattr(runner, "current_head", record)
    heads = []

    def head_then_complete(title):
        heads.append(git("rev-parse", "HEAD").strip())
        complete(title)

    headless, _ = stub(runner, monkeypatch, [completed(), stopped()], [head_then_complete])
    status, _ = run_loop(runner, capsys, default("codex"))
    assert status == 0
    log = git("log", "--format=%H").split()
    assert recorded == [log[2], log[1]]
    assert heads == [log[1]]


# A stopped session that left no id.


@pytest.mark.parametrize(
    "harness, ending",
    [
        ("antigravity", stopped("", leaves_id=False)),
        ("antigravity", stopped('Error: the model has no "xhigh" effort', leaves_id=False)),
        ("codex", stopped("", leaves_id=False)),
        ("codex", stopped("", ran_to_end=False, status=1, leaves_id=False)),
    ],
    ids=["agy empty print", "agy refused the values", "codex empty print", "codex ended early"],
)
def test_a_stopped_session_that_left_no_id_is_not_reopened_retried_or_started_afresh(
    runner, capsys, monkeypatch, started, harness, ending
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [ending])
    status, out = run_loop(runner, capsys, default(harness))
    harness_name, model, effort = ASSIGNMENTS[harness]
    assert status == 1
    assert headless.titles == ["Add the Parser"]
    assert resumed.calls == []
    assert out.endswith(
        "Task session id: none left\n"
        "\nLoop stopped after task: Add the Parser\n"
        "It did not end on Task completed.\n"
        f"No session id was left by its session on {harness_name}, {model}, {effort}, so it is not reopened.\n"
        "Tasks completed: 0\n"
    )


# The resume's own functions.


@pytest.mark.parametrize(
    "assignment, session_id, line",
    [
        (("claude", "opus", "xhigh"), "S-1", "claude --resume S-1 --model opus --effort xhigh"),
        (("antigravity", "claude-opus-5-5", "high"), "c-1", "agy --conversation c-1 --model claude-opus-5-5 --effort high"),
        (("codex", "gpt-6-luna", "high"), "t-1", "codex resume t-1 -m gpt-6-luna -c model_reasoning_effort=high"),
        (("claude", "a b", "it's"), "an id", "claude --resume 'an id' --model 'a b' --effort 'it'\"'\"'s'"),
        (("codex", "gpt 6", "x y"), "t 1", "codex resume 't 1' -m 'gpt 6' -c 'model_reasoning_effort=x y'"),
    ],
)
def test_the_resume_line_reopens_the_session_by_its_id_under_the_task_s_values_shell_quoted(
    runner, assignment, session_id, line
):
    assert runner.resume_line(runner.Assignment(*assignment, "pick"), session_id) == line


def test_the_reopened_session_runs_its_line_as_written_in_the_run_s_terminal_and_is_waited_on_until_it_exits(
    runner, monkeypatch, tmp_path
):
    monkeypatch.setenv("GURITA_RESUME", "headless")
    started = []
    waits = []

    class Process:
        def __init__(self, argv, **kwargs):
            started.append((argv, kwargs))

        def wait(self, *args, **kwargs):
            waits.append(args)
            if len(waits) == 1:
                raise KeyboardInterrupt
            return 3

    monkeypatch.setattr(runner.subprocess, "Popen", Process)
    line = "claude --resume S-1 --model opus --effort high"
    values = {"GURITA_PATH": "m/", "GURITA_TASK_TITLE": "Add the Parser", "GURITA_RESUME": "person"}
    assert runner.run_resumed_session(line, values, str(tmp_path)) == 3
    ((argv, kwargs),) = started
    assert set(kwargs) == {"env"}
    assert {name: value for name, value in kwargs["env"].items() if name in values} == values
    assert argv[:-2] == runner.session_shell(kwargs["env"]) and argv[-2] == "-c"
    rows = argv[-1].splitlines()
    assert line in rows
    assert rows[rows.index(line) - 1] == "printf '%s\\n' " + "'Step 1 of 1: claude --resume S-1 --model opus --effort high'"
    assert not any("| command tee" in row or " check " in row for row in rows)
    assert len(waits) == 2


def test_the_reopened_session_runs_in_a_run_directory_of_its_own_removed_once_it_ended(runner, monkeypatch):
    seen = []

    def reopen(line, values, run_dir):
        assert os.path.isdir(run_dir)
        seen.append((line, values, run_dir))
        return 0

    monkeypatch.setattr(runner, "run_resumed_session", reopen)
    chosen = runner.Assignment("antigravity", "claude-opus-5-5", "high", "default")
    assert runner.resume_task("m/", "Add the Parser", chosen, "c-1") == 0
    ((line, values, run_dir),) = seen
    assert line == "agy --conversation c-1 --model claude-opus-5-5 --effort high"
    assert values["GURITA_RESUME"] == "person" and values["GURITA_SOURCE"] == "default"
    assert not os.path.exists(run_dir)


def test_head_and_the_commits_after_it_are_read_from_git_where_the_runner_was_started(
    runner, monkeypatch, project, tmp_path
):
    assert runner.current_head() is None
    write_tasks("Add the Parser")
    commit("Task-completion: Add the Parser")
    first = git("rev-parse", "HEAD").strip()
    assert runner.current_head() == first
    assert not runner.completion_committed(first, "Add the Parser")
    commit("Task-completion: Add the Parser")
    assert runner.completion_committed(first, "Add the Parser")
    assert not runner.completion_committed(git("rev-parse", "HEAD").strip(), "Add the Parser")
    assert not runner.completion_committed(None, "Add the Parser")
    elsewhere = tmp_path / "elsewhere"
    elsewhere.mkdir()
    monkeypatch.chdir(elsewhere)
    assert runner.current_head() is None
    assert not runner.completion_committed(first, "Add the Parser")
