#!/usr/bin/env python3
"""The Gurita for VS Code runner: runs a recipe's lines as one chain in one shell session, and a
mission's tasks one session each as the task run.

Stdlib only, Python 3.9 or later, shipped in the extension's package beside its `bundled/`
directory and runnable by hand outside the editor.

    runner.py chain [--close-when-finished] [--finished-file FILE] -- LINE...
    runner.py loop --mission PATH [--task TITLE HARNESS MODEL EFFORT SOURCE]... [--default HARNESS MODEL EFFORT] [--close-when-finished]

Each LINE is one argument after `--`. A line is one of three kinds, inferred from its text:
interactive when it ends in a `# interactive` comment, headless when it otherwise holds a
`gurita:` skill invocation (`/gurita:` or `$gurita:`), and a shell step otherwise. The whole
chain is composed into one script, run by the shell `$SHELL` names as an interactive shell
(`-i`, so it reads the person's startup files), or by `/bin/sh` with no startup files when
`$SHELL` is unset or names a shell outside the sh, bash, zsh family. Before every line the
script prints one marker line to the terminal, `Step N of TOTAL: ` and the line's text with
every session-variable reference in it (`$GURITA_NAME` or `${GURITA_NAME}`, outside single quotes
and not escaped) shown as the value the session holds for it, a reference to a variable the
session does not hold left as written; nothing else in the line is expanded, the marker is
printed quoted, and the line that runs stays as written. The marker stands outside the `tee`
below, so it never reaches the file a check step reads. Shell steps and interactive lines stand
in the script as written. Each headless line's output goes through `tee` to the terminal and to a run-local
file, and is followed by a check step, this runner started as `runner.py check`, which reads
that line's verdict from the whole print the file holds, since a host may print several
messages for one line (an interim message each time the skill's background agents wake its
session, above its final one). The line read is the last whole line of the print, stripped of
outer whitespace, that is a success, no-op, or stop line of the bundled fixed-line file
`bundled/fixed_lines.tsv` (one `kind<TAB>line` row per line of the plugin's fixed console line
table); a verdict-kind line never counts, so the review's convergence line below its first
line is passed over. The check makes the shell exit unless that line is a success or no-op
line, and a print holding no such line stops the chain, its last non-blank line reported as
the line read. Once the shell has exited the runner prints the line the run ended on and the
recipe line it stopped at, then waits for a keypress before exiting. With
`--close-when-finished`, which the extension passes while its auto-close setting is on, a chain
that ran all its lines exits after its report without waiting, while a chain that stopped or
ended early still waits. With `--finished-file FILE`, which the extension passes when it runs a
chain's earlier lines ahead of a last line it sends to Claude Desktop, a chain that ran all its
lines writes FILE, empty, as soon as its shell has exited and before its report, so the extension
learns the lines finished without waiting for the terminal to close; a chain that stopped or ended
early writes nothing, and a file that cannot be written is reported in one line beneath the report.

The values a chain's line references reach it through the environment the runner is started in,
as `"$GURITA_*"` session variables; the command line carries none.

`loop` is the shipped task run, started once for the whole run; a run started by hand is given
exactly what the extension gives it, through the same flags. Each `--task` group hands one task's
assignment: the task's `##` title, its harness (`claude`, `antigravity`, or `codex`), its model,
its effort, and the source that gave them (`pick`, `auto-assign`, or `default`); the one
`--default` group hands the harness, model, and effort of the default, whose source is `default`.
A harness or source outside its three, a blank model or effort, a title handed twice, or a second
`--default` is refused with one `Error:` line before anything runs. Before each task the run
re-reads the top remaining `##` heading of the mission's `TASKS_TODO.md`: a title equal to one in
the handed set takes its assignment, any other title, such as a task submitted or split during the
run, takes the handed default, and a task left with neither stops the run before anything runs for
it. The run shows the assignment it used and composes the task's headless line itself from the
three values alone, in its harness's fixed form, closed by what makes the session leave an id
the runner can reopen it by:

    claude -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model MODEL --effort EFFORT --session-id UUID
    agy -p "/gurita:complete-task --mission <path> <Task Title>" --dangerously-skip-permissions --model MODEL --effort EFFORT --output-format stream-json
    codex exec '$gurita:complete-task --mission <path> <Task Title>' --dangerously-bypass-approvals-and-sandbox -m MODEL -c model_reasoning_effort=EFFORT --json -o FILE

`<path>` and `<Task Title>` are written as references to `GURITA_PATH` and `GURITA_TASK_TITLE` in
the form their quoting needs, so those values never enter the line's text, only its step marker,
and every other value is written shell-quoted. The line runs in a fresh shell session started as
a chain's is, after its step marker, its print going through `tee` unchanged to the terminal and
to a run-local file: the runner renders nothing of a structured print, and once the session's
shell has exited it reads that file itself, with no check step in the session. The session's
environment holds from its start `GURITA_PATH` and `GURITA_TASK_TITLE`, filled from `--mission`
and the re-read heading, and `GURITA_HARNESS`, `GURITA_MODEL`, `GURITA_EFFORT`, and
`GURITA_SOURCE`, the record the plugin's commit tool writes into every commit the session makes;
a `GURITA_RESUME` the runner was started with is left out, since the session is no resume. The
runner sets no limit on how long a session may run and waits on its shell for as long as it
stands, watching nothing of its print meanwhile.

Each task session leaves an id it can be reopened by, which the run reports beneath the line its
session ended on as `Task session id: ID`, or `none left`. On Claude Code the runner chooses the
id itself, a fresh UUID for each session, and puts it on the line as `--session-id`. On
Antigravity the id is the `conversation_id` of the print's first event,
`{"event":"init","conversation_id":...}`, and on Codex the `thread_id` of its first JSONL event,
`{"type":"thread.started","thread_id":...}`, a line of the print that is not one whole JSON
object being passed over, so a print cut off after its first event still yields the id. The
fixed-line check reads, as a chain's check reads a print, the session's message: on Claude Code
its print, on Antigravity the response text gathered from its events (the `response` of each
`{"event":"result","result":{...}}` event), and on Codex the last message Codex wrote to the
run-local FILE its line names with `-o`. A session that ran to its end on `Task completed.` takes
the run to the next task.

An interrupt of the run's terminal during a task ends the running headless session as it ends any
foreground command, the runner telling such a session from one that stopped by the line's exit
status the session's script records in a run-local file, 130 when the interrupt ended the line's
`tee` and the shell went on to the script's end, by the session shell's own exit on it, status 130
or the signal, or by the interrupt reaching the runner itself while it waits on a shell with no
job control. Once the session's process is gone the runner takes the terminal back and asks in it
whether to open the same session interactively (`o`) or to stop the run (`s`), the keys typed
before the question discarded and every other key passed over: a second interrupt at the
question, or a terminal that gives no answer, means stop, and the run stops there. Opening takes
the task into the same interactive resume a stopped session gets, below, its end read and the run
going on as for any reopened session; nothing else watches the session or limits its time.

A session ending on any other line read, the no-op line included, on none, or early, and an
interrupted one opened at the question, is reopened for the person as an interactive one by the
id it left, as a foreground child of the run's own terminal the way a chain runs an interactive
line, under the task's model and effort:

    claude --resume ID --model MODEL --effort EFFORT --settings JSON
    agy --conversation ID --model MODEL --effort EFFORT --add-dir DIR
    codex resume ID -m MODEL -c model_reasoning_effort=EFFORT -c NOTIFY

After the line's step marker the session's shell replaces itself with the line (`exec`), so the
process the runner started is the CLI instance itself. Its environment holds the task's record with
`GURITA_RESUME` set to `person` and `GURITA_TURN_MARKER` naming a marker file in the session's own
run directory, a temporary directory outside the project removed once the session has ended, and
the extension learns nothing of it. On Claude Code the line's `--settings` JSON injects, for that
one session alone, a `Stop` hook whose command only appends a line to that file:

    {"hooks":{"Stop":[{"hooks":[{"type":"command","command":"echo turn >> \\"$GURITA_TURN_MARKER\\""}]}]}}

On Antigravity, whose `--settings` carries no hooks, the runner writes for each reopened session a
directory of its own, DIR, in that run directory, holding `.agents/hooks.json` with one `Stop` hook
whose command appends the same line and prints `{}`, the JSON object the CLI's hook contract has a
hook answer with, and the line adds DIR to that one session with `--add-dir`:

    {"gurita-turn-end":{"Stop":[{"type":"command","command":"echo turn >> \\"$GURITA_TURN_MARKER\\"; echo '{}'"}]}}

On Codex the line's second `-c` sets NOTIFY, for that one session alone, Codex's `notify` program,
which Codex runs at the end of each turn with a JSON payload added as its last argument; no `Stop`
hook is given, so the line carries no `--dangerously-bypass-hook-trust`, no `Hooks need review`
dialog is raised, and Codex's hook review stays as the person has it. The program, a TOML array
written in its JSON form, only appends its last argument, the payload, as one line of the marker
file, the loop leaving `payload` holding that argument:

    notify=["/bin/sh","-c","for payload; do :; done; printf \\"%s\\\\n\\" \\"$payload\\" >> \\"$GURITA_TURN_MARKER\\"","gurita-turn-end"]

So nothing is written into the person's configuration or the project's tree for any of the three.

The runner records `HEAD` each time it reaches a task, before its headless session, and judges the
task by one thing: a commit whose subject is exactly `Task-completion: <Task Title>` made after
that `HEAD`, read from git where the runner was started. It waits on the reopened session to the end
of each of its turns, not only to its exit, looking at the marker file twice a second, reading only
its whole lines: at each new line marking a turn's end it judges the task, and at the end of the
turn after which the task reads as completed it closes the session itself, the person closing
nothing, by SIGTERM and, when the process still stands five seconds later, SIGKILL, then goes on
headless with the next task. On Claude Code and Antigravity every line marks a turn's end; on Codex
the runner parses each line's payload and counts a turn's end only for a line whose `thread-id`
equals the `thread_id` it resumed, a line naming another thread, as Codex's notify program writes
for a thread of Codex's own that names the session, or naming none being read and ignored. When the
close and the kill leave the instance standing, the run prints a notice naming it, its harness,
session id, and process id, and starts the next task headless at once in the same terminal. A
session from which no marker comes, one whose hook never fires, such as an Antigravity that reads no
hook from an added directory, or a Codex session from which no line ever names the resumed thread,
and one the person leaves first, are judged once the process has exited: with the commit the run
goes on headless with the next task; without one it stops, whatever the session did to the task
list, a commit made under the same title earlier in the run not counting. A stopped session that
left no id, an interrupted one included, is not reopened, retried, or started afresh, and no
question is asked: the run stops on a notice naming the task, its harness, model, and effort, and
that no session id was left. The run ends when no heading remains; it closes as a chain does, on
its report and a keypress. With `--close-when-finished` a run that ends on
`Loop finished: no task remains` exits after its report without waiting, while a run that stopped
(a task with no assignment, a stopped task whose session left no id or whose reopened session left
no completion commit, an interrupted task stopped at the question, or an unreadable task list)
still waits.
"""

