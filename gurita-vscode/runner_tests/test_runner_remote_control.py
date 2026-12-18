"""Remote Control on a chain's interactive lines and on the task run's reopened sessions: with
`--remote-control NAME FILE`, which the extension hands only on the runs of a project connected to
Discord, `chain` adds `--remote-control NAME` and a
`--settings` JSON carrying the id hook right after the command of every interactive line whose command
is `claude`, the hook registered on every event from the session's start to the end of a turn, each
running the one command that writes `CLAUDE_CODE_BRIDGE_SESSION_ID`, the first time an event finds it
set, into FILE. Every other line, the step markers, and a script composed with no such option stand
exactly as before. `loop` handed the same option adds `--remote-control NAME` to the `claude
--resume` line it builds for a Claude Code task session reopened for the person, and the id hook to
that line's one `--settings` JSON beside the `Stop` hook marking a turn's end, and removes FILE once
that session has ended; the Antigravity and Codex resume lines, and every resume line with no such
option, stand exactly as before.

The composed script is pinned through `compose_script` with and without the input. The id hook's
command is run as a session's hooks would run it, by `/bin/sh`, with the variable set and unset. One
chain runs for real through `runner.main`, `SHELL` unset so its session shell is `/bin/sh`, its
interactive line's `claude` a stand-in placed first on `PATH` that records the arguments it was
started with, so the hook's JSON is read back as the CLI would be handed it, after the composed
script's quoting, and its command run from there. The resume line is pinned through `resume_line` on
each harness with and without the input, and the task run is driven through `runner.main` in the
git project `test_runner_resume.py` sets up, its headless sessions stubbed as there and the
reopened session's process a stand-in that, at the person's one turn, runs by `/bin/sh` every hook
command its line's `--settings` JSON registers on `SessionStart` and then on `Stop`, with
`CLAUDE_CODE_BRIDGE_SESSION_ID` set as a Remote Control session's hooks hold it, so both the id
written and the turn marker are read back from what the hooks themselves wrote."""

import json
import os
import shlex
import stat
import subprocess
import sys

import pytest

from as_written import as_written
from test_runner_resume import (  # noqa: F401  (fixtures the task run's tests use)
    MISSION,
    RESUME_LINES,
    TURN_END_SETTINGS,
    Headless,
    chosen_ids,
    complete,
    default,
    project,
    started,
    stopped,
)

# Every process the reopened session's stand-in starts, the hooks' `/bin/sh`, is started through the
# real `Popen`, which the project fixture refuses for anything but git.
REAL_POPEN = subprocess.Popen

