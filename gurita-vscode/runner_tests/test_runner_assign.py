"""Auto-assign's check, `runner.py assign`: handed the composed headless line, the remaining task
titles, and the enabled harnesses with their model and effort lists, it runs the line in a fresh
session, checks every entry of its print on its own, for its form and its values, and writes the
entries taken, the tasks left with their reasons, and the entries refused into the result file it
is handed, whole at once, before it prints its end.

No test starts a shell session: the command is run through `runner.main` with the one function
that would start the line's session, `run_assign_session`, replaced by a stub returning a canned
print and the line's recorded exit status, `subprocess.Popen` refused outright, and the keypress
wait replaced by a recorder; the session function itself is driven with `subprocess.Popen`
replaced by a stand-in that records what it was started with and leaves the run-local files a
real session would. The example entry the extension's assigning prompt, `assign_prompt.md`, gives
the run is checked the same way, as the one print of a stubbed session."""

import json
import os
import shlex
from pathlib import Path

import pytest

from as_written import as_written

LINE = "claude -p 'Assign the tasks.' --model opus --effort high"
TITLES = ("Add The Parser", "Write The Docs", "Port The Runner")
ENABLED = [
    "--harness", "claude",
    "--model", "claude", "opus",
    "--model", "claude", "sonnet",
    "--effort", "claude", "xhigh",
    "--effort", "claude", "high",
    "--harness", "codex",
    "--model", "codex", "gpt-6-luna",
    "--effort", "codex", "high",
]  # fmt: skip
# The prompt of the run that assigns a mission's tasks, the extension's own file beside the runner.
ASSIGN_PROMPT = Path(__file__).resolve().parent.parent / "assign_prompt.md"
# Claude Code's model and effort lists as the extension ships them (`SHIPPED_LISTS` in
# `src/harnessSettings.ts`).
SHIPPED_CLAUDE = [
    "--harness", "claude",
    "--model", "claude", "fable",
    "--model", "claude", "opus",
    "--model", "claude", "sonnet",
    "--effort", "claude", "xhigh",
    "--effort", "claude", "high",
    "--effort", "claude", "medium",
]  # fmt: skip


def entry(title, harness="claude", model="opus", effort="xhigh"):
    return "Task assignment: " + json.dumps({"title": title, "harness": harness, "model": model, "effort": effort})


def taken(title, harness="claude", model="opus", effort="xhigh"):
    return {"title": title, "harness": harness, "model": model, "effort": effort}


def titles(*names):
    return [part for name in names for part in ("--title", name)]


@pytest.fixture(autouse=True)
def no_shell(runner, monkeypatch):
    """Refuse every process start."""

    def refuse(*args, **kwargs):
        raise AssertionError("a test started a process")

    monkeypatch.setattr(runner.subprocess, "Popen", refuse)


@pytest.fixture
def waits(runner, monkeypatch):
    """Each keypress wait the run made."""
    recorded = []
    monkeypatch.setattr(runner, "wait_for_key", lambda: recorded.append(True))
    return recorded


class Session:
    """A stand-in for `run_assign_session`: records each line it is handed and the run directory,
    which must stand while the session runs, and returns the canned print with the line's exit
    status as the session's script would have recorded it."""

    def __init__(self, runner, output, line_status="0\n", status=0):
        self.left = runner.AssignPrint(status, line_status, output)
        self.calls = []

    def __call__(self, line, run_dir):
        assert os.path.isdir(run_dir)
        self.calls.append((line, run_dir))
        return self.left


def run_assign(runner, capsys, monkeypatch, tmp_path, output, extra=None, line_status="0\n", status=0):
    """Run `assign` through `runner.main` over the canned print; its exit status, its stdout and
    stderr, the result file's document (None when none stands), and the session stub."""
    session = Session(runner, output, line_status, status)
    monkeypatch.setattr(runner, "run_assign_session", session)
    result = tmp_path / "result.json"
    arguments = extra if extra is not None else [*titles(*TITLES), *ENABLED]
    exit_status = runner.main(["assign", "--line", LINE, *arguments, "--result-file", str(result)])
    captured = capsys.readouterr()
    document = json.loads(result.read_text(encoding="utf-8")) if result.exists() else None
    return exit_status, captured.out, captured.err, document, session


def end_lines(out):
    """The lines of the run's end, after the blank line that opens it, the stubbed session having
    printed nothing."""
    assert out.startswith("\n")
    return out[1:].splitlines()


# Entries taken.