import argparse
import json
import os
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import uuid
from functools import partial
from typing import Callable, Dict, List, NamedTuple, Optional, Tuple

INTERACTIVE = "interactive"
HEADLESS = "headless"
SHELL_STEP = "shell"

INVOCATION = re.compile(r"[/$]gurita:")
SESSION_REFERENCE = re.compile(r"\$(?:\{(GURITA_[A-Za-z0-9_]*)\}|(GURITA_[A-Za-z0-9_]*))")
INTERACTIVE_MARK = re.compile(r"(?:^|\s)#\s*interactive\s*$")

CONTINUING_KINDS = ("success", "no-op")
READ_KINDS = CONTINUING_KINDS + ("stop",)
SHELL_FAMILY = ("sh", "bash", "zsh")
FALLBACK_SHELL = "/bin/sh"

RUNNER_DIR = os.path.dirname(os.path.abspath(__file__))
FIXED_LINES_FILE = os.path.join(RUNNER_DIR, "bundled", "fixed_lines.tsv")

PROGRESS_FILE = "at"
VERDICTS_FILE = "verdicts.tsv"
END_MARK = "end"

CONTINUE = "continue"
STOP = "stop"

TASK_LIST_NAME = "TASKS_TODO.md"
TASK_HEADING = "## "
TASK_SEPARATOR = "---"

TASK_COMPLETED = "Task completed."
LOOP_PLACEHOLDERS = ("<path>", "<Task Title>")

CLAUDE = "claude"
ANTIGRAVITY = "antigravity"
CODEX = "codex"
TASK_HARNESSES = (CLAUDE, ANTIGRAVITY, CODEX)
BY_DEFAULT = "default"
SOURCES = ("pick", "auto-assign", BY_DEFAULT)

TASK_PROMPT = "gurita:complete-task --mission <path> <Task Title>"
# Each harness's fixed headless line before its model and effort: the command, the prompt, and the
# flag that lets the session run unattended.
TASK_LINE_HEADS = {
    CLAUDE: f'claude -p "/{TASK_PROMPT}" --dangerously-skip-permissions',
    ANTIGRAVITY: f'agy -p "/{TASK_PROMPT}" --dangerously-skip-permissions',
    CODEX: f"codex exec '${TASK_PROMPT}' --dangerously-bypass-approvals-and-sandbox",
}
# The one variable of the record the plugin's commit tool writes that only a resumed session holds,
# left out of a task's first session whatever the runner was started with, and the value it takes in
# the session the runner reopens for the person.
RESUME_VARIABLE = "GURITA_RESUME"
BY_PERSON = "person"
# Each harness's interactive line reopening a task's session, before the session's id.
RESUME_LINE_HEADS = {CLAUDE: "claude --resume", ANTIGRAVITY: "agy --conversation", CODEX: "codex resume"}
# The variable naming, in a reopened session's environment, the marker file its end-of-turn hook
# appends one line to, and that file's name in the session's own run directory. The plugin's commit
# tool reads no such variable, so it never reaches a commit.
TURN_MARKER_VARIABLE = "GURITA_TURN_MARKER"
TURN_MARKER_FILE = "turn-ends.txt"
# The one command an end-of-turn hook runs: it only appends a line to the marker file the session's
# environment names, the hook inheriting that environment from its CLI.
TURN_MARK_COMMAND = f'echo turn >> "${TURN_MARKER_VARIABLE}"'
# Antigravity's end-of-turn hook command: the same append, then the `{}` it prints because the CLI's
# hook contract has a hook answer with a JSON object.
ANTIGRAVITY_TURN_MARK_COMMAND = f"{TURN_MARK_COMMAND}; echo '{{}}'"
# The directory a resumed Antigravity session reads its end-of-turn hook from, written in the
# session's own run directory outside the project and added to that one session with `--add-dir`,
# the hooks file it holds, and the name the hook stands under there.
TURN_HOOK_DIR = "turn-hook"
HOOKS_FILE = os.path.join(".agents", "hooks.json")
TURN_HOOK_NAME = "gurita-turn-end"
# Codex's end-of-turn program, the `notify` setting a resumed Codex session's line sets with `-c` for
# that one session, in place of a `Stop` hook, whose review Codex keeps as the person has it: Codex
# runs it at the end of each turn with a JSON payload added as its last argument, and its command,
# run by `/bin/sh` with the hook's name as `$0`, only appends that last argument as one line of the
# marker file, the loop leaving `payload` holding it.
NOTIFY_SHELL = "/bin/sh"
CODEX_TURN_MARK_COMMAND = (
    f'for payload; do :; done; printf "%s\\n" "$payload" >> "${TURN_MARKER_VARIABLE}"'
)
# The field of a Codex notify payload naming the thread whose turn ended: a line of a resumed Codex
# session's marker file marks a turn's end only when it names the `thread_id` the session was
# resumed by, a line Codex's notify program writes for a thread of Codex's own that names the
# session, under another id, being read and ignored.
NOTIFY_THREAD_FIELD = "thread-id"
# How often the runner looks at a reopened session's marker file while the session stands, and how
# long it gives the session's process to exit after it asks it to close and after it kills it.
TURN_POLL_SECONDS = 0.5
CLOSE_GRACE_SECONDS = 5.0
KILL_GRACE_SECONDS = 2.0
# The subject of the commit that marks a task completed, before the task's title.
COMPLETION_SUBJECT = "Task-completion: "
# The settings every git read of the runner's runs under, whatever the person's configuration says.
GIT_SETTINGS = ("-c", "log.showSignature=false")
# The run-local file a Codex task line names with `-o`, where Codex writes the session's last message.
LAST_MESSAGE_FILE = "last-message.txt"
# The run-local file a task session's script records its line's exit status in, and the status a
# shell gives a command an interrupt of the terminal ended (128 + SIGINT): a session the person
# interrupted is told from one that stopped by that status, its line's or its shell's, or by an
# interrupt reaching the runner itself while it waits.
LINE_STATUS_FILE = "line-status"
INTERRUPTED_STATUS = 128 + signal.SIGINT
# The two answers the question asked after an interrupt takes, one key each: open the same session
# interactively, or stop the run.
OPEN_ANSWER = "o"
STOP_ANSWER = "s"
ANSWERS = (OPEN_ANSWER, STOP_ANSWER)
# The field of a structured print's first event that names the session: Antigravity's stream-json
# `init` event and Codex's `thread.started` event.
SESSION_ID_FIELDS = {ANTIGRAVITY: "conversation_id", CODEX: "thread_id"}