NAME = "gurita mission_sample"
CLAUDE_LINE = (
    'claude "/gurita:discuss-open-question --mission $GURITA_PATH" --dangerously-skip-permissions'
    ' --model "fable" --effort xhigh; # interactive'
)
AGY_LINE = 'agy -i "/gurita:discuss-new-mission-idea $GURITA_IDEA_DESCRIPTION" --model "gemini"; # interactive'
CODEX_LINE = "codex '$gurita:discuss-in-mission-context --mission $GURITA_PATH' -m gpt-5; # interactive"
HEADLESS_LINE = 'claude -p "/gurita:derive-tasks --mission $GURITA_PATH" --dangerously-skip-permissions'
IDEA_LINE = (
    'claude "/gurita:discuss-mission-idea-open-question --idea $GURITA_IDEA_PATH $GURITA_SHORT_TITLE"'
    ' --dangerously-skip-permissions --model "fable" --effort xhigh; # interactive'
)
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
    return as_written(
        runner.compose_script(lines, str(tmp_path / "run"), str(tmp_path / "fixed.tsv"), {"GURITA_PATH": "m/"}, **options)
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
    [AGY_LINE, CODEX_LINE, HEADLESS_LINE, SHELL_LINE, 'claude-desktop "/gurita:discuss-new-mission-idea x"; # interactive'],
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


def test_loop_s_help_lists_the_option(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["loop", "--help"])
    out = capsys.readouterr().out
    assert "--remote-control NAME FILE" in out


def test_assign_does_not_take_the_option(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["assign", "--help"])
    assert "--remote-control" not in capsys.readouterr().out


@pytest.mark.parametrize("command", ["chain", "loop"])
def test_the_module_docstring_gives_the_option_in_the_usage_line_of_chain_and_loop(runner, command):
    usage = next(line for line in runner.__doc__.splitlines() if line.strip().startswith(f"runner.py {command} "))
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


@pytest.mark.parametrize("handed, reason", [(["", "id.txt"], "session name"), ([NAME, " "], "id file")])
def test_loop_refuses_a_blank_name_or_file_before_anything_runs(runner, tmp_path, capfd, monkeypatch, handed, reason):
    monkeypatch.setattr(runner, "run_loop", lambda *args: pytest.fail("the task run ran"))
    end = tmp_path / "end.json"
    status = runner.main(["loop", "--mission", "m/", "--end-file", str(end), "--remote-control", *handed])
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


@pytest.mark.parametrize("connected", [True, False])
def test_a_session_on_an_idea_gains_the_flag_under_the_idea_s_name_only_with_the_input(
    runner, monkeypatch, capfd, stand_in_claude, id_file, connected
):
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    monkeypatch.setenv("GURITA_IDEA_PATH", "ideas/spark/")
    monkeypatch.setenv("GURITA_SHORT_TITLE", "Where It Lives")
    name = "Spark's idea · discuss-mission-idea-open-question"
    options = ["--remote-control", name, str(id_file)] if connected else []
    status = runner.main(["chain", *options, "--", IDEA_LINE])
    out = capfd.readouterr().out
    assert status == 0, out
    argv = json.loads(stand_in_claude.read_text(encoding="utf-8"))
    line = [
        "/gurita:discuss-mission-idea-open-question --idea ideas/spark/ Where It Lives",
        "--dangerously-skip-permissions",
        "--model",
        "fable",
        "--effort",
        "xhigh",
    ]
    if connected:
        assert argv[:3] == ["--remote-control", name, "--settings"]
        assert list(json.loads(argv[3])["hooks"]) == EVENTS
        assert argv[4:] == line
    else:
        assert argv == line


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


# The task run's reopened session: the resume line each harness is given.

TURN_MARK_COMMAND = 'echo turn >> "$GURITA_TURN_MARKER"'
ASSIGNMENTS = {
    "claude": ("claude", "opus", "high"),
    "antigravity": ("antigravity", "claude-opus-5-5", "high"),
    "codex": ("codex", "gpt-6-luna", "high"),
}


def assignment(runner, harness):
    return runner.Assignment(*ASSIGNMENTS[harness], "pick")


def test_without_the_input_the_claude_code_resume_line_is_exactly_today_s(runner):
    line = runner.resume_line(assignment(runner, "claude"), "S-1")
    assert line == runner.resume_line(assignment(runner, "claude"), "S-1", None, None)
    assert line == (
        "claude --resume S-1 --dangerously-skip-permissions --model opus --effort high"
        f" --settings '{TURN_END_SETTINGS}'"
    )
    assert "--remote-control" not in line and VARIABLE not in line


def test_with_the_input_the_claude_code_resume_line_gains_the_flag_before_its_one_settings(
    runner, remote, id_file
):
    line = runner.resume_line(assignment(runner, "claude"), "S-1", remote=remote)
    settings = runner.turn_end_settings(str(id_file))
    assert line == (
        "claude --resume S-1 --dangerously-skip-permissions --model opus --effort high"
        f" --remote-control {shlex.quote(NAME)} --settings {shlex.quote(settings)}"
    )
    words = shlex.split(line)
    assert words.count("--settings") == 1 and words.count("--remote-control") == 1
    assert words[words.index("--remote-control") + 1] == NAME


def test_the_one_settings_json_holds_the_turn_end_hook_and_the_id_hook_on_every_event(runner, remote, id_file):
    settings = settings_of(runner, runner.resume_line(assignment(runner, "claude"), "S-1", remote=remote))
    assert list(settings) == ["hooks"]
    assert list(settings["hooks"]) == EVENTS
    id_group = {"hooks": [{"type": "command", "command": runner.remote_id_command(str(id_file))}]}
    turn_group = {"hooks": [{"type": "command", "command": TURN_MARK_COMMAND}]}
    for event in EVENTS[:-1]:
        assert settings["hooks"][event] == [id_group]
    assert settings["hooks"]["Stop"] == [turn_group, id_group]


@pytest.mark.parametrize("harness, hook_dir", [("antigravity", "/run/turn-hook"), ("codex", None)])
def test_the_antigravity_and_codex_resume_lines_are_the_same_with_the_input(runner, remote, harness, hook_dir):
    chosen = assignment(runner, harness)
    line = runner.resume_line(chosen, "c-1", hook_dir, remote)
    assert line == runner.resume_line(chosen, "c-1", hook_dir)
    assert "--remote-control" not in line and VARIABLE not in line


def run_hooks(settings, event, environ):
    """Run, by /bin/sh as Claude Code runs a command hook, every hook `settings` registers on
    `event`, in order, each in `environ`; every one must print nothing and exit 0."""
    for group in settings["hooks"].get(event, []):
        for hook in group["hooks"]:
            process = REAL_POPEN(
                ["/bin/sh", "-c", hook["command"]],
                env=environ,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
            )
            out, err = process.communicate()
            assert (process.returncode, out, err) == (0, b"", b"")


def test_the_resume_line_s_stop_hooks_write_the_turn_marker_and_the_id(runner, tmp_path, remote, id_file):
    marker = tmp_path / "turn-ends.txt"
    settings = settings_of(runner, runner.resume_line(assignment(runner, "claude"), "S-1", remote=remote))
    environ = dict(os.environ, GURITA_TURN_MARKER=str(marker), **{VARIABLE: "cse_resumed"})
    run_hooks(settings, "Stop", environ)
    assert marker.read_text(encoding="utf-8") == "turn\n"
    assert id_file.read_text(encoding="utf-8") == "cse_resumed\n"


def test_without_the_variable_the_stop_hooks_still_write_the_turn_marker_and_no_id(runner, tmp_path, remote, id_file):
    marker = tmp_path / "turn-ends.txt"
    settings = settings_of(runner, runner.resume_line(assignment(runner, "claude"), "S-1", remote=remote))
    environ = {key: value for key, value in os.environ.items() if key != VARIABLE}
    environ["GURITA_TURN_MARKER"] = str(marker)
    run_hooks(settings, "Stop", environ)
    assert marker.read_text(encoding="utf-8") == "turn\n"
    assert not id_file.exists()


# The task run's reopened session, run through `runner.main`.


class RemoteSession:
    """A stand-in for a reopened session's process. At its first wait the person takes one turn: the
    session's hooks run as Claude Code runs them, those its line's `--settings` JSON registers on
    `SessionStart`, then the task completed (its section out and its commit made), then those on
    `Stop`, each in the session's environment with `CLAUDE_CODE_BRIDGE_SESSION_ID` set to
    `remote_id`; what the marker file and the id file hold right after the turn is kept. A session
    whose line gives it no hook is left by the person at its next wait; one the run closes exits."""

    pid = 4242

    def __init__(self, line, values, remote_id, id_file):
        self.values = values
        words = shlex.split(line)
        self.settings = json.loads(words[words.index("--settings") + 1]) if "--settings" in words else None
        self.remote_id = remote_id
        self.id_file = id_file
        self.turned = False
        self.exited = None
        self.marked = None
        self.id_written = None
        self.closed = False

    def wait(self, timeout=None):
        assert timeout is not None
        if self.exited is not None:
            return self.exited
        if not self.turned:
            self.turned = True
            environ = dict(os.environ, **self.values, **{VARIABLE: self.remote_id})
            if self.settings is not None:
                run_hooks(self.settings, "SessionStart", environ)
            complete(self.values["GURITA_TASK_TITLE"])
            if self.settings is not None:
                run_hooks(self.settings, "Stop", environ)
            marker = self.values["GURITA_TURN_MARKER"]
            self.marked = open(marker, encoding="utf-8").read() if os.path.exists(marker) else None
            self.id_written = self.id_file.read_text(encoding="utf-8") if self.id_file.exists() else None
            raise subprocess.TimeoutExpired("session", timeout)
        if self.settings is None:
            self.exited = 0
            return self.exited
        raise subprocess.TimeoutExpired("session", timeout)

    def terminate(self):
        self.closed = True
        self.exited = -15

    def kill(self):
        self.exited = -9


class Reopened:
    """A stand-in for `start_resumed_session`: records each reopened session's line and returns a
    `RemoteSession`, the n-th one's remote session id `cse_n`."""

    def __init__(self, id_file):
        self.id_file = id_file
        self.lines = []
        self.sessions = []

    def __call__(self, line, values):
        self.lines.append(line)
        self.sessions.append(RemoteSession(line, values, f"cse_{len(self.sessions) + 1}", self.id_file))
        return self.sessions[-1]


@pytest.fixture
def reopened(runner, monkeypatch, tmp_path):
    ids = tmp_path / "ids"
    ids.mkdir()
    stand_in = Reopened(ids / "remote-id.txt")
    monkeypatch.setattr(runner, "start_resumed_session", stand_in)
    return stand_in


def run_task_run(runner, capsys, monkeypatch, harness, extra=()):
    headless = Headless(runner, [stopped(), stopped()])
    monkeypatch.setattr(runner, "run_task_session", headless)
    status = runner.main(["loop", "--mission", MISSION, *default(harness), *extra])
    return status, capsys.readouterr().out


def test_a_task_reopened_on_claude_code_runs_for_remote_control_and_its_hooks_write_the_id_and_the_marker(
    runner, capsys, monkeypatch, started, reopened
):
    started("Add the Parser")
    id_file = reopened.id_file
    status, out = run_task_run(runner, capsys, monkeypatch, "claude", ["--remote-control", NAME, str(id_file)])
    assert status == 0, out
    (line,) = reopened.lines
    settings = runner.turn_end_settings(str(id_file))
    assert line == (
        "claude --resume session-1 --dangerously-skip-permissions --model opus --effort high"
        f" --remote-control {shlex.quote(NAME)} --settings {shlex.quote(settings)}"
    )
    (session,) = reopened.sessions
    assert session.id_written == "cse_1\n"
    assert session.marked == "turn\n", "the turn-end marker is still written"
    assert session.closed, "the run closed the session at the end of the turn that completed the task"
    assert "Task completed by the commit: Task-completion: Add the Parser" in out
    assert not id_file.exists(), "the id file is removed once the session has ended"


def test_each_task_reopened_in_one_run_writes_its_own_session_s_id(runner, capsys, monkeypatch, started, reopened):
    started("Add the Parser", "Write the README")
    id_file = reopened.id_file
    status, out = run_task_run(runner, capsys, monkeypatch, "claude", ["--remote-control", NAME, str(id_file)])
    assert status == 0, out
    assert [session.id_written for session in reopened.sessions] == ["cse_1\n", "cse_2\n"]
    assert [session.marked for session in reopened.sessions] == ["turn\n", "turn\n"]
    assert not id_file.exists()


def test_without_the_input_the_reopened_claude_code_session_is_reopened_as_today(
    runner, capsys, monkeypatch, started, reopened
):
    started("Add the Parser")
    status, out = run_task_run(runner, capsys, monkeypatch, "claude")
    assert status == 0, out
    assert reopened.lines == [RESUME_LINES["claude"]]
    (session,) = reopened.sessions
    assert session.marked == "turn\n"
    assert session.id_written is None


@pytest.mark.parametrize("harness", ["antigravity", "codex"])
def test_a_task_reopened_on_antigravity_or_codex_is_reopened_as_today_with_the_input(
    runner, capsys, monkeypatch, started, reopened, harness
):
    started("Add the Parser")
    id_file = reopened.id_file
    status, out = run_task_run(runner, capsys, monkeypatch, harness, ["--remote-control", NAME, str(id_file)])
    assert status == 0, out
    (line,) = reopened.lines
    assert "--remote-control" not in line and VARIABLE not in line
    if harness == "codex":
        assert line == RESUME_LINES["codex"]
    else:
        assert line.startswith("agy --conversation conversation-1 --dangerously-skip-permissions") and " --add-dir " in line
    assert reopened.sessions[0].id_written is None
    assert not id_file.exists()
