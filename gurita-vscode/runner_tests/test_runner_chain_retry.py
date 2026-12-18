"""The chain's retry: a headless chain line that stopped, on a fixed stop line or on a print
holding no fixed line, is run once more as the recipe wrote it, a Claude Code line under a session id
of its own (`test_runner_step_sessions.py`), inside the one composed script, as a second copy of the
line's `tee` group and check step that runs only when the first check stopped. The second run's print is read as the first's, the chain goes on only when it ends
on a success or no-op line, no line is run a third time, and a line an interrupt ended, its `tee`
group ending with status 130, is not run again.

The chains here run for real through `runner.main`: the session shell is `/bin/sh`, `SHELL` being
unset, running the composed script, whose check steps are this runner started as `runner.py
check`. The headless line is a stand-in, a `/bin/sh` script under `tmp_path` holding a `gurita:`
invocation as its argument, which counts its runs and prints the print scripted for each; no host
command and no model session is started. The script-text tests and the check-step tests start
nothing."""

import re
import shlex

import pytest

from as_written import as_written

STOP_LINE = "No task matches the given name."
SUCCESS_LINE = "Task completed."
NO_OP_LINE = "No task completed — no file changed."
NO_FIXED_LINE = "The session ended before its message."

HEADLESS = 'claude -p "/gurita:derive-tasks --mission "$GURITA_PATH""'
INTERACTIVE = 'claude "/gurita:complete-all-tasks --mission "$GURITA_PATH""; # interactive'
SHELL_STEP = "source env.sh"

STAND_IN = """#!/bin/sh
dir=$(dirname "$0")
echo run >> "$dir/runs"
count=$(wc -l < "$dir/runs" | tr -d ' ')
cat "$dir/print-$count"
"""


# The composed script.


def group_rows(script, line):
    """The row indexes at which `line` stands in the script, each inside a `tee` group."""
    rows = script.splitlines()
    found = [index for index, row in enumerate(rows) if row == line]
    for index in found:
        assert rows[index - 1] == "{"
        assert rows[index + 1].startswith("} | command tee ")
    return found


def test_a_headless_line_stands_twice_as_written_each_in_a_tee_group_to_the_same_file(runner, tmp_path):
    script = as_written(runner.compose_script([SHELL_STEP, HEADLESS, INTERACTIVE], str(tmp_path), "fixed_lines.tsv"))
    rows = script.splitlines()
    first, second = group_rows(script, HEADLESS)
    output = shlex.quote(runner.print_file(str(tmp_path), 2))
    assert rows[first + 1] == rows[second + 1] == f"}} | command tee {output}"
    assert rows.count(SHELL_STEP) == 1 and rows.count(INTERACTIVE) == 1


def test_the_second_copy_runs_only_when_the_first_check_exits_with_the_retry_status(runner, tmp_path):
    script = as_written(runner.compose_script([HEADLESS, "echo later"], str(tmp_path), "fixed_lines.tsv"))
    rows = script.splitlines()
    first, second = group_rows(script, HEADLESS)
    first_check, second_check = rows[first + 2], rows[second + 2]
    # The first check is handed the status its tee group ended with and opens the retry's group.
    assert " check " in first_check and first_check.endswith(' --line 1 --first-run "$?" || {')
    assert rows[first + 3] == f'[ "$?" -eq {runner.RETRY_STATUS} ] || exit 1'
    # The second check is the plain one, ending the shell on anything but a continuing line.
    assert " check " in second_check and second_check.endswith(" --line 1 || exit 1")
    assert "--first-run" not in second_check
    assert second_check == first_check.replace(' --first-run "$?" || {', " || exit 1")
    assert rows[second + 3] == "}"
    assert rows.index("echo later") > second + 3