class RunnerError(Exception):
    """A refusal reported as one `Error:` line."""


def line_kind(line: str) -> str:
    """The kind of one chain line: interactive, headless, or a shell step."""
    if INTERACTIVE_MARK.search(line):
        return INTERACTIVE
    if INVOCATION.search(line):
        return HEADLESS
    return SHELL_STEP


def read_fixed_lines(path: str) -> Dict[str, str]:
    """Each fixed console line mapped to its kind, read from `kind<TAB>line` rows by a plain split."""
    try:
        with open(path, encoding="utf-8") as handle:
            text = handle.read()
    except OSError as error:
        raise RunnerError(f"cannot read the fixed-line file {path}: {error.strerror}")
    fixed = {}
    for number, row in enumerate(text.splitlines(), start=1):
        if not row:
            continue
        kind, separator, line = row.partition("\t")
        if not separator or not kind or not line:
            raise RunnerError(f"{path} line {number} is not a kind, a tab, and a line")
        fixed[line] = kind
    return fixed


def fixed_line(message: str, fixed: Dict[str, str]) -> Optional[str]:
    """The last whole line of a print, stripped, that is a success, no-op, or stop line of
    `fixed`, or None when it holds none; a verdict-kind line never counts."""
    for line in reversed(message.splitlines()):
        if fixed.get(line.strip()) in READ_KINDS:
            return line.strip()
    return None


def last_line(message: str) -> Optional[str]:
    """The last non-blank line of a print, stripped, or None when it holds none."""
    for line in reversed(message.splitlines()):
        if line.strip():
            return line.strip()
    return None


def verdict(message: str, fixed: Dict[str, str]) -> Tuple[bool, Optional[str]]:
    """Whether the chain goes on after a headless line printing `message`, and the line read.

    The line read is the print's last success, no-op, or stop line, so interim messages above
    the final one and a list or verdict line below its first line are passed over; it goes on
    only when that line is a success or no-op line. A print holding no such line stops it, its
    last non-blank line given as the line read, and an empty print stops it with none.
    """
    line = fixed_line(message, fixed)
    if line is not None:
        return fixed[line] in CONTINUING_KINDS, line
    return False, last_line(message)


def session_shell(environ: Dict[str, str]) -> List[str]:
    """The argv prefix of the session shell, before its `-c SCRIPT`."""
    shell = environ.get("SHELL", "")
    if (
        shell
        and os.path.basename(shell) in SHELL_FAMILY
        and os.path.isfile(shell)
        and os.access(shell, os.X_OK)
    ):
        return [shell, "-i"]
    return [FALLBACK_SHELL]


def show_session_values(line: str, values: Dict[str, str]) -> str:
    """The line with each session-variable reference, `$GURITA_NAME` or `${GURITA_NAME}`, that
    the shell would expand (outside single quotes, not escaped) written as its value in
    `values`; a reference to a variable `values` does not hold, and everything else in the
    line, stays as written."""
    shown: List[str] = []
    quote = ""
    index = 0
    while index < len(line):
        char = line[index]
        if char == "$" and quote != "'":
            found = SESSION_REFERENCE.match(line, index)
            if found is not None:
                name = found.group(1) or found.group(2)
                if name in values:
                    shown.append(values[name])
                    index = found.end()
                    continue
        shown.append(char)
        index += 1
        if char == "\\" and quote != "'" and index < len(line):
            shown.append(line[index])
            index += 1
        elif quote == "" and char in "'\"":
            quote = char
        elif char == quote:
            quote = ""
    return "".join(shown)


def step_marker(number: int, total: int, line: str, values: Optional[Dict[str, str]] = None) -> str:
    """The marker line printed to the terminal before a chain's line runs, its session-variable
    references shown as their values in `values`."""
    return f"Step {number} of {total}: {show_session_values(line, values or {})}"


def print_file(run_dir: str, number: int) -> str:
    """The run-local file a headless line's print is teed to."""
    return os.path.join(run_dir, f"out-{number}.txt")


def compose_script(
    lines: List[str],
    run_dir: str,
    fixed_lines: str,
    values: Optional[Dict[str, str]] = None,
    checked: bool = True,
) -> str:
    """The one shell script a chain runs as, every run-local path written out quoted; before
    each line it prints that line's marker, its session-variable references shown as their
    values in `values`, outside a headless line's `tee` group. With `checked` off no check step
    follows a headless line, as for a task's session, whose print the runner reads itself once
    the session has ended: the line's exit status, that of its `tee`, is recorded in the run-local
    status file instead, so the runner can tell a line an interrupt ended."""
    progress = shlex.quote(os.path.join(run_dir, PROGRESS_FILE))
    verdicts = shlex.quote(os.path.join(run_dir, VERDICTS_FILE))
    line_status = shlex.quote(os.path.join(run_dir, LINE_STATUS_FILE))
    check = " ".join(
        shlex.quote(part) for part in (sys.executable, os.path.abspath(__file__), "check")
    )
    total = len(lines)
    parts = []
    for number, line in enumerate(lines, start=1):
        parts.append(f"printf '%s\\n' {number} >| {progress}")
        parts.append(f"printf '%s\\n' {shlex.quote(step_marker(number, total, line, values))}")
        if line_kind(line) == HEADLESS:
            output = shlex.quote(print_file(run_dir, number))
            parts.append("{")
            parts.append(line)
            parts.append(f"}} | command tee {output}")
            if checked:
                parts.append(
                    f"{check} --fixed-lines {shlex.quote(fixed_lines)} --output {output}"
                    f" --verdicts {verdicts} --line {number} || exit 1"
                )
            else:
                parts.append(f"printf '%s\\n' \"$?\" >| {line_status}")
        else:
            parts.append(line)
    parts.append(f"printf '%s\\n' {END_MARK} >| {progress}")
    return "\n".join(parts) + "\n"


def read_progress(run_dir: str) -> Optional[str]:
    try:
        with open(os.path.join(run_dir, PROGRESS_FILE), encoding="utf-8") as handle:
            return handle.read().strip() or None
    except OSError:
        return None


def read_verdicts(run_dir: str) -> List[Tuple[int, str, str]]:
    """Every check's record, in the order the checks ran: line number, verdict, line read."""
    try:
        with open(os.path.join(run_dir, VERDICTS_FILE), encoding="utf-8") as handle:
            rows = handle.read().splitlines()
    except OSError:
        return []
    records = []
    for row in rows:
        number, _, rest = row.partition("\t")
        outcome, _, line = rest.partition("\t")
        if number.isdigit():
            records.append((int(number), outcome, line))
    return records


