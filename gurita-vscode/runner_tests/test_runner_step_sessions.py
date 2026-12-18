"""The sessions of a chain's steps and of auto-assign's line: each run of a headless Claude Code line
runs under a fresh `--session-id` the runner chose, a retry under a new one, and with
`--session-file FILE` the runner writes FILE whole afresh as each such run is about to start, its
`sessions` holding one entry per step so far, named by line, total, and skill, a retry's session in
place of its step's first, and its `line` the number of the step running. A line on Antigravity or
Codex and a line naming its own session run exactly as written and add no entry, as a shell step and
an interactive line do, but a chain writes FILE as each of them starts too, its `line` naming it, so
the session of an earlier step no longer stands for the chain.

The chains and the assigning line here run for real through `runner.main`: the session shell is
`/bin/sh`, `SHELL` being unset, and `claude`, `agy`, and `codex` are one stand-in `/bin/sh` script
placed first on `PATH`, which records the arguments it is handed, copies the session file as it stands
when it starts, and prints the print scripted for that run. No host command and no model session is
started. The tests of which lines take an id start nothing."""

import json
import os
import re
import shlex
import time
import uuid

import pytest

from timed_lines import FIXED_MOMENT

STOP_LINE = "No task matches the given name."
SUCCESS_LINE = "Task completed."

DERIVE = 'claude -p "/gurita:derive-tasks --mission $GURITA_PATH" --model "opus" --effort high;'
REVIEW = 'claude -p "/gurita:review-mission-requirements --mission $GURITA_PATH"'
AGY = 'agy -p "/gurita:derive-tasks --mission $GURITA_PATH" --dangerously-skip-permissions'
CODEX = "codex exec '$gurita:derive-tasks --mission '\"$GURITA_PATH\" -c model_reasoning_effort=high"
INTERACTIVE = 'claude "/gurita:discuss-open-question --mission $GURITA_PATH"; # interactive'

STAND_IN = """#!/bin/sh
echo run >> "$RECORDS/runs"
count=$(wc -l < "$RECORDS/runs" | tr -d ' ')
printf '%s\\n' "$(basename "$0")" "$@" > "$RECORDS/words-$count"
cp "$RECORDS/files/sessions.json" "$RECORDS/seen-$count" 2>/dev/null
cat "$RECORDS/print-$count" 2>/dev/null || echo 'Task completed.'
"""


class Run:
    """Runs of the runner whose CLIs are the stand-in; by run of it, `words` and `seen`."""

    def __init__(self, runner, tmp_path, capfd):
        self.runner = runner
        self.dir = tmp_path
        self.capfd = capfd
        self.file = tmp_path / "files" / "sessions.json"
        self.file.parent.mkdir()

    def chain(self, lines, prints=(), handed=True):
        for number, text in enumerate(prints, start=1):
            (self.dir / f"print-{number}").write_text(text + "\n", encoding="utf-8")
        option = ["--session-file", str(self.file)] if handed else []
        status = self.runner.main(["chain", *option, "--", *lines])
        captured = self.capfd.readouterr()
        return status, captured.out + captured.err

    def assign(self, line, extra=()):
        result = str(self.dir / "result.json")
        status = self.runner.main(["assign", "--line", line, "--title", "T", *extra, "--result-file", result])
        captured = self.capfd.readouterr()
        return status, captured.out + captured.err

    def words(self, number):
        """The command and arguments the stand-in was started with in its run `number`."""
        return (self.dir / f"words-{number}").read_text(encoding="utf-8").splitlines()

    def count(self):
        return len((self.dir / "runs").read_text(encoding="utf-8").splitlines())

    def seen(self, number):
        """The sessions the file held as the stand-in's run `number` started, None when none stood."""
        path = self.dir / f"seen-{number}"
        return sessions_of(path) if path.exists() else None


def document_of(path):
    document = json.loads(path.read_text(encoding="utf-8"))
    assert list(document) == ["line", "sessions"]
    return document


def sessions_of(path):
    return document_of(path)["sessions"]


def running_of(path):
    """The entry of the step running as the file tells it, None where that step has no session known."""
    document = document_of(path)
    return next((each for each in document["sessions"][-1:] if each["line"] == document["line"]), None)


def id_of(words):
    """The id a run was started under, the flag standing right after the command."""
    assert words[:2] == ["claude", "--session-id"]
    assert str(uuid.UUID(words[2])) == words[2] and uuid.UUID(words[2]).version == 4
    return words[2]


def named(entry):
    """The entry without its moment."""
    assert list(entry) == ["line", "total", "skill", "harness", "session_id", "started"]
    return (entry["line"], entry["total"], entry["skill"], entry["harness"], entry["session_id"])