def test_no_third_copy_of_a_line_stands_in_the_script(runner, tmp_path):
    script = as_written(runner.compose_script([HEADLESS, HEADLESS.replace("derive-tasks", "finish-mission")], str(tmp_path), "f.tsv"))
    rows = script.splitlines()
    assert rows.count(HEADLESS) == 2
    assert script.count("command tee") == 4
    assert script.count(" check ") == 4
    assert script.count("--first-run") == 2


def test_the_retry_adds_nothing_to_the_line_but_a_claude_code_session_id_of_its_own(runner, tmp_path):
    lines = [
        'claude -p "/gurita:derive-tasks --mission "$GURITA_PATH"" --model "opus" --effort xhigh;',
        "agy -p '/gurita:derive-tasks --mission '\"$GURITA_PATH\" --output-format stream-json",
        "codex exec '$gurita:derive-tasks --mission '\"$GURITA_PATH\" --json",
    ]
    composed = runner.compose_script(lines, str(tmp_path), "fixed_lines.tsv")
    script = as_written(composed)
    for line in lines:
        assert len(group_rows(script, line)) == 2
    for word in ("--resume", "--conversation", "--session-id", "exec resume"):
        assert word not in script
    ids = re.findall(r"^claude --session-id (\S+) ", composed, re.MULTILINE)
    assert len(ids) == len(set(ids)) == composed.count("--session-id") == 2


def test_the_retry_marker_names_the_step_and_shows_the_line_as_its_step_marker_does(runner, tmp_path):
    values = {"GURITA_PATH": "missions/mission_sample/"}
    assert runner.retry_marker(2, 4, HEADLESS, values) == (
        "Running step 2 of 4 once more, its first run having stopped: "
        'claude -p "/gurita:derive-tasks --mission "missions/mission_sample/""'
    )
    script = as_written(runner.compose_script([SHELL_STEP, HEADLESS], str(tmp_path), "fixed_lines.tsv", values))
    rows = script.splitlines()
    first, second = group_rows(script, HEADLESS)
    marker = "printf '%s\\n' " + shlex.quote(runner.retry_marker(2, 2, HEADLESS, values))
    # It is printed quoted, between the two groups, so outside both tees and never in the print read.
    assert rows.count(marker) == 1
    assert first + 1 < rows.index(marker) == second - 2


def test_a_task_session_s_script_holds_its_line_once_with_no_check_and_no_retry(runner, tmp_path):
    script = runner.compose_script([HEADLESS], str(tmp_path), "fixed_lines.tsv", checked=False)
    assert len(group_rows(script, HEADLESS)) == 1
    assert " check " not in script and "once more" not in script and "--first-run" not in script


# The check step of a line's first run.


def run_check(runner, fixed_lines_file, tmp_path, message, first_run=None):
    output = tmp_path / "out-1.txt"
    output.write_text(message, encoding="utf-8")
    verdicts = tmp_path / "verdicts.tsv"
    argv = ["check", "--fixed-lines", str(fixed_lines_file), "--output", str(output)]
    argv += ["--verdicts", str(verdicts), "--line", "1"]
    if first_run is not None:
        argv += ["--first-run", str(first_run)]
    status = runner.main(argv)
    return status, verdicts.read_text(encoding="utf-8")


@pytest.mark.parametrize(
    "message, read",
    [
        (f"{STOP_LINE}\nFirst task\n", STOP_LINE),
        (f"{NO_FIXED_LINE}\n", NO_FIXED_LINE),
        ("Requirements converged — ready for task derivation.\n", "Requirements converged — ready for task derivation."),
        ("", ""),
    ],
    ids=["stop line", "no fixed line", "verdict line alone", "empty print"],
)
@pytest.mark.parametrize("line_status", [0, 1, 143])
def test_a_first_run_that_stopped_is_recorded_as_retried_and_exits_with_the_retry_status(
    runner, fixed_lines_file, tmp_path, message, read, line_status
):
    status, recorded = run_check(runner, fixed_lines_file, tmp_path, message, first_run=line_status)
    assert status == runner.RETRY_STATUS == 75
    assert recorded == f"1\t{runner.RETRY}\t{read}\n"