def report(lines: List[str], run_dir: str, status: int) -> Tuple[List[str], bool]:
    """The report the run ends on, and whether the chain ran to its end."""
    total = len(lines)
    progress = read_progress(run_dir)
    records = read_verdicts(run_dir)
    last = records[-1] if records else None
    read = last[2] if last and last[2] else None

    def at(number: int) -> str:
        return f"recipe line {number} of {total}: {lines[number - 1]}"

    if last and last[1] == STOP:
        ended = read if read is not None else "(the line printed nothing)"
        return [f"Chain stopped at {at(last[0])}", f"Run ended on: {ended}"], False
    if progress == END_MARK:
        if last and last[0] == total:
            ended = read
        elif total and line_kind(lines[-1]) == INTERACTIVE:
            ended = "an interactive line, which prints no final message to read"
        else:
            ended = "a shell step, which is not read"
        return [f"Chain finished after {at(total)}", f"Run ended on: {ended}"], True
    if progress and progress.isdigit() and 1 <= int(progress) <= total:
        where = at(int(progress))
    else:
        where = "its first line"
    return [
        f"Chain ended early, its shell exiting with status {status}, at {where}",
        f"Run ended on: {read if read is not None else '(no headless line read)'}",
    ], False


def take_terminal(fd: int) -> None:
    """Take the terminal back from the session shell's process group, so the runner reads its keys
    and an interrupt of it reaches the runner."""
    previous = signal.signal(signal.SIGTTOU, signal.SIG_IGN)
    try:
        os.tcsetpgrp(fd, os.getpgrp())
    except OSError:
        pass
    finally:
        signal.signal(signal.SIGTTOU, previous)


def wait_for_key() -> None:
    """Wait for one keypress on the terminal; return at once when there is no terminal."""
    if not sys.stdin.isatty():
        return
    import termios
    import tty

    fd = sys.stdin.fileno()
    take_terminal(fd)
    sys.stdout.write("Press any key to close this terminal.\n")
    sys.stdout.flush()
    try:
        saved = termios.tcgetattr(fd)
    except termios.error:
        sys.stdin.readline()
        return
    try:
        tty.setcbreak(fd)
        os.read(fd, 1)
    except (KeyboardInterrupt, OSError):
        pass
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, saved)


def read_answer() -> Optional[str]:
    """The answer the person gives in the run's terminal to the question asked after an interrupt:
    the first of the keys `o` and `s`, in either case, pressed once the question is shown, read key
    by key with the terminal taken back from the session shell's process group and the keys typed
    before the question discarded, every other key passed over; None when there is no terminal or
    it reads nothing more. An interrupt at the question raises KeyboardInterrupt."""
    if not sys.stdin.isatty():
        return None
    import termios
    import tty

    fd = sys.stdin.fileno()
    take_terminal(fd)
    try:
        saved = termios.tcgetattr(fd)
    except termios.error:
        return None
    try:
        termios.tcflush(fd, termios.TCIFLUSH)
        tty.setcbreak(fd)
        while True:
            key = os.read(fd, 1)
            if not key:
                return None
            answer = key.decode("ascii", "replace").lower()
            if answer in ANSWERS:
                return answer
    except OSError:
        return None
    finally:
        termios.tcsetattr(fd, termios.TCSADRAIN, saved)


def close_or_wait(finished: bool, close_when_finished: bool) -> None:
    """Wait for a keypress unless the run finished and the run was told to close when it does."""
    if finished and close_when_finished:
        return
    wait_for_key()


def wait_noting_interrupts(process: "subprocess.Popen[bytes]") -> Tuple[int, bool]:
    """The session shell's exit status, and whether an interrupt reached the runner meanwhile, as one
    of the terminal does when no job control takes the session out of the runner's process group;
    an interrupt meant for the shell never ends the wait."""
    interrupted = False
    while True:
        try:
            return process.wait(), interrupted
        except KeyboardInterrupt:
            interrupted = True


def wait_for_shell(process: "subprocess.Popen[bytes]") -> int:
    """The session shell's exit status, an interrupt meant for the shell never ending the wait."""
    return wait_noting_interrupts(process)[0]


def write_finished_file(path: str) -> Optional[str]:
    """Write the empty file a finished chain leaves at `path`; the line reporting a failure, or None."""
    try:
        with open(path, "w", encoding="utf-8"):
            pass
    except OSError as error:
        return f"The finished file {path} could not be written: {error.strerror}"
    return None


def run_chain(lines: List[str], close_when_finished: bool = False, finished_file: Optional[str] = None) -> int:
    fixed_lines = FIXED_LINES_FILE
    if any(line_kind(line) == HEADLESS for line in lines):
        read_fixed_lines(fixed_lines)
    run_dir = tempfile.mkdtemp(prefix="gurita-run-")
    try:
        script = compose_script(lines, run_dir, fixed_lines, dict(os.environ))
        process = subprocess.Popen(session_shell(dict(os.environ)) + ["-c", script])
        status = wait_for_shell(process)
        printed, finished = report(lines, run_dir, status)
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
    if finished and finished_file is not None:
        failure = write_finished_file(finished_file)
        if failure is not None:
            printed.append(failure)
    sys.stdout.write("\n" + "\n".join(printed) + "\n")
    sys.stdout.flush()
    close_or_wait(finished, close_when_finished)
    return 0 if finished else 1


def run_check(fixed_lines: str, output: str, verdicts: str, number: int) -> int:
    """The check step: record the verdict on one headless line's print; exit 1 to stop the chain."""
    try:
        fixed = read_fixed_lines(fixed_lines)
    except RunnerError:
        fixed = {}
    try:
        with open(output, encoding="utf-8", errors="replace") as handle:
            message = handle.read()
    except OSError:
        message = ""
    goes_on, line = verdict(message, fixed)
    with open(verdicts, "a", encoding="utf-8") as handle:
        handle.write(f"{number}\t{CONTINUE if goes_on else STOP}\t{line or ''}\n")
    return 0 if goes_on else 1


def is_task_separator(lines: List[str], index: int) -> bool:
    """Whether lines[index] is a section's `---` separator: the next non-blank line is a heading
    or the end of the file."""
    if lines[index].rstrip() != TASK_SEPARATOR:
        return False
    following = index + 1
    while following < len(lines) and not lines[following].strip():
        following += 1
    return following == len(lines) or lines[following].startswith(TASK_HEADING)


def parse_tasks(text: str) -> List[Tuple[str, str]]:
    """Each remaining task's `##` title and brief, in file order, read as the plugin's task-list
    tool reads its sections: every column-0 `## ` line a heading, a section ending at its `---`
    separator or the next heading, the brief its body with outer blank lines trimmed."""
    lines = [line.rstrip("\r") for line in text.split("\n")]
    tasks = []
    index = 0
    while index < len(lines) and not lines[index].startswith(TASK_HEADING):
        index += 1
    while index < len(lines):
        title = lines[index][len(TASK_HEADING):].strip()
        index += 1
        body: List[str] = []
        while index < len(lines) and not lines[index].startswith(TASK_HEADING):
            if is_task_separator(lines, index):
                index += 1
                while index < len(lines) and not lines[index].startswith(TASK_HEADING):
                    index += 1
                break
            body.append(lines[index])
            index += 1
        while body and not body[0].strip():
            body.pop(0)
        while body and not body[-1].strip():
            body.pop()
        tasks.append((title, "\n".join(body)))
    return tasks


def read_tasks(mission: str) -> List[Tuple[str, str]]:
    """The remaining tasks of the mission directory's task list."""
    path = os.path.join(mission, TASK_LIST_NAME)
    try:
        with open(path, encoding="utf-8") as handle:
            text = handle.read()
    except OSError as error:
        raise RunnerError(f"cannot read the task list {path}: {error.strerror}")
    except UnicodeDecodeError:
        raise RunnerError(f"cannot read the task list {path}: not UTF-8 text")
    return parse_tasks(text)


