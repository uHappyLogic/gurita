"""The task run, `runner.py loop`: handed one `--task` group per task (its title, harness, model,
effort, and source) and one `--default` group, it re-reads the top remaining heading before each
task, a title in the handed set taking its assignment, any other title the default, and a task
left with neither stopping the run before anything runs for it. Each task's headless line is
composed from its harness, model, and effort alone, closed by what makes its session leave an id
the runner can reopen it by, and runs in a fresh session whose environment holds the mission path,
the task title, and the record the commit tool writes; the run reads the session's id, the line
its check reads, and whether an interrupt of the run's terminal ended it from what the session
left, goes on on `Task completed.`, first resumes once headless a stopped session that left an id
and ended on no fixed line, reopens a stopped session that left an id for the person, and ends
when no heading remains.

No test starts a shell session: the driver is run through `runner.main` with the one function
that would start a task's session, `run_task_session`, replaced by a stub returning each harness's
print in the form the hands-on checks recorded in the mission's `requirements.md` (Claude Code's
plain print; Antigravity's stream-json events opening on `{"event":"init","conversation_id":...}`;
Codex's JSONL events opening on `{"type":"thread.started","thread_id":...}`, its last message in
the `-o` file), the one that would start a stopped session reopened for the person,
`start_resumed_session`, by a recorder returning a process the person has already left with no
commit made, the runner's git reads by a stub that reads nothing, and `subprocess.Popen`
refused outright; the session function itself is driven with `subprocess.Popen` replaced by a
stand-in that records what it was started with, leaves the run-local files a real session would,
its line's recorded status among them, and exits with the status a real shell would, an interrupt
reaching the runner while it waits as scripted. A session's headless retry is run through the same
stub, returning the harness's print for a session that ended on a stop line. What the retry and the
reopened session leave and how the run reads them, and the question an interrupted session leads
to, are tested in `test_runner_resume.py`."""

import json
import os
import shlex
import uuid

import pytest

from timed_lines import FIXED_MOMENT, untimed

CLAUDE_XHIGH = (
    'claude -p "/gurita:complete-task --mission ${GURITA_PATH} ${GURITA_TASK_TITLE}"'
    " --dangerously-skip-permissions --model opus --effort xhigh"
)
CLAUDE_HIGH = CLAUDE_XHIGH.replace("xhigh", "high")
AGY_HIGH = (
    'agy -p "/gurita:complete-task --mission ${GURITA_PATH} ${GURITA_TASK_TITLE}"'
    " --dangerously-skip-permissions --model claude-opus-5-5 --effort high"
)
CODEX_HIGH = (
    "codex exec '$gurita:complete-task --mission '\"${GURITA_PATH}\"' '\"${GURITA_TASK_TITLE}\"''"
    " --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high"
)

# A session's run directory as the stub records it in a line.
RUN_DIR = "<run dir>"
AGY_STREAM = f"{AGY_HIGH} --output-format stream-json"
CODEX_JSON = f"{CODEX_HIGH} --json -o {RUN_DIR}/last-message.txt"

COMPLETED = "Task completed."
NO_MATCH = "No task matches the given name."
NO_OP = "No task completed — no file changed."

DEFAULT = ["--default", "claude", "opus", "high"]


def claude(line, session_id):
    return f"{line} --session-id {session_id}"