def test_every_entry_that_passes_is_taken_and_written_to_the_result_file(runner, capsys, monkeypatch, tmp_path, waits):
    output = "\n".join(
        [
            "I read the guideline and assigned each task.",
            entry("Port The Runner", "codex", "gpt-6-luna", "high"),
            "  " + entry("Add The Parser") + "  ",
            entry("Write The Docs", "claude", "sonnet", "high"),
            "Done.",
        ]
    )
    status, out, err, document, session = run_assign(runner, capsys, monkeypatch, tmp_path, output + "\n")
    assert status == 0
    assert err == ""
    # The line runs as handed, a session id the runner chose added after its command.
    assert as_written(session.calls[0][0]) == LINE
    assert document == {
        "taken": [
            taken("Add The Parser"),
            taken("Write The Docs", "claude", "sonnet", "high"),
            taken("Port The Runner", "codex", "gpt-6-luna", "high"),
        ],
        "left": [],
        "refused": [],
        "line_failure": None,
    }
    assert end_lines(out) == [
        "Auto-assign took 3 of 3 remaining tasks",
        "Task taken: Add The Parser — claude, opus, xhigh",
        "Task taken: Write The Docs — claude, sonnet, high",
        "Task taken: Port The Runner — codex, gpt-6-luna, high",
    ]
    assert waits == [True]


def test_the_session_runs_in_a_run_directory_removed_once_it_ended(runner, capsys, monkeypatch, tmp_path, waits):
    _, _, _, _, session = run_assign(runner, capsys, monkeypatch, tmp_path, entry("Add The Parser") + "\n")
    ((_, run_dir),) = session.calls
    assert os.path.basename(run_dir).startswith("gurita-assign-")
    assert not os.path.exists(run_dir)


def test_values_are_compared_with_their_outer_whitespace_stripped(runner, capsys, monkeypatch, tmp_path, waits):
    output = entry(" Add The Parser ", " claude", "opus ", " xhigh ") + "\n"
    status, _, _, document, _ = run_assign(
        runner, capsys, monkeypatch, tmp_path, output, [*titles("Add The Parser"), *ENABLED]
    )
    assert status == 0
    assert document["taken"] == [taken("Add The Parser")]


def test_a_model_and_an_effort_are_never_checked_against_each_other(runner, capsys, monkeypatch, tmp_path, waits):
    output = entry("Add The Parser", "claude", "sonnet", "xhigh") + "\n"
    _, _, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output, [*titles("Add The Parser"), *ENABLED])
    assert document["taken"] == [taken("Add The Parser", "claude", "sonnet", "xhigh")]


# An entry failing a value.


@pytest.mark.parametrize(
    "values, reason",
    [
        (
            ("antigravity", "claude-opus-5-5", "high"),
            'its entry names the harness "antigravity", not one of the enabled harnesses (claude, codex)',
        ),
        (("codex", "gpt-5", "high"), 'its entry names the model "gpt-5", not in the model list of codex'),
        (("claude", "gpt-6-luna", "high"), 'its entry names the model "gpt-6-luna", not in the model list of claude'),
        (("codex", "gpt-6-luna", "xhigh"), 'its entry names the effort "xhigh", not in the effort list of codex'),
        (("claude", "opus", "low"), 'its entry names the effort "low", not in the effort list of claude'),
    ],
    ids=["harness not enabled", "model in no list", "model of another harness", "effort of another harness", "effort in no list"],
)
def test_an_entry_failing_a_value_leaves_its_task_and_the_others_are_taken(
    runner, capsys, monkeypatch, tmp_path, waits, values, reason
):
    output = "\n".join([entry("Add The Parser"), entry("Write The Docs", *values), entry("Port The Runner")]) + "\n"
    status, out, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output)
    assert status == 1
    assert document["taken"] == [taken("Add The Parser"), taken("Port The Runner")]
    assert document["left"] == [{"title": "Write The Docs", "reason": reason}]
    assert document["refused"] == []
    assert f"Task left: Write The Docs — {reason}" in end_lines(out)
    assert end_lines(out)[0] == "Auto-assign took 2 of 3 remaining tasks"


# An entry failing its form.