class Assignment:
    """The harness, model, and effort a task runs under, and the source that gave them."""

    def __init__(self, harness: str, model: str, effort: str, source: str) -> None:
        self.harness = harness
        self.model = model
        self.effort = effort
        self.source = source

    def __eq__(self, other: object) -> bool:
        return isinstance(other, Assignment) and (self.harness, self.model, self.effort, self.source) == (
            other.harness,
            other.model,
            other.effort,
            other.source,
        )

    def __repr__(self) -> str:
        return f"Assignment({self.harness!r}, {self.model!r}, {self.effort!r}, {self.source!r})"


def read_assignment(harness: str, model: str, effort: str, source: str, whose: str) -> Assignment:
    """One handed assignment, refused when its harness or source is not one the run knows or its
    model or effort is blank; `whose` names it in the refusal."""
    if harness not in TASK_HARNESSES:
        raise RunnerError(f'the harness "{harness}" of {whose} is not one of {", ".join(TASK_HARNESSES)}')
    if not model.strip():
        raise RunnerError(f"the model of {whose} is blank")
    if not effort.strip():
        raise RunnerError(f"the effort of {whose} is blank")
    if source not in SOURCES:
        raise RunnerError(f'the source "{source}" of {whose} is not one of {", ".join(SOURCES)}')
    return Assignment(harness, model, effort, source)


def handed_assignments(groups: List[List[str]]) -> Dict[str, Assignment]:
    """The assignment handed for each title by the `--task` groups, a title handed twice refused."""
    handed: Dict[str, Assignment] = {}
    for title, harness, model, effort, source in groups:
        if title in handed:
            raise RunnerError(f'the task "{title}" is handed twice')
        handed[title] = read_assignment(harness, model, effort, source, f'the task "{title}"')
    return handed


def handed_default(groups: List[List[str]]) -> Optional[Assignment]:
    """The default the `--default` group hands, its source `default`, or None when none is
    handed; a second group is refused."""
    if not groups:
        return None
    if len(groups) > 1:
        raise RunnerError("the default is handed twice")
    harness, model, effort = groups[0]
    return read_assignment(harness, model, effort, BY_DEFAULT, "the default")


def choose_assignment(
    handed: Dict[str, Assignment], default: Optional[Assignment], title: str
) -> Optional[Assignment]:
    """The assignment handed for the task's title, else the handed default, else None."""
    return handed.get(title, default)


def describe_assignment(chosen: Optional[Assignment]) -> str:
    """The assignment line the task run shows before each task."""
    if chosen is None:
        return "Assignment: none — no assignment was handed for the task and no default was handed"
    return f"Assignment: {chosen.harness}, {chosen.model}, {chosen.effort} (by {chosen.source})"


def session_variable(placeholder: str) -> str:
    """The session variable a placeholder is filled through: `GURITA_`, then its text
    upper-cased with every space turned into an underscore."""
    return "GURITA_" + placeholder.strip("<>").upper().replace(" ", "_")


def fill_placeholders(line: str, placeholders: Tuple[str, ...] = LOOP_PLACEHOLDERS) -> str:
    """The line with each placeholder written as a reference to its session variable, in the
    form its quoting needs: `${NAME}` inside double quotes, `'"${NAME}"'` inside single quotes,
    and `"${NAME}"` outside them. The value itself never enters the line."""
    filled: List[str] = []
    quote = ""
    index = 0
    while index < len(line):
        found = next((p for p in placeholders if line.startswith(p, index)), None)
        if found is not None:
            reference = "${" + session_variable(found) + "}"
            if quote == '"':
                filled.append(reference)
            elif quote == "'":
                filled.append(f"'\"{reference}\"'")
            else:
                filled.append(f'"{reference}"')
            index += len(found)
            continue
        char = line[index]
        filled.append(char)
        index += 1
        if char == "\\" and quote != "'" and index < len(line):
            filled.append(line[index])
            index += 1
        elif quote == "" and char in "'\"":
            quote = char
        elif char == quote:
            quote = ""
    return "".join(filled)


def task_line(chosen: Assignment, session_id: Optional[str], last_message: str) -> str:
    """The headless line a task's session runs, composed from its harness, model, and effort
    alone in that harness's fixed form, `<path>` and `<Task Title>` written as references to their
    session variables and every value shell-quoted, and closed by what makes the session leave an
    id the runner can reopen it by: on Claude Code `--session-id` with `session_id`, the id the
    runner chose; on Antigravity `--output-format stream-json`, whose first event names the
    conversation; on Codex `--json`, whose first event names the thread, with `-o` naming
    `last_message`, the run-local file Codex writes the session's last message to."""
    head = fill_placeholders(TASK_LINE_HEADS[chosen.harness])
    model = shlex.quote(chosen.model)
    if chosen.harness == CODEX:
        effort = shlex.quote("model_reasoning_effort=" + chosen.effort)
        return f"{head} -m {model} -c {effort} --json -o {shlex.quote(last_message)}"
    line = f"{head} --model {model} --effort {shlex.quote(chosen.effort)}"
    if chosen.harness == ANTIGRAVITY:
        return f"{line} --output-format stream-json"
    if session_id is None:
        raise ValueError("a Claude Code task line needs the session id the runner chose")
    return f"{line} --session-id {shlex.quote(session_id)}"


def new_session_id() -> str:
    """A fresh id the runner chooses for a Claude Code task session: a random UUID."""
    return str(uuid.uuid4())


def session_values(mission: str, title: str, chosen: Assignment) -> Dict[str, str]:
    """The variables a task's session holds from its start: the mission path and the task title
    its line references, and the record the plugin's commit tool writes into each commit."""
    return {
        "GURITA_PATH": mission,
        "GURITA_TASK_TITLE": title,
        "GURITA_HARNESS": chosen.harness,
        "GURITA_MODEL": chosen.model,
        "GURITA_EFFORT": chosen.effort,
        "GURITA_SOURCE": chosen.source,
    }


class SessionPrint(NamedTuple):
    """What a task's headless session left once its shell exited: the shell's exit status,
    whether its script ran to its end, its print as the run-local file holds it, the same bytes
    the terminal was shown, the content of the file a Codex line names with `-o`, None when
    no such file was written, and whether an interrupt of the run's terminal ended it."""

    status: int
    ran_to_end: bool
    output: str
    last_message: Optional[str]
    interrupted: bool = False


class TaskEnd(NamedTuple):
    """What the run reads from a task's session: the lines it reports, whether the task
    completed, the id the session can be reopened by, None when it left none, and whether an
    interrupt of the run's terminal ended it."""

    printed: List[str]
    completed: bool
    session_id: Optional[str]
    interrupted: bool = False


def read_text(path: str) -> Optional[str]:
    """A run-local file's text, None when it cannot be read."""
    try:
        with open(path, encoding="utf-8", errors="replace") as handle:
            return handle.read()
    except OSError:
        return None


def json_events(output: str) -> List[Dict[str, object]]:
    """Each event of a structured print, one JSON object per line, in print order; a line that is
    not one whole JSON object, such as a last line cut off part-way, is passed over."""
    events = []
    for line in output.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if isinstance(event, dict):
            events.append(event)
    return events


def printed_session_id(harness: str, output: str) -> Optional[str]:
    """The id a structured print names in its first event, Antigravity's `conversation_id` or
    Codex's `thread_id`, so a print cut off after that event still yields it; None when the print
    holds no event or its first names no id."""
    events = json_events(output)
    if not events:
        return None
    named = events[0].get(SESSION_ID_FIELDS[harness])
    if isinstance(named, str) and named.strip():
        return named.strip()
    return None


def gathered_response(output: str) -> str:
    """The response text gathered from Antigravity's stream-json events: the `response` each
    terminal `result` event holds, in print order, each starting on a line of its own."""
    responses = []
    for event in json_events(output):
        result = event.get("result")
        if event.get("event") == "result" and isinstance(result, dict):
            response = result.get("response")
            if isinstance(response, str):
                responses.append(response)
    return "\n".join(responses)


def session_message(harness: str, left: SessionPrint) -> str:
    """The message a task session's fixed-line check reads: on Claude Code its print, on
    Antigravity the response text gathered from its stream-json events, and on Codex the last
    message its `-o` file holds, empty when Codex wrote none."""
    if harness == ANTIGRAVITY:
        return gathered_response(left.output)
    if harness == CODEX:
        return left.last_message or ""
    return left.output