@pytest.mark.parametrize("message", [f"{STOP_LINE}\n", f"{NO_FIXED_LINE}\n", ""])
def test_a_first_run_an_interrupt_ended_is_recorded_as_stopped_and_not_retried(
    runner, fixed_lines_file, tmp_path, message
):
    status, recorded = run_check(runner, fixed_lines_file, tmp_path, message, first_run=runner.INTERRUPTED_STATUS)
    assert runner.INTERRUPTED_STATUS == 130
    assert status == 1
    assert recorded == f"1\t{runner.STOP}\t{message.strip()}\n"


@pytest.mark.parametrize("line", [SUCCESS_LINE, NO_OP_LINE])
@pytest.mark.parametrize("line_status", [0, 1, 130])
def test_a_first_run_ending_on_a_continuing_line_goes_on_with_no_retry(
    runner, fixed_lines_file, tmp_path, line, line_status
):
    status, recorded = run_check(runner, fixed_lines_file, tmp_path, f"{line}\n", first_run=line_status)
    assert status == 0
    assert recorded == f"1\t{runner.CONTINUE}\t{line}\n"


@pytest.mark.parametrize("message", [f"{STOP_LINE}\n", f"{NO_FIXED_LINE}\n", ""])
def test_a_second_run_that_stopped_exits_1_as_a_stop(runner, fixed_lines_file, tmp_path, message):
    status, recorded = run_check(runner, fixed_lines_file, tmp_path, message)
    assert status == 1
    assert recorded == f"1\t{runner.STOP}\t{message.strip()}\n"


# The report.


def write_records(runner, run_dir, progress, records):
    (run_dir / runner.PROGRESS_FILE).write_text(f"{progress}\n", encoding="utf-8")
    rows = "".join(f"{number}\t{outcome}\t{line}\n" for number, outcome, line in records)
    (run_dir / runner.VERDICTS_FILE).write_text(rows, encoding="utf-8")


def test_the_report_of_a_line_that_stopped_twice_names_both_lines_read(runner, tmp_path):
    lines = ["source env.sh", HEADLESS, "echo never"]
    write_records(runner, tmp_path, "2", [(2, runner.RETRY, NO_FIXED_LINE), (2, runner.STOP, STOP_LINE)])
    printed, finished = runner.report(lines, str(tmp_path), 1)
    assert not finished
    assert printed == [
        f"Chain stopped at recipe line 2 of 3: {HEADLESS}",
        f"Run ended on: {STOP_LINE}",
        f"The line was run twice, its first run ending on: {NO_FIXED_LINE}",
    ]


def test_the_report_of_a_line_that_printed_nothing_twice_says_so_for_both_runs(runner, tmp_path):
    write_records(runner, tmp_path, "1", [(1, runner.RETRY, ""), (1, runner.STOP, "")])
    printed, finished = runner.report([HEADLESS], str(tmp_path), 1)
    assert not finished
    assert printed[1:] == [
        "Run ended on: (the line printed nothing)",
        "The line was run twice, its first run ending on: (the line printed nothing)",
    ]


def test_the_report_of_a_line_an_interrupt_stopped_on_its_first_run_names_one_run(runner, tmp_path):
    write_records(runner, tmp_path, "1", [(1, runner.STOP, NO_FIXED_LINE)])
    printed, finished = runner.report([HEADLESS, "echo never"], str(tmp_path), 1)
    assert not finished
    assert printed == [f"Chain stopped at recipe line 1 of 2: {HEADLESS}", f"Run ended on: {NO_FIXED_LINE}"]


