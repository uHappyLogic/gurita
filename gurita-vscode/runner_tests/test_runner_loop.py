"""The task run, `runner.py loop`: handed one `--task` group per task (its title, harness, model,
effort, and source) and one `--default` group, it re-reads the top remaining heading before each
task, a title in the handed set taking its assignment, any other title the default, and a task
left with neither stopping the run before anything runs for it. Each task's headless line is
composed from its harness, model, and effort alone, and runs in a fresh session whose environment
holds the mission path, the task title, and the record the commit tool writes; the run goes on
only on `Task completed.` and ends when no heading remains.

No test starts a shell session: the driver is run through `runner.main` with the one function
that would start a task's session, `run_task_session`, replaced by a stub, and `subprocess.Popen`
refused outright; the session function itself is driven with `subprocess.Popen` replaced by a
stand-in that records what it was started with and leaves the run's records a real session
would."""

import pytest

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

DEFAULT = ["--default", "claude", "opus", "high"]


def task_list(*titles):
    sections = "".join(f"## {title}\n\nWork on {title.lower()}.\n\n---\n\n" for title in titles)
    return "# TASKS TODO\n\n" + sections


def handed(title, harness="claude", model="opus", effort="xhigh", source="pick"):
    return ["--task", title, harness, model, effort, source]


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


class Sessions:
    """A stand-in for `run_task_session`: records each session's line and environment values and,
    while its scripted results last, completes the task by taking its section out of the list when
    told it completed, adding any task named to follow it."""

    def __init__(self, mission, results, add_after=None):
        self.mission = mission
        self.results = list(results)
        self.add_after = add_after or {}
        self.calls = []

    def __call__(self, line, values):
        self.calls.append((line, values))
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
        ended = "Task completed." if completed else "No task matches the given name."
        return [f"Task session ended on: {ended}"], completed

    @property
    def lines(self):
        return [line for line, _ in self.calls]

    @property
    def titles(self):
        return [values["GURITA_TASK_TITLE"] for _, values in self.calls]


def run_loop(runner, capsys, mission, extra=()):
    status = runner.main(["loop", "--mission", f"{mission}/", *extra])
    captured = capsys.readouterr()
    return status, captured.out, captured.err


# The composed line.


@pytest.mark.parametrize(
    "harness, model, effort, line",
    [
        ("claude", "opus", "xhigh", CLAUDE_XHIGH),
        ("antigravity", "claude-opus-5-5", "high", AGY_HIGH),
        ("codex", "gpt-6-luna", "high", CODEX_HIGH),
    ],
)
def test_each_harness_line_is_composed_from_the_three_values_alone(runner, harness, model, effort, line):
    assert runner.task_line(runner.Assignment(harness, model, effort, "pick")) == line
    assert runner.line_kind(line) == runner.HEADLESS


@pytest.mark.parametrize(
    "harness, model, effort, shown",
    [
        (
            "claude",
            "opus",
            "xhigh",
            'claude -p "/gurita:complete-task --mission m/ Add the Parser" --dangerously-skip-permissions'
            " --model opus --effort xhigh",
        ),
        (
            "antigravity",
            "claude-opus-5-5",
            "high",
            'agy -p "/gurita:complete-task --mission m/ Add the Parser" --dangerously-skip-permissions'
            " --model claude-opus-5-5 --effort high",
        ),
        (
            "codex",
            "gpt-6-luna",
            "high",
            "codex exec '$gurita:complete-task --mission '\"m/\"' '\"Add the Parser\"'' "
            "--dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high",
        ),
    ],
)
def test_the_marker_of_a_composed_line_shows_the_mission_path_and_the_title(runner, harness, model, effort, shown):
    line = runner.task_line(runner.Assignment(harness, model, effort, "default"))
    values = {"GURITA_PATH": "m/", "GURITA_TASK_TITLE": "Add the Parser"}
    assert runner.step_marker(1, 1, line, values) == f"Step 1 of 1: {shown}"


def test_a_model_and_an_effort_are_shell_quoted(runner):
    line = runner.task_line(runner.Assignment("claude", "a b", "it's", "pick"))
    assert line.endswith(" --model 'a b' --effort 'it'\"'\"'s'")
    codex = runner.task_line(runner.Assignment("codex", "gpt 6", "x y", "pick"))
    assert codex.endswith(" -m 'gpt 6' -c 'model_reasoning_effort=x y'")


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
        ("echo <goal>", "echo <goal>"),
    ],
)
def test_placeholders_become_session_variable_references_suited_to_their_quoting(runner, line, filled):
    assert runner.fill_placeholders(line) == filled


# The task run's verdict.