def task_completed(ran_to_end: bool, read: Optional[str]) -> bool:
    """The task run's verdict on a headless session: it takes the run to the next task only when it
    ran to its end and the line its check read from its message is `Task completed.`; on any other
    line read, the no-op line included, the task has stopped and its session is reopened for the
    person."""
    return ran_to_end and read == TASK_COMPLETED


def task_report(left: SessionPrint, read: Optional[str], session_id: Optional[str]) -> List[str]:
    """What a task's session is reported as having ended on, and the id it left."""
    if left.ran_to_end:
        ended = f"Task session ended on: {read if read else '(the line printed nothing)'}"
    else:
        ended = f"Task session ended early, its shell exiting with status {left.status}"
    return [ended, f"Task session id: {session_id if session_id else 'none left'}"]


def read_task_end(harness: str, left: SessionPrint, chosen_id: Optional[str], fixed: Dict[str, str]) -> TaskEnd:
    """What the run reads from what a task's session left: the line its fixed-line check reads
    from the harness's message, and the session's id, on Claude Code the one the runner chose
    and on Antigravity and Codex the one the print's first event names."""
    _, read = verdict(session_message(harness, left), fixed)
    session_id = chosen_id if harness == CLAUDE else printed_session_id(harness, left.output)
    completed = task_completed(left.ran_to_end, read)
    return TaskEnd(task_report(left, read, session_id), completed, session_id, left.interrupted)


def ended_by_interrupt(status: int, line_status: Optional[str], caught: bool) -> bool:
    """Whether an interrupt of the run's terminal ended a task's headless session: it reached the
    runner while it waited (`caught`), as it does when the session shell runs with no job control;
    the session's shell exited on it, its status 130 or the signal itself, as zsh ends its script
    on a job the interrupt ended; or the line's status the script recorded is 130, its `tee` ended
    by the interrupt, as bash and sh go on to the script's end after it."""
    if caught or status in (INTERRUPTED_STATUS, -signal.SIGINT):
        return True
    return line_status is not None and line_status.strip() == str(INTERRUPTED_STATUS)


def run_task_session(line: str, values: Dict[str, str], run_dir: str) -> SessionPrint:
    """Run one task's headless line in a fresh shell session holding `values` in its environment
    from its start, its print teed unchanged to the terminal and to a file in `run_dir`, waiting
    on it with no limit for as long as it stands; what the session left there, and whether an
    interrupt of the run's terminal ended it."""
    environ = dict(os.environ)
    environ.pop(RESUME_VARIABLE, None)
    environ.update(values)
    script = compose_script([line], run_dir, FIXED_LINES_FILE, environ, checked=False)
    process = subprocess.Popen(session_shell(environ) + ["-c", script], env=environ)
    status, caught = wait_noting_interrupts(process)
    return SessionPrint(
        status,
        read_progress(run_dir) == END_MARK,
        read_text(print_file(run_dir, 1)) or "",
        read_text(os.path.join(run_dir, LAST_MESSAGE_FILE)),
        ended_by_interrupt(status, read_text(os.path.join(run_dir, LINE_STATUS_FILE)), caught),
    )


def run_task(mission: str, title: str, chosen: Assignment, fixed: Dict[str, str]) -> TaskEnd:
    """Run one task's headless session under its assignment, in a run directory of its own that is
    removed once the session has ended, and read what the session left."""
    chosen_id = new_session_id() if chosen.harness == CLAUDE else None
    run_dir = tempfile.mkdtemp(prefix="gurita-task-")
    try:
        line = task_line(chosen, chosen_id, os.path.join(run_dir, LAST_MESSAGE_FILE))
        left = run_task_session(line, session_values(mission, title, chosen), run_dir)
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
    return read_task_end(chosen.harness, left, chosen_id, fixed)


def turn_end_settings() -> str:
    """The `--settings` JSON a Claude Code resume line carries, for that one session alone, so
    nothing in the person's configuration changes: one `Stop` hook, run at the end of each turn,
    whose command only appends a line to the marker file."""
    hook = {"type": "command", "command": TURN_MARK_COMMAND}
    return json.dumps({"hooks": {"Stop": [{"hooks": [hook]}]}}, separators=(",", ":"))


def turn_end_hooks() -> str:
    """The hooks file a resumed Antigravity session's hook directory holds, in the form Antigravity
    reads a customization root's `.agents/hooks.json`: one `Stop` hook, run at the end of each turn,
    whose command only appends a line to the marker file and prints `{}`."""
    hook = {"type": "command", "command": ANTIGRAVITY_TURN_MARK_COMMAND}
    return json.dumps({TURN_HOOK_NAME: {"Stop": [hook]}}, separators=(",", ":")) + "\n"


def write_turn_hook(run_dir: str) -> str:
    """Write in `run_dir`, a resumed session's own run directory outside the project, the directory
    an Antigravity session is given its end-of-turn hook through, holding the hooks file alone; its
    path, for the session's line to add."""
    hook_dir = os.path.join(run_dir, TURN_HOOK_DIR)
    hooks_file = os.path.join(hook_dir, HOOKS_FILE)
    os.makedirs(os.path.dirname(hooks_file))
    with open(hooks_file, "w", encoding="utf-8") as handle:
        handle.write(turn_end_hooks())
    return hook_dir


def turn_end_notify() -> str:
    """The `-c` value a Codex resume line carries, for that one session alone, so nothing in the
    person's configuration changes: `notify=` and the program Codex runs at the end of each turn, a
    TOML array of strings written in its JSON form, which TOML reads the same, holding
    `/bin/sh -c COMMAND gurita-turn-end`, to which Codex adds the payload, and whose command only
    appends that last argument as one line of the marker file."""
    program = [NOTIFY_SHELL, "-c", CODEX_TURN_MARK_COMMAND, TURN_HOOK_NAME]
    return "notify=" + json.dumps(program, separators=(",", ":"))


def resume_line(chosen: Assignment, session_id: str, hook_dir: Optional[str] = None) -> str:
    """The interactive line that reopens a task's session by its id, under the task's model and
    effort so the record its commits carry stays true, every value shell-quoted:
    `claude --resume ID --model MODEL --effort EFFORT --settings JSON`, its `--settings` carrying
    the session's end-of-turn hook, `agy --conversation ID --model MODEL --effort EFFORT --add-dir
    DIR`, its `--add-dir` adding `hook_dir`, the directory whose hooks file carries the session's
    end-of-turn hook, or `codex resume ID -m MODEL -c model_reasoning_effort=EFFORT -c NOTIFY`, its
    second `-c` setting the session's end-of-turn `notify` program, with no
    `--dangerously-bypass-hook-trust`."""
    head = f"{RESUME_LINE_HEADS[chosen.harness]} {shlex.quote(session_id)}"
    model = shlex.quote(chosen.model)
    if chosen.harness == CODEX:
        effort = shlex.quote("model_reasoning_effort=" + chosen.effort)
        return f"{head} -m {model} -c {effort} -c {shlex.quote(turn_end_notify())}"
    line = f"{head} --model {model} --effort {shlex.quote(chosen.effort)}"
    if chosen.harness == CLAUDE:
        return f"{line} --settings {shlex.quote(turn_end_settings())}"
    if hook_dir is None:
        raise ValueError("an Antigravity resume line needs the directory its hook is read from")
    return f"{line} --add-dir {shlex.quote(hook_dir)}"


def start_resumed_session(line: str, values: Dict[str, str]) -> "subprocess.Popen[bytes]":
    """Start a task's session reopened interactively: its resume line run as a foreground child of
    the run's own terminal, in a fresh shell session started as a chain's is and holding `values` in
    its environment from its start, nothing teed, as a chain runs an interactive line. After the
    line's step marker the shell replaces itself with the line (`exec`), so the process started is
    the CLI instance itself, the one the runner closes; the process, left running."""
    environ = dict(os.environ)
    environ.update(values)
    script = f"printf '%s\\n' {shlex.quote(step_marker(1, 1, line, environ))}\nexec {line}\n"
    return subprocess.Popen(session_shell(environ) + ["-c", script], env=environ)


