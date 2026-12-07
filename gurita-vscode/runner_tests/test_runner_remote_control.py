"""Remote Control on a chain's interactive lines: with `--remote-control NAME FILE`, which the extension
hands only on the runs of a project connected to Discord, the runner adds `--remote-control NAME` and a
`--settings` JSON carrying the id hook right after the command of every interactive line whose command
is `claude`, the hook registered on every event from the session's start to the end of a turn, each
running the one command that writes `CLAUDE_CODE_BRIDGE_SESSION_ID`, the first time an event finds it
set, into FILE. Every other line, the step markers, and a script composed with no such option stand
exactly as before.

The composed script is pinned through `compose_script` with and without the input. The id hook's
command is run as a session's hooks would run it, by `/bin/sh`, with the variable set and unset. One
chain runs for real through `runner.main`, `SHELL` unset so its session shell is `/bin/sh`, its
interactive line's `claude` a stand-in placed first on `PATH` that records the arguments it was
started with, so the hook's JSON is read back as the CLI would be handed it, after the composed
script's quoting, and its command run from there."""

import json
import os
import shlex
import stat
import subprocess
import sys

import pytest

NAME = "gurita mission_sample"
CLAUDE_LINE = (
    'claude "/gurita:discuss-open-question --mission $GURITA_PATH" --dangerously-skip-permissions'
    ' --model "fable" --effort xhigh; # interactive'
)
AGY_LINE = 'agy -i "/gurita:discuss-mission-goal $GURITA_GOAL" --model "gemini"; # interactive'
CODEX_LINE = "codex '$gurita:ask-in-mission-context --mission $GURITA_PATH' -m gpt-5; # interactive"
HEADLESS_LINE = 'claude -p "/gurita:derive-tasks --mission $GURITA_PATH" --dangerously-skip-permissions'
SHELL_LINE = "claude --version"
EVENTS = [
    "SessionStart",
    "UserPromptSubmit",
    "PreToolUse",
    "PermissionRequest",
    "PermissionDenied",
    "PostToolUse",
    "Notification",
    "SubagentStart",
    "SubagentStop",
    "PreCompact",
    "PostCompact",
    "Stop",
]
VARIABLE = "CLAUDE_CODE_BRIDGE_SESSION_ID"


@pytest.fixture
def id_file(tmp_path):
    directory = tmp_path / "files"
    directory.mkdir()
    return directory / "remote-id.txt"


@pytest.fixture
def remote(runner, id_file):
    return runner.RemoteControl(NAME, str(id_file))


def compose(runner, tmp_path, lines, **options):
    return runner.compose_script(
        lines, str(tmp_path / "run"), str(tmp_path / "fixed.tsv"), {"GURITA_PATH": "m/"}, **options
    )


def settings_of(runner, line):
    """The `--settings` JSON the shell hands the CLI for `line`, read as the shell splits it."""
    words = shlex.split(line, comments=True)
    return json.loads(words[words.index("--settings") + 1])


# The composed script.


def test_without_the_input_every_line_stands_as_written_and_the_script_is_unchanged(runner, tmp_path):
    lines = [HEADLESS_LINE, SHELL_LINE, CLAUDE_LINE]
    script = compose(runner, tmp_path, lines)
    assert script == compose(runner, tmp_path, lines, remote=None)
    assert CLAUDE_LINE in script.splitlines()
    assert SHELL_LINE in script.splitlines()
    assert "--remote-control" not in script
    assert "--settings" not in script
    assert VARIABLE not in script


def test_with_the_input_an_interactive_claude_line_gains_the_flag_and_the_hook_after_its_command(
    runner, tmp_path, remote, id_file
):
    script = compose(runner, tmp_path, [CLAUDE_LINE], remote=remote)
    settings = runner.remote_id_settings(str(id_file))
    expected = (
        f"claude --remote-control {shlex.quote(NAME)} --settings {shlex.quote(settings)}"
        + CLAUDE_LINE[len("claude") :]
    )
    assert expected in script.splitlines()
    assert CLAUDE_LINE not in script.splitlines()
    assert runner.with_remote_control(CLAUDE_LINE, remote) == expected


def test_the_hook_is_registered_on_every_event_from_the_start_to_a_turn_s_end_with_one_command(
    runner, remote, id_file
):
    settings = settings_of(runner, runner.with_remote_control(CLAUDE_LINE, remote))
    assert list(settings) == ["hooks"]
    assert list(settings["hooks"]) == EVENTS
    commands = set()
    for event in EVENTS:
        assert settings["hooks"][event] == [{"hooks": [{"type": "command", "command": runner.remote_id_command(str(id_file))}]}]
        commands.add(settings["hooks"][event][0]["hooks"][0]["command"])
    assert len(commands) == 1
    assert "SessionEnd" not in settings["hooks"]