@pytest.fixture
def run(runner, monkeypatch, fixed_lines_file, tmp_path, capfd):
    commands = tmp_path / "bin"
    commands.mkdir()
    for name in ("claude", "agy", "codex"):
        (commands / name).write_text(STAND_IN, encoding="utf-8")
        (commands / name).chmod(0o755)
    monkeypatch.setenv("PATH", f"{commands}{os.pathsep}{os.environ['PATH']}")
    monkeypatch.setenv("RECORDS", str(tmp_path))
    monkeypatch.setenv("GURITA_PATH", "m/")
    monkeypatch.delenv("SHELL", raising=False)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    return Run(runner, tmp_path, capfd)


# The chain.


def test_each_headless_claude_code_step_stands_in_the_file_under_its_own_id_before_it_starts(run):
    before = int(time.time())
    status, out = run.chain([DERIVE, "echo between", REVIEW])
    assert status == 0, out
    first, second = id_of(run.words(1)), id_of(run.words(2))
    assert first != second
    assert run.words(1)[3:] == ["-p", "/gurita:derive-tasks --mission m/", "--model", "opus", "--effort", "high"]
    derive = (1, 3, "derive-tasks", "claude", first)
    assert [named(each) for each in run.seen(1)] == [derive]
    review = (3, 3, "review-mission-requirements", "claude", second)
    assert [named(each) for each in run.seen(2)] == [derive, review]
    assert sessions_of(run.file) == run.seen(2)
    assert all(type(each["started"]) is int and before <= each["started"] <= time.time() for each in run.seen(2))
    assert [path.name for path in run.file.parent.iterdir()] == ["sessions.json"], "nothing left beside"


def test_a_retry_runs_under_a_new_id_which_takes_the_place_of_its_step_s_first(run):
    status, out = run.chain([REVIEW, DERIVE, "echo last"], [SUCCESS_LINE, STOP_LINE, SUCCESS_LINE])
    assert status == 0, out
    ids = [id_of(run.words(number)) for number in (1, 2, 3)]
    assert run.count() == 3 and len(set(ids)) == 3
    review = (1, 3, "review-mission-requirements", "claude", ids[0])
    assert [named(each) for each in run.seen(2)] == [review, (2, 3, "derive-tasks", "claude", ids[1])]
    assert [named(each) for each in run.seen(3)] == [review, (2, 3, "derive-tasks", "claude", ids[2])]
    assert sessions_of(run.file) == run.seen(3)


def test_the_markers_show_the_line_as_the_recipe_wrote_it(run):
    _, out = run.chain([DERIVE], [STOP_LINE, SUCCESS_LINE])
    shown = DERIVE.replace("$GURITA_PATH", "m/")
    assert f"Step 1 of 1: {shown}" in out.splitlines()
    assert f"Running step 1 of 1 once more, its first run having stopped: {shown}" in out.splitlines()
    assert "--session-id" not in out


@pytest.mark.parametrize(
    "line",
    [
        AGY,
        CODEX,
        INTERACTIVE,
        "echo 'a shell step'",
        DERIVE.replace("claude", "claude --session-id 0b7c", 1),
        DERIVE.replace("claude", "claude --resume 0b7c", 1),
        DERIVE.replace("claude", "claude --continue", 1),
    ],
)
def test_every_other_line_runs_as_written_and_reports_none(run, runner, tmp_path, line):
    script = runner.compose_script([line], str(tmp_path), "f.tsv", session_file=str(run.file))
    copies = 2 if runner.line_kind(line) == runner.HEADLESS else 1
    assert script.splitlines().count(line) == copies
    status, out = run.chain([line])
    assert status == 0, out
    assert document_of(run.file) == {"line": 1, "sessions": []}
    assert [path.name for path in run.file.parent.iterdir()] == ["sessions.json"], "nothing left beside"


@pytest.mark.parametrize("line", [AGY, CODEX, INTERACTIVE, DERIVE.replace("claude", "claude --resume 0b7c", 1)])
def test_the_file_names_a_step_with_no_session_as_it_starts_and_keeps_the_earlier_entries(run, line):
    status, out = run.chain([DERIVE, line])
    assert status == 0, out
    assert running_of(run.dir / "seen-1")["skill"] == "derive-tasks"
    assert document_of(run.dir / "seen-2") == {"line": 2, "sessions": run.seen(1)}
    assert running_of(run.dir / "seen-2") is None


def test_a_shell_step_is_named_too_and_the_next_session_stands_again(run):
    copy = run.dir / "shell-step"
    status, out = run.chain([DERIVE, f"cp {run.file} {copy}", REVIEW])
    assert status == 0, out
    assert document_of(copy) == {"line": 2, "sessions": run.seen(1)}
    assert running_of(run.dir / "seen-2")["skill"] == "review-mission-requirements"


def test_a_retry_with_no_session_leaves_the_file_as_it_stands(run):
    status, out = run.chain([CODEX], [STOP_LINE, SUCCESS_LINE])
    assert status == 0, out
    assert run.count() == 2
    assert document_of(run.dir / "seen-1") == document_of(run.dir / "seen-2") == {"line": 1, "sessions": []}