def task_list(*titles):
    sections = "".join(f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n" for title in titles)
    return "# TASKS TODO\n\n" + sections


def handed(title, harness="claude", model="opus", effort="xhigh", source="pick"):
    return ["--task", title, harness, model, effort, source]


def jsonl(*events):
    return "".join(json.dumps(event) + "\n" for event in events)


def agy_print(conversation_id, response):
    """Antigravity's `--output-format stream-json` print: the `init` event naming the conversation,
    a `step_update`, and the terminal `result` event holding the response."""
    return jsonl(
        {"event": "init", "conversation_id": conversation_id},
        {"event": "step_update", "conversation_id": conversation_id, "step_type": "response"},
        {
            "event": "result",
            "result": {"conversation_id": conversation_id, "status": "SUCCESS", "response": response},
        },
    )


def codex_print(thread_id, message):
    """Codex's `exec --json` print: the `thread.started` event naming the thread, then the turn."""
    return jsonl(
        {"type": "thread.started", "thread_id": thread_id},
        {"type": "turn.started"},
        {"type": "item.completed", "item": {"id": "item_0", "type": "agent_message", "text": message}},
        {"type": "turn.completed", "usage": {"input_tokens": 1, "output_tokens": 1}},
    )


def harness_print(runner, harness, number, message):
    """What a session on `harness` that ended on `message` leaves, its id numbered `number`."""
    said = f"Working on the task.\n\n{message}"
    if harness == "antigravity":
        return runner.SessionPrint(0, True, agy_print(f"conversation-{number}", said), None)
    if harness == "codex":
        return runner.SessionPrint(0, True, codex_print(f"thread-{number}", said), said)
    return runner.SessionPrint(0, True, said + "\n", None)


@pytest.fixture
def mission(tmp_path):
    path = tmp_path / "mission_sample"
    path.mkdir()
    return path


@pytest.fixture(autouse=True)
def no_shell(runner, monkeypatch, fixed_lines_file):
    """Refuse every process start and point the runner at the fixture's fixed-line file."""

    def refuse(*args, **kwargs):
        raise AssertionError("a test started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "git_output", lambda arguments: None)


class Left:
    """The process of a reopened session the person has already left: it has exited with status 0."""

    pid = 1

    def wait(self, timeout=None):
        return 0


@pytest.fixture(autouse=True)
def reopened(runner, monkeypatch):
    """The lines of the stopped sessions the run reopened for the person, each left at once with
    no commit made."""
    lines = []

    def reopen(line, values):
        lines.append(line)
        return Left()

    monkeypatch.setattr(runner, "start_resumed_session", reopen)
    return lines


def reopened_and_left(title, session_id):
    """What the run prints after a stopped session's report when it reopens the session by its id
    and the person leaves it with no completion commit made, through to the run's last line: on
    every harness, each resume line giving the session an end-of-turn sign (Claude Code's and
    Antigravity's `Stop` hook, Codex's `notify` program), that the run closes the session at the
    end of the turn that completes the task, and that it goes on only with that commit should the
    person leave it first."""
    return (
        f"Task session reopened for you by its id: {session_id}\n"
        f"The run closes it itself at the end of the turn after which the commit Task-completion: {title} stands.\n"
        "If you leave it first, the run goes on only if that commit was made.\n"
        "Reopened session ended, its process exiting with status 0\n"
        f"\nLoop stopped after task: {title}\n"
        f"No commit Task-completion: {title} was made after the run reached it.\n"
        "Tasks completed: 0\n"
    )


def retried_on_a_stop_line(session_id):
    """What the run prints after the report of a stopped session that ended on no fixed line, as it
    resumes the session once headless by its id and the retry ends on a stop line."""
    return (
        f"No fixed line was read, so the session is resumed once headless by its id: {session_id}\n"
        f"Headless retry ended on: {NO_MATCH}\n"
    )


@pytest.fixture
def chosen_ids(runner, monkeypatch):
    """The ids the runner chooses for Claude Code sessions, made `session-1`, `session-2`, ... in
    the order it chooses them."""
    chosen = []

    def choose():
        chosen.append(f"session-{len(chosen) + 1}")
        return chosen[-1]

    monkeypatch.setattr(runner, "new_session_id", choose)
    return chosen


class Sessions:
    """A stand-in for `run_task_session`: records each session's line (its run directory written as
    `<run dir>`), environment values, and run directory, and returns the print a real session on
    the task's harness leaves, `harness_print`'s, its id numbered by the call. While its scripted
    results last it completes the task by taking its section out of the list when told it
    completed, adding any task named to follow it; `prints` may name, by call number, a print to
    return in place of the harness's own."""

    def __init__(self, runner, mission, results, add_after=None, prints=None):
        self.runner = runner
        self.mission = mission
        self.results = list(results)
        self.add_after = add_after or {}
        self.prints = prints or {}
        self.calls = []

    def __call__(self, line, values, run_dir, kept=None):
        assert os.path.isdir(run_dir)
        self.calls.append((line.replace(run_dir, RUN_DIR), values, run_dir))
        completed = self.results.pop(0)
        if completed:
            path = self.mission / "TASKS_TODO.md"
            text = path.read_text(encoding="utf-8")
            title = values["GURITA_TASK_TITLE"]
            section = f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n"
            assert section in text
            text = text.replace(section, "", 1)
            text += "".join(
                f"## {added}\n\nWork on {added.lower()}.\n\n---\n\n" for added in self.add_after.get(title, ())
            )
            path.write_text(text, encoding="utf-8")
        number = len(self.calls)
        if number in self.prints:
            return self.prints[number]
        return harness_print(self.runner, values["GURITA_HARNESS"], number, COMPLETED if completed else NO_MATCH)

    @property
    def lines(self):
        return [line for line, _, _ in self.calls]

    @property
    def titles(self):
        return [values["GURITA_TASK_TITLE"] for _, values, _ in self.calls]


def run_loop(runner, capsys, mission, extra=()):
    status = runner.main(["loop", "--mission", f"{mission}/", *extra])
    captured = capsys.readouterr()
    return status, untimed(captured.out), captured.err


# The composed line.


@pytest.mark.parametrize(
    "harness, model, effort, line",
    [
        ("claude", "opus", "xhigh", claude(CLAUDE_XHIGH, "S-1")),
        ("antigravity", "claude-opus-5-5", "high", AGY_STREAM),
        ("codex", "gpt-6-luna", "high", f"{CODEX_HIGH} --json -o /tmp/run/last-message.txt"),
    ],
)
def test_each_harness_line_is_composed_from_the_three_values_and_closed_by_its_id_flags(
    runner, harness, model, effort, line
):
    assert runner.task_line(runner.Assignment(harness, model, effort, "pick"), "S-1", "/tmp/run/last-message.txt") == line
    assert runner.line_kind(line) == runner.HEADLESS


@pytest.mark.parametrize(
    "harness, model, effort, shown",
    [
        (
            "claude",
            "opus",
            "xhigh",
            'claude -p "/gurita:complete-task --mission m/ Add the Parser" --dangerously-skip-permissions'
            " --model opus --effort xhigh --session-id S-1",
        ),
        (
            "antigravity",
            "claude-opus-5-5",
            "high",
            'agy -p "/gurita:complete-task --mission m/ Add the Parser" --dangerously-skip-permissions'
            " --model claude-opus-5-5 --effort high --output-format stream-json",
        ),
        (
            "codex",
            "gpt-6-luna",
            "high",
            "codex exec '$gurita:complete-task --mission '\"m/\"' '\"Add the Parser\"'' "
            "--dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high"
            " --json -o /tmp/run/last-message.txt",
        ),
    ],
)
def test_the_marker_of_a_composed_line_shows_the_mission_path_and_the_title(runner, harness, model, effort, shown):
    line = runner.task_line(runner.Assignment(harness, model, effort, "default"), "S-1", "/tmp/run/last-message.txt")
    values = {"GURITA_PATH": "m/", "GURITA_TASK_TITLE": "Add the Parser"}
    assert runner.step_marker(1, 1, line, values) == f"Step 1 of 1: {shown}"


def test_every_value_is_shell_quoted(runner):
    line = runner.task_line(runner.Assignment("claude", "a b", "it's", "pick"), "an id", "unused")
    assert line.endswith(" --model 'a b' --effort 'it'\"'\"'s' --session-id 'an id'")
    codex = runner.task_line(runner.Assignment("codex", "gpt 6", "x y", "pick"), None, "/tmp/a dir/last-message.txt")
    assert codex.endswith(" -m 'gpt 6' -c 'model_reasoning_effort=x y' --json -o '/tmp/a dir/last-message.txt'")


def test_a_claude_code_line_is_composed_only_with_the_id_the_runner_chose(runner):
    with pytest.raises(ValueError):
        runner.task_line(runner.Assignment("claude", "opus", "high", "pick"), None, "unused")


def test_the_runner_chooses_a_fresh_uuid_for_each_claude_code_session(runner):
    first, second = runner.new_session_id(), runner.new_session_id()
    assert first != second
    assert all(uuid.UUID(chosen).version == 4 and str(uuid.UUID(chosen)) == chosen for chosen in (first, second))


@pytest.mark.parametrize(
    "line, filled",
    [
        ("cd <path>", 'cd "${GURITA_PATH}"'),
        ('echo "<Task Title> done"', 'echo "${GURITA_TASK_TITLE} done"'),
        (
            "codex exec '$gurita:complete-task --mission <path> <Task Title>'",
            "codex exec '$gurita:complete-task --mission '\"${GURITA_PATH}\"' '\"${GURITA_TASK_TITLE}\"''",
        ),
        ('echo "it\\"s <path>" \'<path>\'', 'echo "it\\"s ${GURITA_PATH}" \'\'"${GURITA_PATH}"\'\''),
        ("echo \\'<path>", "echo \\'\"${GURITA_PATH}\""),
        ("echo <scope>", "echo <scope>"),
    ],
)
def test_placeholders_become_session_variable_references_suited_to_their_quoting(runner, line, filled):
    assert runner.fill_placeholders(line) == filled


# Reading a structured print.


@pytest.mark.parametrize(
    "harness, output, named",
    [
        ("antigravity", agy_print("c-1", COMPLETED), "c-1"),
        ("codex", codex_print("t-1", COMPLETED), "t-1"),
        ("antigravity", jsonl({"event": "init", "conversation_id": "c-1"}), "c-1"),
        ("codex", jsonl({"type": "thread.started", "thread_id": "t-1"}), "t-1"),
        ("antigravity", jsonl({"event": "init", "conversation_id": "c-1"}) + '{"event":"step_upd', "c-1"),
        ("codex", jsonl({"type": "thread.started", "thread_id": "t-1"}) + '{"type":"turn.sta', "t-1"),
        ("codex", "Reading additional input from stdin...\n" + codex_print("t-1", COMPLETED), "t-1"),
        ("antigravity", "", None),
        ("antigravity", "Error: the model has no such effort\n", None),
        ("antigravity", jsonl({"event": "init", "conversation_id": ""}), None),
        ("codex", jsonl({"type": "turn.started"}, {"type": "thread.started", "thread_id": "t-1"}), None),
        ("codex", '{"type":"thread.started","thr', None),
    ],
    ids=[
        "agy whole",
        "codex whole",
        "agy first event alone",
        "codex first event alone",
        "agy cut off mid second event",
        "codex cut off mid second event",
        "a line before the events",
        "empty",
        "no event",
        "blank id",
        "not in the first event",
        "first event cut off",
    ],
)
def test_the_id_is_read_from_the_first_event_of_the_print(runner, harness, output, named):
    assert runner.printed_session_id(harness, output) == named


def test_the_response_text_is_gathered_from_the_result_events_alone(runner):
    output = (
        "Task completed.\n"
        + jsonl({"event": "init", "conversation_id": "c-1"})
        + jsonl({"event": "step_update", "conversation_id": "c-1", "text": "Task completed."})
        + agy_print("c-1", f"Interim.\n\n{NO_MATCH}").split("\n", 2)[2]
    )
    assert runner.gathered_response(output) == f"Interim.\n\n{NO_MATCH}"
    assert runner.gathered_response(jsonl({"event": "init", "conversation_id": "c-1"})) == ""


# The task run's verdict.


@pytest.mark.parametrize(
    "ran_to_end, read, completed",
    [
        (True, COMPLETED, True),
        (True, NO_OP, False),
        (True, NO_MATCH, False),
        (True, "Scope gate closed — the scope is held or could not be checked.", False),
        (True, None, False),
        (False, COMPLETED, False),
        (False, None, False),
    ],
)
def test_only_a_session_ending_on_task_completed_goes_on(runner, ran_to_end, read, completed):
    assert runner.task_completed(ran_to_end, read) is completed


# One task's session.


class Shell:
    """A stand-in for the session shell: records its argv, its environment, and how it was
    waited on, and leaves in the run directory the progress record, the print, the last message,
    and the line's status record a real session would; its first `interrupts` waits are cut short
    by an interrupt reaching the runner, as one of the terminal does when the shell runs with no
    job control."""

    def __init__(
        self, runner, monkeypatch, run_dir, progress, output=None, last_message=None, status=0, line_status=None, interrupts=0
    ):
        self.started = []
        self.waits = []
        shell = self
        left = {"interrupts": interrupts}

        class Process:
            def __init__(self, argv, env=None):
                shell.started.append((argv, env))
                with open(os.path.join(run_dir, runner.PROGRESS_FILE), "w", encoding="utf-8") as handle:
                    handle.write(f"{progress}\n")
                if output is not None:
                    with open(runner.print_file(run_dir, 1), "w", encoding="utf-8") as handle:
                        handle.write(output)
                if last_message is not None:
                    with open(os.path.join(run_dir, runner.LAST_MESSAGE_FILE), "w", encoding="utf-8") as handle:
                        handle.write(last_message)
                if line_status is not None:
                    with open(os.path.join(run_dir, runner.LINE_STATUS_FILE), "w", encoding="utf-8") as handle:
                        handle.write(f"{line_status}\n")

            def wait(self, *args, **kwargs):
                shell.waits.append((args, kwargs))
                if left["interrupts"]:
                    left["interrupts"] -= 1
                    raise KeyboardInterrupt
                return status

        monkeypatch.setattr(runner.subprocess, "Popen", Process)


VALUES = {
    "GURITA_PATH": "m/",
    "GURITA_TASK_TITLE": "Add the Parser",
    "GURITA_HARNESS": "claude",
    "GURITA_MODEL": "opus",
    "GURITA_EFFORT": "xhigh",
    "GURITA_SOURCE": "pick",
}


def test_a_session_holds_the_values_tees_the_one_line_unchanged_and_is_waited_on_with_no_limit(
    runner, monkeypatch, tmp_path
):
    monkeypatch.setenv("GURITA_RESUME", "person")
    monkeypatch.setenv("GURITA_SOURCE", "auto-assign")
    shell = Shell(runner, monkeypatch, str(tmp_path), runner.END_MARK, f"Done.\n\n{COMPLETED}\n")
    line = claude(CLAUDE_XHIGH, "S-1")
    left = runner.run_task_session(line, VALUES, str(tmp_path))
    assert left == runner.SessionPrint(0, True, f"Done.\n\n{COMPLETED}\n", None)
    ((argv, env),) = shell.started
    assert {name: value for name, value in env.items() if name.startswith("GURITA_")} == VALUES
    rows = argv[-1].splitlines()
    opening = rows.index("{")
    assert rows[opening + 1] == line
    assert rows[opening + 2] == f"}} | command tee {runner.print_file(str(tmp_path), 1)}"
    assert rows[opening + 3] == f"printf '%s\\n' \"$?\" >| {shlex.quote(str(tmp_path / 'line-status'))}"
    assert rows[opening - 1].startswith("printf '%s\\n' 'Step 1 of 1: ")
    assert not any(" check " in row for row in rows)
    assert shell.waits == [((), {})]


def test_a_session_returns_its_structured_print_and_its_last_message_as_written(runner, monkeypatch, tmp_path):
    output = codex_print("t-1", COMPLETED)
    Shell(runner, monkeypatch, str(tmp_path), runner.END_MARK, output, f"Done.\n\n{COMPLETED}\n")
    left = runner.run_task_session(f"{CODEX_HIGH} --json -o x", VALUES, str(tmp_path))
    assert left == runner.SessionPrint(0, True, output, f"Done.\n\n{COMPLETED}\n")


def test_a_session_cut_off_returns_what_it_left(runner, monkeypatch, tmp_path):
    first = jsonl({"event": "init", "conversation_id": "c-1"})
    Shell(runner, monkeypatch, str(tmp_path), "1", first, status=1)
    assert runner.run_task_session(AGY_STREAM, VALUES, str(tmp_path)) == runner.SessionPrint(1, False, first, None)
    Shell(runner, monkeypatch, str(tmp_path / "none"), "1", status=1)
    (tmp_path / "none").mkdir()
    assert runner.run_task_session(AGY_STREAM, VALUES, str(tmp_path / "none")) == runner.SessionPrint(1, False, "", None)


@pytest.mark.parametrize(
    "progress, status, line_status, interrupts",
    [("1", 130, None, 0), ("1", -2, None, 0), ("end", 0, "130", 0), ("1", 1, None, 1), ("end", 0, "0", 2)],
    ids=[
        "shell exits 130 on the job the interrupt ended",
        "shell ended by the interrupt",
        "shell goes on past the line whose tee the interrupt ended",
        "interrupt reaches the runner as the shell ends early",
        "interrupts reach the runner as the shell runs to its end",
    ],
)
def test_a_session_an_interrupt_of_the_run_s_terminal_ended_is_read_as_interrupted(
    runner, monkeypatch, tmp_path, progress, status, line_status, interrupts
):
    first = jsonl({"event": "init", "conversation_id": "c-1"})
    shell = Shell(
        runner, monkeypatch, str(tmp_path), progress, first, status=status, line_status=line_status, interrupts=interrupts
    )
    left = runner.run_task_session(AGY_STREAM, VALUES, str(tmp_path))
    assert left == runner.SessionPrint(status, progress == runner.END_MARK, first, None, True)
    assert len(shell.waits) == interrupts + 1


@pytest.mark.parametrize(
    "progress, status, line_status",
    [("end", 0, "0"), ("end", 0, "1"), ("end", 0, "143"), ("1", 1, None), ("1", 143, None), ("1", -15, None), ("end", 0, None)],
    ids=["line exits 0", "line exits 1", "line terminated", "shell exits 1", "shell exits 143", "shell terminated", "no status recorded"],
)
def test_a_session_no_interrupt_ended_is_not_read_as_interrupted(runner, monkeypatch, tmp_path, progress, status, line_status):
    Shell(runner, monkeypatch, str(tmp_path), progress, f"{NO_MATCH}\n", status=status, line_status=line_status)
    left = runner.run_task_session(claude(CLAUDE_XHIGH, "S-1"), VALUES, str(tmp_path))
    assert left == runner.SessionPrint(status, progress == runner.END_MARK, f"{NO_MATCH}\n", None, False)


def test_only_a_task_session_s_script_records_its_line_s_status(runner, tmp_path):
    line = claude(CLAUDE_XHIGH, "S-1")
    recorded = f"printf '%s\\n' \"$?\" >| {shlex.quote(str(tmp_path / 'line-status'))}"
    task_rows = runner.compose_script([line], str(tmp_path), "fixed_lines.tsv", checked=False).splitlines()
    assert task_rows[task_rows.index(recorded) - 1].startswith("} | command tee ")
    assert task_rows.count(recorded) == 1
    chain_rows = runner.compose_script([line, "echo done"], str(tmp_path), "fixed_lines.tsv").splitlines()
    assert not any("line-status" in row for row in chain_rows)


# The run.


def test_handed_tasks_take_their_assignments_and_the_rest_the_default(runner, capsys, monkeypatch, mission, chosen_ids):
    (mission / "TASKS_TODO.md").write_text(
        task_list("Add the Parser", "Write the README", "Port the Runner"), encoding="utf-8"
    )
    sessions = Sessions(runner, mission, [True, True, True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    extra = [
        *handed("Add the Parser", "claude", "opus", "xhigh", "pick"),
        *handed("Port the Runner", "codex", "gpt-6-luna", "high", "auto-assign"),
        "--default",
        "antigravity",
        "claude-opus-5-5",
        "high",
    ]
    status, out, _ = run_loop(runner, capsys, mission, extra)
    assert status == 0
    assert sessions.lines == [claude(CLAUDE_XHIGH, "session-1"), AGY_STREAM, CODEX_JSON]
    path = f"{mission}/"
    assert [values for _, values, _ in sessions.calls] == [
        {
            "GURITA_PATH": path,
            "GURITA_TASK_TITLE": "Add the Parser",
            "GURITA_HARNESS": "claude",
            "GURITA_MODEL": "opus",
            "GURITA_EFFORT": "xhigh",
            "GURITA_SOURCE": "pick",
            "GURITA_STARTED": str(FIXED_MOMENT),
        },
        {
            "GURITA_PATH": path,
            "GURITA_TASK_TITLE": "Write the README",
            "GURITA_HARNESS": "antigravity",
            "GURITA_MODEL": "claude-opus-5-5",
            "GURITA_EFFORT": "high",
            "GURITA_SOURCE": "default",
            "GURITA_STARTED": str(FIXED_MOMENT),
        },
        {
            "GURITA_PATH": path,
            "GURITA_TASK_TITLE": "Port the Runner",
            "GURITA_HARNESS": "codex",
            "GURITA_MODEL": "gpt-6-luna",
            "GURITA_EFFORT": "high",
            "GURITA_SOURCE": "auto-assign",
            "GURITA_STARTED": str(FIXED_MOMENT),
        },
    ]
    assert "Task: Add the Parser\nAssignment: claude, opus, xhigh (by pick)\n" in out
    assert "Task: Write the README\nAssignment: antigravity, claude-opus-5-5, high (by default)\n" in out
    assert "Task: Port the Runner\nAssignment: codex, gpt-6-luna, high (by auto-assign)\n" in out
    assert out.count("Task session ended on: Task completed.\n") == 3
    assert out.endswith("Loop finished: no task remains\nTasks completed: 3\n")


def test_a_handed_assignment_whose_source_is_the_default_keeps_that_source(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, handed("Add the Parser", source="default"))
    assert status == 0
    assert sessions.calls[0][1]["GURITA_SOURCE"] == "default"
    assert "Assignment: claude, opus, xhigh (by default)\n" in out


def test_a_task_entering_the_list_during_the_run_takes_the_default(runner, capsys, monkeypatch, mission, chosen_ids):
    (mission / "TASKS_TODO.md").write_text(task_list("Split the Parser"), encoding="utf-8")
    sessions = Sessions(
        runner, mission, [True, True, True], add_after={"Split the Parser": ["Lex Input", "Parse Tokens"]}
    )
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, [*handed("Split the Parser"), *DEFAULT])
    assert status == 0
    assert sessions.titles == ["Split the Parser", "Lex Input", "Parse Tokens"]
    assert sessions.lines == [
        claude(CLAUDE_XHIGH, "session-1"),
        claude(CLAUDE_HIGH, "session-2"),
        claude(CLAUDE_HIGH, "session-3"),
    ]
    assert [values["GURITA_SOURCE"] for _, values, _ in sessions.calls] == ["pick", "default", "default"]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 3\n")


def test_the_top_heading_is_re_read_before_each_task(runner, capsys, monkeypatch, mission, chosen_ids):
    (mission / "TASKS_TODO.md").write_text(task_list("Write the README", "Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True, False])

    def reorder_then_complete(line, values, run_dir, kept=None):
        result = sessions(line, values, run_dir)
        if len(sessions.calls) == 1:
            path = mission / "TASKS_TODO.md"
            path.write_text(task_list("Port the Runner", "Add the Parser"), encoding="utf-8")
        return result

    monkeypatch.setattr(runner, "run_task_session", reorder_then_complete)
    status, out, _ = run_loop(
        runner, capsys, mission, [*handed("Port the Runner", "codex", "gpt-6-luna", "high"), *DEFAULT]
    )
    assert status == 1
    assert sessions.titles == ["Write the README", "Port the Runner"]
    assert sessions.lines == [claude(CLAUDE_HIGH, "session-1"), CODEX_JSON]
    assert "Task: Port the Runner\nAssignment: codex, gpt-6-luna, high (by pick)\n" in out


def test_a_task_with_neither_an_assignment_nor_a_default_stops_the_run_before_it_runs(
    runner, capsys, monkeypatch, mission
):
    (mission / "TASKS_TODO.md").write_text(
        task_list("Add the Parser", "Write the README", "Port the Runner"), encoding="utf-8"
    )
    sessions = Sessions(runner, mission, [True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, [*handed("Add the Parser"), *handed("Port the Runner")])
    assert status == 1
    assert sessions.titles == ["Add the Parser"]
    assert (
        "Task: Write the README\n"
        "Assignment: none — no assignment was handed for the task and no default was handed\n"
    ) in out
    assert out.endswith(
        "Loop stopped before running task: Write the README\nIt has no assignment.\nTasks completed: 1\n"
    )


def test_a_run_handed_only_the_default_runs_every_task_under_it(runner, capsys, monkeypatch, mission, chosen_ids):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser", "Write the README"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True, True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 0
    assert sessions.lines == [claude(CLAUDE_HIGH, "session-1"), claude(CLAUDE_HIGH, "session-2")]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


def test_any_line_read_but_task_completed_reopens_the_session(
    runner, capsys, monkeypatch, mission, chosen_ids, reopened
):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser", "Write the README"), encoding="utf-8")
    sessions = Sessions(runner, mission, [False])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 1
    assert len(sessions.calls) == 1
    assert reopened == [runner.resume_line(runner.Assignment("claude", "opus", "high", "default"), "session-1")]
    assert reopened[0].startswith("claude --resume session-1 --dangerously-skip-permissions --model opus --effort high --settings ")
    assert out.endswith(
        f"Task session ended on: {NO_MATCH}\nTask session id: session-1\n"
        + reopened_and_left("Add the Parser", "session-1")
    )


def test_an_empty_task_list_ends_the_run_at_once(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text("# TASKS TODO\n\n", encoding="utf-8")
    sessions = Sessions(runner, mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 0
    assert sessions.calls == []
    assert out == "\nLoop finished: no task remains\nTasks completed: 0\n"


SKIPPED = "The Auto-assign step was skipped because no task_assignment_guideline.md stands in the project root."


def test_each_notice_handed_is_printed_in_the_run_s_end_in_the_order_handed(runner, capsys, monkeypatch, mission, chosen_ids):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, [*DEFAULT, "--notice", SKIPPED, "--notice", "A second notice."])
    assert status == 0
    assert sessions.titles == ["Add the Parser"]
    assert out.endswith(f"\nLoop finished: no task remains\nTasks completed: 1\n{SKIPPED}\nA second notice.\n")
    assert out.count(SKIPPED) == 1, "printed in the end alone"


def test_a_notice_is_printed_in_the_end_of_a_run_that_stopped_too(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, ["--notice", SKIPPED])
    assert status == 1
    assert sessions.calls == []
    assert out.endswith(f"\nLoop stopped before running task: Add the Parser\nIt has no assignment.\nTasks completed: 0\n{SKIPPED}\n")


def test_an_unreadable_task_list_stops_the_run(runner, capsys, monkeypatch, mission):
    sessions = Sessions(runner, mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 1
    assert sessions.calls == []
    assert "Loop stopped: cannot read the task list " in out


# The id each session leaves and the line its check reads.


def test_a_claude_code_session_takes_a_fresh_uuid_the_runner_chose_and_reports_it(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser", "Write the README"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True, True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 0
    ids = []
    for line in sessions.lines:
        head, flag, chosen = line.rpartition(" --session-id ")
        assert (head, flag) == (CLAUDE_HIGH, " --session-id ")
        assert str(uuid.UUID(chosen)) == chosen and uuid.UUID(chosen).version == 4
        ids.append(chosen)
    assert ids[0] != ids[1]
    for chosen in ids:
        assert f"Task session ended on: Task completed.\nTask session id: {chosen}\n" in out


@pytest.mark.parametrize(
    "assignment, line, session_id",
    [
        (["claude", "opus", "high"], claude(CLAUDE_HIGH, "session-1"), "session-1"),
        (["antigravity", "claude-opus-5-5", "high"], AGY_STREAM, "conversation-1"),
        (["codex", "gpt-6-luna", "high"], CODEX_JSON, "thread-1"),
    ],
    ids=["claude", "antigravity", "codex"],
)
def test_each_harness_session_leaves_its_id_and_goes_on_on_task_completed(
    runner, capsys, monkeypatch, mission, chosen_ids, assignment, line, session_id
):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, ["--default", *assignment])
    assert status == 0
    assert sessions.lines == [line]
    assert f"Task session ended on: Task completed.\nTask session id: {session_id}\n" in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 1\n")


@pytest.mark.parametrize(
    "assignment, left, ended, session_id, retried",
    [
        (
            ["antigravity", "claude-opus-5-5", "high"],
            (0, True, agy_print("c-1", f"Looked.\n\n{NO_MATCH}"), None),
            NO_MATCH,
            "c-1",
            False,
        ),
        (
            ["antigravity", "claude-opus-5-5", "high"],
            (0, True, f"{COMPLETED}\n" + agy_print("c-1", f"Looked.\n\n{NO_OP}"), None),
            NO_OP,
            "c-1",
            False,
        ),
        (
            ["antigravity", "claude-opus-5-5", "high"],
            (0, True, agy_print("c-1", ""), None),
            "(the line printed nothing)",
            "c-1",
            True,
        ),
        (
            ["codex", "gpt-6-luna", "high"],
            (0, True, codex_print("t-1", COMPLETED), f"Looked.\n\n{NO_MATCH}\n"),
            NO_MATCH,
            "t-1",
            False,
        ),
        (
            ["codex", "gpt-6-luna", "high"],
            (0, True, codex_print("t-1", COMPLETED), None),
            "(the line printed nothing)",
            "t-1",
            True,
        ),
        (
            ["claude", "opus", "high"],
            (0, True, jsonl({"event": "result", "result": {"response": COMPLETED}}), None),
            '{"event": "result", "result": {"response": "Task completed."}}',
            "session-1",
            True,
        ),
    ],
    ids=[
        "agy response ends on a stop line",
        "agy line outside the events",
        "agy empty response",
        "codex last message holds a stop line",
        "codex wrote no last message",
        "claude print read as it stands",
    ],
)
def test_the_check_reads_each_harness_message_and_a_session_short_of_task_completed_is_reopened(
    runner, capsys, monkeypatch, mission, chosen_ids, reopened, assignment, left, ended, session_id, retried
):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser", "Write the README"), encoding="utf-8")
    sessions = Sessions(runner, mission, [False, False], prints={1: runner.SessionPrint(*left)})
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, ["--default", *assignment])
    assert status == 1
    assert len(sessions.calls) == (2 if retried else 1)
    assert len(reopened) == 1 and f" {session_id} " in reopened[0]
    assert out.endswith(
        f"Task session ended on: {ended}\nTask session id: {session_id}\n"
        + (retried_on_a_stop_line(session_id) if retried else "")
        + reopened_and_left("Add the Parser", session_id)
    )


@pytest.mark.parametrize(
    "assignment, output, session_id",
    [
        (["antigravity", "claude-opus-5-5", "high"], jsonl({"event": "init", "conversation_id": "c-9"}), "c-9"),
        (
            ["antigravity", "claude-opus-5-5", "high"],
            jsonl({"event": "init", "conversation_id": "c-9"}) + '{"event":"step_update","conv',
            "c-9",
        ),
        (["codex", "gpt-6-luna", "high"], jsonl({"type": "thread.started", "thread_id": "t-9"}), "t-9"),
        (
            ["codex", "gpt-6-luna", "high"],
            jsonl({"type": "thread.started", "thread_id": "t-9"}) + '{"type":"turn.st',
            "t-9",
        ),
    ],
    ids=["agy first event", "agy cut mid event", "codex first event", "codex cut mid event"],
)
def test_a_print_cut_off_after_its_first_event_still_yields_the_id(
    runner, capsys, monkeypatch, mission, reopened, assignment, output, session_id
):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [False, False], prints={1: runner.SessionPrint(130, False, output, None)})
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, ["--default", *assignment])
    assert status == 1
    assert len(sessions.calls) == 2 and f" {session_id} " in sessions.lines[1]
    assert len(reopened) == 1 and f" {session_id} " in reopened[0]
    assert out.endswith(
        "Task session ended early, its shell exiting with status 130\n"
        f"Task session id: {session_id}\n"
        + retried_on_a_stop_line(session_id)
        + reopened_and_left("Add the Parser", session_id)
    )


@pytest.mark.parametrize(
    "assignment, output",
    [
        (["antigravity", "claude-opus-5-5", "high"], ""),
        (["antigravity", "claude-opus-5-5", "high"], 'Error: the model has no "xhigh" effort\n'),
        (["codex", "gpt-6-luna", "high"], ""),
        (["codex", "gpt-6-luna", "high"], '{"type":"thread.sta'),
    ],
    ids=["agy empty", "agy no event", "codex empty", "codex first event cut"],
)
def test_a_print_naming_no_id_leaves_none(runner, capsys, monkeypatch, mission, reopened, assignment, output):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [False], prints={1: runner.SessionPrint(0, True, output, None)})
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, ["--default", *assignment])
    assert status == 1
    assert "Task session id: none left\n" in out
    assert reopened == []


def test_the_runner_renders_nothing_of_a_structured_print(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Write the README", "Port the Runner"), encoding="utf-8")
    sessions = Sessions(runner, mission, [True, True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    extra = [*handed("Port the Runner", "codex", "gpt-6-luna", "high"), "--default", "antigravity", "claude-opus-5-5", "high"]
    status, out, _ = run_loop(runner, capsys, mission, extra)
    assert status == 0
    for printed in ("{", '"event"', "conversation_id", "thread.started", "Working on the task."):
        assert printed not in out


def test_each_session_runs_in_a_run_directory_of_its_own_removed_once_it_ended(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Port the Runner", "Write the README"), encoding="utf-8")
    seen = []
    sessions = Sessions(runner, mission, [True, True])

    def session(line, values, run_dir, kept=None):
        seen.append((line, run_dir))
        return sessions(line, values, run_dir)

    monkeypatch.setattr(runner, "run_task_session", session)
    status, _, _ = run_loop(runner, capsys, mission, ["--default", "codex", "gpt-6-luna", "high"])
    assert status == 0
    (first_line, first_dir), (_, second_dir) = seen
    assert first_dir != second_dir
    assert first_line.endswith(f" --json -o {os.path.join(first_dir, runner.LAST_MESSAGE_FILE)}")
    assert not os.path.exists(first_dir) and not os.path.exists(second_dir)


# What is refused before anything runs.


@pytest.mark.parametrize(
    "extra, error",
    [
        (handed("Add the Parser", harness="agy"), 'the harness "agy" of the task "Add the Parser" is not one of claude, antigravity, codex'),
        (handed("Add the Parser", harness="claude-desktop"), 'the harness "claude-desktop" of the task "Add the Parser"'),
        (handed("Add the Parser", model=" "), 'the model of the task "Add the Parser" is blank'),
        (handed("Add the Parser", effort=""), 'the effort of the task "Add the Parser" is blank'),
        (handed("Add the Parser", source="rules"), 'the source "rules" of the task "Add the Parser" is not one of pick, auto-assign, default'),
        ([*handed("Add the Parser"), *handed("Add the Parser", effort="high")], 'the task "Add the Parser" is handed twice'),
        (["--default", "gemini", "x", "y"], 'the harness "gemini" of the default is not one of claude, antigravity, codex'),
        (["--default", "codex", "", "high"], "the model of the default is blank"),
        ([*DEFAULT, "--default", "codex", "gpt-6-luna", "high"], "the default is handed twice"),
    ],
)
def test_an_assignment_not_in_form_is_refused_before_anything_runs(runner, capsys, monkeypatch, mission, extra, error):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(runner, mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, err = run_loop(runner, capsys, mission, extra)
    assert status == 1
    assert out == ""
    assert err.startswith(f"Error: {error}")
    assert sessions.calls == []


@pytest.mark.parametrize(
    "argv",
    [
        ["loop", "--mission", "m/", "--rules", "rules.txt", *DEFAULT],
        ["loop", "--mission", "m/", "--line", "A name", "claude -p x", *DEFAULT],
        ["loop", "--mission", "m/", "--override", "Add the Parser", "A name", *DEFAULT],
        ["loop", "--mission", "m/", *DEFAULT, "--", "<single-task line>"],
        ["preview", "--mission", "m/"],
        ["loop", *DEFAULT],
    ],
    ids=["rules", "line", "override", "slot line", "preview", "no mission"],
)
def test_the_rule_file_the_named_lines_the_override_the_slot_line_and_the_preview_are_gone(runner, capsys, argv):
    with pytest.raises(SystemExit) as exited:
        runner.main(argv)
    assert exited.value.code == 2
    capsys.readouterr()


def test_the_help_names_the_chain_and_the_task_run_and_no_rule_file(runner, capsys):
    with pytest.raises(SystemExit) as exited:
        runner.main(["--help"])
    assert exited.value.code == 0
    out = capsys.readouterr().out
    assert "chain" in out and "loop" in out
    assert "preview" not in out
    with pytest.raises(SystemExit):
        runner.main(["loop", "--help"])
    loop_help = capsys.readouterr().out
    assert "--task TITLE HARNESS MODEL EFFORT SOURCE" in loop_help
    assert "--default HARNESS MODEL EFFORT" in loop_help
    for gone in ("--rules", "--line", "--override", "rule", "slot", "single-task"):
        assert gone not in loop_help
    assert "rule file" not in (runner.__doc__ or "")
    assert "preview" not in (runner.__doc__ or "")