def test_the_name_and_the_id_file_reach_the_cli_as_handed_whatever_they_hold(runner, tmp_path):
    odd = tmp_path / "it's a dir" / "id $HOME.txt"
    odd.parent.mkdir()
    line = runner.with_remote_control(CLAUDE_LINE, runner.RemoteControl("it's $NAME", str(odd)))
    words = shlex.split(line, comments=True)
    assert words[:3] == ["claude", "--remote-control", "it's $NAME"]
    command = settings_of(runner, line)["hooks"]["Stop"][0]["hooks"][0]["command"]
    environ = dict(os.environ, **{VARIABLE: "cse_odd"})
    subprocess.run(["/bin/sh", "-c", command], env=environ, check=True)
    assert odd.read_text(encoding="utf-8") == "cse_odd\n"


@pytest.mark.parametrize(
    "line",
    [AGY_LINE, CODEX_LINE, HEADLESS_LINE, SHELL_LINE, 'claude-desktop "/gurita:discuss-mission-goal x"; # interactive'],
)
def test_every_other_line_stands_as_written_with_the_input(runner, tmp_path, remote, line):
    assert runner.with_remote_control(line, remote) == line
    script = compose(runner, tmp_path, [line], remote=remote)
    assert line in script.splitlines()
    assert "--remote-control" not in script


def test_with_the_input_only_the_interactive_claude_line_of_a_chain_changes(runner, tmp_path, remote):
    lines = [HEADLESS_LINE, SHELL_LINE, AGY_LINE, CLAUDE_LINE]
    before = compose(runner, tmp_path, lines).splitlines()
    after = compose(runner, tmp_path, lines, remote=remote).splitlines()
    assert len(before) == len(after)
    changed = [(old, new) for old, new in zip(before, after) if old != new]
    assert changed == [(CLAUDE_LINE, runner.with_remote_control(CLAUDE_LINE, remote))]


def test_the_step_marker_shows_the_line_as_the_recipe_wrote_it(runner, tmp_path, remote):
    script = compose(runner, tmp_path, [CLAUDE_LINE], remote=remote)
    marker = runner.step_marker(1, 1, CLAUDE_LINE, {"GURITA_PATH": "m/"})
    assert f"printf '%s\\n' {shlex.quote(marker)}" in script.splitlines()


def test_an_indented_claude_line_gains_the_words_after_its_command(runner, remote):
    line = "  " + CLAUDE_LINE
    assert runner.with_remote_control(line, remote).startswith("  claude --remote-control ")


# The id hook's command, run by /bin/sh as a session's hooks would run it.


def run_hook(runner, id_file, value=None):
    environ = {key: val for key, val in os.environ.items() if key != VARIABLE}
    if value is not None:
        environ[VARIABLE] = value
    return subprocess.run(
        ["/bin/sh", "-c", runner.remote_id_command(str(id_file))],
        env=environ,
        input=b'{"hook_event_name":"PreToolUse"}',
        capture_output=True,
    )


def test_the_hook_writes_the_id_the_first_time_it_finds_the_variable_set(runner, id_file):
    ran = run_hook(runner, id_file, "cse_01AbC")
    assert (ran.returncode, ran.stdout, ran.stderr) == (0, b"", b"")
    assert id_file.read_text(encoding="utf-8") == "cse_01AbC\n"
    assert sorted(path.name for path in id_file.parent.iterdir()) == ["remote-id.txt"], "nothing left beside"


def test_a_later_event_finding_the_variable_set_leaves_the_written_id(runner, id_file):
    run_hook(runner, id_file, "cse_first")
    ran = run_hook(runner, id_file, "cse_second")
    assert (ran.returncode, ran.stdout, ran.stderr) == (0, b"", b"")
    assert id_file.read_text(encoding="utf-8") == "cse_first\n"


@pytest.mark.parametrize("value", [None, ""])
def test_the_hook_writes_nothing_while_the_variable_is_unset_or_empty(runner, id_file, value):
    ran = run_hook(runner, id_file, value)
    assert (ran.returncode, ran.stdout, ran.stderr) == (0, b"", b"")
    assert list(id_file.parent.iterdir()) == []


def test_an_unset_variable_then_a_set_one_writes_the_id_at_the_first_event_to_find_it(runner, id_file):
    for _ in range(3):
        run_hook(runner, id_file)
    assert not id_file.exists()
    run_hook(runner, id_file, "cse_late")
    assert id_file.read_text(encoding="utf-8") == "cse_late\n"


def test_an_id_file_that_cannot_be_written_changes_nothing_the_session_sees(runner, tmp_path):
    missing = tmp_path / "gone" / "remote-id.txt"
    ran = run_hook(runner, missing, "cse_01AbC")
    assert (ran.returncode, ran.stdout, ran.stderr) == (0, b"", b"")
    assert not missing.parent.exists()