def test_without_the_option_the_ids_are_added_and_no_file_is_written(run):
    status, out = run.chain([DERIVE], handed=False)
    assert status == 0, out
    id_of(run.words(1))
    assert list(run.file.parent.iterdir()) == []


def test_a_file_that_cannot_be_written_is_reported_in_one_line_and_the_chain_goes_on(run):
    run.file = run.dir / "no such directory" / "sessions.json"
    status, out = run.chain([DERIVE, "echo later"])
    assert status == 0, out
    assert [row for row in out.splitlines() if "session file" in row] == [f"The session file {run.file} could not be written."]
    assert "later" in out.splitlines()
    assert not run.file.parent.exists()


def test_a_path_holding_a_space_and_a_quote_is_written(run):
    run.file = run.dir / "it's a dir" / "sessions.json"
    run.file.parent.mkdir()
    status, out = run.chain([DERIVE])
    assert status == 0, out
    assert [named(each)[0] for each in sessions_of(run.file)] == [1]


def test_the_progress_file_is_the_same_with_the_session_file(run):
    progress = run.dir / "progress.json"
    run.runner.main(["chain", "--progress-file", str(progress), "--session-file", str(run.file), "--", DERIVE, REVIEW])
    assert json.loads(progress.read_text(encoding="utf-8")) == {"line": 2, "total": 2, "skill": "review-mission-requirements"}
    assert len(sessions_of(run.file)) == 2


# Which lines take an id.


@pytest.mark.parametrize(
    "line, takes",
    [
        ('claude -p "x"', True),
        ('  claude -p "x"', True),
        ('claude -p "say --resume, -c, and --session-id" --model opus;', True),
        ('claude -p "x" 2>&1 | grep -c done', True),
        ('claude -p "x" # --resume', True),
        ('claude -p "x" --session-id=0b7c', False),
        ('claude -p "x" --resume', False),
        ('claude -p "x" --resume=0b7c;', False),
        ("claude -r 0b7c -p x", False),
        ("claude -c -p x", False),
        ("claude -pc x", False),
        ("claude-desktop x", False),
        ("agy -p x", False),
        ("codex exec x", False),
    ],
)
def test_a_claude_code_line_takes_an_id_unless_its_own_words_name_a_session(runner, line, takes):
    assert runner.takes_session_id(line) is takes


# Auto-assign's line.


def test_the_assigning_line_stands_in_the_file_under_its_id_before_it_starts(run):
    # A brief its prompt holds may name a skill, which the line does not invoke.
    status, out = run.assign("claude -p 'Assign: run /gurita:derive-tasks.' --model opus", ["--session-file", str(run.file)])
    assert status == 1, out
    chosen = id_of(run.words(1))
    assert run.words(1)[3:] == ["-p", "Assign: run /gurita:derive-tasks.", "--model", "opus"]
    (entry,) = run.seen(1)
    assert named(entry) == (1, 1, None, "claude", chosen)
    assert entry["started"] == FIXED_MOMENT
    assert sessions_of(run.file) == [entry]
    assert [path.name for path in run.file.parent.iterdir()] == ["sessions.json"]


@pytest.mark.parametrize("line", ["agy -p 'Assign.'", "codex exec 'Assign.'", "claude -p 'Assign.' --resume 0b7c"])
def test_an_assigning_line_on_another_harness_or_naming_its_session_runs_as_written_and_reports_none(run, line):
    _, out = run.assign(line, ["--session-file", str(run.file)])
    assert run.words(1) == shlex.split(line)
    assert f"Step 1 of 1: {line}" in out.splitlines()
    assert not run.file.exists()


def test_an_assign_run_with_no_session_file_or_one_it_cannot_write_goes_on(run):
    run.assign("claude -p 'Assign.'")
    id_of(run.words(1))
    assert not run.file.exists()
    missing = run.dir / "missing" / "sessions.json"
    _, out = run.assign("claude -p 'Assign.'", ["--session-file", str(missing)])
    assert out.count(f"The session file {missing} could not be written") == 1
    assert run.count() == 2


# What the runner states of it.


@pytest.mark.parametrize("command", ["chain", "assign"])
def test_the_help_and_the_docstring_state_the_report(runner, capsys, command):
    with pytest.raises(SystemExit):
        runner.main([command, "--help"])
    shown = " ".join(capsys.readouterr().out.split())
    assert "--session-file FILE" in shown
    assert "line, total, skill, harness, session id, and started" in shown
    assert re.search(r"fresh --session-id the runner chooses, unless", shown)
    usage = next(row for row in runner.__doc__.splitlines() if row.startswith(f"    runner.py {command} "))
    assert "[--session-file FILE]" in usage
    assert '{"line": N, "total": M, "skill": SKILL or null, "harness": "claude", "session_id": ID' in runner.__doc__
    assert '{"line": N, "sessions": [...]}' in runner.__doc__
