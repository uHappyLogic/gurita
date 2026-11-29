"""The headless retry and the interactive resume of a stopped task in the task run, `runner.py
loop`: when a task's headless session ends on no fixed line, an empty print included, and no
interrupt ended it, the runner first resumes it once headless, right away, by the id it left, with
a prompt to carry on under the same harness, model, effort, and permission flag (`claude -p PROMPT
--resume <uuid>`, `agy -p PROMPT --conversation <id> --output-format stream-json`, or `codex exec
resume <thread_id> PROMPT --json -o <file>`), its environment holding the task's record with
`GURITA_RESUME` set to `headless`; a retry ending on `Task completed.` lets the run go on, one an
interrupt ended leads to the question below, and one ending on a fixed stop line, on none, or
failed at run time goes to the person, as a session ending on a fixed line other than
`Task completed.` does at once, and no session is retried twice. Going to the person, the runner
reopens that same session as
an interactive one by the id it left (`claude --resume <uuid>`, `agy --conversation <id>`, or
`codex resume <thread_id>`, under the task's model and effort and with the permission flag its
headless line carries, `--dangerously-skip-permissions` or `--dangerously-bypass-approvals-and-sandbox`), as a foreground child of the run's
own terminal the way a chain runs an interactive line, its environment holding the task's record
with `GURITA_RESUME` set to `person` and `GURITA_TURN_MARKER` naming a marker file in the session's
own run directory, a temporary directory outside the project removed once the session has ended.
On Claude Code the resume line injects, in a `--settings` JSON for that one session alone, a `Stop`
hook whose command only appends a line to that file. On Antigravity the runner writes in that run
directory a directory of the session's own holding `.agents/hooks.json` with one `Stop` hook whose
command appends the same line and prints `{}`, and the resume line adds it with `--add-dir`. On
Codex the resume line sets with `-c 'notify=[...]'`, for that one session, Codex's end-of-turn
program, not a `Stop` hook, so it carries no `--dangerously-bypass-hook-trust`: a command that only
appends its last argument, the JSON payload Codex adds, as one line of the marker file. So nothing
is written into the person's configuration or the project's tree. The runner records `HEAD` each
time it reaches a task and judges the task by one thing, a commit whose subject is exactly
`Task-completion: <Task Title>` made after that `HEAD`: it waits on the reopened session to the end
of each of its turns, on Codex counting a turn's end only for a marker line whose payload's
`thread-id` equals the `thread_id` it resumed, a line naming another thread, as Codex's own thread
naming the session writes, or none being read and ignored, and at the end of the turn after which
that commit stands it closes the session itself (SIGTERM, then SIGKILL) and goes on headless with
the next task; when the close and the kill leave the instance standing, it prints a notice naming it
and starts the next task headless at once. A session from which no marker comes, or no Codex line
names the resumed thread, and one the person leaves first, are judged once the process has exited:
with the commit the run goes on, and without it the run stops, whatever the session did to
`TASKS_TODO.md`, a commit made under the same title earlier in the run not counting. A stopped
session that left no id is not reopened, retried, or started afresh: the run stops on a notice
naming the task, its harness, model, and effort, and that no session id was left. A headless
session an interrupt of the run's terminal ended leads, once its process is gone, to a question in
the run's terminal: open the same session interactively (`o`), which takes the task into that same
resume, its end read and the run going on as for any reopened session, or stop the run (`s`), a
second interrupt at the question, or a terminal giving no answer, meaning stop; an interrupted
session that left no id stops the run on the notice with no question, and a session no interrupt
ended is reopened with none.

No real CLI is run. The driver is run through `runner.main` with the function that starts a
task's headless session, its first one and its headless retry alike, `run_task_session`, replaced
by a stub returning the prints and exits a real session would, a retry's naming the id of the
session it resumed, and whether an interrupt ended it, and leaving the task-list and log states it
would; the one reading the person's answer to the question, `read_answer`, by a stub giving the
scripted keys or raising the second interrupt, and refusing to be asked when none is scripted; and
the one that starts the interactive session, `start_resumed_session`, by a stub returning a
stand-in for the session's process, the interactive instance: it takes the person's scripted turns
while the run waits on it,
leaving the task-list and log states each would and, when the session's line gives it the hook or
the notify program as the CLI would read it at its start (from the `--settings` JSON, from the hooks
file of the directory `--add-dir` adds, or from the `notify` value a `-c` sets), appending its line
to the marker file as the hook would, on Codex the payload of the turn's end naming the thread the
line resumed, or, as scripted, another thread or none; it is left by the person, or stands until
the run closes or kills it, or survives both. The log is a real git repository under `tmp_path`,
the working directory the runner is started in and reads `HEAD` and the commits made after it
from, and every process start but git's is refused. The resume's own functions are driven with
`subprocess.Popen` replaced by a stand-in recording what it was started with, the answer's read
with the terminal calls it makes replaced by recorders, and the Codex notify program alone is run,
by `/bin/sh` as Codex would run it, with a sample payload as its last argument."""

import io
import json
import os
import shlex
import subprocess

import pytest

from timed_lines import FIXED_MOMENT, untimed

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
# The command of the end-of-turn hook a Claude Code resume line injects, and the `--settings` JSON
# carrying it for that one session.
TURN_MARK_COMMAND = 'echo turn >> "$GURITA_TURN_MARKER"'
TURN_END_SETTINGS = '{"hooks":{"Stop":[{"hooks":[{"type":"command","command":"echo turn >> \\"$GURITA_TURN_MARKER\\""}]}]}}'
# The command of the end-of-turn hook a resumed Antigravity session is given, the same append and
# then the `{}` the CLI's hook contract has a hook answer with, and the `.agents/hooks.json` of the
# directory the runner writes for that one session, holding it as its one `Stop` hook.
AGY_TURN_MARK_COMMAND = 'echo turn >> "$GURITA_TURN_MARKER"; echo \'{}\''
AGY_TURN_END_HOOKS = (
    '{"gurita-turn-end":{"Stop":[{"type":"command","command":"echo turn >> \\"$GURITA_TURN_MARKER\\"; echo \'{}\'"}]}}\n'
)
# The command of the notify program a resumed Codex session is given: it only appends its last
# argument, the JSON payload Codex adds, as one line of the marker file; and the `-c` value setting
# it for that one session, `/bin/sh -c COMMAND gurita-turn-end` as a TOML array in its JSON form.
CODEX_TURN_MARK_COMMAND = 'for payload; do :; done; printf "%s\\n" "$payload" >> "$GURITA_TURN_MARKER"'
CODEX_NOTIFY = (
    'notify=["/bin/sh","-c","for payload; do :; done; printf \\"%s\\\\n\\" \\"$payload\\"'
    ' >> \\"$GURITA_TURN_MARKER\\"","gurita-turn-end"]'
)
HOOK_COMMANDS = (TURN_MARK_COMMAND, AGY_TURN_MARK_COMMAND, CODEX_TURN_MARK_COMMAND)
# A resumed Antigravity session's hook directory as the stub records it in a line: the directory
# `turn-hook` in the session's own run directory, the one holding its marker file.
HOOK_DIR = "<hook dir>"
# The interactive line reopening the first task session of a run on each harness.
RESUME_LINES = {
    "claude": f"claude --resume session-1 --dangerously-skip-permissions --model opus --effort high --settings '{TURN_END_SETTINGS}'",
    "antigravity": f"agy --conversation conversation-1 --dangerously-skip-permissions --model claude-opus-5-5 --effort high --add-dir {HOOK_DIR}",
    "codex": f"codex resume thread-1 --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high -c '{CODEX_NOTIFY}'",
}
# The harnesses whose resume line gives the session an end-of-turn sign: every one of the three.
HOOKED = ("claude", "antigravity", "codex")
# The thread of Codex's own that names a session, under an id of its own, for which Codex's notify
# program also runs.
NAMING_THREAD = "thread-naming-the-session"
# The process id of every stand-in instance.
INSTANCE_ID = 4242
HEADLESS_HEADS = {"claude": "claude -p ", "antigravity": "agy -p ", "codex": "codex exec "}
# The prompt a stopped session's one headless retry carries on with, as its line holds it, and the
# line of that retry of the first task session of a run on each harness, a retry's run directory
# written as `<run dir>`.
RETRY_PROMPT = (
    "Your last turn ended on no fixed console line. Carry on with the task from where you left off"
    " and finish it as the complete-task skill directs, ending on the fixed console line it ends on."
)
QUOTED_PROMPT = f"'{RETRY_PROMPT}'"
RUN_DIR = "<run dir>"
RETRY_LINES = {
    "claude": f"claude -p {QUOTED_PROMPT} --resume session-1 --dangerously-skip-permissions --model opus --effort high",
    "antigravity": (
        f"agy -p {QUOTED_PROMPT} --conversation conversation-1 --dangerously-skip-permissions"
        " --model claude-opus-5-5 --effort high --output-format stream-json"
    ),
    "codex": (
        f"codex exec resume thread-1 {QUOTED_PROMPT} --dangerously-bypass-approvals-and-sandbox"
        f" -m gpt-6-luna -c model_reasoning_effort=high --json -o {RUN_DIR}/last-message.txt"
    ),
}
HARNESSES = ("claude", "antigravity", "codex")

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
    its shell's status, whether an interrupt of the run's terminal ended it, whether its print
    names an id, and what it leaves in the task list and the log (completing the task as the
    complete-task skill does, its section out and its `Task-completion:` commit made, the tasks
    named to follow it added; or one commit of the subject given)."""

    def __init__(
        self,
        message,
        ran_to_end=True,
        status=0,
        leaves_id=True,
        completes=False,
        added=(),
        commits=None,
        interrupted=False,
    ):
        self.message = message
        self.ran_to_end = ran_to_end
        self.status = status
        self.leaves_id = leaves_id
        self.completes = completes
        self.added = added
        self.commits = commits
        self.interrupted = interrupted


def completed(added=()):
    return Ending(COMPLETED, completes=True, added=added)


def stopped(message=NO_MATCH, **kwargs):
    return Ending(message, **kwargs)


def interrupted(message="", ran_to_end=False, status=130, **kwargs):
    """A headless session an interrupt of the run's terminal ended: by default cut off part-way, its
    shell exiting 130 on the job the interrupt ended, as zsh does."""
    return Ending(message, ran_to_end=ran_to_end, status=status, interrupted=True, **kwargs)


def left_print(runner, harness, number, ending):
    """What a session on `harness` that ended as `ending` leaves, its id numbered `number`: Claude
    Code's plain print, Antigravity's stream-json events, and Codex's JSONL events with its last
    message in the `-o` file, a session whose print names no id leaving its message alone."""
    said = f"Working on the task.\n\n{ending.message}" if ending.message else ""
    status, ran_to_end, cut = ending.status, ending.ran_to_end, ending.interrupted
    if harness == "claude" or not ending.leaves_id:
        return runner.SessionPrint(status, ran_to_end, said + "\n" if said else "", None, cut)
    if harness == "antigravity":
        conversation = f"conversation-{number}"
        events = [{"event": "init", "conversation_id": conversation}]
        if ending.ran_to_end:
            events.append({"event": "result", "result": {"conversation_id": conversation, "response": said}})
        return runner.SessionPrint(status, ran_to_end, jsonl(*events), None, cut)
    events = [{"type": "thread.started", "thread_id": f"thread-{number}"}]
    if ending.ran_to_end:
        events.append({"type": "item.completed", "item": {"type": "agent_message", "text": said}})
    return runner.SessionPrint(status, ran_to_end, jsonl(*events), said if ending.ran_to_end else None, cut)


class Headless:
    """A stand-in for `run_task_session`: records each headless session's line, values, and run
    directory and, by call, leaves what its scripted `Ending` says in the task list and the log and
    returns the print a real session on the task's harness would, a task's first session naming an
    id numbered by the first sessions started so far and a headless retry, whose values mark the
    resume as headless, naming the id of the session it resumed. A run that retries a session no
    ending is scripted for fails its test."""

    def __init__(self, runner, endings):
        self.runner = runner
        self.endings = list(endings)
        self.calls = []
        self.run_dirs = []
        self.firsts = 0

    def __call__(self, line, values, run_dir, kept=None):
        assert os.path.isdir(run_dir)
        self.calls.append((line, values))
        self.run_dirs.append(run_dir)
        if values.get("GURITA_RESUME") != "headless":
            self.firsts += 1
        assert self.endings, "the run started a headless session no ending was scripted for"
        ending = self.endings.pop(0)
        title = values["GURITA_TASK_TITLE"]
        if ending.completes:
            remove_task(title, ending.added)
            commit(f"Task-completion: {title}")
        elif ending.commits is not None:
            remove_task(title)
            commit(ending.commits)
        return left_print(self.runner, values["GURITA_HARNESS"], self.firsts, ending)

    @property
    def titles(self):
        return [values["GURITA_TASK_TITLE"] for _, values in self.calls]

    @property
    def lines(self):
        """Each headless session's line, its run directory written as `<run dir>`."""
        return [line.replace(run_dir, RUN_DIR) for (line, _), run_dir in zip(self.calls, self.run_dirs)]

    @property
    def retried(self):
        """Whether each headless session was a retry, its values marking the resume as headless."""
        return [values.get("GURITA_RESUME") == "headless" for _, values in self.calls]