@pytest.mark.parametrize(
    "progress, records, completed",
    [
        ("end", [(1, "continue", "Task completed.")], True),
        ("end", [(1, "continue", "No task completed — no file changed.")], False),
        ("1", [(1, "stop", "No task matches the given name.")], False),
        ("1", [(1, "stop", "Scope gate closed — the scope is held or could not be checked.")], False),
        ("1", [(1, "stop", "")], False),
        ("1", [(1, "continue", "Task completed.")], False),
        ("end", [], False),
        ("1", [], False),
        (None, [], False),
    ],
)
def test_only_a_session_ending_on_task_completed_goes_on(runner, progress, records, completed):
    assert runner.task_completed(progress, records) is completed


# One task's session.


class Shell:
    """A stand-in for the session shell: records its argv, its environment, and how it was
    waited on, and leaves the progress and verdict records the composed script would."""

    def __init__(self, runner, monkeypatch, progress, verdicts=(), status=0):
        self.progress = progress
        self.verdicts = verdicts
        self.status = status
        self.started = []
        self.waits = []
        made = []
        mkdtemp = runner.tempfile.mkdtemp

        def record_dir(*args, **kwargs):
            made.append(mkdtemp(*args, **kwargs))
            return made[-1]

        shell = self

        class Process:
            def __init__(self, argv, env=None):
                shell.started.append((argv, env))
                run_dir = made[-1]
                with open(f"{run_dir}/{runner.PROGRESS_FILE}", "w", encoding="utf-8") as handle:
                    handle.write(f"{shell.progress}\n")
                with open(f"{run_dir}/{runner.VERDICTS_FILE}", "w", encoding="utf-8") as handle:
                    handle.write("".join(f"{number}\t{kind}\t{line}\n" for number, kind, line in shell.verdicts))

            def wait(self, *args, **kwargs):
                shell.waits.append((args, kwargs))
                return shell.status

        monkeypatch.setattr(runner.tempfile, "mkdtemp", record_dir)
        monkeypatch.setattr(runner.subprocess, "Popen", Process)


VALUES = {
    "GURITA_PATH": "m/",
    "GURITA_TASK_TITLE": "Add the Parser",
    "GURITA_HARNESS": "claude",
    "GURITA_MODEL": "opus",
    "GURITA_EFFORT": "xhigh",
    "GURITA_SOURCE": "pick",
}


def test_a_session_holds_the_values_runs_the_one_line_and_is_waited_on_with_no_limit(runner, monkeypatch):
    monkeypatch.setenv("GURITA_RESUME", "person")
    monkeypatch.setenv("GURITA_SOURCE", "auto-assign")
    shell = Shell(runner, monkeypatch, runner.END_MARK, [(1, runner.CONTINUE, "Task completed.")])
    printed, completed = runner.run_task_session(CLAUDE_XHIGH, VALUES)
    assert (printed, completed) == (["Task session ended on: Task completed."], True)
    ((argv, env),) = shell.started
    assert {name: value for name, value in env.items() if name.startswith("GURITA_")} == VALUES
    rows = argv[-1].splitlines()
    assert rows[rows.index("{") + 1] == CLAUDE_XHIGH
    assert any(row.startswith("} | command tee ") for row in rows)
    assert sum(" check --fixed-lines " in row for row in rows) == 1
    assert shell.waits == [((), {})]


@pytest.mark.parametrize(
    "progress, verdicts, status, printed",
    [
        ("1", [(1, "stop", "No task matches the given name.")], 1, "Task session ended on: No task matches the given name."),
        (
            "end",
            [(1, "continue", "No task completed — no file changed.")],
            0,
            "Task session ended on: No task completed — no file changed.",
        ),
        ("1", [(1, "stop", "")], 1, "Task session ended on: (the line printed nothing)"),
        ("1", [], 130, "Task session ended early, its shell exiting with status 130, before its print was read"),
    ],
    ids=["stop line", "no-op line", "empty print", "ended early"],
)
def test_a_session_not_ending_on_task_completed_does_not_complete_its_task(
    runner, monkeypatch, progress, verdicts, status, printed
):
    Shell(runner, monkeypatch, progress, verdicts, status)
    assert runner.run_task_session(CLAUDE_XHIGH, VALUES) == ([printed], False)


# The run.