def test_an_earlier_line_s_retry_is_not_told_of_a_later_line_that_stopped_at_once(runner, tmp_path):
    lines = [HEADLESS, HEADLESS.replace("derive-tasks", "finish-mission")]
    records = [(1, runner.RETRY, STOP_LINE), (1, runner.CONTINUE, SUCCESS_LINE), (2, runner.STOP, STOP_LINE)]
    write_records(runner, tmp_path, "2", records)
    printed, finished = runner.report(lines, str(tmp_path), 1)
    assert not finished
    assert printed == [f"Chain stopped at recipe line 2 of 2: {lines[1]}", f"Run ended on: {STOP_LINE}"]


def test_the_report_of_a_chain_whose_retried_line_went_on_is_that_of_a_finished_chain(runner, tmp_path):
    write_records(runner, tmp_path, runner.END_MARK, [(1, runner.RETRY, STOP_LINE), (1, runner.CONTINUE, SUCCESS_LINE)])
    printed, finished = runner.report([HEADLESS], str(tmp_path), 0)
    assert finished
    assert printed == [f"Chain finished after recipe line 1 of 1: {HEADLESS}", f"Run ended on: {SUCCESS_LINE}"]


def test_a_shell_that_exited_during_a_line_s_second_run_ended_the_chain_early(runner, tmp_path):
    write_records(runner, tmp_path, "1", [(1, runner.RETRY, STOP_LINE)])
    printed, finished = runner.report([HEADLESS, "echo never"], str(tmp_path), 130)
    assert not finished
    assert printed == [
        f"Chain ended early, its shell exiting with status 130, at recipe line 1 of 2: {HEADLESS}",
        f"Run ended on: {STOP_LINE}",
    ]


# The chain, run for real under /bin/sh with a stand-in line.


class Chain:
    """A chain of one stand-in headless line and one later shell step, run through `runner.main`."""

    def __init__(self, runner, tmp_path, capfd):
        self.runner = runner
        self.dir = tmp_path
        self.capfd = capfd
        self.cli = tmp_path / "stand-in.sh"
        self.cli.write_text(STAND_IN, encoding="utf-8")
        self.later = tmp_path / "later"
        self.headless = f'/bin/sh {shlex.quote(str(self.cli))} -p "/gurita:derive-tasks --mission m/"'
        self.lines = [self.headless, f"echo ran > {shlex.quote(str(self.later))}"]

    def run(self, *prints):
        """Run the chain with the stand-in printing `prints`, one per run; the exit status and
        everything the run wrote to the terminal."""
        assert self.runner.line_kind(self.headless) == self.runner.HEADLESS
        for number, text in enumerate(prints, start=1):
            (self.dir / f"print-{number}").write_text(text, encoding="utf-8")
        status = self.runner.main(["chain", "--", *self.lines])
        return status, self.capfd.readouterr().out

    @property
    def runs(self):
        """How many times the headless line ran."""
        path = self.dir / "runs"
        return len(path.read_text(encoding="utf-8").splitlines()) if path.exists() else 0

    @property
    def retried(self):
        return f"Running step 1 of 2 once more, its first run having stopped: {self.headless}"


@pytest.fixture
def chain(runner, monkeypatch, fixed_lines_file, tmp_path, capfd):
    monkeypatch.delenv("SHELL", raising=False)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(fixed_lines_file))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    return Chain(runner, tmp_path, capfd)


@pytest.mark.parametrize(
    "first",
    [f"{STOP_LINE}\nFirst task\n", f"{NO_FIXED_LINE}\n", ""],
    ids=["stop line", "no fixed line", "empty print"],
)
@pytest.mark.parametrize("second", [SUCCESS_LINE, NO_OP_LINE], ids=["success line", "no-op line"])
def test_a_line_that_stops_once_and_then_succeeds_is_run_twice_and_the_chain_goes_on(chain, first, second):
    status, out = chain.run(first, f"Working on it.\n{second}\n")
    assert status == 0, out
    assert chain.runs == 2
    assert chain.later.read_text(encoding="utf-8") == "ran\n", "the line after it ran"
    assert out.count(chain.retried) == 1
    assert out.index(first.strip()) < out.index(chain.retried) < out.index(second), "both prints reach the terminal"
    assert out.rstrip().splitlines()[-2:] == [
        f"Chain finished after recipe line 2 of 2: {chain.lines[1]}",
        "Run ended on: a shell step, which is not read",
    ]


