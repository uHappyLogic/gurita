"""The end file: with `--end-file FILE` each of the runner's three commands, `chain`, `loop`, and
`assign`, writes FILE whole at once on every end, finished or stopped, a refusal before anything
runs included, before its report and before any keypress wait, holding the outcome and, for a
chain that stopped or ended early, the recipe line's number, the number of its lines, and that
line's skill; without the option nothing is written.

No test starts a process: a chain's session shell is a stand-in that writes the run's progress
and verdict records as the composed script would; the task run is driven over task lists that
start no session (none left, a pause requested, a task with no assignment); auto-assign's
session is a stub returning a canned print. Every write to the terminal and every keypress wait
is recorded with whether the end file then stood, so the file is shown standing before the
report and before the wait."""

import json

import pytest

HEADLESS = 'claude -p "/gurita:derive-tasks --mission m/"'
ALTERNATIVES = "codex exec '$gurita:provide-alternatives-to-all-open-questions --mission m/'"
MISSION = "mission_sample/"
ASSIGN_LINE = "claude -p 'Assign the tasks.' --model opus --effort high"
ENABLED = ["--harness", "claude", "--model", "claude", "opus", "--effort", "claude", "high"]


@pytest.fixture
def end_file(tmp_path):
    """The end file's path, in a directory of its own, not standing."""
    directory = tmp_path / "gurita-end"
    directory.mkdir()
    return directory / "end.json"


@pytest.fixture
def seen(runner, monkeypatch, end_file, fixed_lines_file):
    """Every write to the terminal and every keypress wait, each recorded with whether the end file
    then stood; the runner reads the fixture's fixed-line file."""
    recorded = []

    class Terminal:
        def write(self, text):
            recorded.append((text, end_file.exists()))

        def flush(self):
            pass

    class System:
        """The runner's `sys`, its stdout the recording terminal, everything else the real one's."""

        stdout = Terminal()

        def __getattr__(self, name):
            return getattr(real_sys, name)

    real_sys = runner.sys
    monkeypatch.setattr(runner, "sys", System())
    monkeypatch.setattr(runner, "wait_for_key", lambda: recorded.append(("<wait>", end_file.exists())))
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    return recorded


def printed(seen):
    return "".join(text for text, _ in seen if text != "<wait>")


def report_after_the_file(seen, opening):
    """Whether the end file stood at the write holding the report's `opening` line and at every write
    and wait after it; the report is printed once the run's work is over."""
    start = next(index for index, (text, _) in enumerate(seen) if opening in text)
    return all(stood for _, stood in seen[start:])


def document(end_file):
    return json.loads(end_file.read_text(encoding="utf-8"))


def chain_shell(runner, monkeypatch, progress, verdicts=(), status=0):
    """Stand in for the chain's session shell: it records `progress` and `verdicts` in the run's
    directory, as the composed script does, and exits with `status`."""
    made = []
    mkdtemp = runner.tempfile.mkdtemp

    def record_dir(*args, **kwargs):
        made.append(mkdtemp(*args, **kwargs))
        return made[-1]

    class Shell:
        def __init__(self, argv, env=None):
            run_dir = made[-1]
            if progress is not None:
                with open(f"{run_dir}/{runner.PROGRESS_FILE}", "w", encoding="utf-8") as handle:
                    handle.write(f"{progress}\n")
            with open(f"{run_dir}/{runner.VERDICTS_FILE}", "w", encoding="utf-8") as handle:
                handle.write("".join(f"{number}\t{kind}\t{line}\n" for number, kind, line in verdicts))

        def wait(self):
            return status

    monkeypatch.setattr(runner.tempfile, "mkdtemp", record_dir)
    monkeypatch.setattr(runner.subprocess, "Popen", Shell)


# The chain.


def test_a_finished_chain_writes_its_end_file_before_its_report_and_its_wait(runner, monkeypatch, seen, end_file):
    chain_shell(runner, monkeypatch, runner.END_MARK, [(2, runner.CONTINUE, "Task completed.")])
    status = runner.main(["chain", "--end-file", str(end_file), "--", "echo head", HEADLESS])
    assert status == 0
    assert "Chain finished after recipe line 2 of 2" in printed(seen)
    assert document(end_file) == {"outcome": "finished", "line": None, "total": None, "skill": None}
    assert seen[-1] == ("<wait>", True)
    assert report_after_the_file(seen, "Chain finished"), "the file stands before the report and the wait"