def wait_up_to(process: "subprocess.Popen[bytes]", seconds: float) -> Optional[int]:
    """The process's exit status once it has exited within `seconds`, None while it still stands; an
    interrupt meant for the session never ends the wait early."""
    deadline = time.monotonic() + seconds
    while True:
        try:
            return process.wait(timeout=max(0.0, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            return None
        except KeyboardInterrupt:
            continue


def notified_thread(line: str) -> Optional[str]:
    """The `thread-id` one line of a resumed Codex session's marker file names, the line being the
    payload its notify program appended; None when the line is not one whole JSON object or names no
    id."""
    try:
        payload = json.loads(line)
    except ValueError:
        return None
    if not isinstance(payload, dict):
        return None
    named = payload.get(NOTIFY_THREAD_FIELD)
    return named if isinstance(named, str) else None


def turn_ends(marker: str, thread_id: Optional[str] = None) -> int:
    """How many turn ends a reopened session's end-of-turn sign has marked, read from the whole lines
    its marker file holds, none while nothing has written the file: every whole line, one per turn
    as the Claude Code and Antigravity hooks write them, or, given `thread_id`, the id a Codex
    session was resumed by, only the lines whose payload's `thread-id` equals it, each line parsed
    here, so a line naming another thread, as Codex's notify program writes for a thread of Codex's
    own that names the session, or naming none is read and ignored."""
    text = read_text(marker)
    if not text:
        return 0
    lines = text.split("\n")[:-1]
    if thread_id is None:
        return len(lines)
    return sum(1 for line in lines if notified_thread(line) == thread_id)


def close_session(process: "subprocess.Popen[bytes]") -> Optional[int]:
    """Close a reopened session's process: ask it to end (SIGTERM) and, when it still stands after
    CLOSE_GRACE_SECONDS, kill it (SIGKILL); its exit status, None when it still stands
    KILL_GRACE_SECONDS after the kill."""
    for send, grace in ((process.terminate, CLOSE_GRACE_SECONDS), (process.kill, KILL_GRACE_SECONDS)):
        try:
            send()
        except OSError:
            pass
        status = wait_up_to(process, grace)
        if status is not None:
            return status
    return None


class ResumeEnd(NamedTuple):
    """How a reopened session ended: whether the run closed it itself, at the end of the turn after
    which its task read as completed, its process's exit status, None when that process still
    stood after the run closed it and then killed it, and the process's id."""

    closed: bool
    status: Optional[int]
    process_id: int


def watch_resumed_session(
    process: "subprocess.Popen[bytes]",
    marker: str,
    completed: Callable[[], bool],
    thread_id: Optional[str] = None,
) -> ResumeEnd:
    """Wait on a reopened session to the end of each of its turns, not only to its exit: each time
    its end-of-turn sign has marked another turn end in `marker`, on Codex a line naming
    `thread_id`, the thread the session was resumed by, ask `completed` whether the task now reads
    as completed and, when it does, close the session at once. A session that exits first, by the
    person leaving it or with no marker ever written or matching, is waited on with no limit until
    its process has exited, an interrupt meant for the session never ending the wait."""
    seen = 0
    while True:
        status = wait_up_to(process, TURN_POLL_SECONDS)
        if status is not None:
            return ResumeEnd(False, status, process.pid)
        try:
            ended = turn_ends(marker, thread_id)
            if ended > seen and completed():
                break
            seen = max(seen, ended)
        except KeyboardInterrupt:
            continue
    return ResumeEnd(True, close_session(process), process.pid)


def resume_task(
    mission: str, title: str, chosen: Assignment, session_id: str, completed: Callable[[], bool]
) -> ResumeEnd:
    """Reopen a stopped task's session for the person, in a run directory of its own outside the
    project that is removed once the session has ended, its environment holding the task's record
    with the resume marked as the person's and naming the marker file, in that directory, the
    session's end-of-turn hook or program appends to, an Antigravity session's hook read from the
    directory written for it there; wait on it to the end of each turn, a Codex session's turn
    ending only at a line naming `session_id`, the thread it was resumed by, closing it at the end
    of the turn after which `completed` reads the task as completed, and otherwise until its
    process has exited."""
    values = session_values(mission, title, chosen)
    values[RESUME_VARIABLE] = BY_PERSON
    run_dir = tempfile.mkdtemp(prefix="gurita-resume-")
    marker = os.path.join(run_dir, TURN_MARKER_FILE)
    values[TURN_MARKER_VARIABLE] = marker
    thread_id = session_id if chosen.harness == CODEX else None
    try:
        hook_dir = write_turn_hook(run_dir) if chosen.harness == ANTIGRAVITY else None
        process = start_resumed_session(resume_line(chosen, session_id, hook_dir), values)
        return watch_resumed_session(process, marker, completed, thread_id)
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)


def git_output(arguments: List[str]) -> Optional[str]:
    """The stdout of one read-only git command run where the runner was started, with no standard
    input; None when git cannot be run or exits non-zero."""
    try:
        result = subprocess.run(
            ["git", *GIT_SETTINGS, *arguments],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    except OSError:
        return None
    if result.returncode != 0:
        return None
    return result.stdout.decode("utf-8", "replace")


def current_head() -> Optional[str]:
    """The commit HEAD names now, recorded each time the run reaches a task; None when git names
    none."""
    named = git_output(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"])
    if named is None:
        return None
    return named.strip() or None


def completion_committed(reached: Optional[str], title: str) -> bool:
    """Whether a commit whose subject is exactly `Task-completion: <title>` was made after
    `reached`, the HEAD recorded when the run reached the task: one HEAD reaches now and `reached`
    does not, so a commit under the same title made earlier in the run never counts. With no HEAD
    recorded no commit can be shown to follow it, and none counts."""
    if reached is None:
        return False
    subjects = git_output(["log", "-z", "--format=%s", "HEAD", "^" + reached, "--"])
    if subjects is None:
        return False
    return COMPLETION_SUBJECT + title in subjects.split("\0")


def no_id_notice(chosen: Assignment) -> str:
    """The notice a stopped task whose session left no id ends the run on."""
    return (
        f"No session id was left by its session on {chosen.harness}, {chosen.model}, {chosen.effort},"
        " so it is not reopened."
    )


def interrupt_question(title: str) -> List[str]:
    """The question the run asks in its terminal once an interrupt has ended a task's headless
    session and the session's process is gone."""
    return [
        f"Task session interrupted: {title}",
        f"Open the same session interactively ({OPEN_ANSWER}) or stop the run ({STOP_ANSWER})?",
    ]


def ask_after_interrupt(title: str) -> Tuple[bool, str]:
    """Ask in the run's terminal whether to open the interrupted task's session interactively or to
    stop the run, and read the answer: whether to open it, and the line saying what was answered. A
    second interrupt at the question means stop, as does a terminal that gives no answer."""
    say(interrupt_question(title))
    try:
        answer = read_answer()
    except KeyboardInterrupt:
        return False, "Interrupted again at the question: the run stops."
    if answer == OPEN_ANSWER:
        return True, "Answered: open the session interactively."
    if answer == STOP_ANSWER:
        return False, "Answered: stop the run."
    return False, "No answer could be read in the run's terminal: the run stops."


def reopened_notice(title: str, session_id: str) -> List[str]:
    """What the run prints before it reopens a stopped task's session for the person: the id, and
    how the run goes on, at the end of the turn that completes the task, every harness's session
    being given an end-of-turn sign (Claude Code's and Antigravity's `Stop` hook, Codex's `notify`
    program), or once the person leaves it first."""
    commit = f"{COMPLETION_SUBJECT}{title}"
    return [
        f"Task session reopened for you by its id: {session_id}",
        f"The run closes it itself at the end of the turn after which the commit {commit} stands.",
        "If you leave it first, the run goes on only if that commit was made.",
    ]


def resumed_report(chosen: Assignment, session_id: str, resumed: ResumeEnd) -> List[str]:
    """What the run prints once a reopened session has ended: the person left it, the run closed it
    at the end of the turn that completed its task, or the run's close and then its kill left the
    instance standing, a notice naming it."""
    if not resumed.closed:
        return [f"Reopened session ended, its process exiting with status {resumed.status}"]
    if resumed.status is not None:
        return [
            "Reopened session closed by the run at the end of the turn that completed its task,"
            f" its process exiting with status {resumed.status}"
        ]
    return [
        f"Reopened session left standing: the {chosen.harness} session {session_id}, process"
        f" {resumed.process_id}, still runs after the run closed it and then killed it.",
        "Close it by hand; the run goes on headless with the next task in this terminal meanwhile.",
    ]


def say(lines: List[str]) -> None:
    sys.stdout.write("\n".join(lines) + "\n")
    sys.stdout.flush()


def run_loop(
    mission: str,
    tasks: List[List[str]],
    defaults: List[List[str]],
    close_when_finished: bool = False,
) -> int:
    handed = handed_assignments(tasks)
    default = handed_default(defaults)
    fixed = read_fixed_lines(FIXED_LINES_FILE)
    completed = 0
    finished = False
    while True:
        try:
            remaining = read_tasks(mission)
        except RunnerError as error:
            ending = [f"Loop stopped: {error}"]
            break
        if not remaining:
            ending = ["Loop finished: no task remains"]
            finished = True
            break
        title = remaining[0][0]
        chosen = choose_assignment(handed, default, title)
        say(["", f"Task: {title}", describe_assignment(chosen)])
        if chosen is None:
            ending = [f"Loop stopped before running task: {title}", "It has no assignment."]
            break
        reached = current_head()
        end = run_task(mission, title, chosen, fixed)
        say(end.printed)
        if not end.completed:
            if end.session_id is None:
                ending = [
                    f"Loop stopped after task: {title}",
                    f"It did not end on {TASK_COMPLETED}",
                    no_id_notice(chosen),
                ]
                break
            if end.interrupted:
                opened, answered = ask_after_interrupt(title)
                say([answered])
                if not opened:
                    ending = [
                        f"Loop stopped after task: {title}",
                        "Its session was interrupted, and the run was stopped at the question.",
                    ]
                    break
            say(reopened_notice(title, end.session_id))
            completed_now = partial(completion_committed, reached, title)
            resumed = resume_task(mission, title, chosen, end.session_id, completed_now)
            say(resumed_report(chosen, end.session_id, resumed))
            if not resumed.closed and not completed_now():
                ending = [
                    f"Loop stopped after task: {title}",
                    f"No commit {COMPLETION_SUBJECT}{title} was made after the run reached it.",
                ]
                break
            say([f"Task completed by the commit: {COMPLETION_SUBJECT}{title}"])
        completed += 1
    say(["", *ending, f"Tasks completed: {completed}"])
    close_or_wait(finished, close_when_finished)
    return 0 if finished else 1


def add_close_when_finished(parser: argparse.ArgumentParser, ended: str) -> None:
    parser.add_argument(
        "--close-when-finished",
        action="store_true",
        help=f"exit without waiting for a keypress when {ended}; a run that stopped still waits",
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="runner.py",
        description="Run a Gurita recipe's lines as one chain in one shell session, or a "
        "mission's tasks one shell session each as the task run.",
    )
    commands = parser.add_subparsers(dest="command", metavar="COMMAND")
    commands.required = True
    chain = commands.add_parser(
        "chain",
        help="run the chain's lines, given one argument each after --",
        description="Run the chain's lines in one shell session, stopping after a headless "
        "line whose print's last success, no-op, or stop fixed line is not a success or no-op "
        "line, or whose print holds none.",
    )
    add_close_when_finished(chain, "the chain ran all its lines")
    chain.add_argument(
        "--finished-file",
        metavar="FILE",
        help="write FILE, empty, once the chain ran all its lines, before its report; "
        "a chain that stopped or ended early writes nothing",
    )
    chain.add_argument("lines", nargs="+", metavar="LINE")
    check = commands.add_parser(
        "check",
        help="the check step a chain's script runs after each headless line",
        description="Read the last success, no-op, or stop fixed line of one headless line's "
        "print, record the verdict, and exit 1 unless the line is a success or no-op fixed line.",
    )
    check.add_argument("--fixed-lines", required=True, metavar="FILE")
    check.add_argument("--output", required=True, metavar="FILE")
    check.add_argument("--verdicts", required=True, metavar="FILE")
    check.add_argument("--line", required=True, type=int, metavar="N")
    loop = commands.add_parser(
        "loop",
        help="the task run: run the remaining tasks one at a time, each under its handed "
        "assignment in a fresh shell session",
        description="Before each task re-read the top remaining heading of the mission's "
        "TASKS_TODO.md, take the assignment a --task group hands for its title or else the "
        "--default, and run the task's complete-task line, composed from that harness, model, "
        "and effort alone, in a fresh shell session holding GURITA_PATH, GURITA_TASK_TITLE, "
        "GURITA_HARNESS, GURITA_MODEL, GURITA_EFFORT, and GURITA_SOURCE, with no limit on how "
        "long it runs. Each session leaves an id it can be reopened by: on Claude Code the one "
        "the runner chooses and passes as --session-id, on Antigravity the conversation_id of "
        "its stream-json print's first event, and on Codex the thread_id of its --json print's "
        "first event. Go on when a task's session ends on the line "
        f"'{TASK_COMPLETED}'. When an interrupt of the run's terminal ended the session, ask in "
        "the terminal, once its process is gone, whether to open it interactively "
        f"({OPEN_ANSWER}) or to stop the run ({STOP_ANSWER}), a second interrupt at the question "
        "meaning stop. Otherwise, or once opening is answered, reopen the session interactively "
        "by its id for the person, with GURITA_RESUME=person and GURITA_TURN_MARKER naming the "
        "marker file the "
        "session's end-of-turn hook appends a line to (on Claude Code a Stop hook passed in a "
        "--settings JSON for that session alone, on Antigravity a Stop hook in the "
        ".agents/hooks.json of a directory the runner writes outside the project, adds with "
        "--add-dir, and removes once the session has ended, on Codex a notify program set with "
        "-c for that session alone, with no --dangerously-bypass-hook-trust, appending the JSON "
        "payload Codex hands it as a line, counted as a turn's end only when its thread-id is "
        "the thread_id the session was resumed by). The task is completed by a commit "
        "whose subject is exactly 'Task-completion: <Task Title>' made after the HEAD recorded "
        "when the run reached the task: at the end of the turn after which it stands, close the "
        "session, killing it if it does not close, and go on headless, a session left standing "
        "after the kill named in a notice; a session that gives no marker, or that the person "
        "leaves first, is judged once it has exited, the run going on only with that commit. A "
        "session that left no id is not reopened and stops the run. Stop before running a task "
        "with no assignment, and end when no heading remains.",
    )
    loop.add_argument("--mission", required=True, metavar="PATH", help="the mission directory")
    loop.add_argument(
        "--task",
        nargs=5,
        action="append",
        default=[],
        metavar=("TITLE", "HARNESS", "MODEL", "EFFORT", "SOURCE"),
        dest="tasks",
        help="one task's assignment: its ## title, its harness (" + ", ".join(TASK_HARNESSES)
        + "), model, and effort, and the source that gave them (" + ", ".join(SOURCES)
        + "); repeatable, once per title",
    )
    loop.add_argument(
        "--default",
        nargs=3,
        action="append",
        default=[],
        metavar=("HARNESS", "MODEL", "EFFORT"),
        dest="defaults",
        help="the harness, model, and effort a task no --task group names takes, its source "
        "default; at most once",
    )
    add_close_when_finished(loop, "the run ends with no task remaining")
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if args.command == "chain":
            return run_chain(args.lines, args.close_when_finished, args.finished_file)
        if args.command == "loop":
            return run_loop(args.mission, args.tasks, args.defaults, args.close_when_finished)
        return run_check(args.fixed_lines, args.output, args.verdicts, args.line)
    except RunnerError as error:
        sys.stderr.write(f"Error: {error}\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())