def test_handed_tasks_take_their_assignments_and_the_rest_the_default(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(
        task_list("Add the Parser", "Write the README", "Port the Runner"), encoding="utf-8"
    )
    sessions = Sessions(mission, [True, True, True])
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
    assert sessions.lines == [CLAUDE_XHIGH, AGY_HIGH, CODEX_HIGH]
    path = f"{mission}/"
    assert [values for _, values in sessions.calls] == [
        {
            "GURITA_PATH": path,
            "GURITA_TASK_TITLE": "Add the Parser",
            "GURITA_HARNESS": "claude",
            "GURITA_MODEL": "opus",
            "GURITA_EFFORT": "xhigh",
            "GURITA_SOURCE": "pick",
        },
        {
            "GURITA_PATH": path,
            "GURITA_TASK_TITLE": "Write the README",
            "GURITA_HARNESS": "antigravity",
            "GURITA_MODEL": "claude-opus-5-5",
            "GURITA_EFFORT": "high",
            "GURITA_SOURCE": "default",
        },
        {
            "GURITA_PATH": path,
            "GURITA_TASK_TITLE": "Port the Runner",
            "GURITA_HARNESS": "codex",
            "GURITA_MODEL": "gpt-6-luna",
            "GURITA_EFFORT": "high",
            "GURITA_SOURCE": "auto-assign",
        },
    ]
    assert "Task: Add the Parser\nAssignment: claude, opus, xhigh (by pick)\n" in out
    assert "Task: Write the README\nAssignment: antigravity, claude-opus-5-5, high (by default)\n" in out
    assert "Task: Port the Runner\nAssignment: codex, gpt-6-luna, high (by auto-assign)\n" in out
    assert out.count("Task session ended on: Task completed.\n") == 3
    assert out.endswith("Loop finished: no task remains\nTasks completed: 3\n")


def test_a_handed_assignment_whose_source_is_the_default_keeps_that_source(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser"), encoding="utf-8")
    sessions = Sessions(mission, [True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, handed("Add the Parser", source="default"))
    assert status == 0
    assert sessions.calls[0][1]["GURITA_SOURCE"] == "default"
    assert "Assignment: claude, opus, xhigh (by default)\n" in out


def test_a_task_entering_the_list_during_the_run_takes_the_default(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Split the Parser"), encoding="utf-8")
    sessions = Sessions(mission, [True, True, True], add_after={"Split the Parser": ["Lex Input", "Parse Tokens"]})
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, [*handed("Split the Parser"), *DEFAULT])
    assert status == 0
    assert sessions.titles == ["Split the Parser", "Lex Input", "Parse Tokens"]
    assert sessions.lines == [CLAUDE_XHIGH, CLAUDE_HIGH, CLAUDE_HIGH]
    assert [values["GURITA_SOURCE"] for _, values in sessions.calls] == ["pick", "default", "default"]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 3\n")


def test_the_top_heading_is_re_read_before_each_task(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Write the README", "Add the Parser"), encoding="utf-8")
    sessions = Sessions(mission, [True, False])

    def reorder_then_complete(line, values):
        result = sessions(line, values)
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
    assert sessions.lines == [CLAUDE_HIGH, CODEX_HIGH]
    assert "Task: Port the Runner\nAssignment: codex, gpt-6-luna, high (by pick)\n" in out


def test_a_task_with_neither_an_assignment_nor_a_default_stops_the_run_before_it_runs(
    runner, capsys, monkeypatch, mission
):
    (mission / "TASKS_TODO.md").write_text(
        task_list("Add the Parser", "Write the README", "Port the Runner"), encoding="utf-8"
    )
    sessions = Sessions(mission, [True])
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


def test_a_run_handed_only_the_default_runs_every_task_under_it(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser", "Write the README"), encoding="utf-8")
    sessions = Sessions(mission, [True, True])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 0
    assert sessions.lines == [CLAUDE_HIGH, CLAUDE_HIGH]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


def test_the_run_stops_on_any_line_read_but_task_completed(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text(task_list("Add the Parser", "Write the README"), encoding="utf-8")
    sessions = Sessions(mission, [False])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 1
    assert len(sessions.calls) == 1
    assert out.endswith(
        "Task session ended on: No task matches the given name.\n"
        "\nLoop stopped after task: Add the Parser\nIt did not end on Task completed.\nTasks completed: 0\n"
    )


def test_an_empty_task_list_ends_the_run_at_once(runner, capsys, monkeypatch, mission):
    (mission / "TASKS_TODO.md").write_text("# TASKS TODO\n\n", encoding="utf-8")
    sessions = Sessions(mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 0
    assert sessions.calls == []
    assert out == "\nLoop finished: no task remains\nTasks completed: 0\n"


def test_an_unreadable_task_list_stops_the_run(runner, capsys, monkeypatch, mission):
    sessions = Sessions(mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, _ = run_loop(runner, capsys, mission, DEFAULT)
    assert status == 1
    assert sessions.calls == []
    assert "Loop stopped: cannot read the task list " in out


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
    sessions = Sessions(mission, [])
    monkeypatch.setattr(runner, "run_task_session", sessions)
    status, out, err = run_loop(runner, capsys, mission, extra)
    assert status == 1
    assert out == ""
    assert err.startswith(f"Error: {error}")
    assert sessions.calls == []


@pytest.mark.parametrize(
    "argv",
    [
        ["loop", "--mission", "m/", "--rules", "task_line_rules.txt", *DEFAULT],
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