def test_a_finished_chain_under_close_when_finished_writes_it_and_does_not_wait(runner, monkeypatch, seen, end_file):
    chain_shell(runner, monkeypatch, runner.END_MARK, [(1, runner.CONTINUE, "Task completed.")])
    status = runner.main(["chain", "--close-when-finished", "--end-file", str(end_file), "--", HEADLESS])
    assert status == 0
    assert document(end_file)["outcome"] == "finished"
    assert all(text != "<wait>" for text, _ in seen)
    assert report_after_the_file(seen, "Chain finished")


def test_a_stopped_chain_names_its_line_the_total_and_the_line_s_skill(runner, monkeypatch, seen, end_file):
    gap = '1 open question still lacks alternatives: "Second"'
    chain_shell(
        runner,
        monkeypatch,
        "2",
        [(1, runner.CONTINUE, "Requirements reviewed."), (2, runner.RETRY, gap), (2, runner.STOP, gap)],
        status=1,
    )
    status = runner.main(["chain", "--end-file", str(end_file), "--", HEADLESS, ALTERNATIVES, "echo tail"])
    assert status == 1
    assert "Chain stopped at recipe line 2 of 3" in printed(seen)
    assert document(end_file) == {
        "outcome": "stopped",
        "line": 2,
        "total": 3,
        "skill": "provide-alternatives-to-all-open-questions",
    }
    assert seen[-1] == ("<wait>", True)
    assert report_after_the_file(seen, "Chain stopped"), "the file stands before the report and the wait"


def test_a_stopped_chain_writes_its_end_file_beside_the_finished_file_it_does_not_write(runner, monkeypatch, seen, end_file, tmp_path):
    finished = tmp_path / "finished"
    chain_shell(runner, monkeypatch, "1", [(1, runner.STOP, "No task matches the given name.")], status=1)
    status = runner.main(
        ["chain", "--finished-file", str(finished), "--end-file", str(end_file), "--", HEADLESS, "echo tail"]
    )
    assert status == 1
    assert not finished.exists()
    assert document(end_file) == {"outcome": "stopped", "line": 1, "total": 2, "skill": "derive-tasks"}


def test_a_finished_chain_writes_the_finished_file_and_then_its_end_file(runner, monkeypatch, seen, end_file, tmp_path):
    finished = tmp_path / "finished"
    chain_shell(runner, monkeypatch, runner.END_MARK)
    status = runner.main(
        ["chain", "--finished-file", str(finished), "--end-file", str(end_file), "--", "echo head"]
    )
    assert status == 0
    assert finished.read_text(encoding="utf-8") == ""
    assert document(end_file)["outcome"] == "finished"


def test_a_chain_ended_early_on_a_shell_step_names_that_line_with_no_skill(runner, monkeypatch, seen, end_file):
    chain_shell(runner, monkeypatch, "2", status=2)
    status = runner.main(["chain", "--end-file", str(end_file), "--", HEADLESS, "false", "echo tail"])
    assert status == 1
    assert "Chain ended early, its shell exiting with status 2, at recipe line 2 of 3" in printed(seen)
    assert document(end_file) == {"outcome": "stopped", "line": 2, "total": 3, "skill": None}


def test_a_chain_ended_before_its_first_line_names_its_first_line(runner, monkeypatch, seen, end_file):
    chain_shell(runner, monkeypatch, None, status=127)
    status = runner.main(["chain", "--end-file", str(end_file), "--", HEADLESS, "echo tail"])
    assert status == 1
    assert "at its first line" in printed(seen)
    assert document(end_file) == {"outcome": "stopped", "line": 1, "total": 2, "skill": "derive-tasks"}


def test_a_chain_handed_no_end_file_writes_none(runner, monkeypatch, seen, end_file):
    chain_shell(runner, monkeypatch, "1", [(1, runner.STOP, "No task matches the given name.")], status=1)
    status = runner.main(["chain", "--", HEADLESS])
    assert status == 1
    assert list(end_file.parent.iterdir()) == []