def complete(title):
    """The person completes the task in the reopened session: its section out, its commit made."""
    remove_task(title)
    commit(f"Task-completion: {title}")


def leave(title):
    """The person leaves the reopened session having done nothing."""


def notify_program(line):
    """The notify program a resume line sets with `-c notify=...`, read as Codex would read the
    value at its start, a TOML array of strings here in its JSON form, which reads the same; None
    when the line sets none."""
    words = shlex.split(line)
    values = [words[index + 1] for index, word in enumerate(words[:-1]) if word == "-c"]
    (notify,) = [value for value in values if value.startswith("notify=")] or [None]
    return None if notify is None else json.loads(notify[len("notify="):])


def injected_hook(line):
    """The command of the end-of-turn hook or program a resume line gives its session, read as the
    session's CLI would read it at its start: from the `--settings` JSON on Claude Code, on
    Antigravity from the `.agents/hooks.json` of the directory `--add-dir` adds, and on Codex from
    the `notify` program a `-c` sets, run as `/bin/sh -c COMMAND gurita-turn-end`; None when the line
    gives none or the directory holds no hooks file."""
    words = shlex.split(line)
    program = notify_program(line)
    if program is not None:
        shell, flag, command, name = program
        assert (shell, flag, name) == ("/bin/sh", "-c", "gurita-turn-end")
        return command
    if "--settings" in words:
        settings = json.loads(words[words.index("--settings") + 1])
        ((stop,),) = [group["hooks"] for group in settings["hooks"]["Stop"]]
    elif "--add-dir" in words:
        hooks_file = os.path.join(words[words.index("--add-dir") + 1], ".agents", "hooks.json")
        if not os.path.isfile(hooks_file):
            return None
        with open(hooks_file, encoding="utf-8") as handle:
            hooks = json.load(handle)
        ((stop,),) = [named["Stop"] for named in hooks.values()]
    else:
        return None
    assert stop["type"] == "command"
    return stop["command"]


def hook_dir_of(values):
    """The directory a resumed Antigravity session's hook is read from: `turn-hook` in the
    session's own run directory, the one its environment names the marker file in."""
    return os.path.join(os.path.dirname(values["GURITA_TURN_MARKER"]), "turn-hook")


def files_under(path):
    """Every file under `path`, by its path relative to it, mapped to its text; empty when `path`
    does not stand."""
    found = {}
    for root, _, names in os.walk(path):
        for name in names:
            full = os.path.join(root, name)
            with open(full, encoding="utf-8") as handle:
                found[os.path.relpath(full, path)] = handle.read()
    return found


def notify_payload(thread_id, turn):
    """The JSON payload Codex adds as its notify program's last argument at the end of a turn, in
    the form the hands-on checks read (`type` `agent-turn-complete`, `thread-id`, `turn-id`, and
    `last-assistant-message`), naming `thread_id`; its message holds what a shell could mangle."""
    return json.dumps(
        {
            "type": "agent-turn-complete",
            "thread-id": thread_id,
            "turn-id": f"turn-{turn}",
            "input-messages": ["Carry on with the task."],
            "last-assistant-message": "Done.\nNothing under `$HOME` or \\c changed, -n 'quoted' \"too\".",
        }
    )


class Written:
    """A wait of a reopened session at which its marker file is given one line that is not the
    sign of one of the session's own turns' ends, after `action`, if any, is done to the task list
    and the log, no turn being taken: the payload Codex's notify program writes for a thread of
    Codex's own that names the session, under another id, or a line naming no thread at all."""

    def __init__(self, line, action=None):
        self.line = line
        self.action = action