# The option.


def test_chain_s_help_lists_the_option(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["chain", "--help"])
    out = capsys.readouterr().out
    assert "--remote-control NAME FILE" in out


@pytest.mark.parametrize("command", ["loop", "assign"])
def test_no_other_command_takes_the_option_yet(runner, capsys, command):
    with pytest.raises(SystemExit):
        runner.main([command, "--help"])
    assert "--remote-control" not in capsys.readouterr().out


def test_the_module_docstring_gives_the_option_in_chain_s_usage_line(runner):
    usage = next(line for line in runner.__doc__.splitlines() if line.strip().startswith("runner.py chain "))
    assert "[--remote-control NAME FILE]" in usage
    for event in EVENTS:
        assert f"`{event}`" in runner.__doc__


def test_the_id_file_is_taken_as_an_absolute_path(runner, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assert runner.read_remote_control([NAME, "files/id.txt"]) == runner.RemoteControl(NAME, str(tmp_path / "files" / "id.txt"))
    assert runner.read_remote_control(None) is None


@pytest.mark.parametrize("handed, reason", [(["", "id.txt"], "session name"), (["  ", "id.txt"], "session name"), ([NAME, ""], "id file")])
def test_a_blank_name_or_file_is_refused_before_anything_runs(runner, tmp_path, capfd, monkeypatch, handed, reason):
    monkeypatch.setattr(runner, "run_chain", lambda *args: pytest.fail("the chain ran"))
    end = tmp_path / "end.json"
    status = runner.main(["chain", "--end-file", str(end), "--remote-control", *handed, "--", CLAUDE_LINE])
    captured = capfd.readouterr()
    assert status == 1
    assert captured.out == ""
    assert captured.err.startswith("Error: --remote-control needs a") and reason in captured.err
    assert len(captured.err.splitlines()) == 1
    assert json.loads(end.read_text(encoding="utf-8"))["outcome"] == "stopped"


# One chain run for real, its interactive line's claude a stand-in on PATH.

STAND_IN = """#!{python}
import json, sys
with open({record!r}, "w", encoding="utf-8") as handle:
    json.dump(sys.argv[1:], handle)
"""


@pytest.fixture
def stand_in_claude(tmp_path, monkeypatch):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    record = tmp_path / "argv.json"
    cli = bin_dir / "claude"
    cli.write_text(STAND_IN.format(python=sys.executable, record=str(record)), encoding="utf-8")
    cli.chmod(cli.stat().st_mode | stat.S_IXUSR)
    monkeypatch.setenv("PATH", f"{bin_dir}{os.pathsep}{os.environ['PATH']}")
    monkeypatch.delenv("SHELL", raising=False)
    monkeypatch.setenv("GURITA_PATH", "mission_sample/")
    return record


def test_a_chain_run_hands_the_interactive_claude_session_the_flag_and_a_working_hook(
    runner, monkeypatch, capfd, stand_in_claude, id_file
):
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    status = runner.main(["chain", "--remote-control", NAME, str(id_file), "--", CLAUDE_LINE])
    out = capfd.readouterr().out
    assert status == 0, out
    argv = json.loads(stand_in_claude.read_text(encoding="utf-8"))
    assert argv[:3] == ["--remote-control", NAME, "--settings"]
    assert argv[4:] == [
        "/gurita:discuss-open-question --mission mission_sample/",
        "--dangerously-skip-permissions",
        "--model",
        "fable",
        "--effort",
        "xhigh",
    ]
    settings = json.loads(argv[3])
    assert list(settings["hooks"]) == EVENTS
    command = settings["hooks"]["SessionStart"][0]["hooks"][0]["command"]
    assert not id_file.exists(), "the runner makes no id file"
    environ = dict(os.environ, **{VARIABLE: "cse_from_the_session"})
    ran = subprocess.run(["/bin/sh", "-c", command], env=environ, capture_output=True)
    assert (ran.returncode, ran.stdout, ran.stderr) == (0, b"", b"")
    assert id_file.read_text(encoding="utf-8") == "cse_from_the_session\n"
    assert f"Step 1 of 1: {CLAUDE_LINE.replace('$GURITA_PATH', 'mission_sample/')}" in out.splitlines()
    assert "--remote-control" not in out


def test_the_same_chain_without_the_input_hands_the_session_its_line_as_written(
    runner, monkeypatch, capfd, stand_in_claude
):
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    status = runner.main(["chain", "--", CLAUDE_LINE])
    out = capfd.readouterr().out
    assert status == 0, out
    assert json.loads(stand_in_claude.read_text(encoding="utf-8")) == [
        "/gurita:discuss-open-question --mission mission_sample/",
        "--dangerously-skip-permissions",
        "--model",
        "fable",
        "--effort",
        "xhigh",
    ]