def test_an_end_file_that_cannot_be_written_is_reported_beneath_the_report(runner, monkeypatch, seen, tmp_path):
    unwritable = tmp_path / "missing" / "end.json"
    chain_shell(runner, monkeypatch, runner.END_MARK)
    status = runner.main(["chain", "--close-when-finished", "--end-file", str(unwritable), "--", "echo head"])
    assert status == 0
    lines = printed(seen).strip().splitlines()
    assert lines[0].startswith("Chain finished after recipe line 1 of 1")
    assert lines[-1].startswith(f"The end file {unwritable} could not be written: ")


def test_a_refused_chain_writes_a_stopped_end_file_beneath_nothing_run(runner, monkeypatch, seen, end_file, tmp_path, capsys):
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(tmp_path / "no-such-file.tsv"))

    def refuse(*args, **kwargs):
        raise AssertionError("a refused chain started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)
    status = runner.main(["chain", "--end-file", str(end_file), "--", HEADLESS])
    assert status == 1
    assert capsys.readouterr().err.startswith("Error: ")
    assert document(end_file) == {"outcome": "stopped", "line": None, "total": None, "skill": None}


def test_the_skill_is_read_from_every_harness_form_and_none_from_a_line_invoking_none(runner):
    assert runner.line_skill(HEADLESS) == "derive-tasks"
    assert runner.line_skill(ALTERNATIVES) == "provide-alternatives-to-all-open-questions"
    assert runner.line_skill("agy -p \"/gurita:finish-mission --mission m/\"") == "finish-mission"
    assert runner.line_skill('claude "/gurita:recommend-all-open-questions --mission m/"; # interactive') == (
        "recommend-all-open-questions"
    )
    assert runner.line_skill("git pull --ff-only") is None


# The task run.


@pytest.fixture
def mission(tmp_path, monkeypatch):
    """A project directory holding the mission, made the working directory; its task list is
    written by each test."""
    root = tmp_path / "project"
    (root / MISSION).mkdir(parents=True)
    monkeypatch.chdir(root)

    def tasks(*titles):
        body = "".join(f"## {title}\n\nWork on it.\n\n---\n\n" for title in titles)
        (root / MISSION / "TASKS_TODO.md").write_text("# TASKS TODO\n\n" + body, encoding="utf-8")

    return tasks


@pytest.fixture
def no_process(runner, monkeypatch):
    def refuse(*args, **kwargs):
        raise AssertionError("the run started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)


def test_a_finished_task_run_writes_its_end_file_before_its_report_and_its_wait(runner, seen, end_file, mission, no_process):
    mission()
    status = runner.main(["loop", "--mission", MISSION, "--default", "claude", "opus", "high", "--end-file", str(end_file)])
    assert status == 0
    assert "Loop finished: no task remains" in printed(seen)
    assert document(end_file) == {"outcome": "finished", "line": None, "total": None, "skill": None}
    assert seen[-1] == ("<wait>", True)
    assert report_after_the_file(seen, "Loop finished")


def test_a_task_run_stopped_at_a_task_writes_a_stopped_end_file(runner, seen, end_file, mission, no_process):
    mission("Add The Parser")
    status = runner.main(["loop", "--mission", MISSION, "--end-file", str(end_file)])
    assert status == 1
    assert "Loop stopped before running task: Add The Parser" in printed(seen)
    assert document(end_file) == {"outcome": "stopped", "line": None, "total": None, "skill": None}
    assert seen[-1] == ("<wait>", True)
    assert report_after_the_file(seen, "Loop stopped"), "the file stands before the report and the wait"


def test_a_paused_task_run_writes_a_stopped_end_file_and_exits_under_close_when_finished(runner, seen, end_file, mission, no_process, tmp_path):
    mission("Add The Parser")
    pause = tmp_path / "pause"
    pause.write_text("pause\n", encoding="utf-8")
    status = runner.main(
        [
            "loop", "--mission", MISSION, "--default", "claude", "opus", "high",
            "--pause-file", str(pause), "--end-file", str(end_file), "--close-when-finished",
        ]
    )  # fmt: skip
    assert status == 1
    assert "Loop paused on request before task: Add The Parser" in printed(seen)
    assert document(end_file)["outcome"] == "stopped"
    assert all(text != "<wait>" for text, _ in seen)
    assert report_after_the_file(seen, "Loop paused")


def test_a_task_run_handed_no_end_file_writes_none(runner, seen, end_file, mission, no_process):
    mission("Add The Parser")
    status = runner.main(["loop", "--mission", MISSION])
    assert status == 1
    assert list(end_file.parent.iterdir()) == []


def test_a_refused_task_run_writes_a_stopped_end_file(runner, seen, end_file, mission, no_process, capsys):
    mission("Add The Parser")
    status = runner.main(["loop", "--mission", MISSION, "--default", "claude", "", "high", "--end-file", str(end_file)])
    assert status == 1
    assert capsys.readouterr().err.startswith("Error: ")
    assert document(end_file)["outcome"] == "stopped"


# Auto-assign.


def assign_session(runner, monkeypatch, output, line_status="0\n"):
    """Stand in for `run_assign_session` with a canned print and the line's recorded exit status."""
    monkeypatch.setattr(runner, "run_assign_session", lambda line, run_dir: runner.AssignPrint(0, line_status, output))


def entry(title):
    return "Task assignment: " + json.dumps({"title": title, "harness": "claude", "model": "opus", "effort": "high"})


def run_assign(runner, end_file, tmp_path, *extra):
    result = tmp_path / "result.json"
    status = runner.main(
        ["assign", "--line", ASSIGN_LINE, "--title", "Add The Parser", *ENABLED, "--result-file", str(result), *extra]
    )
    return status, result


def test_an_assign_run_that_took_every_task_writes_a_finished_end_file_after_its_result(runner, monkeypatch, seen, end_file, tmp_path, no_process):
    assign_session(runner, monkeypatch, entry("Add The Parser") + "\n")
    status, result = run_assign(runner, end_file, tmp_path, "--end-file", str(end_file))
    assert status == 0
    assert result.exists()
    assert "Auto-assign took 1 of 1 remaining task" in printed(seen)
    assert document(end_file) == {"outcome": "finished", "line": None, "total": None, "skill": None}
    assert seen[-1] == ("<wait>", True)
    assert report_after_the_file(seen, "Auto-assign took")


def test_an_assign_run_that_left_a_task_writes_a_stopped_end_file(runner, monkeypatch, seen, end_file, tmp_path, no_process):
    assign_session(runner, monkeypatch, "I could not decide.\n")
    status, result = run_assign(runner, end_file, tmp_path, "--end-file", str(end_file), "--close-when-finished")
    assert status == 1
    assert result.exists()
    assert "Task left: Add The Parser" in printed(seen)
    assert document(end_file) == {"outcome": "stopped", "line": None, "total": None, "skill": None}
    assert seen[-1] == ("<wait>", True)
    assert report_after_the_file(seen, "Auto-assign took"), "the file stands before the report and the wait"


def test_an_assign_run_whose_line_failed_writes_a_stopped_end_file(runner, monkeypatch, seen, end_file, tmp_path, no_process):
    assign_session(runner, monkeypatch, entry("Add The Parser") + "\n", line_status="1\n")
    status, _ = run_assign(runner, end_file, tmp_path, "--end-file", str(end_file))
    assert status == 1
    assert "Auto-assign took nothing" in printed(seen)
    assert document(end_file)["outcome"] == "stopped"


def test_an_assign_run_handed_no_end_file_writes_none(runner, monkeypatch, seen, end_file, tmp_path, no_process):
    assign_session(runner, monkeypatch, entry("Add The Parser") + "\n")
    status, _ = run_assign(runner, end_file, tmp_path)
    assert status == 0
    assert list(end_file.parent.iterdir()) == []


# The help.


@pytest.mark.parametrize("command", ["chain", "loop", "assign"])
def test_every_command_s_help_lists_the_end_file(runner, capsys, command):
    with pytest.raises(SystemExit):
        runner.main([command, "--help"])
    out = capsys.readouterr().out
    assert "--end-file FILE" in out


def test_the_module_docstring_gives_the_end_file_in_every_usage_line_and_its_form(runner):
    doc = runner.__doc__
    for command in ("chain", "loop", "assign"):
        usage = next(line for line in doc.splitlines() if line.strip().startswith(f"runner.py {command} "))
        assert "[--end-file FILE]" in usage
    assert '{"outcome": OUTCOME, "line": N or null, "total": M or null, "skill": SKILL or null}' in doc