class Instance:
    """A stand-in for the process of a reopened session, the interactive CLI instance
    `start_resumed_session` starts. Each wait the run makes on it while it stands takes the
    person's next scripted turn, doing to the task list and the log what the turn does and then,
    as the hook would at the turn's end when the session's line gives it one as the CLI reads it at
    its start and `fires` holds, appending one line to the marker file the session's environment
    names: `turn` on Claude Code and Antigravity, and on Codex the payload of the turn's end, naming
    the thread the line resumed or, when given, `thread`. A scripted `Written` entry in place of a
    turn appends its own line at its wait instead. Once its turns are
    taken it stands for `lingers` more waits and is then left by the person, who does `leaving` as
    they go, its process exiting with `status`; or, when `stays`, it stands until it is ended. A
    close (SIGTERM) ends it unless it `ignores_close`, a kill (SIGKILL) unless it `survives_kill`,
    each recorded with the number of turns taken by then; `interrupts` waits are cut short by an
    interrupt before anything else happens. Every line it appends is kept in `marked`."""

    pid = INSTANCE_ID

    def __init__(
        self,
        line,
        values,
        turns=(),
        lingers=0,
        leaving=leave,
        status=0,
        stays=False,
        fires=True,
        thread=None,
        ignores_close=False,
        survives_kill=False,
        interrupts=0,
    ):
        self.marker = values["GURITA_TURN_MARKER"]
        self.title = values["GURITA_TASK_TITLE"]
        self.hooked = fires and injected_hook(line) in HOOK_COMMANDS
        self.notifies = notify_program(line) is not None
        self.thread = thread or shlex.split(line)[2]
        self.marked = []
        self.turns = list(turns)
        self.lingers = lingers
        self.leaving = leaving
        self.status = status
        self.stays = stays
        self.ignores_close = ignores_close
        self.survives_kill = survives_kill
        self.interrupts = interrupts
        self.taken = 0
        self.idle = 0
        self.waited = 0
        self.waited_by_kill = None
        self.exited = None
        self.signals = []

    def wait(self, timeout=None):
        assert timeout is not None, "the run waited on the instance with no timeout"
        self.waited += 1
        if self.interrupts:
            self.interrupts -= 1
            raise KeyboardInterrupt
        if self.exited is not None:
            return self.exited
        if self.turns:
            turn = self.turns.pop(0)
            if isinstance(turn, Written):
                if turn.action is not None:
                    turn.action(self.title)
                self.mark(turn.line)
            else:
                turn(self.title)
                self.taken += 1
                if self.hooked:
                    self.mark(notify_payload(self.thread, self.taken) if self.notifies else "turn")
            raise subprocess.TimeoutExpired("instance", timeout)
        if not self.stays:
            if self.lingers:
                self.lingers -= 1
                raise subprocess.TimeoutExpired("instance", timeout)
            self.leaving(self.title)
            self.exited = self.status
            return self.exited
        self.idle += 1
        assert self.idle < 50, "the run kept waiting on an instance that stands and was never closed"
        raise subprocess.TimeoutExpired("instance", timeout)

    def mark(self, line):
        """Append one whole line to the marker file, as the session's hook or notify program does."""
        self.marked.append(line)
        with open(self.marker, "a", encoding="utf-8") as handle:
            handle.write(line + "\n")

    def terminate(self):
        self.signals.append(("close", self.taken))
        if self.exited is None and not self.ignores_close:
            self.exited = -15

    def kill(self):
        self.signals.append(("kill", self.taken))
        self.waited_by_kill = self.waited
        if self.exited is None and not self.survives_kill:
            self.exited = -9


class Resumed:
    """A stand-in for `start_resumed_session`: records each reopened session's line and values and
    every file its run directory holds as it starts, checks that the marker file its environment
    names lies in a run directory that stands and is not yet written, and returns the `Instance`
    its scripted entry, the keyword arguments of one, describes."""

    def __init__(self, sessions):
        self.sessions = list(sessions)
        self.calls = []
        self.instances = []
        self.run_files = []

    def __call__(self, line, values):
        marker = values["GURITA_TURN_MARKER"]
        assert os.path.isdir(os.path.dirname(marker)) and not os.path.exists(marker)
        self.calls.append((line, values))
        self.run_files.append(files_under(os.path.dirname(marker)))
        self.instances.append(Instance(line, values, **self.sessions.pop(0)))
        return self.instances[-1]

    @property
    def lines(self):
        """Each reopened session's line, an `--add-dir` naming the session's own hook directory
        written as `<hook dir>`."""
        return [
            line.replace(f" --add-dir {shlex.quote(hook_dir_of(values))}", f" --add-dir {HOOK_DIR}")
            for line, values in self.calls
        ]

    @property
    def hook_dirs(self):
        return [hook_dir_of(values) for _, values in self.calls]

    @property
    def signals(self):
        return [instance.signals for instance in self.instances]


# A second interrupt, pressed at the question an interrupted session leads to.
AGAIN = KeyboardInterrupt


class Answers:
    """A stand-in for `read_answer`, the person's answer to the question an interrupted session
    leads to: by call, the next scripted reply, `o` or `s`, or `AGAIN`, a second interrupt at the
    question, raised as it would reach the runner; each call recorded with how many headless
    sessions had ended and how many reopened ones had started by then. With no reply left to give
    it refuses the call, so a run that asks with no interrupt to ask after fails its test."""

    def __init__(self, replies, headless, resumed):
        self.replies = list(replies)
        self.headless = headless
        self.resumed = resumed
        self.asked = []

    def __call__(self):
        assert self.replies, "the run asked the question with no reply scripted for it"
        self.asked.append((len(self.headless.calls), len(self.resumed.calls)))
        reply = self.replies.pop(0)
        if reply is AGAIN:
            raise KeyboardInterrupt
        return reply


def stub(runner, monkeypatch, endings, actions=(), statuses=None, sessions=None):
    """Stub the headless sessions with `endings` and the reopened ones with `sessions`, or, by
    default, with one session per action in which the person does that action as they leave it,
    no turn end marked, its process exiting with the status scripted for it; the answer to the
    question an interrupt leads to is stubbed to give none, refusing to be asked."""
    if sessions is None:
        sessions = [{"leaving": action, "status": status} for action, status in zip(actions, statuses or [0] * len(actions))]
    headless = Headless(runner, endings)
    resumed = Resumed(sessions)
    monkeypatch.setattr(runner, "run_task_session", headless)
    monkeypatch.setattr(runner, "start_resumed_session", resumed)
    monkeypatch.setattr(runner, "read_answer", Answers((), headless, resumed))
    return headless, resumed


def answering(runner, monkeypatch, headless, resumed, *replies):
    """Stub the person's answers to the question an interrupted session leads to with `replies`."""
    answers = Answers(replies, headless, resumed)
    monkeypatch.setattr(runner, "read_answer", answers)
    return answers


def run_loop(runner, capsys, extra):
    status = runner.main(["loop", "--mission", MISSION, *extra])
    return status, untimed(capsys.readouterr().out)


def default(harness):
    return ["--default", *ASSIGNMENTS[harness]]


def left_without_commit(title):
    return (
        f"\nLoop stopped after task: {title}\n"
        f"No commit Task-completion: {title} was made after the run reached it.\n"
    )


def reopened_notice(title, session_id):
    """What the run prints as it reopens a session, on every harness, each line giving the session
    an end-of-turn sign: that it closes the session at the end of the turn after which the
    completion commit stands, and goes on only with that commit should the person leave first."""
    return (
        f"Task session reopened for you by its id: {session_id}\n"
        f"The run closes it itself at the end of the turn after which the commit Task-completion: {title} stands.\n"
        "If you leave it first, the run goes on only if that commit was made.\n"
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
        + reopened_notice("Add the Parser", session_id)
        + "Reopened session ended, its process exiting with status 0\n"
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
        "GURITA_STARTED": str(FIXED_MOMENT),
    }
    ((_, values),) = headless.calls
    assert values == record
    ((line, values),) = resumed.calls
    assert line == f"codex resume thread-1 --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=xhigh -c '{CODEX_NOTIFY}'"
    marker = values.pop("GURITA_TURN_MARKER")
    assert values == {**record, "GURITA_RESUME": "person"}
    assert os.path.basename(marker) == "turn-ends.txt"
    assert os.path.basename(os.path.dirname(marker)).startswith("gurita-resume-")


@pytest.mark.parametrize(
    "ending", [stopped(NO_OP), stopped(NO_MATCH), stopped(SCOPE_CLOSED)], ids=["no-op line", "stop line", "scope gate line"]
)
@pytest.mark.parametrize("harness", HARNESSES)
def test_a_session_ending_on_a_fixed_line_other_than_task_completed_goes_straight_to_the_person(
    runner, capsys, monkeypatch, started, harness, ending
):
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [ending], [complete])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert headless.retried == [False]
    assert resumed.lines == [RESUME_LINES[harness]]
    assert "resumed once headless" not in out and "Headless retry" not in out
    assert (
        f"Task session ended on: {ending.message}\nTask session id: {FIRST_IDS[harness]}\n"
        + reopened_notice("Add the Parser", FIRST_IDS[harness])
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 1\n")


@pytest.mark.parametrize(
    "ending",
    [stopped(COMPLETED, ran_to_end=False, status=143), stopped(NO_MATCH, ran_to_end=False, status=1)],
    ids=["terminated after task completed", "ended early after a stop line"],
)
def test_a_session_cut_off_after_its_message_held_a_fixed_line_goes_straight_to_the_person(
    runner, capsys, monkeypatch, started, ending
):
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [ending], [complete])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 0
    assert headless.retried == [False]
    assert resumed.lines == [RESUME_LINES["claude"]]
    assert "Headless retry" not in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 1\n")


@pytest.mark.parametrize("status", [0, 1, 130])
def test_the_reopened_session_is_judged_by_the_commit_alone_never_by_its_exit(
    runner, capsys, monkeypatch, started, status
):
    started("Add the Parser", "Write the README")
    _, resumed = stub(runner, monkeypatch, [stopped(), completed()], [complete], [status])
    code, out = run_loop(runner, capsys, default("claude"))
    assert code == 0
    assert f"Reopened session ended, its process exiting with status {status}\n" in out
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
    assert resumed.lines == [RESUME_LINES["claude"].replace("session-1", "session-2")]
    assert subjects().count("Task-completion: Add the Parser") == 2
    assert out.endswith(left_without_commit("Add the Parser") + "Tasks completed: 1\n")