@pytest.mark.parametrize(
    "fields, reason",
    [
        (
            {"title": "Write The Docs", "harness": "claude", "model": "opus", "effort": "high", "why": "docs"},
            'it holds the field "why", not one of title, harness, model, effort',
        ),
        ({"title": "Write The Docs", "harness": "claude", "effort": "high"}, "it holds no model"),
        ({"title": "Write The Docs", "harness": "claude", "model": "opus", "effort": "  "}, "its effort is blank or not a string"),
        ({"title": "Write The Docs", "harness": "claude", "model": 5, "effort": "high"}, "its model is blank or not a string"),
        ({"title": "Write The Docs", "harness": None, "model": "opus", "effort": "high"}, "its harness is blank or not a string"),
    ],
    ids=["field of its own", "field missing", "blank field", "number", "null"],
)
def test_an_entry_not_in_form_whose_title_reads_leaves_its_task(
    runner, capsys, monkeypatch, tmp_path, waits, fields, reason
):
    output = "\n".join([entry("Add The Parser"), "Task assignment: " + json.dumps(fields), entry("Port The Runner")])
    status, _, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output + "\n")
    assert status == 1
    assert document["taken"] == [taken("Add The Parser"), taken("Port The Runner")]
    assert document["left"] == [{"title": "Write The Docs", "reason": f"its entry is not in form: {reason}"}]
    assert document["refused"] == []


@pytest.mark.parametrize(
    "text, reason",
    [
        ("Task assignment: Write The Docs, claude, opus, high", "what follows its mark is not one JSON object"),
        ("Task assignment:", "what follows its mark is not one JSON object"),
        ('Task assignment: ["Write The Docs", "claude", "opus", "high"]', "what follows its mark is not one JSON object"),
        (entry("Write The Docs") + " and that is all", "what follows its mark is not one JSON object"),
        ('Task assignment: {"harness": "claude", "model": "opus", "effort": "high"}', "it holds no title"),
        (entry(" "), "its title is blank or not a string"),
        ('Task assignment: {"title": 7, "harness": "claude", "model": "opus", "effort": "high"}', "its title is blank or not a string"),
        (
            'Task assignment: {"title": "Write The Docs", "title": "Port The Runner", "harness": "claude", "model": "opus", "effort": "high"}',
            'it holds the field "title" more than once',
        ),
        (
            'Task assignment: {"title": "Write The Docs", "harness": "claude", "model": "opus", "model": "sonnet", "effort": "high"}',
            'it holds the field "model" more than once',
        ),
    ],
    ids=["fields as prose", "nothing after the mark", "array", "text after the object", "no title", "blank title", "title a number", "title twice", "model twice"],
)
def test_an_entry_whose_title_cannot_be_read_is_refused_and_its_task_left_out(
    runner, capsys, monkeypatch, tmp_path, waits, text, reason
):
    output = "\n".join([entry("Add The Parser"), text, entry("Port The Runner")]) + "\n"
    status, out, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output)
    assert status == 1
    assert document["taken"] == [taken("Add The Parser"), taken("Port The Runner")]
    assert document["left"] == [{"title": "Write The Docs", "reason": "the print holds no entry for it"}]
    assert document["refused"] == [{"entry": text, "reason": f"it is not in form: {reason}"}]
    assert f"Entry refused: {text} — it is not in form: {reason}" in end_lines(out)


# Titles off the list, named twice, or left out.


def test_an_entry_naming_a_title_not_on_the_list_is_refused_and_leaves_no_task(
    runner, capsys, monkeypatch, tmp_path, waits
):
    output = "\n".join([entry(title) for title in TITLES] + [entry("Add the parser"), entry("Ship It")]) + "\n"
    status, out, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output)
    assert document["taken"] == [taken(title) for title in TITLES]
    assert document["left"] == []
    assert document["refused"] == [
        {"entry": entry("Add the parser"), "reason": 'it names "Add the parser", not one of the remaining tasks'},
        {"entry": entry("Ship It"), "reason": 'it names "Ship It", not one of the remaining tasks'},
    ]
    assert end_lines(out)[-1] == f'Entry refused: {entry("Ship It")} — it names "Ship It", not one of the remaining tasks'
    assert status == 0, "every remaining task was taken"


@pytest.mark.parametrize(
    "second",
    [entry("Write The Docs"), entry("Write The Docs", "codex", "gpt-6-luna", "high"), 'Task assignment: {"title": "Write The Docs"}'],
    ids=["the same entry", "another assignment", "an entry not in form"],
)
def test_a_task_named_by_more_than_one_entry_is_left(runner, capsys, monkeypatch, tmp_path, waits, second):
    output = "\n".join([entry("Add The Parser"), entry("Write The Docs"), entry("Port The Runner"), second]) + "\n"
    status, _, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output)
    assert status == 1
    assert document["taken"] == [taken("Add The Parser"), taken("Port The Runner")]
    assert document["left"] == [{"title": "Write The Docs", "reason": "the print names it in 2 entries"}]
    assert document["refused"] == []