@pytest.mark.parametrize(
    "first, first_read",
    [(f"{STOP_LINE}\nFirst task\n", STOP_LINE), (f"{NO_FIXED_LINE}\n", NO_FIXED_LINE), ("", "(the line printed nothing)")],
    ids=["stop line", "no fixed line", "empty print"],
)
@pytest.mark.parametrize(
    "second, second_read",
    [
        ("Scope gate closed — the scope is held or could not be checked.\nmission_a/\n", "Scope gate closed — the scope is held or could not be checked."),
        ("Still nothing to read.\n", "Still nothing to read."),
    ],
    ids=["then a stop line", "then no fixed line"],
)
def test_a_line_that_stops_twice_stops_the_chain_and_is_never_run_a_third_time(chain, first, first_read, second, second_read):
    # A third print stands ready, a success line: a third run would read it and let the chain go on.
    status, out = chain.run(first, second, f"{SUCCESS_LINE}\n")
    assert status == 1, out
    assert chain.runs == 2
    assert not chain.later.exists(), "no later line ran"
    assert out.count(chain.retried) == 1
    assert out.rstrip().splitlines()[-3:] == [
        f"Chain stopped at recipe line 1 of 2: {chain.headless}",
        f"Run ended on: {second_read}",
        f"The line was run twice, its first run ending on: {first_read}",
    ]


@pytest.mark.parametrize("line", [SUCCESS_LINE, NO_OP_LINE])
def test_a_line_that_ends_on_a_continuing_line_at_once_is_run_once(chain, line):
    status, out = chain.run(f"{line}\n", f"{STOP_LINE}\n")
    assert status == 0, out
    assert chain.runs == 1
    assert chain.later.exists()
    assert "once more" not in out


def test_the_second_run_s_print_is_read_alone_the_first_s_success_line_not_carried_over(chain):
    # The first run stops below a success line; the second prints no fixed line at all.
    status, out = chain.run(f"{SUCCESS_LINE}\n{STOP_LINE}\n", "Nothing of note.\n")
    assert status == 1, out
    assert chain.runs == 2
    assert out.rstrip().splitlines()[-2:] == [
        "Run ended on: Nothing of note.",
        f"The line was run twice, its first run ending on: {STOP_LINE}",
    ]


def test_a_line_an_interrupt_ended_is_not_run_again(chain, runner, monkeypatch):
    # The first check is handed 130, the status a tee group an interrupt ended leaves in bash and
    # sh, in place of the status the stand-in's group really ended with.
    compose = runner.compose_script

    def interrupted(*args, **kwargs):
        script = compose(*args, **kwargs)
        assert script.count('--first-run "$?"') == 1
        return script.replace('--first-run "$?"', f"--first-run {runner.INTERRUPTED_STATUS}")

    monkeypatch.setattr(runner, "compose_script", interrupted)
    status, out = chain.run(f"{NO_FIXED_LINE}\n", f"{SUCCESS_LINE}\n")
    assert status == 1, out
    assert chain.runs == 1
    assert not chain.later.exists()
    assert "once more" not in out
    assert out.rstrip().splitlines()[-2:] == [
        f"Chain stopped at recipe line 1 of 2: {chain.headless}",
        f"Run ended on: {NO_FIXED_LINE}",
    ]


# The help.


def test_the_chain_help_tells_of_the_one_retry(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["chain", "--help"])
    out = " ".join(capsys.readouterr().out.split())
    assert "it is run once more as written, in a fresh session" in out
    assert "No line is run a third time." in out


def test_the_check_help_lists_the_first_run_option(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["check", "--help"])
    assert "--first-run STATUS" in capsys.readouterr().out