def test_a_completion_commit_the_task_s_own_headless_session_made_counts(runner, capsys, monkeypatch, started):
    started("Add the Parser", "Write the README")
    cut_off = stopped("", ran_to_end=False, status=130, commits="Task-completion: Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [cut_off, stopped(NO_MATCH), completed()], [leave])
    status, out = run_loop(runner, capsys, default("antigravity"))
    assert status == 0
    assert resumed.lines == [RESUME_LINES["antigravity"]]
    assert headless.titles == ["Add the Parser", "Add the Parser", "Write the README"]
    assert headless.retried == [False, True, False]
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


# The end of each turn of a reopened session.


def asks(title):
    """A turn the person spends on a question about the task, changing nothing."""


def ends_the_turn(title):
    """The end of a turn whose work was done at its earlier waits, changing nothing more."""


def commits_an_answer(title):
    """A turn that records an answer, its commit's subject not the task's completion."""
    commit(f"Answer: {title}")


def commits_the_title_in_another_case(title):
    """A turn whose commit names the task's completion with its title in another case."""
    commit(f"Task-completion: {title.lower()}")


def closed_by_the_run(status):
    return (
        "Reopened session closed by the run at the end of the turn that completed its task,"
        f" its process exiting with status {status}\n"
        "Task completed by the commit: Task-completion: Add the Parser\n"
        "\nTask: Write the README\n"
    )


# The id the first task session of a run leaves on each harness, every resume line giving the
# session an end-of-turn sign.
FIRST_IDS = {"claude": "session-1", "antigravity": "conversation-1", "codex": "thread-1"}


@pytest.mark.parametrize("harness", HOOKED)
def test_at_the_end_of_the_turn_that_completes_the_task_the_run_closes_the_session_and_goes_on_headless(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert resumed.lines == [RESUME_LINES[harness]]
    assert resumed.instances[0].hooked
    assert resumed.signals == [[("close", 1)]]
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert reopened_notice("Add the Parser", FIRST_IDS[harness]) + closed_by_the_run(-15) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")
    assert subjects()[:2] == ["Task-completion: Write the README", "Task-completion: Add the Parser"]
    assert not os.path.exists(os.path.dirname(resumed.instances[0].marker))
    assert git("status", "--porcelain") == ""


@pytest.mark.parametrize(
    "turns",
    [[asks], [asks, commits_an_answer], [commits_the_title_in_another_case, asks, asks]],
    ids=["a question", "a question and an answer", "a near commit and two questions"],
)
@pytest.mark.parametrize("harness", HOOKED)
def test_a_turn_that_does_not_complete_the_task_leaves_the_session_open_to_its_next_turn(
    runner, capsys, monkeypatch, started, harness, turns
):
    started("Add the Parser", "Write the README")
    session = {"turns": [*turns, complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert resumed.signals == [[("close", len(turns) + 1)]]
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert closed_by_the_run(-15) in out
    assert out.endswith("Tasks completed: 2\n")


@pytest.mark.parametrize("harness", HOOKED)
def test_a_session_left_after_turns_that_did_not_complete_the_task_stops_the_run(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [stopped()], sessions=[{"turns": [asks, commits_an_answer]}])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 1
    assert resumed.signals == [[]]
    assert headless.titles == ["Add the Parser"]
    assert out.endswith(
        "Reopened session ended, its process exiting with status 0\n"
        + left_without_commit("Add the Parser")
        + "Tasks completed: 0\n"
    )


def test_the_turn_after_which_a_completion_commit_of_the_headless_session_stands_closes_the_session(
    runner, capsys, monkeypatch, started
):
    started("Add the Parser", "Write the README")
    cut_off = stopped("", ran_to_end=False, status=130, commits="Task-completion: Add the Parser")
    endings = [cut_off, stopped(NO_MATCH), completed()]
    headless, resumed = stub(runner, monkeypatch, endings, sessions=[{"turns": [asks], "stays": True}])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 0
    assert headless.retried == [False, True, False]
    assert resumed.signals == [[("close", 1)]]
    assert closed_by_the_run(-15) in out


def test_a_codex_turn_end_is_counted_only_at_a_line_naming_the_thread_the_session_was_resumed_by(
    runner, capsys, monkeypatch, started, tmp_path
):
    home = tmp_path / "home"
    home.mkdir()
    monkeypatch.setenv("HOME", str(home))
    started("Add the Parser", "Write the README")
    turns = [
        Written(notify_payload(NAMING_THREAD, 1), action=complete),
        Written(json.dumps({"type": "agent-turn-complete", "turn-id": "turn-1"})),
        Written("turn"),
        ends_the_turn,
    ]
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], sessions=[{"turns": turns, "stays": True}])
    status, out = run_loop(runner, capsys, default("codex"))
    assert status == 0
    assert resumed.lines == [RESUME_LINES["codex"]]
    (instance,) = resumed.instances
    assert instance.notifies and instance.hooked
    assert instance.marked == [
        notify_payload(NAMING_THREAD, 1),
        '{"type": "agent-turn-complete", "turn-id": "turn-1"}',
        "turn",
        notify_payload("thread-1", 1),
    ]
    assert instance.signals == [("close", 1)]
    assert instance.waited == 5
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert reopened_notice("Add the Parser", "thread-1") + closed_by_the_run(-15) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")
    assert not os.path.exists(os.path.dirname(instance.marker))
    assert git("status", "--porcelain") == ""
    assert list(home.iterdir()) == []


# The sessions from which no marker comes that the run can count: a hook that never fires, an
# Antigravity that reads no hook from the added directory, a Codex whose notify program never runs,
# and a Codex whose every line names a thread other than the one the run resumed, as a resumed
# session reporting another id would, its lines read and ignored; each with the lines it marks.
NO_SIGN = [
    ("claude", {"fires": False}, []),
    ("antigravity", {"fires": False}, []),
    ("codex", {"fires": False}, []),
    ("codex", {"thread": NAMING_THREAD}, [notify_payload(NAMING_THREAD, 1), notify_payload(NAMING_THREAD, 2)]),
]
NO_SIGN_IDS = [
    "claude hook never fires",
    "antigravity reads no hook from the added directory",
    "codex notify never runs",
    "no codex line names the resumed thread",
]


@pytest.mark.parametrize("harness, session, marked", NO_SIGN, ids=NO_SIGN_IDS)
def test_a_session_from_which_no_marker_comes_is_read_at_its_exit(
    runner, capsys, monkeypatch, started, harness, session, marked
):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete, asks], "lingers": 3, **session}
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert resumed.lines == [RESUME_LINES[harness]]
    (instance,) = resumed.instances
    assert instance.marked == marked
    assert instance.signals == []
    assert instance.waited == 6
    assert not os.path.exists(instance.marker)
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert (
        "Reopened session ended, its process exiting with status 0\n"
        "Task completed by the commit: Task-completion: Add the Parser\n"
        "\nTask: Write the README\n"
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


@pytest.mark.parametrize("harness, session, marked", NO_SIGN, ids=NO_SIGN_IDS)
def test_a_session_giving_no_marker_left_without_the_completion_commit_stops_the_run(
    runner, capsys, monkeypatch, started, harness, session, marked
):
    started("Add the Parser", "Write the README")
    session = {"turns": [asks, commits_an_answer], "lingers": 2, **session}
    headless, resumed = stub(runner, monkeypatch, [stopped()], sessions=[session])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 1
    assert resumed.instances[0].marked == marked
    assert resumed.signals == [[]]
    assert out.endswith(left_without_commit("Add the Parser") + "Tasks completed: 0\n")


def test_a_session_that_does_not_close_is_killed_and_the_run_goes_on(runner, capsys, monkeypatch, started):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True, "ignores_close": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 0
    assert resumed.signals == [[("close", 1), ("kill", 1)]]
    assert closed_by_the_run(-9) in out
    assert "left standing" not in out
    assert out.endswith("Tasks completed: 2\n")


def test_an_instance_left_standing_by_the_close_and_the_kill_is_named_and_the_next_task_starts_headless_at_once(
    runner, capsys, monkeypatch, started
):
    started("Add the Parser", "Write the README", "Port the Runner")
    session = {"turns": [complete], "stays": True, "ignores_close": True, "survives_kill": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed(), completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 0
    (instance,) = resumed.instances
    assert instance.signals == [("close", 1), ("kill", 1)]
    assert instance.exited is None
    assert instance.waited == instance.waited_by_kill + 1
    assert headless.titles == ["Add the Parser", "Write the README", "Port the Runner"]
    assert (
        reopened_notice("Add the Parser", "session-1")
        + f"Reopened session left standing: the claude session session-1, process {INSTANCE_ID},"
        " still runs after the run closed it and then killed it.\n"
        "Close it by hand; the run goes on headless with the next task in this terminal meanwhile.\n"
        "Task completed by the commit: Task-completion: Add the Parser\n"
        "\nTask: Write the README\n"
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 3\n")


def test_an_interrupt_meant_for_the_session_never_ends_the_run_s_wait_on_it(runner, capsys, monkeypatch, started):
    started("Add the Parser", "Write the README")
    session = {"turns": [asks, complete], "stays": True, "interrupts": 3}
    headless, resumed = stub(runner, monkeypatch, [stopped(), completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 0
    assert resumed.signals == [[("close", 2)]]
    assert out.endswith("Tasks completed: 2\n")


def test_the_marker_file_is_read_by_its_whole_lines(runner, tmp_path):
    marker = tmp_path / "turn-ends.txt"
    assert runner.turn_ends(str(marker)) == 0
    marker.write_text("turn\nturn\ntur", encoding="utf-8")
    assert runner.turn_ends(str(marker)) == 2
    marker.write_text("turn\nturn\nturn\n", encoding="utf-8")
    assert runner.turn_ends(str(marker)) == 3


def test_a_codex_marker_file_counts_a_turn_end_only_for_each_whole_line_whose_payload_names_the_resumed_thread(
    runner, tmp_path
):
    marker = tmp_path / "turn-ends.txt"
    assert runner.turn_ends(str(marker), "thread-1") == 0
    lines = {
        notify_payload("thread-1", 1): "thread-1",
        notify_payload(NAMING_THREAD, 1): NAMING_THREAD,
        json.dumps({"type": "agent-turn-complete", "turn-id": "turn-2"}): None,
        json.dumps({"type": "agent-turn-complete", "thread-id": None}): None,
        json.dumps({"thread-id": ["thread-1"]}): None,
        json.dumps(["thread-1"]): None,
        "thread-1": None,
        "turn": None,
        "": None,
        notify_payload("thread-1", 2): "thread-1",
    }
    assert {line: runner.notified_thread(line) for line in lines} == lines
    marker.write_text("".join(line + "\n" for line in lines) + notify_payload("thread-1", 3), encoding="utf-8")
    assert runner.turn_ends(str(marker), "thread-1") == 2
    assert runner.turn_ends(str(marker), NAMING_THREAD) == 1
    assert runner.turn_ends(str(marker), "thread-2") == 0
    assert runner.turn_ends(str(marker)) == len(lines)
    with open(marker, "a", encoding="utf-8") as handle:
        handle.write("\n")
    assert runner.turn_ends(str(marker), "thread-1") == 3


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


# An interrupt of the run's terminal during a task.


def question(title):
    """The question the run asks once an interrupt has ended the task's headless session."""
    return f"Task session interrupted: {title}\nOpen the same session interactively (o) or stop the run (s)?\n"


def stopped_at_the_question(title):
    return f"\nLoop stopped after task: {title}\nIts session was interrupted, and the run was stopped at the question.\n"


# The ways an interrupt ends a headless session: cut off part-way, its shell exiting 130 on the job
# the interrupt ended, as zsh does; or its shell going on to its script's end past the line whose
# `tee` the interrupt ended, as bash and sh do, with nothing printed or after a fixed line.
INTERRUPTED = [interrupted(), interrupted(ran_to_end=True, status=0), interrupted(NO_OP, ran_to_end=True, status=0)]
INTERRUPTED_IDS = ["cut off", "shell went on with nothing printed", "shell went on after a fixed line"]


@pytest.mark.parametrize("harness", ["claude", "antigravity", "codex"])
def test_an_interrupted_session_answered_open_takes_the_task_into_the_interactive_resume_and_the_run_goes_on(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [interrupted(), completed()], sessions=[session])
    answers = answering(runner, monkeypatch, headless, resumed, "o")
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert answers.asked == [(1, 0)]
    assert resumed.lines == [RESUME_LINES[harness]]
    ((_, values),) = resumed.calls
    assert values["GURITA_RESUME"] == "person"
    assert resumed.signals == [[("close", 1)]]
    assert headless.titles == ["Add the Parser", "Write the README"]
    session_id = FIRST_IDS[harness]
    assert (
        "Task session ended early, its shell exiting with status 130\n"
        f"Task session id: {session_id}\n"
        + question("Add the Parser")
        + "Answered: open the session interactively.\n"
        + reopened_notice("Add the Parser", session_id)
        + closed_by_the_run(-15)
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")
    assert subjects()[:2] == ["Task-completion: Write the README", "Task-completion: Add the Parser"]


@pytest.mark.parametrize(
    "session, code, ending",
    [
        (
            {"turns": [asks], "leaving": complete},
            0,
            "Reopened session ended, its process exiting with status 0\n"
            "Task completed by the commit: Task-completion: Add the Parser\n"
            "\nTask: Write the README\n",
        ),
        (
            {"turns": [asks, commits_an_answer], "leaving": drop_uncommitted},
            1,
            "Reopened session ended, its process exiting with status 0\n"
            + left_without_commit("Add the Parser")
            + "Tasks completed: 0\n",
        ),
        (
            {"turns": [asks], "fires": False, "lingers": 2, "leaving": complete},
            0,
            "Reopened session ended, its process exiting with status 0\n"
            "Task completed by the commit: Task-completion: Add the Parser\n",
        ),
    ],
    ids=["left with the completion commit", "left without it", "giving no marker"],
)
@pytest.mark.parametrize("ending_of", INTERRUPTED, ids=INTERRUPTED_IDS)
def test_an_interrupted_session_opened_at_the_question_is_read_as_any_reopened_session(
    runner, capsys, monkeypatch, started, ending_of, session, code, ending
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [ending_of, completed()], sessions=[session])
    answers = answering(runner, monkeypatch, headless, resumed, "o")
    status, out = run_loop(runner, capsys, default("codex"))
    assert status == code
    assert answers.asked == [(1, 0)]
    assert resumed.lines == [RESUME_LINES["codex"]]
    assert resumed.signals == [[]]
    assert question("Add the Parser") + "Answered: open the session interactively.\n" in out
    assert ending in out
    assert headless.titles == (["Add the Parser", "Write the README"] if code == 0 else ["Add the Parser"])


@pytest.mark.parametrize("ending_of", INTERRUPTED, ids=INTERRUPTED_IDS)
@pytest.mark.parametrize("harness", ["claude", "antigravity", "codex"])
def test_an_interrupted_session_answered_stop_stops_the_run_with_nothing_reopened(
    runner, capsys, monkeypatch, started, harness, ending_of
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [ending_of])
    answers = answering(runner, monkeypatch, headless, resumed, "s")
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 1
    assert answers.asked == [(1, 0)]
    assert headless.titles == ["Add the Parser"]
    assert resumed.calls == []
    assert out.endswith(
        f"Task session id: {FIRST_IDS[harness]}\n"
        + question("Add the Parser")
        + "Answered: stop the run.\n"
        + stopped_at_the_question("Add the Parser")
        + "Tasks completed: 0\n"
    )
    assert subjects() == [f"Task-derivation: {MISSION}"]


@pytest.mark.parametrize("harness", ["claude", "antigravity", "codex"])
def test_a_second_interrupt_at_the_question_means_stop(runner, capsys, monkeypatch, started, harness):
    started("Add the Parser", "Write the README", "Port the Runner")
    headless, resumed = stub(runner, monkeypatch, [completed(), interrupted()])
    answers = answering(runner, monkeypatch, headless, resumed, AGAIN)
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 1
    assert answers.asked == [(2, 0)]
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert resumed.calls == []
    assert out.endswith(
        question("Write the README")
        + "Interrupted again at the question: the run stops.\n"
        + stopped_at_the_question("Write the README")
        + "Tasks completed: 1\n"
    )


def test_with_no_terminal_to_answer_in_the_run_stops_at_the_question(runner, capsys, monkeypatch, started):
    read_answer = runner.read_answer
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [interrupted()])
    monkeypatch.setattr(runner, "read_answer", read_answer)
    monkeypatch.setattr("sys.stdin", io.StringIO("o\n"))
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 1
    assert resumed.calls == []
    assert out.endswith(
        question("Add the Parser")
        + "No answer could be read in the run's terminal: the run stops.\n"
        + stopped_at_the_question("Add the Parser")
        + "Tasks completed: 0\n"
    )


@pytest.mark.parametrize("harness", ["antigravity", "codex"])
def test_an_interrupted_session_that_left_no_id_stops_the_run_with_no_question(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [interrupted(leaves_id=False)])
    status, out = run_loop(runner, capsys, default(harness))
    harness_name, model, effort = ASSIGNMENTS[harness]
    assert status == 1
    assert resumed.calls == []
    assert "Task session interrupted" not in out
    assert out.endswith(
        "Task session id: none left\n"
        "\nLoop stopped after task: Add the Parser\n"
        "It did not end on Task completed.\n"
        f"No session id was left by its session on {harness_name}, {model}, {effort}, so it is not reopened.\n"
        "Tasks completed: 0\n"
    )


@pytest.mark.parametrize(
    "endings",
    [[stopped()], [stopped(""), stopped("")], [stopped(COMPLETED, ran_to_end=False, status=143)]],
    ids=["stop line", "empty print and its retry", "terminated"],
)
def test_a_session_no_interrupt_ended_is_reopened_with_no_question(runner, capsys, monkeypatch, started, endings):
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, endings, [complete])
    answers = answering(runner, monkeypatch, headless, resumed)
    status, out = run_loop(runner, capsys, default("claude"))
    assert status == 0
    assert answers.asked == []
    assert resumed.lines == [RESUME_LINES["claude"]]
    assert "Task session interrupted" not in out


def test_the_question_takes_the_terminal_back_and_reads_the_first_of_its_two_keys_typed_after_it(runner, monkeypatch):
    calls = []

    class Terminal:
        def isatty(self):
            return True

        def fileno(self):
            return 7

    keys = list(b"x\nOq")
    monkeypatch.setattr("sys.stdin", Terminal())
    monkeypatch.setattr(runner, "take_terminal", lambda fd: calls.append(("take", fd)))
    monkeypatch.setattr(runner.os, "read", lambda fd, size: calls.append(("read", fd, size)) or bytes([keys.pop(0)]))
    termios = pytest.importorskip("termios")
    tty = pytest.importorskip("tty")
    monkeypatch.setattr(termios, "tcgetattr", lambda fd: calls.append(("save", fd)) or "saved")
    monkeypatch.setattr(termios, "tcflush", lambda fd, queue: calls.append(("flush", fd, queue)))
    monkeypatch.setattr(termios, "tcsetattr", lambda fd, when, saved: calls.append(("restore", fd, saved)))
    monkeypatch.setattr(tty, "setcbreak", lambda fd: calls.append(("cbreak", fd)))
    assert runner.read_answer() == "o"
    assert calls == [
        ("take", 7),
        ("save", 7),
        ("flush", 7, termios.TCIFLUSH),
        ("cbreak", 7),
        ("read", 7, 1),
        ("read", 7, 1),
        ("read", 7, 1),
        ("restore", 7, "saved"),
    ]
    keys[:] = list(b"S")
    assert runner.read_answer() == "s"

    def interrupt(fd, size):
        raise KeyboardInterrupt

    calls.clear()
    monkeypatch.setattr(runner.os, "read", interrupt)
    with pytest.raises(KeyboardInterrupt):
        runner.read_answer()
    assert calls[-1] == ("restore", 7, "saved")
    monkeypatch.setattr(runner.os, "read", lambda fd, size: b"")
    assert runner.read_answer() is None


# The headless retry before the person.


def retried(session_id, ended):
    """What the run prints as it resumes a session once headless by its id, then the line saying how
    the retry ended."""
    return f"No fixed line was read, so the session is resumed once headless by its id: {session_id}\n{ended}\n"


def retry_ended(ending):
    """How the run reports a retry that ended as `ending` on any harness, its message being the same
    on each: the line read from it, or that its shell ended early."""
    if not ending.ran_to_end:
        return f"Headless retry ended early, its shell exiting with status {ending.status}"
    return f"Headless retry ended on: {ending.message or '(the line printed nothing)'}"


# The endings of a session that left an id and ended on no fixed line, no interrupt ending it: a
# message holding none, an empty print, and a session cut off before its end with nothing printed,
# as one that died is. The first session ending so is retried; a retry ending so goes to the person.
NO_FIXED_LINE = [stopped("I could not finish the task."), stopped(""), stopped("", ran_to_end=False, status=143)]
NO_FIXED_LINE_IDS = ["no fixed line", "empty print", "cut off with nothing printed"]
# The record a task handed as auto-assign's result runs under on each harness.
RECORDS = {
    harness: {
        "GURITA_PATH": MISSION,
        "GURITA_TASK_TITLE": "Add the Parser",
        "GURITA_HARNESS": harness,
        "GURITA_MODEL": ASSIGNMENTS[harness][1],
        "GURITA_EFFORT": ASSIGNMENTS[harness][2],
        "GURITA_SOURCE": "auto-assign",
        "GURITA_STARTED": str(FIXED_MOMENT),
    }
    for harness in HARNESSES
}


def auto_assigned(harness):
    return ["--task", "Add the Parser", *ASSIGNMENTS[harness], "auto-assign"]


@pytest.mark.parametrize("harness", HARNESSES)
def test_the_retry_reopens_the_same_session_by_its_id_under_the_same_values_its_resume_marked_headless(
    runner, capsys, monkeypatch, started, harness
):
    monkeypatch.setenv("GURITA_RESUME", "person")
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [stopped(""), completed()])
    status, _ = run_loop(runner, capsys, auto_assigned(harness))
    assert status == 0
    assert headless.retried == [False, True]
    assert headless.lines[0].startswith(HEADLESS_HEADS[harness]) and "--resume" not in headless.lines[0]
    assert headless.lines[1] == RETRY_LINES[harness]
    (_, first), (_, retry) = headless.calls
    assert first == RECORDS[harness]
    assert retry == {**RECORDS[harness], "GURITA_RESUME": "headless"}
    first_dir, retry_dir = headless.run_dirs
    assert os.path.basename(retry_dir).startswith("gurita-retry-") and retry_dir != first_dir
    assert not os.path.exists(first_dir) and not os.path.exists(retry_dir)
    assert resumed.calls == []


@pytest.mark.parametrize("ending", NO_FIXED_LINE, ids=NO_FIXED_LINE_IDS)
@pytest.mark.parametrize("harness", HARNESSES)
def test_a_retry_ending_on_task_completed_lets_the_run_go_on(runner, capsys, monkeypatch, started, harness, ending):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [ending, completed(), completed()])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert headless.titles == ["Add the Parser", "Add the Parser", "Write the README"]
    assert headless.retried == [False, True, False]
    assert resumed.calls == []
    session_id = FIRST_IDS[harness]
    assert (
        f"Task session id: {session_id}\n"
        + retried(session_id, "Headless retry ended on: Task completed.")
        + "\nTask: Write the README\n"
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")
    assert subjects()[:2] == ["Task-completion: Write the README", "Task-completion: Add the Parser"]


@pytest.mark.parametrize(
    "retry", [stopped(NO_MATCH), stopped(NO_OP), stopped(SCOPE_CLOSED)], ids=["stop line", "no-op line", "scope gate line"]
)
@pytest.mark.parametrize("harness", HARNESSES)
def test_a_retry_ending_on_a_fixed_stop_line_goes_to_the_person(runner, capsys, monkeypatch, started, harness, retry):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(""), retry, completed()], sessions=[session])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert headless.retried == [False, True, False]
    assert resumed.lines == [RESUME_LINES[harness]]
    session_id = FIRST_IDS[harness]
    assert (
        f"Task session id: {session_id}\n"
        + retried(session_id, f"Headless retry ended on: {retry.message}")
        + reopened_notice("Add the Parser", session_id)
        + closed_by_the_run(-15)
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


@pytest.mark.parametrize("retry", NO_FIXED_LINE, ids=NO_FIXED_LINE_IDS)
@pytest.mark.parametrize("harness", HARNESSES)
def test_a_retry_ending_on_no_fixed_line_opens_the_interactive_session_its_resume_marked_as_the_person_s(
    runner, capsys, monkeypatch, started, harness, retry
):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(""), retry, completed()], sessions=[session])
    status, out = run_loop(runner, capsys, [*auto_assigned(harness), *default(harness)])
    assert status == 0
    assert headless.retried == [False, True, False]
    assert headless.lines[1] == RETRY_LINES[harness]
    assert resumed.lines == [RESUME_LINES[harness]]
    ((_, values),) = resumed.calls
    values.pop("GURITA_TURN_MARKER")
    assert values == {**RECORDS[harness], "GURITA_RESUME": "person"}
    session_id = FIRST_IDS[harness]
    assert (
        f"Task session id: {session_id}\n"
        + retried(session_id, retry_ended(retry))
        + reopened_notice("Add the Parser", session_id)
        + closed_by_the_run(-15)
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


# A headless resume that failed at run time: the CLI refusing to resume the session, its error
# printed and no event written, a CLI that cannot be started, its shell going on with nothing
# printed, and one that died part-way, its shell cut off; none names an id or holds a fixed line.
FAILED_RETRY = [
    stopped("Error: No conversation found with the given id.", leaves_id=False),
    stopped("", leaves_id=False),
    stopped("", ran_to_end=False, status=1, leaves_id=False),
]
FAILED_RETRY_IDS = ["refused to resume", "not started", "died part-way"]


@pytest.mark.parametrize("retry", FAILED_RETRY, ids=FAILED_RETRY_IDS)
@pytest.mark.parametrize("harness", HARNESSES)
def test_a_retry_that_failed_at_run_time_opens_the_interactive_session_by_the_id_the_first_session_left(
    runner, capsys, monkeypatch, started, harness, retry
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [stopped(""), retry, completed()], [complete])
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert headless.retried == [False, True, False]
    assert resumed.lines == [RESUME_LINES[harness]]
    session_id = FIRST_IDS[harness]
    assert f"No fixed line was read, so the session is resumed once headless by its id: {session_id}\n" in out
    assert "\nHeadless retry ended " in out
    assert reopened_notice("Add the Parser", session_id) in out
    assert "Task completed by the commit: Task-completion: Add the Parser\n\nTask: Write the README\n" in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


@pytest.mark.parametrize("ending_of", INTERRUPTED, ids=INTERRUPTED_IDS)
@pytest.mark.parametrize("harness", HARNESSES)
def test_an_interrupted_session_is_not_retried_its_open_answer_taking_it_straight_to_the_interactive_session(
    runner, capsys, monkeypatch, started, harness, ending_of
):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [ending_of, completed()], sessions=[session])
    answers = answering(runner, monkeypatch, headless, resumed, "o")
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert answers.asked == [(1, 0)]
    assert headless.retried == [False, False]
    assert headless.titles == ["Add the Parser", "Write the README"]
    assert "resumed once headless" not in out and "Headless retry" not in out
    assert (
        question("Add the Parser")
        + "Answered: open the session interactively.\n"
        + reopened_notice("Add the Parser", FIRST_IDS[harness])
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


@pytest.mark.parametrize("harness", HARNESSES)
def test_a_retry_an_interrupt_ended_leads_to_the_question_its_open_answer_taking_it_to_the_interactive_session(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser", "Write the README")
    session = {"turns": [complete], "stays": True}
    headless, resumed = stub(runner, monkeypatch, [stopped(""), interrupted(), completed()], sessions=[session])
    answers = answering(runner, monkeypatch, headless, resumed, "o")
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert answers.asked == [(2, 0)]
    assert headless.retried == [False, True, False]
    assert resumed.lines == [RESUME_LINES[harness]]
    session_id = FIRST_IDS[harness]
    assert (
        retried(session_id, "Headless retry ended early, its shell exiting with status 130")
        + question("Add the Parser")
        + "Answered: open the session interactively.\n"
        + reopened_notice("Add the Parser", session_id)
        + closed_by_the_run(-15)
    ) in out
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")


@pytest.mark.parametrize("harness", HARNESSES)
def test_a_retry_an_interrupt_ended_answered_stop_stops_the_run_with_nothing_reopened(
    runner, capsys, monkeypatch, started, harness
):
    started("Add the Parser", "Write the README")
    headless, resumed = stub(runner, monkeypatch, [stopped(""), interrupted()])
    answers = answering(runner, monkeypatch, headless, resumed, "s")
    status, out = run_loop(runner, capsys, default(harness))
    assert status == 1
    assert answers.asked == [(2, 0)]
    assert headless.retried == [False, True]
    assert resumed.calls == []
    assert out.endswith(
        "Headless retry ended early, its shell exiting with status 130\n"
        + question("Add the Parser")
        + "Answered: stop the run.\n"
        + stopped_at_the_question("Add the Parser")
        + "Tasks completed: 0\n"
    )
    assert subjects() == [f"Task-derivation: {MISSION}"]


@pytest.mark.parametrize(
    "assignment, session_id, line",
    [
        (
            ("claude", "opus", "xhigh"),
            "S-1",
            f"claude -p {QUOTED_PROMPT} --resume S-1 --dangerously-skip-permissions --model opus --effort xhigh",
        ),
        (
            ("antigravity", "claude-opus-5-5", "high"),
            "c-1",
            f"agy -p {QUOTED_PROMPT} --conversation c-1 --dangerously-skip-permissions --model claude-opus-5-5"
            " --effort high --output-format stream-json",
        ),
        (
            ("codex", "gpt-6-luna", "high"),
            "t-1",
            f"codex exec resume t-1 {QUOTED_PROMPT} --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna"
            " -c model_reasoning_effort=high --json -o '/tmp/a run/last-message.txt'",
        ),
        (
            ("claude", "a b", "it's"),
            "an id",
            f"claude -p {QUOTED_PROMPT} --resume 'an id' --dangerously-skip-permissions --model 'a b'"
            " --effort 'it'\"'\"'s'",
        ),
        (
            ("antigravity", "a b", "it's"),
            "c 1",
            f"agy -p {QUOTED_PROMPT} --conversation 'c 1' --dangerously-skip-permissions --model 'a b'"
            " --effort 'it'\"'\"'s' --output-format stream-json",
        ),
        (
            ("codex", "gpt 6", "x y"),
            "t 1",
            f"codex exec resume 't 1' {QUOTED_PROMPT} --dangerously-bypass-approvals-and-sandbox -m 'gpt 6'"
            " -c 'model_reasoning_effort=x y' --json -o '/tmp/a run/last-message.txt'",
        ),
    ],
)
def test_the_retry_line_reopens_the_session_by_its_id_with_the_prompt_to_carry_on_every_value_shell_quoted(
    runner, assignment, session_id, line
):
    composed = runner.retry_line(runner.Assignment(*assignment, "pick"), session_id, "/tmp/a run/last-message.txt")
    assert composed == line
    words = shlex.split(composed)
    assert RETRY_PROMPT in words and session_id in words
    assert runner.RETRY_PROMPT == RETRY_PROMPT


def test_the_retry_prompt_names_no_skill_and_holds_nothing_the_shell_or_a_quote_could_change(runner):
    assert "gurita:" not in RETRY_PROMPT and "/" not in RETRY_PROMPT
    assert not any(char in RETRY_PROMPT for char in "'\"$`\\!")
    assert shlex.quote(RETRY_PROMPT) == QUOTED_PROMPT


def test_a_retry_line_naming_no_skill_is_teed_in_its_session_as_a_task_s_first_line_is(runner, monkeypatch, tmp_path):
    monkeypatch.setenv("GURITA_RESUME", "person")
    started = []

    class Process:
        def __init__(self, argv, **kwargs):
            started.append((argv, kwargs))

        def wait(self):
            return 0

    monkeypatch.setattr(runner.subprocess, "Popen", Process)
    line = runner.retry_line(runner.Assignment("claude", "opus", "high", "pick"), "S-1", "unused")
    assert runner.line_kind(line) == runner.SHELL_STEP
    values = {**RECORDS["claude"], "GURITA_RESUME": "headless"}
    runner.run_task_session(line, values, str(tmp_path))
    ((argv, kwargs),) = started
    assert {name: value for name, value in kwargs["env"].items() if name.startswith("GURITA_")} == values
    rows = argv[-1].splitlines()
    opening = rows.index("{")
    assert rows[opening - 1] == "printf '%s\\n' " + shlex.quote(f"Step 1 of 1: {line}")
    assert rows[opening + 1] == line
    assert rows[opening + 2] == f"}} | command tee {runner.print_file(str(tmp_path), 1)}"
    assert not any(" check " in row for row in rows)


# The resume's own functions.


@pytest.mark.parametrize(
    "assignment, session_id, hook_dir, line",
    [
        (
            ("claude", "opus", "xhigh"),
            "S-1",
            None,
            f"claude --resume S-1 --dangerously-skip-permissions --model opus --effort xhigh --settings '{TURN_END_SETTINGS}'",
        ),
        (
            ("antigravity", "claude-opus-5-5", "high"),
            "c-1",
            "/tmp/gurita-resume-x/turn-hook",
            "agy --conversation c-1 --dangerously-skip-permissions --model claude-opus-5-5 --effort high --add-dir /tmp/gurita-resume-x/turn-hook",
        ),
        (
            ("codex", "gpt-6-luna", "high"),
            "t-1",
            None,
            f"codex resume t-1 --dangerously-bypass-approvals-and-sandbox -m gpt-6-luna -c model_reasoning_effort=high -c '{CODEX_NOTIFY}'",
        ),
        (
            ("claude", "a b", "it's"),
            "an id",
            None,
            f"claude --resume 'an id' --dangerously-skip-permissions --model 'a b' --effort 'it'\"'\"'s' --settings '{TURN_END_SETTINGS}'",
        ),
        (
            ("antigravity", "a b", "it's"),
            "c 1",
            "/tmp/a run/turn-hook",
            "agy --conversation 'c 1' --dangerously-skip-permissions --model 'a b' --effort 'it'\"'\"'s' --add-dir '/tmp/a run/turn-hook'",
        ),
        (
            ("codex", "gpt 6", "x y"),
            "t 1",
            None,
            f"codex resume 't 1' --dangerously-bypass-approvals-and-sandbox -m 'gpt 6' -c 'model_reasoning_effort=x y' -c '{CODEX_NOTIFY}'",
        ),
    ],
)
def test_the_resume_line_reopens_the_session_by_its_id_under_the_task_s_values_shell_quoted(
    runner, assignment, session_id, hook_dir, line
):
    assert runner.resume_line(runner.Assignment(*assignment, "pick"), session_id, hook_dir) == line


def test_a_claude_code_resume_line_injects_for_that_session_a_stop_hook_that_only_appends_a_line_to_the_marker_file(
    runner,
):
    line = runner.resume_line(runner.Assignment("claude", "opus", "high", "pick"), "S-1")
    words = shlex.split(line)
    assert words[:2] == ["claude", "--resume"] and words.count("--settings") == 1
    assert json.loads(words[words.index("--settings") + 1]) == {
        "hooks": {"Stop": [{"hooks": [{"type": "command", "command": 'echo turn >> "$GURITA_TURN_MARKER"'}]}]}
    }
    assert injected_hook(line) == TURN_MARK_COMMAND == runner.TURN_MARK_COMMAND
    assert runner.TURN_MARKER_VARIABLE == "GURITA_TURN_MARKER"


def test_an_antigravity_resume_line_adds_the_hook_directory_to_that_session_and_carries_no_settings(runner):
    line = runner.resume_line(runner.Assignment("antigravity", "claude-opus-5-5", "high", "pick"), "c-1", "/run/turn-hook")
    words = shlex.split(line)
    assert words[:3] == ["agy", "--conversation", "c-1"]
    assert words.count("--add-dir") == 1 and words[words.index("--add-dir") + 1] == "/run/turn-hook"
    assert "--settings" not in words and "GURITA_TURN_MARKER" not in line


def test_an_antigravity_resume_line_is_never_composed_without_the_hook_directory(runner):
    with pytest.raises(ValueError):
        runner.resume_line(runner.Assignment("antigravity", "claude-opus-5-5", "high", "pick"), "c-1")


def test_a_codex_resume_line_sets_for_that_session_a_notify_program_that_only_appends_its_last_argument_to_the_marker_file(
    runner,
):
    line = runner.resume_line(runner.Assignment("codex", "gpt-6-luna", "high", "pick"), "t-1")
    words = shlex.split(line)
    assert words == [
        "codex",
        "resume",
        "t-1",
        "--dangerously-bypass-approvals-and-sandbox",
        "-m",
        "gpt-6-luna",
        "-c",
        "model_reasoning_effort=high",
        "-c",
        CODEX_NOTIFY,
    ]
    assert runner.turn_end_notify() == CODEX_NOTIFY
    assert notify_program(line) == ["/bin/sh", "-c", CODEX_TURN_MARK_COMMAND, "gurita-turn-end"]
    assert injected_hook(line) == CODEX_TURN_MARK_COMMAND == runner.CODEX_TURN_MARK_COMMAND
    assert "--dangerously-bypass-hook-trust" not in words
    assert not any(word.startswith("hooks") for word in words)
    assert "--settings" not in words and "--add-dir" not in words


def test_the_codex_notify_value_reads_as_toml_as_it_reads_in_its_json_form(runner):
    tomllib = pytest.importorskip("tomllib")
    assert tomllib.loads(runner.turn_end_notify()) == {
        "notify": ["/bin/sh", "-c", CODEX_TURN_MARK_COMMAND, "gurita-turn-end"]
    }


def test_the_codex_notify_program_appends_the_payload_codex_adds_as_its_last_argument_as_one_whole_line(runner, tmp_path):
    program = notify_program(runner.resume_line(runner.Assignment("codex", "gpt-6-luna", "high", "pick"), "t-1"))
    marker = tmp_path / "a run" / "turn-ends.txt"
    marker.parent.mkdir()
    payloads = [notify_payload("t-1", 1), notify_payload(NAMING_THREAD, 1), notify_payload("t-1", 2)]
    for payload in payloads:
        result = subprocess.run(
            [*program, payload],
            env={"PATH": os.defpath, "GURITA_TURN_MARKER": str(marker)},
            capture_output=True,
            check=False,
        )
        assert (result.returncode, result.stdout, result.stderr) == (0, b"", b"")
    assert marker.read_text(encoding="utf-8") == "".join(payload + "\n" for payload in payloads)
    assert runner.turn_ends(str(marker), "t-1") == 2


def test_the_hook_directory_holds_one_hooks_file_with_one_stop_hook_that_appends_a_line_to_the_marker_file_and_prints_an_empty_object(
    runner, tmp_path
):
    hook_dir = runner.write_turn_hook(str(tmp_path))
    assert hook_dir == str(tmp_path / "turn-hook")
    assert files_under(str(tmp_path)) == {os.path.join("turn-hook", ".agents", "hooks.json"): AGY_TURN_END_HOOKS}
    with open(os.path.join(hook_dir, ".agents", "hooks.json"), encoding="utf-8") as handle:
        hooks = json.load(handle)
    assert hooks == {"gurita-turn-end": {"Stop": [{"type": "command", "command": AGY_TURN_MARK_COMMAND}]}}
    assert AGY_TURN_MARK_COMMAND == runner.ANTIGRAVITY_TURN_MARK_COMMAND
    append, answer = AGY_TURN_MARK_COMMAND.split("; ")
    assert append == TURN_MARK_COMMAND == runner.TURN_MARK_COMMAND
    assert shlex.split(answer) == ["echo", "{}"] and json.loads(shlex.split(answer)[1]) == {}
    assert injected_hook(f"agy --conversation c-1 --add-dir {shlex.quote(hook_dir)}") == AGY_TURN_MARK_COMMAND


def test_each_reopened_antigravity_session_is_given_its_hook_through_a_directory_of_its_own_outside_the_project_removed_once_it_ended(
    runner, capsys, monkeypatch, started, project, tmp_path
):
    home = tmp_path / "home"
    home.mkdir()
    monkeypatch.setenv("HOME", str(home))
    started("Add the Parser", "Write the README")
    sessions = [{"turns": [complete], "stays": True}, {"turns": [asks, complete], "stays": True}]
    headless, resumed = stub(runner, monkeypatch, [stopped(), stopped()], sessions=sessions)
    status, out = run_loop(runner, capsys, default("antigravity"))
    assert status == 0
    assert resumed.lines == [RESUME_LINES["antigravity"], RESUME_LINES["antigravity"].replace("-1 ", "-2 ")]
    hooks_file = os.path.join("turn-hook", ".agents", "hooks.json")
    assert resumed.run_files == [{hooks_file: AGY_TURN_END_HOOKS}, {hooks_file: AGY_TURN_END_HOOKS}]
    first, second = resumed.hook_dirs
    assert first != second and os.path.dirname(first) != os.path.dirname(second)
    for hook_dir in (first, second):
        assert os.path.basename(os.path.dirname(hook_dir)).startswith("gurita-resume-")
        assert os.path.commonpath([os.path.realpath(hook_dir), os.path.realpath(str(project))]) != os.path.realpath(
            str(project)
        )
        assert not os.path.exists(hook_dir) and not os.path.exists(os.path.dirname(hook_dir))
    assert resumed.signals == [[("close", 1)], [("close", 2)]]
    assert out.endswith("Loop finished: no task remains\nTasks completed: 2\n")
    assert git("status", "--porcelain") == ""
    assert list(home.iterdir()) == []


@pytest.mark.parametrize("harness", ["claude", "codex"])
def test_no_hook_directory_is_written_for_a_session_on_another_harness(runner, capsys, monkeypatch, started, harness):
    started("Add the Parser")
    headless, resumed = stub(runner, monkeypatch, [stopped()], [complete])
    status, _ = run_loop(runner, capsys, default(harness))
    assert status == 0
    assert resumed.run_files == [{}]
    assert "--add-dir" not in resumed.lines[0]


def test_the_hook_directory_is_removed_when_the_session_cannot_be_started(runner, monkeypatch):
    seen = []

    def refuse(line, values):
        seen.append(hook_dir_of(values))
        assert injected_hook(line) == AGY_TURN_MARK_COMMAND
        raise OSError("agy: not found")

    monkeypatch.setattr(runner, "start_resumed_session", refuse)
    chosen = runner.Assignment("antigravity", "claude-opus-5-5", "high", "default")
    with pytest.raises(OSError):
        runner.resume_task("m/", "Add the Parser", chosen, "c-1", FIXED_MOMENT, lambda: False)
    (hook_dir,) = seen
    assert not os.path.exists(os.path.dirname(hook_dir))


def test_the_reopened_session_runs_its_line_in_the_run_s_terminal_the_shell_replacing_itself_with_it(
    runner, monkeypatch
):
    monkeypatch.setenv("GURITA_RESUME", "headless")
    started = []

    class Process:
        def __init__(self, argv, **kwargs):
            started.append((argv, kwargs))

    monkeypatch.setattr(runner.subprocess, "Popen", Process)
    line = runner.resume_line(runner.Assignment("claude", "opus", "high", "pick"), "S-1")
    values = {
        "GURITA_PATH": "m/",
        "GURITA_TASK_TITLE": "Add the Parser",
        "GURITA_RESUME": "person",
        "GURITA_TURN_MARKER": "/run/turn-ends.txt",
    }
    process = runner.start_resumed_session(line, values)
    ((argv, kwargs),) = started
    assert isinstance(process, Process)
    assert set(kwargs) == {"env"}
    assert {name: value for name, value in kwargs["env"].items() if name in values} == values
    assert argv[:-2] == runner.session_shell(kwargs["env"]) and argv[-2] == "-c"
    assert argv[-1].splitlines() == [
        "printf '%s\\n' " + shlex.quote(f"Step 1 of 1: {line}"),
        f"exec {line}",
    ]


def test_the_reopened_session_runs_in_a_run_directory_of_its_own_naming_its_marker_file_removed_once_it_ended(
    runner, monkeypatch
):
    seen = []

    def reopen(line, values):
        marker = values["GURITA_TURN_MARKER"]
        assert os.path.isdir(os.path.dirname(marker))
        assert injected_hook(line) == AGY_TURN_MARK_COMMAND
        seen.append((line, values))
        return Instance(line, values)

    monkeypatch.setattr(runner, "start_resumed_session", reopen)
    chosen = runner.Assignment("antigravity", "claude-opus-5-5", "high", "default")
    resumed = runner.resume_task("m/", "Add the Parser", chosen, "c-1", FIXED_MOMENT, lambda: False)
    assert resumed == runner.ResumeEnd(False, 0, INSTANCE_ID)
    ((line, values),) = seen
    run_dir, name = os.path.split(values["GURITA_TURN_MARKER"])
    hook_dir = os.path.join(run_dir, "turn-hook")
    assert line == f"agy --conversation c-1 --dangerously-skip-permissions --model claude-opus-5-5 --effort high --add-dir {shlex.quote(hook_dir)}"
    assert values["GURITA_RESUME"] == "person" and values["GURITA_SOURCE"] == "default"
    assert name == "turn-ends.txt" and os.path.basename(run_dir).startswith("gurita-resume-")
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