def test_a_task_the_print_left_out_is_left(runner, capsys, monkeypatch, tmp_path, waits):
    output = "\n".join([entry("Port The Runner"), entry("Add The Parser")]) + "\n"
    status, out, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output)
    assert status == 1
    assert document["taken"] == [taken("Add The Parser"), taken("Port The Runner")]
    assert document["left"] == [{"title": "Write The Docs", "reason": "the print holds no entry for it"}]
    assert "Task left: Write The Docs — the print holds no entry for it" in end_lines(out)


@pytest.mark.parametrize(
    "output, refused",
    [
        ("", []),
        ("I could not read the guideline, so I assign nothing.\n", []),
        ("- " + entry("Add The Parser") + "\n**Task assignment:** {}\n", []),
        (json.dumps(taken("Add The Parser")) + "\n", []),
        ("Task assignment: none\n", [{"entry": "Task assignment: none", "reason": "it is not in form: what follows its mark is not one JSON object"}]),
    ],
    ids=["empty print", "prose", "entries behind other text", "an object with no mark", "an unreadable entry"],
)
def test_a_print_holding_no_readable_entry_takes_nothing(runner, capsys, monkeypatch, tmp_path, waits, output, refused):
    status, out, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output)
    assert status == 1
    assert document == {
        "taken": [],
        "left": [{"title": title, "reason": "the print holds no readable entry"} for title in TITLES],
        "refused": refused,
        "line_failure": None,
    }
    assert end_lines(out)[0] == "Auto-assign took 0 of 3 remaining tasks"
    assert waits == [True]


# A failed line.


@pytest.mark.parametrize(
    "line_status, shell_status, failure",
    [
        ("1\n", 0, "the assigning line exited with status 1"),
        ("130\n", 0, "the assigning line exited with status 130"),
        (None, 130, "the assigning line did not run to its end, its shell exiting with status 130"),
        (None, 0, "the assigning line did not run to its end, its shell exiting with status 0"),
    ],
    ids=["exits 1", "interrupted", "cut off with its shell", "no status recorded"],
)
def test_a_line_that_failed_takes_nothing_whatever_its_print_holds(
    runner, capsys, monkeypatch, tmp_path, waits, line_status, shell_status, failure
):
    output = "\n".join(entry(title) for title in TITLES) + "\n"
    status, out, _, document, _ = run_assign(
        runner, capsys, monkeypatch, tmp_path, output, line_status=line_status, status=shell_status
    )
    assert status == 1
    assert document == {
        "taken": [],
        "left": [{"title": title, "reason": failure} for title in TITLES],
        "refused": [],
        "line_failure": failure,
    }
    assert end_lines(out) == [f"Auto-assign took nothing: {failure}"] + [
        f"Task left: {title} — {failure}" for title in TITLES
    ]


# Refusals before anything runs.


@pytest.mark.parametrize(
    "line, extra, error",
    [
        ("  ", [*titles("Add The Parser"), *ENABLED], "the assigning line is blank"),
        (LINE, [*titles("Add The Parser", " "), *ENABLED], "a handed task title is blank"),
        (LINE, [*titles("Add The Parser", "Add The Parser "), *ENABLED], 'the task "Add The Parser" is handed twice'),
        (LINE, ["--harness", "gemini"], 'the harness "gemini" is not one of claude, antigravity, codex'),
        (LINE, ["--harness", "claude", "--harness", "claude"], 'the harness "claude" is handed twice'),
        (LINE, ["--harness", "claude", "--model", "codex", "gpt-6-luna"], 'the model "gpt-6-luna" is handed for "codex", a harness no --harness hands'),
        (LINE, ["--harness", "claude", "--effort", "agy", "high"], 'the effort "high" is handed for "agy", a harness no --harness hands'),
        (LINE, ["--harness", "claude", "--model", "claude", " "], 'a blank model is handed for "claude"'),
        (LINE, ["--harness", "claude", "--effort", "claude", ""], 'a blank effort is handed for "claude"'),
    ],
    ids=["blank line", "blank title", "title twice", "unknown harness", "harness twice", "model for no harness", "effort for no harness", "blank model", "blank effort"],
)
def test_handed_values_not_in_form_are_refused_before_anything_runs(
    runner, capsys, monkeypatch, tmp_path, waits, line, extra, error
):
    session = Session(runner, entry("Add The Parser"))
    monkeypatch.setattr(runner, "run_assign_session", session)
    result = tmp_path / "result.json"
    status = runner.main(["assign", "--line", line, *extra, "--result-file", str(result)])
    captured = capsys.readouterr()
    assert status == 1
    assert captured.out == ""
    assert captured.err == f"Error: {error}\n"
    assert session.calls == []
    assert not result.exists()
    assert waits == []


@pytest.mark.parametrize(
    "argv",
    [["assign", "--result-file", "r.json"], ["assign", "--line", LINE], ["assign", "--line", LINE, "--result-file", "r.json", "--model", "claude"]],
    ids=["no line", "no result file", "a model group short of its value"],
)
def test_a_command_line_short_of_a_required_value_is_refused(runner, capsys, argv):
    with pytest.raises(SystemExit) as exited:
        runner.main(argv)
    assert exited.value.code == 2
    capsys.readouterr()


# The result file and the run's close.


@pytest.mark.parametrize(
    "output, close, waited",
    [
        ("\n".join(entry(title) for title in TITLES), True, []),
        ("\n".join(entry(title) for title in TITLES), False, [True]),
        (entry("Add The Parser"), True, [True]),
    ],
    ids=["every task taken, closing", "every task taken, not closing", "a task left, closing"],
)
def test_only_a_run_that_took_every_task_closes_without_waiting(
    runner, capsys, monkeypatch, tmp_path, waits, output, close, waited
):
    monkeypatch.setattr(runner, "run_assign_session", Session(runner, output + "\n"))
    result = tmp_path / "result.json"
    closing = ["--close-when-finished"] if close else []
    runner.main(["assign", *closing, "--line", LINE, *titles(*TITLES), *ENABLED, "--result-file", str(result)])
    capsys.readouterr()
    assert result.exists()
    assert waits == waited


def test_the_result_file_replaces_any_earlier_one_whole_at_once(runner, capsys, monkeypatch, tmp_path, waits):
    result = tmp_path / "result.json"
    result.write_text("earlier\n", encoding="utf-8")
    renames = []
    replace = runner.os.replace

    def record(source, target):
        renames.append((open(source, encoding="utf-8").read(), open(target, encoding="utf-8").read()))
        replace(source, target)

    monkeypatch.setattr(runner.os, "replace", record)
    _, _, _, document, _ = run_assign(runner, capsys, monkeypatch, tmp_path, entry("Add The Parser") + "\n")
    ((written, standing),) = renames
    assert standing == "earlier\n", "the file stands untouched until the whole new one is renamed over it"
    assert json.loads(written) == document
    assert written.endswith("\n") and written.startswith('{\n  "taken": [')
    assert sorted(path.name for path in tmp_path.iterdir()) == ["result.json"]


def test_a_title_outside_ascii_is_written_as_itself(runner, capsys, monkeypatch, tmp_path, waits):
    output = entry("Résumé — Ünïcode") + "\n"
    _, _, _, _, _ = run_assign(runner, capsys, monkeypatch, tmp_path, output, [*titles("Résumé — Ünïcode"), *ENABLED])
    assert '"title": "Résumé — Ünïcode"' in (tmp_path / "result.json").read_text(encoding="utf-8")


def test_a_result_file_that_cannot_be_written_is_reported_beneath_the_end(runner, capsys, monkeypatch, tmp_path, waits):
    monkeypatch.setattr(runner, "run_assign_session", Session(runner, "\n".join(entry(title) for title in TITLES)))
    result = tmp_path / "missing" / "result.json"
    status = runner.main(
        ["assign", "--close-when-finished", "--line", LINE, *titles(*TITLES), *ENABLED, "--result-file", str(result)]
    )
    out = capsys.readouterr().out
    assert status == 1
    lines = end_lines(out)
    assert lines[0] == "Auto-assign took 3 of 3 remaining tasks"
    assert lines[-1].startswith(f"The result file {result} could not be written: ")
    assert waits == [True]


# The session.


class Shell:
    """A stand-in for `subprocess.Popen` starting the assigning line's session shell: it records
    the argv it was started with and leaves in the run directory the print and the line's exit
    status a real session would, then exits with `status`."""

    def __init__(self, runner, monkeypatch, run_dir, output=None, line_status=None, status=0):
        self.started = []
        shell = self

        class Process:
            def __init__(self, argv, **kwargs):
                shell.started.append(argv)
                if output is not None:
                    with open(runner.print_file(run_dir, 1), "w", encoding="utf-8") as handle:
                        handle.write(output)
                if line_status is not None:
                    with open(os.path.join(run_dir, runner.ASSIGN_STATUS_FILE), "w", encoding="utf-8") as handle:
                        handle.write(line_status)

            def wait(self, *args, **kwargs):
                return status

        monkeypatch.setattr(runner.subprocess, "Popen", Process)


def test_the_session_tees_the_line_s_print_and_records_its_own_exit_status(runner, monkeypatch, tmp_path):
    monkeypatch.setenv("SHELL", "/bin/sh")
    shell = Shell(runner, monkeypatch, str(tmp_path), entry("Add The Parser") + "\n", "0\n")
    left = runner.run_assign_session(LINE, str(tmp_path))
    assert left == runner.AssignPrint(0, "0\n", entry("Add The Parser") + "\n")
    ((argv),) = shell.started
    assert argv[:-2] == runner.session_shell(dict(os.environ))
    assert argv[-2] == "-c"
    rows = argv[-1].splitlines()
    status = shlex.quote(str(tmp_path / runner.ASSIGN_STATUS_FILE))
    output = shlex.quote(runner.print_file(str(tmp_path), 1))
    assert rows == [
        f"printf '%s\\n' {shlex.quote('Step 1 of 1: ' + LINE)}",
        "{",
        LINE,
        f"printf '%s\\n' \"$?\" >| {status}",
        f"}} | command tee {output}",
    ]
    assert not any(" check " in row for row in rows)


def test_a_session_cut_off_leaves_no_line_status(runner, monkeypatch, tmp_path):
    Shell(runner, monkeypatch, str(tmp_path), "Task assignment: {", None, 130)
    assert runner.run_assign_session(LINE, str(tmp_path)) == runner.AssignPrint(130, None, "Task assignment: {")
    Shell(runner, monkeypatch, str(tmp_path / "none"), status=1)
    (tmp_path / "none").mkdir()
    assert runner.run_assign_session(LINE, str(tmp_path / "none")) == runner.AssignPrint(1, None, "")


def test_the_step_marker_shows_session_values(runner, tmp_path):
    line = 'claude -p "Assign ${GURITA_PATH}" --model opus'
    script = runner.assign_script(line, str(tmp_path), {"GURITA_PATH": "m/"})
    shown = shlex.quote('Step 1 of 1: claude -p "Assign m/" --model opus')
    assert script.splitlines()[0] == f"printf '%s\\n' {shown}"
    assert script.splitlines()[2] == line


# What the runner states of it.


def test_the_docstring_s_example_entry_passes_the_check_and_states_the_result_file(runner):
    doc = runner.__doc__ or ""
    (example,) = [line.strip() for line in doc.splitlines() if line.strip().startswith("Task assignment: {")]
    lists = {"claude": (["opus"], ["xhigh"])}
    checked = runner.check_entries(example + "\n", ["Add The Parser"], lists)
    assert checked == runner.Checked([taken("Add The Parser")], [], [], None)
    for field in ('"taken"', '"left"', '"refused"', '"line_failure"'):
        assert field in doc
    assert "runner.py assign --line LINE" in doc


def test_the_assigning_prompt_s_example_entry_passes_the_assign_command_s_check(runner, capsys, monkeypatch, tmp_path, waits):
    template = ASSIGN_PROMPT.read_text(encoding="utf-8")
    (example,) = [line.strip() for line in template.splitlines() if line.strip().startswith(runner.ENTRY_MARK)]
    named = json.loads(example[len(runner.ENTRY_MARK):])
    status, out, err, document, session = run_assign(
        runner, capsys, monkeypatch, tmp_path, example + "\n", [*titles(named["title"]), *SHIPPED_CLAUDE]
    )
    assert status == 0
    assert err == ""
    assert document == {"taken": [named], "left": [], "refused": [], "line_failure": None}
    assert end_lines(out)[:2] == [
        "Auto-assign took 1 of 1 remaining task",
        f"Task taken: {named['title']} — {named['harness']}, {named['model']}, {named['effort']}",
    ]


def test_the_help_names_the_assign_command_and_its_flags(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["--help"])
    assert "assign" in capsys.readouterr().out
    with pytest.raises(SystemExit) as exited:
        runner.main(["assign", "--help"])
    assert exited.value.code == 0
    out = capsys.readouterr().out
    for flag in ("--line LINE", "--title TITLE", "--harness HARNESS", "--model HARNESS MODEL", "--effort HARNESS EFFORT", "--result-file FILE", "--close-when-finished"):
        assert flag in out
