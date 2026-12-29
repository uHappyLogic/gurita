#!/usr/bin/env python3
"""The Gurita for VS Code runner: runs a recipe's lines as one chain in one shell session, a
mission's tasks one session each as the task run, and auto-assign's line, every entry of whose
print it checks.

Stdlib only, Python 3.9 or later, shipped in the extension's package beside its `bundled/`
directory and runnable by hand outside the editor.

    runner.py chain [--close-when-finished] [--finished-file FILE] [--session-file FILE] [--end-file FILE] [--progress-file FILE] [--remote-control NAME FILE] -- LINE...
    runner.py loop --mission PATH [--task TITLE HARNESS MODEL EFFORT SOURCE]... [--default HARNESS MODEL EFFORT] [--notice TEXT]... [--pause-file FILE] [--session-file FILE] [--print-dir DIR] [--end-file FILE] [--progress-file FILE] [--remote-control NAME FILE] [--end-session-file FILE] [--close-when-finished]
    runner.py assign --line LINE [--title TITLE]... [--harness HARNESS]... [--model HARNESS MODEL]... [--effort HARNESS EFFORT]... --result-file FILE [--session-file FILE] [--end-file FILE] [--progress-file FILE] [--close-when-finished]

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
in the script as written, an interactive `claude` line handed `--remote-control` below aside. A
headless `claude` line runs with a session id the runner chose added, below. Each headless line's output goes through `tee` to the terminal and to a run-local
file, and is followed by a check step, this runner started as `runner.py check`, which reads
that line's verdict from the whole print the file holds, since a host may print several
messages for one line (an interim message each time the skill's background agents wake its
session, above its final one). The line read is the last whole line of the print, stripped of
outer whitespace, that is a success, no-op, or stop line of the bundled fixed-line file
`bundled/fixed_lines.tsv` (one `kind<TAB>line` row per line of the plugin's fixed console line
table); a verdict-kind line never counts, so the review's convergence line below its first
line is passed over. A line whose print's line read is a success or no-op line lets the chain go
on; any other has stopped, on a stop line or on a print holding no such line, an empty print
included, whose last non-blank line is reported as the line read.

One headless line is checked beyond its fixed line: the alternatives pass, a line invoking
`gurita:provide-alternatives-to-all-open-questions` in any recipe and any harness's form. Its check
step is handed the mission path the line names, the token after `--mission` in the word holding the
invocation, the line's session-variable references taken as their values (`--alternatives-of
PATH`), and when the line ends on a success or no-op line the check reads that mission's
`open_questions.xml` with the standard library: an `<open-question>` holding no `<alternative>`,
or a document that cannot be read, makes the line count as stopped all the same, its line read
being the gap, such as `2 open questions still lack alternatives: "A", "B"`. The advisory the skill
prints beneath its line is not read, and every other headless line is read by its fixed line alone.

A headless line that stopped is run once more, right away, as the recipe wrote it, so in a fresh
session and never by resuming the stopped one: the retry adds nothing to the line but, on Claude
Code, a session id of its own, below. The retry stands inside the one composed script,
as a second copy of the line's `tee` group and check step that runs only when the first check
stopped: the script hands the first check the exit status its `tee` group ended with
(`--first-run "$?"`), and that check, on a stopping print, records the line as retried and exits
with status 75, on which alone the second copy runs, after one line printed to the terminal outside
the `tee`, `Running step N of TOTAL once more, its first run having stopped: ` and the line's text
as its marker shows it. A line an interrupt of the run's terminal ended, its `tee` group ending
with status 130, is not run again: its first check records it as stopped and the shell exits, as a
shell that ends on the interrupt itself ends the chain early. The second run's print is teed to the
same run-local file, in place of the first's, and read the same way, and the chain goes on only when
it ends on a success or no-op line; any other makes the shell exit, and no line is run a third
time. Once the shell has exited the runner prints the line the run ended on and the
recipe line it stopped at, and beneath them, for a line that stopped twice, `The line was run
twice, its first run ending on: ` and the line its first run was read by, then waits for a
keypress before exiting. With
`--close-when-finished`, which the extension passes while its auto-close setting is on, a chain
that ran all its lines exits after its report without waiting, while a chain that stopped or
ended early still waits. With `--finished-file FILE`, which the extension passes when it runs a
chain's earlier lines ahead of a last line it sends to Claude Desktop, a chain that ran all its
lines writes FILE, empty, as soon as its shell has exited and before its report, so the extension
learns the lines finished without waiting for the terminal to close; a chain that stopped or ended
early writes nothing, and a file that cannot be written is reported in one line beneath the report.

The values a chain's line references reach it through the environment the runner is started in,
as `"$GURITA_*"` session variables; the command line carries none.

Each run of a headless Claude Code line of a chain, its retry included, and the line `assign` is
handed when it is one, runs under a session id the runner chooses, a fresh UUID for each run, added
right after the line's command, its first word, `claude`:

    claude --session-id UUID -p "/gurita:..." ...

A line that already names its own session, by `--session-id`, `--resume` (`-r`), or `--continue`
(`-c`) among the words of its command, is left untouched, and so is every line whose first word is
another, an Antigravity or a Codex line among them: such a line runs exactly as written and leaves no
session known. An interactive line and a shell step get no id either. A chain's step marker and
retry marker show the line as the recipe wrote it, without the id.

`loop` is the shipped task run, started once for the whole run; a run started by hand is given
exactly what the extension gives it, through the same flags. Each `--task` group hands one task's
assignment: the task's `##` title, its harness (`claude`, `antigravity`, or `codex`), its model,
its effort, and the source that gave them (`pick`, `auto-assign`, or `default`); the one
`--default` group hands the harness, model, and effort of the default, whose source is `default`.
A harness or source outside its three, a blank model or effort, a title handed twice, or a second
`--default` is refused with one `Error:` line before anything runs. Each `--notice` hands one line
the run prints in its end, beneath the number of tasks completed and the run's time, in the order
handed, such as the notice the extension hands when the Auto-assign step of the chain before the run
was skipped. Before each task the run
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
`GURITA_SOURCE`, the record the plugin's commit tool writes into every commit the session makes,
and `GURITA_STARTED`, the moment the run reached the task, below; a `GURITA_RESUME` the runner was
started with is left out, since the session is no resume. The
runner sets no limit on how long a session may run and waits on its shell for as long as it
stands, watching nothing of its print meanwhile but, on Antigravity and Codex under
`--session-file` below and on Antigravity under `--print-dir`, its first event, for the id it names.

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

A stopped session that left an id and ended on no fixed line, an empty print included, early or
not, is first resumed once headless, right away, unless an interrupt ended it: the run prints `No
fixed line was read, so the session is resumed once headless by its id: ID` and reopens the same
session by that id with a prompt to carry on, PROMPT, a fixed text naming no skill written
shell-quoted, under the same harness, model, and effort and the same permission flag:

    claude -p PROMPT --resume ID --dangerously-skip-permissions --model MODEL --effort EFFORT
    agy -p PROMPT --conversation ID --dangerously-skip-permissions --model MODEL --effort EFFORT --output-format stream-json
    codex exec resume ID PROMPT --dangerously-bypass-approvals-and-sandbox -m MODEL -c model_reasoning_effort=EFFORT --json -o FILE

The retry runs as the task's first session does, in a fresh session shell and a run directory of its
own, its print teed unchanged and read the same way, and its environment holds the task's record
with `GURITA_RESUME` set to `headless`; the run reports it as `Headless retry ended on: LINE`, or as
ended early. A retry ending on `Task completed.` takes the run to the next task, one an interrupt
ended leads to the question below, and any other, on a fixed stop line, on none, or failed at run
time, a CLI unable to resume the session included, goes to the person. A session whose message holds
a fixed line and that did not end on `Task completed.`, the no-op line included, goes to the person
with no retry, and no session is retried twice.

An interrupt of the run's terminal during a task, its headless retry included, ends the running
headless session as it ends any
foreground command, the runner telling such a session from one that stopped by the line's exit
status the session's script records in a run-local file, 130 when the interrupt ended the line's
`tee` and the shell went on to the script's end, by the session shell's own exit on it, status 130
or the signal, or by the interrupt reaching the runner itself while it waits on a shell with no
job control. Once the session's process is gone the runner takes the terminal back and asks in it
whether to open the same session interactively (`o`) or to stop the run (`s`), the keys typed
before the question discarded and every other key passed over: a second interrupt at the
question, or a terminal that gives no answer, means stop, and the run stops there. Opening takes
the task straight into the same interactive resume a stopped session gets, below, with no headless
retry, its end read and the run going on as for any reopened session; nothing else watches the
session or limits its time.

A session that goes to the person, one that ended on a fixed line other than `Task completed.`, a
headless retry that did not end on it, or an interrupted session opened at the question, is reopened
for the person as an interactive one by the id the task's first session left, as a foreground child
of the run's own terminal the way a chain runs an interactive line, under the task's model and
effort and the permission flag the task's headless line carries, so the person's session asks for
no approval its headless sessions never asked for:

    claude --resume ID --dangerously-skip-permissions --model MODEL --effort EFFORT --settings JSON
    agy --conversation ID --dangerously-skip-permissions --model MODEL --effort EFFORT --add-dir DIR
    codex resume ID --dangerously-bypass-approvals-and-sandbox -m MODEL -c model_reasoning_effort=EFFORT -c NOTIFY

After the line's step marker the session's shell replaces itself with the line (`exec`), so the
process the runner started is the CLI instance itself. Its environment holds the task's record with
`GURITA_RESUME` set to `person`, a headless retry before it included, so its commits record the
resume as the person's, and `GURITA_TURN_MARKER` naming a marker file in the session's own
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
left no id, an interrupted one included, is not reopened, retried headless, or started afresh, and
no question is asked: the run stops on a notice naming the task, its harness, model, and effort, and
that no session id was left. The run ends when no heading remains; it closes as a chain does, on
its report and a keypress.

The run takes each task's time for display and for its commit, and sets no limit by it and cuts
nothing off. It notes the moment it reaches a task, where it records `HEAD`, read from its wall clock
as whole seconds since the Unix epoch, and counts wall clock from there until the task ends for the
run, its headless retry and the person's interactive resume included. It prints that moment beneath
the `Task: <title>` line, in the local time and its offset from UTC, as
`Task started: 2026-11-27 15:50:05 +0100`, and when the task ends, completed or stopped, the time it
took as `Task took 12m 34s` (`34s` under a minute, `1h 2m 3s` from an hour), the task's last line
before the next task or the run's end; a task stopped for having no assignment ran nothing and
prints neither. Beneath `Tasks completed: N` the run prints its own whole time, from its start to its
end, as `Run took 1h 14m 37s`. Every session of the task, its first one, its headless retry, and the
person's resumed one, holds that moment as `GURITA_STARTED`, a `GURITA_STARTED` the runner was
started with replaced, so the plugin's commit tool writes the whole seconds elapsed since it as the
`Gurita-Duration:` trailer of the task's commit, and the task's entry in the session file below
holds the same moment as its `started` field.

`--pause-file FILE` hands the path of a pause-request file, which the extension writes while a
person asks for a pause. The run checks whether FILE stands each time it is about to start a task,
after re-reading the task list finds one and before it shows the task's assignment, so only once
the task before it has fully ended, its headless retry and its interactive resume included: a
pause never interrupts a task in flight. FILE standing at that check ends the run there, before
the task, on `Loop paused on request before task: TITLE`, then the number of tasks completed and
the notices, with exit status 1, since a heading remains. The run only reads whether FILE stands,
afresh at each check, and never writes or removes it, so a request withdrawn before the check
counts for nothing, and a run that re-reads no heading ends on `Loop finished: no task remains`
whether FILE stands or not. With no `--pause-file` no pause is checked.

`--session-file FILE` hands the path of a session file, through which the extension learns each
task's session while the run goes. Each time a task's session id is known the run writes FILE whole
afresh, at once, a file written beside it and renamed over it, so a reader that finds FILE standing
reads all of it: on Claude Code as soon as the runner has chosen the UUID, before the session starts,
and on Antigravity and Codex as soon as the print's first event names the id, the runner looking at
the session's run-local print file five times a second for that event while the session stands, and
only until it is read, or, when it was not read meanwhile, once the session has ended. FILE holds one
JSON object, UTF-8 and indented, of one field, a second one joining it only while a task waits on the
person, below:

    {
      "sessions": [{"title": TITLE, "harness": HARNESS, "session_id": ID, "started": STARTED}, ...]
    }

`sessions` holds one entry per task whose session id the run has known, in the order known, a task
known again taking the place of its earlier entry at the end, each entry's `started` the moment the
run reached its task, the number its sessions hold as `GURITA_STARTED`; a headless retry and an
interactive resume reopen the session by the same id, so they add no entry. A session that left no id is not
written. A file that cannot be written is reported in one line once the session has ended, and the
run goes on. With no `--session-file` nothing is written.

FILE also tells of the task waiting on the person, on every run handed it, with no `--progress-file`
needed. As the run reopens a stopped task's session for the person, before that session starts, it
writes FILE afresh with a second field, `reopened`, beside `sessions`, and as that task ends,
completed or stopping the run, it writes FILE afresh without it, before any later task starts and
before the end file is written:

    {
      "sessions": [...],
      "reopened": {"title": TITLE, "harness": HARNESS, "ended_on": TEXT or null}
    }

Its three fields are those the progress file below holds for the same task. FILE holds `reopened`
only while the person's session is open. A write that fails is reported in one line, and the run goes on.

`chain` and `assign` take `--session-file FILE` too, and write FILE in the same way and form, an
entry naming the step in place of a task's title:

    {"line": N, "total": M, "skill": SKILL or null, "harness": "claude", "session_id": ID, "started": STARTED}

`line`, `total`, and `skill` are the step's as the end file below names a chain's, an assign run's
being 1, 1, and null, since the assigning line invokes no skill, whatever the briefs in its prompt
hold. `started` is the moment that run of the line started. Beside `sessions` the document holds
`line`, the number of the step running, ahead of it:

    {"line": N, "sessions": [...]}

FILE is written whole afresh as each run of a line the runner gave an id is about to start, holding
one entry per step so far, in the chain's order, a retry's new session taking the place of its step's
first. A chain's step with no session known, a shell step, an interactive line, an Antigravity or
Codex line, or a line naming its own session, adds no entry, but FILE is written as it starts all the
same, its `line` naming that step: the step running has a session known exactly when the last entry
names the same line, and the session of an earlier step no longer stands for the chain. An assign run
with no session known writes nothing, its one line having no earlier step. A file that cannot be
written is reported in one line before a line under an id runs, and the run goes on; as another step
starts it is not reported.

`--print-dir DIR` hands the print directory, outside the project, in which each Antigravity task's
headless print is kept, so that the print, Antigravity keeping its conversations in a form nothing
else reads, outlives the session and the run. The runner makes DIR when it does not stand. Each
Antigravity task session's `tee` appends its print to a file in DIR as well as to the run-local file:
the first session's goes to a fresh file opening on a dot, `.gurita-print-*.jsonl`, renamed to
`CONVERSATION_ID.jsonl` as soon as the print's first event names the id, the runner looking for it as
it does for the session file, and before the session file names it, the `tee` writing on into the
renamed file; the headless retry's print is appended to that same file beneath it. An interactive
resume is not teed, so nothing of it reaches the file. A session that left no id has its fresh file
taken away; every named file is left standing, the runner removing none. A directory or file that
cannot be written, or a file that cannot be renamed, is reported in one line once the session has
ended, and the run goes on without keeping that print. Claude Code and Codex keep their own
transcripts, so nothing of theirs is written to DIR. With no `--print-dir` nothing is kept.

With `--close-when-finished` a run that ends on `Loop finished: no task remains`, or paused on
request, exits after its report without waiting, while a run that stopped (a task with no
assignment, a stopped task whose session left no id or whose reopened session left no completion
commit, an interrupted task stopped at the question, or an unreadable task list) still waits.

`assign` is auto-assign's check, started once for one run of the line that assigns a mission's
tasks; a run started by hand is given exactly what the extension gives it, through the same flags.
`--line` hands the composed headless line, each `--title` one remaining task's `##` title, each
`--harness` one enabled harness (`claude`, `antigravity`, or `codex`), and each `--model HARNESS
MODEL` and `--effort HARNESS EFFORT` one value of that harness's model or effort list. A blank line
or title, a title or harness handed twice, a harness outside the three, and a blank model or effort
or one handed for a harness no `--harness` hands are refused with one `Error:` line before anything
runs. The line runs in a fresh session shell started as a chain's is, after its step marker, its
print going through `tee` unchanged to the terminal and to a run-local file, and its own exit status
recorded beside it inside the `tee` group. A line that exits with a status other than 0, or that an
interrupt or its shell's end cuts off before its status is recorded, has failed and takes nothing,
whatever its print holds.

An entry is one line of the print, read as the terminal is shown it, so a structured print's events
are never unpacked: a line that, stripped of outer whitespace, opens with the mark
`Task assignment:`, the rest of the line being one JSON object that holds exactly the four fields
`title`, `harness`, `model`, and `effort`, each once and each a string that is not blank, every value
compared with its outer whitespace stripped:

    Task assignment: {"title": "Add The Parser", "harness": "claude", "model": "opus", "effort": "xhigh"}

Every other line is passed over. Each entry is checked on its own, for its form and for its values,
in Python: its title is one of the handed titles, its harness one of the handed harnesses, and its
model and effort in that harness's handed lists, nothing checking a model and an effort against
each other. A task whose one entry passes is taken. A task is left as it was, with its reason, when
its one entry fails its form or a value, when more than one entry names it, or when no entry names
it, so a print holding no readable entry takes nothing. An entry whose title cannot be read, or
names no handed title, is refused with its reason and leaves no task.

Once the line's shell has exited the runner writes the result FILE, every time, whole at once: a
file written beside it and renamed over it, so a reader that finds FILE standing reads all of it.
It holds one JSON object, UTF-8 and indented, of four fields:

    {
      "taken": [{"title": TITLE, "harness": HARNESS, "model": MODEL, "effort": EFFORT}, ...],
      "left": [{"title": TITLE, "reason": REASON}, ...],
      "refused": [{"entry": ENTRY, "reason": REASON}, ...],
      "line_failure": REASON or null
    }

`taken` holds each task taken with the values its entry named and `left` each task left with its
reason, both in the handed titles' order, so every handed title stands in exactly one of them;
`refused` holds each refused entry's stripped text with its reason, in print order; and
`line_failure` says why the line failed, or is null when it exited with status 0, every task then
being left with that reason. The runner then prints its end: `Auto-assign took N of M remaining
tasks`, or `Auto-assign took nothing: REASON` when the line failed, then one line per task taken
(`Task taken: TITLE — HARNESS, MODEL, EFFORT`), per task left (`Task left: TITLE — REASON`), and per
entry refused (`Entry refused: ENTRY — REASON`), and a result file that cannot be written is
reported in one line beneath, and it waits for a keypress. With `--close-when-finished` a run that
took every task and wrote its file exits after its end without waiting, while any other still
waits.

`--end-file FILE`, which each of the three commands takes, hands the path of an end file, through
which the extension learns how a run ended without waiting for its terminal to close. On every end of
the run, finished or stopped, a refusal before anything runs included, the runner writes FILE whole
at once, a file written beside it and renamed over it, so a reader that finds FILE standing reads
all of it, once the run's work is over and before its report, so before any
`Press any key to close this terminal.`, and after the finished file and the result file it writes
on that end. FILE holds one JSON object, UTF-8 and indented, of four fields:

    {"outcome": OUTCOME, "line": N or null, "total": M or null, "skill": SKILL or null}

`outcome` is `finished` for a run that exits 0, a chain that ran all its lines, a task run that ends
on `Loop finished: no task remains`, or an assign run that took every task and wrote its result
file, and `stopped` for every other end, the runner then exiting 1: a chain that stopped or ended
early, a task run paused on request or stopped at a task, an assign run that left a task or took
nothing, and a refusal. For a chain that stopped or ended early, `line` is the number of the recipe
line its report names, `total` the number of its lines, and `skill` the skill that line invokes,
its name after `gurita:` (`/gurita:` or `$gurita:`), or null for a line invoking none; every other
end holds the three as null. A file that cannot be written is reported in one line beneath the
report, or, for a refusal, beneath its `Error:` line. With no `--end-file` nothing is written.

`--progress-file FILE`, which each of the three commands takes and the extension hands only on the
runs of a project connected to Discord, hands the path of a progress file beside the end file, and
with it the runner reports three things the terminal alone shows otherwise. The end file holds a fifth
field, `ended_on`, the line a stopped run ended on, as the terminal prints it:

    {"outcome": OUTCOME, "line": N or null, "total": M or null, "skill": SKILL or null, "ended_on": TEXT or null}

For a chain that stopped or ended early it is the text the report prints after `Run ended on: `,
and for a task run stopped at a task whose headless session ran, the line that task's last headless
session, its first one or its headless retry, is reported as having ended on, the text after
`Task session ended on: ` or `Headless retry ended on: `, or that report line whole for a session
that ended early, such as `Task session ended early, its shell exiting with status 130`; every other
end, a finished run, a paused run, a task with no assignment, an unreadable task list, an assign
run, and a refusal, holds it as null. And a chain writes FILE as each of its lines starts, before
that line's step marker, whole at once, a file whose name opens with `.gurita-progress-` written
beside it and renamed over it, so a reader that finds FILE standing reads all of it, holding one
JSON object, UTF-8 and on one line, of the step the chain has reached:

    {"line": N, "total": M, "skill": SKILL or null}

`line` is the number of the line starting, `total` the number of the chain's lines, and `skill` the
skill that line invokes, read as the end file reads it, or null. FILE is left as the last line to
start wrote it, and one that cannot be written changes nothing the terminal shows, the chain going
on. And the task run writes FILE as it reopens a stopped task's session for the person, whole at
once in the same way, holding one JSON object, UTF-8 and on one line, of the task waiting on the
person:

    {"title": TITLE, "harness": HARNESS, "ended_on": TEXT or null}

`title` is the task's title, `harness` the harness its session runs on, and `ended_on` the line its
last headless session is reported as having ended on, as the end file names it for a run stopped
at that task. The run removes FILE when that task ends, completed or stopping the run, so FILE
stands only while the person's session is open; one that cannot be written or removed changes
nothing the terminal shows, the run going on. Auto-assign's check writes nothing into FILE. With no
`--progress-file` the end file holds its four fields alone, no progress file is written, and the
composed script is the same; with it or without it the terminal shows exactly the same, and the
session file and the reopened session's line and environment are the same.

`--remote-control NAME FILE`, which `chain` and `loop` take and the extension hands only on the runs
of a project connected to Discord, hands the name a run's interactive Claude Code sessions are
started under for Remote Control and the id file their hook writes the remote session's id into,
FILE taken as an absolute path from where the runner was started; a blank NAME or FILE is refused
with one `Error:` line before anything runs. As the runner composes the chain's script it adds, to
every interactive line whose command, its first word, is `claude`, right after that word, the
Remote Control flag and a `--settings` JSON carrying the id hook, for that one session alone:

    claude --remote-control NAME --settings JSON "/gurita:..." ... # interactive

NAME and JSON are written shell-quoted. JSON registers one command hook on each of `SessionStart`,
`UserPromptSubmit`, `PreToolUse`, `PermissionRequest`, `PermissionDenied`, `PostToolUse`,
`Notification`, `SubagentStart`, `SubagentStop`, `PreCompact`, `PostCompact`, and `Stop`, every
event running the same command, which the session's hooks run with `CLAUDE_CODE_BRIDGE_SESSION_ID`
in their environment while it is connected to Remote Control: when that variable is set and FILE
does not stand, the command writes its value, one line, into FILE whole at once, a file named after
FILE and the shell's process id written beside it and renamed over it, so the first event to find
the variable set writes the id and no later one rewrites it; it prints nothing, discards a failure
to write, and always exits 0. Which event first sees the variable is left to the session. A
chain neither makes nor removes FILE. A headless line, a shell step, and an interactive line on
another harness (`agy`, `codex`, or any first word but `claude`) stand as without it, the step marker
shows every line as the recipe wrote it, and with no `--remote-control` the composed script is
exactly the same as before the option was.

`loop` handed the option adds the same words to the `claude --resume` line it builds for a Claude
Code task session reopened for the person: `--remote-control NAME` before the line's `--settings`,
whose one JSON then carries the id hook on those same events beside the `Stop` hook marking a
turn's end, `Stop` holding the turn-end hook's group first and the id hook's after it, so the turn
marker is still written as before:

    claude --resume ID --dangerously-skip-permissions --model MODEL --effort EFFORT --remote-control NAME --settings JSON

Once that session has ended, whether the run closed it or the person left it, the run removes FILE,
so FILE names only a session still open and the next reopened session's id is written afresh; one
that was never written or cannot be removed changes nothing the terminal shows. The Antigravity and
Codex resume lines and every headless session, its retry included, are the same with the option
or without it, and with no `--remote-control` the `claude --resume` line is exactly as before.

`--end-session-file FILE`, which `loop` takes and the extension hands only on the task runs of a
project connected to Discord, hands the path of an end-session request file, through which a stopped
task's session reopened for the person on Claude Code is ended without anything typed into the run's
terminal, as `--pause-file` hands the run its pause request. Such a session is started at the head of
a process group of its own, made the terminal's foreground group, where without the option it stands
in the runner's, so it can be signalled whole and apart from the run; the runner takes the terminal
back once the session has ended. While the session is open the runner looks for FILE each time it
looks at the marker file, twice a second. Found standing, FILE is removed and that group, the session
and every process it started that kept to it, is sent SIGTERM and, when a process of it still stands
five seconds later, SIGKILL. The run then goes on exactly as when the person leaves the session: the
task is judged by its completion commit, the run going on headless with the next task where that
commit stands and stopping at the task where it does not. A FILE already standing as a session is
about to be reopened was meant for one that has ended, so it is removed and ends nothing, and each
request ends at most one session; one that cannot be removed is not looked for while that session is
open. FILE is not looked for while a headless session runs or a session reopened on Antigravity or
Codex is open, which starts as it does without the option. The runner never writes FILE, and with no
`--end-session-file` it looks for nothing.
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
import threading
import time
import uuid
import xml.etree.ElementTree as ElementTree
from datetime import datetime, timezone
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
# A chain line's first run that stopped and is run once more: the outcome its check records, and
# the exit status by which that check tells the composed script to run the line's second copy.
RETRY = "retry"
RETRY_STATUS = 75
# The one chain line whose continuing line is checked against the mission's documents as well: the
# alternatives pass, told by its skill's invocation in any harness's form, its mission's question
# document, and the elements a question with alternatives holds.
# A line's skill invocation, its name captured, the skill an end file names for a chain's stopped line.
SKILL_INVOCATION = re.compile(r"[/$]gurita:([A-Za-z0-9_-]+)")
# The two outcomes an end file holds, and the prefix of the file written beside it.
FINISHED_OUTCOME = "finished"
STOPPED_OUTCOME = "stopped"
END_FILE_PREFIX = ".gurita-end-"
# The field an end file holds beside those four only when the run is handed a progress file: the line
# a stopped run ended on, as the terminal prints it after the prefix a chain's report gives it, or
# after the one a task's headless session or headless retry is reported with.
ENDED_ON_FIELD = "ended_on"
RUN_ENDED_ON = "Run ended on: "
SESSION_ENDED_ON = "Task session ended on: "
RETRY_ENDED_ON = "Headless retry ended on: "
NOTHING_PRINTED = "(the line printed nothing)"
# The prefix of the file a chain's progress file is written as, beside it, before it is renamed over it.
PROGRESS_FILE_PREFIX = ".gurita-progress-"
ALTERNATIVES_PASS = re.compile(r"[/$]gurita:provide-alternatives-to-all-open-questions(?![A-Za-z0-9_-])")
MISSION_FLAG = "--mission"
QUESTIONS_FILE = "open_questions.xml"
QUESTION_ELEMENT = "open-question"
ALTERNATIVE_ELEMENT = "alternative"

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
# The variable every session of a task holds the moment the task run reached the task in, as whole
# seconds since the Unix epoch, from which the plugin's commit tool writes the time the task took.
STARTED_VARIABLE = "GURITA_STARTED"
BY_PERSON = "person"
# The value that variable takes in a stopped task's one headless retry, which reopens the same session
# by its id ahead of the person, and the prompt the retry carries on with: plain text naming no skill,
# so the reopened session goes on with the task it already holds instead of starting it afresh, and
# holding nothing the shell or a quote could change.
BY_HEADLESS = "headless"
RETRY_PROMPT = (
    "Your last turn ended on no fixed console line. Carry on with the task from where you left off"
    " and finish it as the complete-task skill directs, ending on the fixed console line it ends on."
)
# Each harness's interactive line reopening a task's session, before the session's id.
RESUME_LINE_HEADS = {CLAUDE: "claude --resume", ANTIGRAVITY: "agy --conversation", CODEX: "codex resume"}
# The flag each harness's resume line carries after the session's id: the one its headless task
# line carries, so the person's session runs with the permissions the task's headless sessions had.
RESUME_BYPASS_FLAGS = {
    CLAUDE: "--dangerously-skip-permissions",
    ANTIGRAVITY: "--dangerously-skip-permissions",
    CODEX: "--dangerously-bypass-approvals-and-sandbox",
}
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
# How often the runner looks whether the process group of a session it was asked to end is gone, within
# the CLOSE_GRACE_SECONDS it gives that group after SIGTERM before SIGKILL; and the run's terminal,
# whose foreground group such a session's is made.
END_GROUP_POLL_SECONDS = 0.05
CONTROLLING_TERMINAL = "/dev/tty"
# Remote Control, added only on a connected project's runs: the flag added to an interactive line
# whose command is `claude`, with the session's name, the line's first word it is added after, the
# variable Claude Code sets in its hooks' environment while the session is connected to Remote
# Control, and the hook events, from the session's start to the end of a turn, each of which runs
# the one command that writes that variable's value into the run's id file.
REMOTE_CONTROL_FLAG = "--remote-control"
CLAUDE_COMMAND = re.compile(r"^\s*claude(?=\s|$)")
BRIDGE_SESSION_VARIABLE = "CLAUDE_CODE_BRIDGE_SESSION_ID"
REMOTE_ID_EVENTS = (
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
)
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
# How often the runner looks at an Antigravity or Codex task session's print while the session
# stands, for the id its first event names, and only until that id is read, so the session file the
# extension names can report the session as soon as it is known; nothing else of the print is read
# before the session has ended.
ID_POLL_SECONDS = 0.2
# The prefix of the file the session file is written beside before it is renamed over it.
SESSION_FILE_PREFIX = ".gurita-sessions-"
# The flag a Claude Code line is given the id the runner chose by, and the words by which a line
# already names its own session, the short forms and one joined to its value included, so it is given none.
SESSION_ID_FLAG = "--session-id"
OWN_SESSION_FLAG = re.compile(r"--(?:session-id|resume|continue)(?:=.*)?|-p?[cr].*", re.DOTALL)
# A shell word that ends a line's first command, the words after it being another command's.
COMMAND_END = re.compile(r"[;|&()]+")
# An Antigravity task's kept print, in the print directory `--print-dir` names: the name it is teed
# to until its first event names the conversation, opening on a dot, and the ending of the name it
# then takes, `<conversation_id>.jsonl`, an id that is not one plain file name keeping none.
KEPT_PRINT_PREFIX = ".gurita-print-"
KEPT_PRINT_SUFFIX = ".jsonl"
PLAIN_FILE_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*")
# The mark an entry of the assigning line's print opens with, the four fields its JSON object holds,
# in the order the result file writes them, and the run-local file the line's own exit status is
# recorded in.
ENTRY_MARK = "Task assignment:"
ENTRY_FIELDS = ("title", "harness", "model", "effort")
ASSIGN_STATUS_FILE = "assign-status"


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


def alternatives_mission(line: str, values: Dict[str, str]) -> Optional[str]:
    """The mission path an alternatives-pass line names, None for any other line.

    The line's session-variable references are taken as their values in `values`, its words
    split as the shell splits them, and the path is the token after `--mission` in the word
    holding the skill's invocation, the flag counting only right after the invocation, as the
    plugin reads it; an alternatives pass whose words do not split or that names no path gives
    the empty string."""
    if not ALTERNATIVES_PASS.search(line):
        return None
    try:
        words = shlex.split(show_session_values(line, values), comments=True)
    except ValueError:
        return ""
    for word in words:
        found = ALTERNATIVES_PASS.search(word)
        if found is None:
            continue
        tokens = word[found.end():].split()
        if len(tokens) > 1 and tokens[0] == MISSION_FLAG:
            return tokens[1]
    return ""


def alternatives_gap(mission: str) -> Optional[str]:
    """What the alternatives pass of `mission` left undone: the open questions of its
    `open_questions.xml` holding no alternative, or the document not being readable, as one line;
    None when every open question holds one, or the document holds none."""
    if not mission:
        return "The line names no mission whose open questions could be checked for alternatives"
    path = os.path.join(mission, QUESTIONS_FILE)
    try:
        document = ElementTree.parse(path).getroot()
    except OSError as error:
        return f"{path} could not be read to check its questions for alternatives: {error.strerror}"
    except ElementTree.ParseError as error:
        return f"{path} could not be read to check its questions for alternatives: {error}"
    bare = [
        " ".join((question.get("id") or "").split())
        for question in document.iter(QUESTION_ELEMENT)
        if question.find(ALTERNATIVE_ELEMENT) is None
    ]
    if not bare:
        return None
    named = ", ".join(f'"{title}"' for title in bare)
    if len(bare) == 1:
        return f"1 open question still lacks alternatives: {named}"
    return f"{len(bare)} open questions still lack alternatives: {named}"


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


def retry_marker(number: int, total: int, line: str, values: Optional[Dict[str, str]] = None) -> str:
    """The line printed to the terminal before a chain's headless line that stopped runs once
    more, the line's text shown as its step marker shows it."""
    shown = show_session_values(line, values or {})
    return f"Running step {number} of {total} once more, its first run having stopped: {shown}"


def print_file(run_dir: str, number: int) -> str:
    """The run-local file a headless line's print is teed to."""
    return os.path.join(run_dir, f"out-{number}.txt")


class RemoteControl(NamedTuple):
    """What a connected project's run is handed for Remote Control: the name its sessions are
    started under and the id file their hook writes the remote session's id into."""

    name: str
    id_file: str


def read_remote_control(handed: Optional[List[str]]) -> Optional[RemoteControl]:
    """The `--remote-control NAME FILE` pair as the run holds it, FILE made absolute, or None when
    none was handed; a blank name or file is refused."""
    if handed is None:
        return None
    name, id_file = handed
    if not name.strip():
        raise RunnerError("--remote-control needs a session name that is not blank")
    if not id_file.strip():
        raise RunnerError("--remote-control needs an id file that is not blank")
    return RemoteControl(name, os.path.abspath(id_file))


def remote_id_command(id_file: str) -> str:
    """The one command every event of the id hook runs: when `CLAUDE_CODE_BRIDGE_SESSION_ID` is set
    and the id file does not stand yet, it writes the variable's value, one line, into the file whole
    at once (a file beside it, named after it and the shell's process id, renamed over it), so the
    first event to find the variable set writes it and none after it rewrites it. It prints nothing,
    a failure to write is discarded and leaves nothing beside the file, and it always exits 0, so it
    never blocks or changes the session."""
    target = shlex.quote(id_file)
    beside = f"{target}.$$"
    value = f'"${BRIDGE_SESSION_VARIABLE}"'
    return (
        f"[ -z {value} ] || [ -e {target} ]"
        f" || {{ printf '%s\\n' {value} >| {beside} && command mv -f {beside} {target}; }} 2>/dev/null"
        f" || command rm -f {beside} 2>/dev/null; exit 0"
    )


def remote_id_hooks(id_file: str) -> Dict[str, List[Dict[str, object]]]:
    """The id hook as a `--settings` JSON's `hooks` object holds it: on each event of
    `REMOTE_ID_EVENTS`, in that order, one group of one hook running `remote_id_command`."""
    hook = {"type": "command", "command": remote_id_command(id_file)}
    return {event: [{"hooks": [hook]}] for event in REMOTE_ID_EVENTS}


def remote_id_settings(id_file: str) -> str:
    """The `--settings` JSON an interactive Claude Code line is given on a connected project's run,
    for that one session alone, so nothing in the person's configuration changes: on each event of
    `REMOTE_ID_EVENTS` one hook running `remote_id_command`."""
    return json.dumps({"hooks": remote_id_hooks(id_file)}, separators=(",", ":"))


def with_remote_control(line: str, remote: Optional[RemoteControl]) -> str:
    """The chain's line as its script runs it: with `remote`, an interactive line whose first word is
    `claude` has `--remote-control NAME --settings JSON` added right after that word, NAME and the id
    hook's JSON shell-quoted; every other line, and every line with no `remote`, as written."""
    if remote is None or line_kind(line) != INTERACTIVE:
        return line
    command = CLAUDE_COMMAND.match(line)
    if command is None:
        return line
    added = (
        f" {REMOTE_CONTROL_FLAG} {shlex.quote(remote.name)}"
        f" --settings {shlex.quote(remote_id_settings(remote.id_file))}"
    )
    return line[: command.end()] + added + line[command.end() :]


def command_words(line: str) -> List[str]:
    """The shell words of the line's first command, unquoted, up to the operator or comment that ends
    it; a line whose quoting does not close is split at its whitespace alone."""
    reader = shlex.shlex(line, posix=True, punctuation_chars=True)
    reader.whitespace_split = True
    words: List[str] = []
    try:
        for word in reader:
            if COMMAND_END.fullmatch(word):
                break
            words.append(word)
    except ValueError:
        return line.split()
    return words


def takes_session_id(line: str) -> bool:
    """Whether the runner gives a run of this headless line a session id of its own: its first word is
    `claude`, and it does not already name its session."""
    if CLAUDE_COMMAND.match(line) is None:
        return False
    return not any(OWN_SESSION_FLAG.fullmatch(word) for word in command_words(line))


def with_session_id(line: str, session_id: str) -> str:
    """The Claude Code line as it runs under the id the runner chose: `--session-id` and the id added
    right after its first word, `claude`, the rest as written."""
    command = CLAUDE_COMMAND.match(line)
    if command is None:
        raise ValueError("only a line whose command is claude takes a session id")
    return f"{line[: command.end()]} {SESSION_ID_FLAG} {shlex.quote(session_id)}{line[command.end() :]}"


def step_session(number: int, total: int, skill: Optional[str], session_id: str) -> Dict[str, object]:
    """A session file's entry for a step's Claude Code session, all but its `started` moment."""
    return {"line": number, "total": total, "skill": skill, "harness": CLAUDE, "session_id": session_id}


def session_step(
    path: str, written: str, run_dir: str, running: int, numbers: List[int], entry: Optional[Dict[str, object]]
) -> str:
    """The script's step writing a chain's session file at `path` as a run of its line `running` is about
    to start, whole at once: the line's number and the entries of the steps `numbers`, those so far that
    run under a session id, are written to `written`, beside `path`, and renamed over it. For a run
    under a session id, its step the last of `numbers`, its `entry`, its `started` read from the clock
    then, first goes to a run-local file of its step, a retry's in place of the first run's, and a file
    that cannot be written is reported in one line; for a step with no session known, `entry` None, a
    failure changes nothing the terminal shows. The chain goes on either way."""

    def entry_file(number: object) -> str:
        return shlex.quote(os.path.join(run_dir, f"session-{number}.json"))

    target, beside = shlex.quote(os.path.abspath(path)), shlex.quote(written)
    entries = "".join(f"command cat {entry_file(number)} && printf ', ' && " for number in numbers[:-1])
    entries += "".join(f"command cat {entry_file(number)} && " for number in numbers[-1:])
    writing = (
        f"{{ printf '{{\"line\": {running}, \"sessions\": [' && {entries}printf ']}}\\n'; }} >| {beside}"
        f" && command mv -f {beside} {target}; }} 2>/dev/null"
    )
    if entry is None:
        return f"{{ {writing} || command rm -f {beside} 2>/dev/null"
    opening = shlex.quote(json.dumps(entry, ensure_ascii=False)[:-1])
    failure = shlex.quote(f"The session file {path} could not be written.")
    return (
        f"{{ printf '%s, \"started\": %s}}' {opening} \"$(command date +%s)\" >| {entry_file(running)}"
        f" && {writing}"
        f" || {{ command rm -f {beside} 2>/dev/null; printf '%s\\n' {failure}; }}"
    )


def compose_script(
    lines: List[str],
    run_dir: str,
    fixed_lines: str,
    values: Optional[Dict[str, str]] = None,
    checked: bool = True,
    kept: Optional[str] = None,
    progress_file: Optional[str] = None,
    remote: Optional[RemoteControl] = None,
    session_file: Optional[str] = None,
) -> str:
    """The one shell script a chain runs as, every run-local path written out quoted; before
    each line it prints that line's marker, its session-variable references shown as their
    values in `values`, outside a headless line's `tee` group. A chain's headless line is followed
    by its check step, handed the exit status the `tee` group ended with, and by a second copy of
    the group and the check that runs only when that first check exits with `RETRY_STATUS`: the
    line stopped, no interrupt having ended it, and is run once more as written, after its retry
    marker, the second check ending the shell unless the line then ends on a success or no-op
    line. No third copy stands, so no line is run a third time. With `checked` off the script is a
    task's session, whose print the runner reads itself once the session has ended: its line is
    teed as a headless line whatever its text, a headless retry's line naming no skill, no check
    step follows it, and the line's exit status, that of its `tee`, is recorded in the run-local
    status file instead, so the runner can tell a line an interrupt ended. With `kept`, a task
    session's print is teed, appended, to that file as well, an Antigravity task's kept print. With
    `progress_file`, a chain's progress file, the script writes it as each line starts, before the
    line's marker, whole at once (see `progress_step`). With `remote`, a connected project's Remote
    Control, each interactive line whose command is `claude` runs with the flag and the id hook
    added (see `with_remote_control`), its marker still showing the line as written. Each copy of a
    chain's headless Claude Code line naming no session of its own runs under a fresh session id (see
    `with_session_id`), its markers still showing the line as written, and with `session_file` the
    script writes that file before each such copy's marker, and before the marker of every other line
    (see `session_step`)."""
    progress = shlex.quote(os.path.join(run_dir, PROGRESS_FILE))
    verdicts = shlex.quote(os.path.join(run_dir, VERDICTS_FILE))
    line_status = shlex.quote(os.path.join(run_dir, LINE_STATUS_FILE))
    check = " ".join(
        shlex.quote(part) for part in (sys.executable, os.path.abspath(__file__), "check")
    )
    total = len(lines)
    parts = []
    written = beside(progress_file, PROGRESS_FILE_PREFIX) if progress_file is not None else None
    sessions_written = beside(session_file, SESSION_FILE_PREFIX) if session_file is not None else None
    identified: List[int] = []

    def copy_of(number: int, line: str) -> str:
        """The line as one copy of it runs, under a fresh session id where it takes one, the step
        writing the session file first."""
        session_id = new_session_id()
        if sessions_written is not None:
            entry = step_session(number, total, line_skill(line), session_id)
            parts.append(session_step(session_file, sessions_written, run_dir, number, identified, entry))
        return with_session_id(line, session_id)

    for number, line in enumerate(lines, start=1):
        if written is not None:
            parts.append(progress_step(progress_file, written, number, total, line))
        parts.append(f"printf '%s\\n' {number} >| {progress}")
        if checked and line_kind(line) == HEADLESS and takes_session_id(line):
            identified.append(number)
            running = copy_of(number, line)
        else:
            running = line
            if sessions_written is not None:
                parts.append(session_step(session_file, sessions_written, run_dir, number, identified, None))
        parts.append(f"printf '%s\\n' {shlex.quote(step_marker(number, total, line, values))}")
        if not checked or line_kind(line) == HEADLESS:
            output = shlex.quote(print_file(run_dir, number))
            parts.append("{")
            parts.append(running)
            if kept is not None and not checked:
                parts.append(f"}} | command tee -a {output} {shlex.quote(kept)}")
            else:
                parts.append(f"}} | command tee {output}")
            if checked:
                checking = (
                    f"{check} --fixed-lines {shlex.quote(fixed_lines)} --output {output}"
                    f" --verdicts {verdicts} --line {number}"
                )
                mission = alternatives_mission(line, values or {})
                if mission is not None:
                    checking += f" --alternatives-of {shlex.quote(mission)}"
                parts.append(f'{checking} --first-run "$?" || {{')
                parts.append(f'[ "$?" -eq {RETRY_STATUS} ] || exit 1')
                if number in identified:
                    running = copy_of(number, line)
                parts.append(f"printf '%s\\n' {shlex.quote(retry_marker(number, total, line, values))}")
                parts.append("{")
                parts.append(running)
                parts.append(f"}} | command tee {output}")
                parts.append(f"{checking} || exit 1")
                parts.append("}")
            else:
                parts.append(f"printf '%s\\n' \"$?\" >| {line_status}")
        else:
            parts.append(with_remote_control(line, remote))
    parts.append(f"printf '%s\\n' {END_MARK} >| {progress}")
    return "\n".join(parts) + "\n"


def progress_document(number: int, total: int, line: str) -> Dict[str, object]:
    """The JSON object a chain's progress file holds once its line `number` has started: that line's
    number, the number of the chain's lines, and the skill the line invokes, or None for one invoking
    none."""
    return {"line": number, "total": total, "skill": line_skill(line)}


def beside(path: str, prefix: str) -> str:
    """The file a chain's progress or session file is written as, beside it, before it is renamed over
    it: one name for the whole run, opening with `prefix`, which no other run shares."""
    directory = os.path.dirname(os.path.abspath(path))
    return os.path.join(directory, f"{prefix}{uuid.uuid4().hex}")


def progress_step(path: str, written: str, number: int, total: int, line: str) -> str:
    """The script's step writing a chain's progress file at `path` as its line `number` starts, whole
    at once: the document, on one line, is written to `written`, beside it, and renamed over it, so a
    reader that finds `path` standing reads all of it. A file that cannot be written changes nothing
    the terminal shows, the shell's own complaint discarded, and the chain goes on."""
    text = json.dumps(progress_document(number, total, line), ensure_ascii=False)
    target, beside = shlex.quote(os.path.abspath(path)), shlex.quote(written)
    return (
        f"{{ printf '%s\\n' {shlex.quote(text)} >| {beside} && command mv -f {beside} {target}; }} 2>/dev/null"
        f" || command rm -f {beside} 2>/dev/null"
    )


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
    """The report the run ends on, and whether the chain ran to its end. A line that stopped on
    its second run is reported with the line its first run was read by beneath; a shell that
    exited during a line's second run, after its first was recorded as retried, ended early."""
    total = len(lines)
    progress = read_progress(run_dir)
    records = read_verdicts(run_dir)
    last = records[-1] if records else None
    read = last[2] if last and last[2] else None

    def at(number: int) -> str:
        return f"recipe line {number} of {total}: {lines[number - 1]}"

    if last and last[1] == STOP:
        nothing = NOTHING_PRINTED
        printed = [f"Chain stopped at {at(last[0])}", f"{RUN_ENDED_ON}{read if read is not None else nothing}"]
        first = records[-2] if len(records) > 1 else None
        if first and first[0] == last[0] and first[1] == RETRY:
            printed.append(f"The line was run twice, its first run ending on: {first[2] or nothing}")
        return printed, False
    if progress == END_MARK:
        if last and last[0] == total:
            ended = read
        elif total and line_kind(lines[-1]) == INTERACTIVE:
            ended = "an interactive line, which prints no final message to read"
        else:
            ended = "a shell step, which is not read"
        return [f"Chain finished after {at(total)}", f"{RUN_ENDED_ON}{ended}"], True
    if progress and progress.isdigit() and 1 <= int(progress) <= total:
        where = at(int(progress))
    else:
        where = "its first line"
    return [
        f"Chain ended early, its shell exiting with status {status}, at {where}",
        f"{RUN_ENDED_ON}{read if read is not None else '(no headless line read)'}",
    ], False


def make_foreground(fd: int, group: int) -> None:
    """Make process group `group` the foreground group of the terminal open at `fd`, from a background
    group too; a terminal that refuses is passed over."""
    previous = signal.signal(signal.SIGTTOU, signal.SIG_IGN)
    try:
        os.tcsetpgrp(fd, group)
    except OSError:
        pass
    finally:
        signal.signal(signal.SIGTTOU, previous)


def take_terminal(fd: int) -> None:
    """Take the terminal back from the session shell's process group, so the runner reads its keys
    and an interrupt of it reaches the runner."""
    make_foreground(fd, os.getpgrp())


def wait_for_key() -> None:
    """Wait for one keypress on the terminal; return at once when there is no terminal. The keys typed
    before the line that asks for it are discarded, and every key pressed once it is shown is read:
    `tty.setcbreak` drops what was typed until then, so the line is printed only after it."""
    if not sys.stdin.isatty():
        return
    import termios
    import tty

    fd = sys.stdin.fileno()
    take_terminal(fd)
    asked = "Press any key to close this terminal.\n"
    try:
        saved = termios.tcgetattr(fd)
    except termios.error:
        sys.stdout.write(asked)
        sys.stdout.flush()
        sys.stdin.readline()
        return
    try:
        tty.setcbreak(fd)
        sys.stdout.write(asked)
        sys.stdout.flush()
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


def write_whole(path: str, document: object, prefix: str, named: str, indent: Optional[int] = 2) -> Optional[str]:
    """Write `document` as UTF-8 JSON, indented by `indent` or on one line for None, to `path` whole
    at once, a file whose name opens with `prefix` written beside it and renamed over it, so a reader
    that finds `path` standing reads all of it; the line reporting a failure, opening with `named`,
    or None."""
    text = json.dumps(document, indent=indent, ensure_ascii=False) + "\n"
    try:
        handle, written = tempfile.mkstemp(prefix=prefix, dir=os.path.dirname(os.path.abspath(path)))
    except OSError as error:
        return f"{named} {path} could not be written: {error.strerror}"
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as stream:
            stream.write(text)
        os.replace(written, path)
    except OSError as error:
        try:
            os.unlink(written)
        except OSError:
            pass
        return f"{named} {path} could not be written: {error.strerror}"
    return None


def write_finished_file(path: str) -> Optional[str]:
    """Write the empty file a finished chain leaves at `path`; the line reporting a failure, or None."""
    try:
        with open(path, "w", encoding="utf-8"):
            pass
    except OSError as error:
        return f"The finished file {path} could not be written: {error.strerror}"
    return None


def line_skill(line: str) -> Optional[str]:
    """The name of the skill a line invokes, after `gurita:`, or None for a line invoking none."""
    found = SKILL_INVOCATION.search(line)
    return found.group(1) if found else None


def chain_stopped_at(lines: List[str], run_dir: str) -> Optional[int]:
    """The number of the recipe line a chain's report names as where it stopped or ended early, or
    None for a chain that ran all its lines, read as `report` reads the run's records."""
    records = read_verdicts(run_dir)
    if records and records[-1][1] == STOP:
        return records[-1][0]
    progress = read_progress(run_dir)
    if progress == END_MARK:
        return None
    if progress and progress.isdigit() and 1 <= int(progress) <= len(lines):
        return int(progress)
    return 1 if lines else None


def end_document(
    finished: bool, line: Optional[int] = None, total: Optional[int] = None, skill: Optional[str] = None
) -> Dict[str, object]:
    """The JSON object the end file holds."""
    return {
        "outcome": FINISHED_OUTCOME if finished else STOPPED_OUTCOME,
        "line": line,
        "total": total,
        "skill": skill,
    }


def with_ended_on(document: Dict[str, object], progress_file: Optional[str], ended_on: Optional[str]) -> Dict[str, object]:
    """The end file's object as the run writes it: for a run handed a progress file, a connected
    project's run, with `ended_on` beside the four fields, the line a stopped run ended on or None;
    for any other run, the four fields alone, as before the progress file was."""
    if progress_file is None:
        return document
    return {**document, ENDED_ON_FIELD: ended_on}


def reported_text(printed: List[str], *prefixes: str) -> Optional[str]:
    """The text after the first of `prefixes` that a line of `printed` opens with, the first such line
    taken; None when no line opens with one."""
    for line in printed:
        for prefix in prefixes:
            if line.startswith(prefix):
                return line[len(prefix) :]
    return None


def write_end_file(path: Optional[str], document: Dict[str, object]) -> List[str]:
    """Write the end file at `path` whole at once, a file written beside it and renamed over it, so
    a reader that finds it standing reads all of it; the line reporting a failure, as a list of at
    most one line, and nothing at all with no path."""
    if path is None:
        return []
    failure = write_whole(path, document, END_FILE_PREFIX, "The end file")
    return [] if failure is None else [failure]


def chain_end(lines: List[str], run_dir: str, finished: bool) -> Dict[str, object]:
    """The end file's object for a chain: for one that stopped or ended early, the recipe line its
    report names, the number of its lines, and that line's skill."""
    if finished:
        return end_document(True)
    number = chain_stopped_at(lines, run_dir)
    if number is None:
        return end_document(False)
    return end_document(False, number, len(lines), line_skill(lines[number - 1]))


def run_chain(
    lines: List[str],
    close_when_finished: bool = False,
    finished_file: Optional[str] = None,
    end_file: Optional[str] = None,
    progress_file: Optional[str] = None,
    remote: Optional[RemoteControl] = None,
    session_file: Optional[str] = None,
) -> int:
    """Run the chain's lines in one shell session and report how it ended. With `progress_file` the
    script writes that file as each line starts, and the end file holds, beside its four fields, the
    line a chain that stopped or ended early ended on, the text its report prints after
    `Run ended on: `; the terminal is shown the same either way. With `remote` each interactive line
    whose command is `claude` runs for Remote Control under its name, with the hook writing the remote
    session's id into its file. With `session_file` the script writes that file as each line starts and
    as the second run of one under a session id the runner chose does."""
    fixed_lines = FIXED_LINES_FILE
    if any(line_kind(line) == HEADLESS for line in lines):
        read_fixed_lines(fixed_lines)
    run_dir = tempfile.mkdtemp(prefix="gurita-run-")
    try:
        script = compose_script(
            lines,
            run_dir,
            fixed_lines,
            dict(os.environ),
            progress_file=progress_file,
            remote=remote,
            session_file=session_file,
        )
        process = subprocess.Popen(session_shell(dict(os.environ)) + ["-c", script])
        status = wait_for_shell(process)
        printed, finished = report(lines, run_dir, status)
        ended_on = None if finished else reported_text(printed, RUN_ENDED_ON)
        ended = with_ended_on(chain_end(lines, run_dir, finished), progress_file, ended_on)
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
    if finished and finished_file is not None:
        failure = write_finished_file(finished_file)
        if failure is not None:
            printed.append(failure)
    printed += write_end_file(end_file, ended)
    sys.stdout.write("\n" + "\n".join(printed) + "\n")
    sys.stdout.flush()
    close_or_wait(finished, close_when_finished)
    return 0 if finished else 1


def run_check(
    fixed_lines: str,
    output: str,
    verdicts: str,
    number: int,
    first_run: Optional[int] = None,
    alternatives_of: Optional[str] = None,
) -> int:
    """The check step: record the verdict on one headless line's print; exit 1 to stop the chain.

    With `first_run`, the exit status the `tee` group of the line's first run ended with, a
    stopping print is recorded as retried and the step exits with `RETRY_STATUS`, on which the
    composed script runs the line once more, unless that status says an interrupt ended the line,
    which stops the chain as a line's second run does. With `alternatives_of`, the mission path an
    alternatives pass names, a print ending on a success or no-op line stops all the same while an
    open question of that mission holds no alternative, the gap recorded as the line read."""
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
    if goes_on and alternatives_of is not None:
        gap = alternatives_gap(alternatives_of)
        if gap is not None:
            goes_on, line = False, gap
    if goes_on:
        outcome, status = CONTINUE, 0
    elif first_run is None or first_run == INTERRUPTED_STATUS:
        outcome, status = STOP, 1
    else:
        outcome, status = RETRY, RETRY_STATUS
    with open(verdicts, "a", encoding="utf-8") as handle:
        handle.write(f"{number}\t{outcome}\t{line or ''}\n")
    return status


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


def retry_line(chosen: Assignment, session_id: str, last_message: str) -> str:
    """The headless line of a stopped task's one retry: the same session reopened by its id with the
    prompt to carry on, under the task's harness, model, and effort and the permission flag its
    first line carries, every value shell-quoted, and printing as that first line prints, so the
    run reads it the same way: `claude -p PROMPT --resume ID`, `agy -p PROMPT --conversation ID`
    with `--output-format stream-json`, and `codex exec resume ID PROMPT` with `--json` and `-o`
    naming `last_message`, the run-local file Codex writes the retry's last message to."""
    prompt = shlex.quote(RETRY_PROMPT)
    reopened = shlex.quote(session_id)
    model = shlex.quote(chosen.model)
    if chosen.harness == CODEX:
        effort = shlex.quote("model_reasoning_effort=" + chosen.effort)
        return (
            f"codex exec resume {reopened} {prompt} --dangerously-bypass-approvals-and-sandbox"
            f" -m {model} -c {effort} --json -o {shlex.quote(last_message)}"
        )
    flags = f"--dangerously-skip-permissions --model {model} --effort {shlex.quote(chosen.effort)}"
    if chosen.harness == ANTIGRAVITY:
        return f"agy -p {prompt} --conversation {reopened} {flags} --output-format stream-json"
    return f"claude -p {prompt} --resume {reopened} {flags}"


def new_session_id() -> str:
    """A fresh id the runner chooses for a Claude Code session: a random UUID."""
    return str(uuid.uuid4())


def session_values(mission: str, title: str, chosen: Assignment, started: int) -> Dict[str, str]:
    """The variables a task's session holds from its start: the mission path and the task title
    its line references, and the record the plugin's commit tool writes into each commit, the
    moment `started` the run reached the task in, whole seconds since the Unix epoch, among it."""
    return {
        "GURITA_PATH": mission,
        "GURITA_TASK_TITLE": title,
        "GURITA_HARNESS": chosen.harness,
        "GURITA_MODEL": chosen.model,
        "GURITA_EFFORT": chosen.effort,
        "GURITA_SOURCE": chosen.source,
        STARTED_VARIABLE: str(started),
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
    completed, the id the session can be reopened by, None when it left none, whether an
    interrupt of the run's terminal ended it, and whether its message holds a fixed line, which
    a session that ends on none, an empty print included, does not."""

    printed: List[str]
    completed: bool
    session_id: Optional[str]
    interrupted: bool = False
    on_fixed_line: bool = False

    @property
    def ended_on(self) -> Optional[str]:
        """The line the session is reported as having ended on, the text its first reported line
        gives after `Task session ended on: ` or `Headless retry ended on: `, or, for a session
        that ended early, that line whole, as the terminal prints it; None when nothing is
        reported."""
        if not self.printed:
            return None
        return reported_text(self.printed[:1], SESSION_ENDED_ON, RETRY_ENDED_ON) or self.printed[0]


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
    line read, the no-op line included, the task has stopped, a session that ended on no fixed line
    being first resumed once headless and any other reopened for the person."""
    return ran_to_end and read == TASK_COMPLETED


def task_report(left: SessionPrint, read: Optional[str], session_id: Optional[str]) -> List[str]:
    """What a task's session is reported as having ended on, and the id it left."""
    if left.ran_to_end:
        ended = f"{SESSION_ENDED_ON}{read if read else NOTHING_PRINTED}"
    else:
        ended = f"Task session ended early, its shell exiting with status {left.status}"
    return [ended, f"Task session id: {session_id if session_id else 'none left'}"]


def read_task_end(harness: str, left: SessionPrint, chosen_id: Optional[str], fixed: Dict[str, str]) -> TaskEnd:
    """What the run reads from what a task's session left: the line its fixed-line check reads
    from the harness's message, and the session's id, on Claude Code the one the runner chose
    and on Antigravity and Codex the one the print's first event names."""
    message = session_message(harness, left)
    _, read = verdict(message, fixed)
    session_id = chosen_id if harness == CLAUDE else printed_session_id(harness, left.output)
    completed = task_completed(left.ran_to_end, read)
    on_fixed_line = fixed_line(message, fixed) is not None
    return TaskEnd(task_report(left, read, session_id), completed, session_id, left.interrupted, on_fixed_line)


def ended_by_interrupt(status: int, line_status: Optional[str], caught: bool) -> bool:
    """Whether an interrupt of the run's terminal ended a task's headless session: it reached the
    runner while it waited (`caught`), as it does when the session shell runs with no job control;
    the session's shell exited on it, its status 130 or the signal itself, as zsh ends its script
    on a job the interrupt ended; or the line's status the script recorded is 130, its `tee` ended
    by the interrupt, as bash and sh go on to the script's end after it."""
    if caught or status in (INTERRUPTED_STATUS, -signal.SIGINT):
        return True
    return line_status is not None and line_status.strip() == str(INTERRUPTED_STATUS)


def run_task_session(line: str, values: Dict[str, str], run_dir: str, kept: Optional[str] = None) -> SessionPrint:
    """Run one task's headless line, its first session's or its headless retry's, in a fresh shell
    session holding `values` in its environment from its start, a `GURITA_RESUME` the runner was
    started with left out so the session holds one only when `values` gives it, as a retry's do,
    its print teed unchanged to the terminal and to a file in `run_dir`, and appended to `kept` as
    well when given, waiting on it with no limit for as long as it stands; what the session left in
    `run_dir`, and whether an interrupt of the run's terminal ended it."""
    environ = dict(os.environ)
    environ.pop(RESUME_VARIABLE, None)
    environ.update(values)
    script = compose_script([line], run_dir, FIXED_LINES_FILE, environ, checked=False, kept=kept)
    process = subprocess.Popen(session_shell(environ) + ["-c", script], env=environ)
    status, caught = wait_noting_interrupts(process)
    return SessionPrint(
        status,
        read_progress(run_dir) == END_MARK,
        read_text(print_file(run_dir, 1)) or "",
        read_text(os.path.join(run_dir, LAST_MESSAGE_FILE)),
        ended_by_interrupt(status, read_text(os.path.join(run_dir, LINE_STATUS_FILE)), caught),
    )


class SessionFile:
    """The session file a task run was handed with `--session-file`, or none: each time a task's
    session id is known the whole file is written afresh, at once, holding every session the run
    has reported, each with the moment the run reached its task, in the order reported, a task
    reported again taking the place of its earlier entry at the end. While a stopped task's session is
    reopened for the person the file holds that task too, as `reopened`, from `reopen` to
    `take_back_reopened`. The line reporting a failure, or None, is what each of the three gives back."""

    def __init__(self, path: Optional[str]) -> None:
        self.path = path
        self.sessions: List[Dict[str, object]] = []
        self.reopened: Optional[Dict[str, object]] = None
        self.lock = threading.Lock()

    def report(self, title: str, harness: str, session_id: str, started: int) -> Optional[str]:
        if self.path is None:
            return None
        with self.lock:
            self.sessions = [each for each in self.sessions if each["title"] != title]
            self.sessions.append({"title": title, "harness": harness, "session_id": session_id, "started": started})
            return self.write()

    def reopen(self, title: str, harness: str, ended_on: Optional[str]) -> Optional[str]:
        """Name the task whose session is about to be reopened for the person."""
        with self.lock:
            self.reopened = reopened_document(title, harness, ended_on)
            return self.write()

    def take_back_reopened(self) -> Optional[str]:
        """Name no reopened task any more, the one named having ended."""
        with self.lock:
            self.reopened = None
            return self.write()

    def write(self) -> Optional[str]:
        """Write the whole file afresh, when the run was handed one, `lock` being held."""
        if self.path is None:
            return None
        document: Dict[str, object] = {"sessions": self.sessions}
        if self.reopened is not None:
            document["reopened"] = self.reopened
        return write_whole(self.path, document, SESSION_FILE_PREFIX, "The session file")


class KeptPrints:
    """The print directory a task run was handed with `--print-dir`, or none: each Antigravity task
    session's headless print, its one headless retry's included, is teed there besides its run-local
    file, so it outlives the session and the run, one file per session, `<conversation_id>.jsonl`.
    The first session's print is teed to a fresh file opening on a dot, the id not yet known, and that
    file is renamed to the id's name as soon as the print's first event names it, the `tee` writing
    on into it; the retry's print is appended to the file of the id it reopens. The runner never
    removes a kept print, but a fresh file whose session left no id is taken away, nothing being able
    to find it. Each method that can fail gives back the one line reporting the failure, or None, and
    the run goes on, the print then not kept."""

    def __init__(self, directory: Optional[str]) -> None:
        self.directory = directory

    def start(self) -> Tuple[Optional[str], Optional[str]]:
        """A fresh file, standing and empty, for the print of a session whose id is not yet known, the
        directory made when it does not stand, and the line reporting a failure; no file and no failure
        when no directory was handed."""
        if self.directory is None:
            return None, None
        try:
            os.makedirs(self.directory, exist_ok=True)
            handle, path = tempfile.mkstemp(prefix=KEPT_PRINT_PREFIX, suffix=KEPT_PRINT_SUFFIX, dir=self.directory)
            os.close(handle)
        except OSError:
            return None, f"The print directory {self.directory} could not be written, so this print is not kept."
        return path, None

    def path_of(self, session_id: str) -> Optional[str]:
        """The kept print of the session `session_id`, None when no directory was handed or the id is
        not one plain file name."""
        if self.directory is None or PLAIN_FILE_NAME.fullmatch(session_id) is None:
            return None
        return os.path.join(self.directory, f"{session_id}{KEPT_PRINT_SUFFIX}")

    def name(self, started: str, session_id: str) -> Optional[str]:
        """Rename the fresh file `started` to the kept print of `session_id`; a file that cannot be so
        named is taken away and the failure reported."""
        named = self.path_of(session_id)
        try:
            if named is None:
                raise OSError(session_id)
            os.replace(started, named)
        except OSError:
            self.drop(started)
            return f"The print of session {session_id} could not be kept in {self.directory}."
        return None

    @staticmethod
    def drop(started: str) -> None:
        """Take away the fresh file `started`, whose session left no id it could be named by."""
        try:
            os.remove(started)
        except OSError:
            pass


def watch_printed_id(harness: str, output: str, found: Callable[[str], None]) -> Callable[[], None]:
    """Look at the print file `output` of an Antigravity or Codex session every `ID_POLL_SECONDS`,
    in a thread of its own, until its first event names the session's id, then call `found` with it
    once and look no more; the function given back stops the looking, waiting for it to end."""
    stopped = threading.Event()

    def look() -> None:
        while not stopped.is_set():
            session_id = printed_session_id(harness, read_text(output) or "")
            if session_id is not None:
                found(session_id)
                return
            stopped.wait(ID_POLL_SECONDS)

    watcher = threading.Thread(target=look, name="gurita-session-id", daemon=True)
    watcher.start()

    def stop() -> None:
        stopped.set()
        watcher.join()

    return stop


def run_task(
    mission: str,
    title: str,
    chosen: Assignment,
    started: int,
    fixed: Dict[str, str],
    sessions: Optional[SessionFile] = None,
    prints: Optional[KeptPrints] = None,
) -> TaskEnd:
    """Run one task's headless session under its assignment, in a run directory of its own that is
    removed once the session has ended, its environment holding `started`, the moment the run
    reached the task, and read what the session left. The session's id is reported to `sessions`,
    with that moment, as soon as it is known: on Claude Code when the runner has chosen it, before the
    session starts, and on Antigravity and Codex when the print's first event names it while the
    session runs, or, read only once the session has ended, then. An Antigravity session's print is
    kept in the directory of `prints` as well, teed to a fresh file there that is renamed to the id's
    name as soon as the id is known, before it is reported. A session file that cannot be written, or
    a print that cannot be kept, is reported in one line once the session has ended, and the run goes
    on."""
    sessions = sessions if sessions is not None else SessionFile(None)
    prints = prints if prints is not None else KeptPrints(None)
    failures: List[str] = []
    reported: List[str] = []
    kept: Optional[str] = None
    if chosen.harness == ANTIGRAVITY:
        kept, failure = prints.start()
        if failure is not None:
            failures.append(failure)

    def found(session_id: str) -> None:
        reported.append(session_id)
        if kept is not None:
            failure = prints.name(kept, session_id)
            if failure is not None:
                failures.append(failure)
        failure = sessions.report(title, chosen.harness, session_id, started)
        if failure is not None:
            failures.append(failure)

    chosen_id = new_session_id() if chosen.harness == CLAUDE else None
    if chosen_id is not None:
        found(chosen_id)
        say(failures)
        failures.clear()
    run_dir = tempfile.mkdtemp(prefix="gurita-task-")
    try:
        line = task_line(chosen, chosen_id, os.path.join(run_dir, LAST_MESSAGE_FILE))
        watching = chosen_id is None and (sessions.path is not None or kept is not None)
        stop = watch_printed_id(chosen.harness, print_file(run_dir, 1), found) if watching else None
        try:
            left = run_task_session(line, session_values(mission, title, chosen, started), run_dir, kept)
        finally:
            if stop is not None:
                stop()
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
    end = read_task_end(chosen.harness, left, chosen_id, fixed)
    if not reported and end.session_id is not None:
        found(end.session_id)
    elif not reported and kept is not None:
        prints.drop(kept)
    say(failures)
    return end


def retry_notice(session_id: str) -> List[str]:
    """What the run prints before the one headless retry of a session that ended on no fixed line."""
    return [f"No fixed line was read, so the session is resumed once headless by its id: {session_id}"]


def retry_report(left: SessionPrint, read: Optional[str]) -> List[str]:
    """What a task's headless retry is reported as having ended on."""
    if left.ran_to_end:
        return [f"{RETRY_ENDED_ON}{read if read else NOTHING_PRINTED}"]
    return [f"Headless retry ended early, its shell exiting with status {left.status}"]


def retry_task(
    mission: str,
    title: str,
    chosen: Assignment,
    session_id: str,
    started: int,
    fixed: Dict[str, str],
    prints: Optional[KeptPrints] = None,
) -> TaskEnd:
    """Resume once headless a stopped task's session that ended on no fixed line, right away, by the id
    it left and under the same harness, model, and effort, in a fresh shell session started as the
    task's first one is, in a run directory of its own removed once the session has ended, its
    environment holding the task's record, `started` among it, with the resume marked as headless;
    and read what it left
    as the first session's print is read. An Antigravity retry's print is appended to the kept print
    of `session_id` in the directory of `prints`, beneath the first session's. The session it reopened
    keeps `session_id`, whatever id its print names, so a retry that failed at run time and named none
    can still be reopened for the person."""
    values = session_values(mission, title, chosen, started)
    values[RESUME_VARIABLE] = BY_HEADLESS
    kept = prints.path_of(session_id) if prints is not None and chosen.harness == ANTIGRAVITY else None
    run_dir = tempfile.mkdtemp(prefix="gurita-retry-")
    try:
        line = retry_line(chosen, session_id, os.path.join(run_dir, LAST_MESSAGE_FILE))
        left = run_task_session(line, values, run_dir, kept)
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
    message = session_message(chosen.harness, left)
    _, read = verdict(message, fixed)
    completed = task_completed(left.ran_to_end, read)
    on_fixed_line = fixed_line(message, fixed) is not None
    return TaskEnd(retry_report(left, read), completed, session_id, left.interrupted, on_fixed_line)


def turn_end_settings(id_file: Optional[str] = None) -> str:
    """The `--settings` JSON a Claude Code resume line carries, for that one session alone, so
    nothing in the person's configuration changes: one `Stop` hook, run at the end of each turn,
    whose command only appends a line to the marker file. Given `id_file`, on a connected project's
    run, the same JSON also carries the id hook (see `remote_id_hooks`), its `Stop` holding the
    turn-end hook's group first and the id hook's group after it."""
    turn_end = {"hooks": [{"type": "command", "command": TURN_MARK_COMMAND}]}
    if id_file is None:
        return json.dumps({"hooks": {"Stop": [turn_end]}}, separators=(",", ":"))
    hooks = remote_id_hooks(id_file)
    hooks["Stop"] = [turn_end, *hooks["Stop"]]
    return json.dumps({"hooks": hooks}, separators=(",", ":"))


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


def resume_line(
    chosen: Assignment, session_id: str, hook_dir: Optional[str] = None, remote: Optional[RemoteControl] = None
) -> str:
    """The interactive line that reopens a task's session by its id, under the task's model and
    effort so the record its commits carry stays true and with the permission flag its headless
    line carries, every value shell-quoted: `claude --resume ID --dangerously-skip-permissions
    --model MODEL --effort EFFORT --settings JSON`, its `--settings` carrying the session's
    end-of-turn hook, `agy --conversation ID --dangerously-skip-permissions --model MODEL --effort
    EFFORT --add-dir DIR`, its `--add-dir` adding `hook_dir`, the directory whose hooks file carries
    the session's end-of-turn hook, or `codex resume ID --dangerously-bypass-approvals-and-sandbox
    -m MODEL -c model_reasoning_effort=EFFORT -c NOTIFY`, its second `-c` setting the session's
    end-of-turn `notify` program, with no `--dangerously-bypass-hook-trust`. With `remote`, on a
    connected project's run, the Claude Code line carries `--remote-control NAME` before its
    `--settings`, whose one JSON then holds the id hook beside the end-of-turn hook
    (`turn_end_settings`); the Antigravity and Codex lines are the same with it or without it."""
    head = (
        f"{RESUME_LINE_HEADS[chosen.harness]} {shlex.quote(session_id)}"
        f" {RESUME_BYPASS_FLAGS[chosen.harness]}"
    )
    model = shlex.quote(chosen.model)
    if chosen.harness == CODEX:
        effort = shlex.quote("model_reasoning_effort=" + chosen.effort)
        return f"{head} -m {model} -c {effort} -c {shlex.quote(turn_end_notify())}"
    line = f"{head} --model {model} --effort {shlex.quote(chosen.effort)}"
    if chosen.harness == CLAUDE:
        if remote is None:
            return f"{line} --settings {shlex.quote(turn_end_settings())}"
        return (
            f"{line} {REMOTE_CONTROL_FLAG} {shlex.quote(remote.name)}"
            f" --settings {shlex.quote(turn_end_settings(remote.id_file))}"
        )
    if hook_dir is None:
        raise ValueError("an Antigravity resume line needs the directory its hook is read from")
    return f"{line} --add-dir {shlex.quote(hook_dir)}"


def lead_foreground_group() -> None:
    """Run in a reopened session's process before its shell starts: put it at the head of a process
    group of its own and make that group the foreground one of the run's terminal, where it has one.
    The shell, finding itself leading its group, keeps it, and so does the session that replaces it."""
    os.setpgid(0, 0)
    give_terminal(os.getpgrp())


def give_terminal(group: int) -> None:
    """Make process group `group` the foreground group of the run's terminal, reached by its own name
    so a redirected standard input changes nothing; a run with no terminal is passed over."""
    try:
        fd = os.open(CONTROLLING_TERMINAL, os.O_RDWR | os.O_NOCTTY)
    except OSError:
        return
    try:
        make_foreground(fd, group)
    finally:
        os.close(fd)


def start_resumed_session(
    line: str, values: Dict[str, str], own_group: bool = False
) -> "subprocess.Popen[bytes]":
    """Start a task's session reopened interactively: its resume line run as a foreground child of
    the run's own terminal, in a fresh shell session started as a chain's is and holding `values` in
    its environment from its start, nothing teed, as a chain runs an interactive line. After the
    line's step marker the shell replaces itself with the line (`exec`), so the process started is
    the CLI instance itself, the one the runner closes; the process, left running. An interactive
    shell hands that instance back the process group it was itself started in, the runner's, which
    the runner cannot signal without ending the run, so with `own_group` the session is started at the
    head of a group of its own, its id the process's, in the terminal's foreground
    (`lead_foreground_group`), and ignores SIGTSTP, which does nothing in the runner's group either: a
    session Ctrl+Z stopped in a group of its own would have no shell to continue it, hanging the run.
    A plain `/bin/sh`, replaced by the line in its turn, sets that, an interactive shell refusing to."""
    environ = dict(os.environ)
    environ.update(values)
    run = line
    if own_group:
        run = f"{FALLBACK_SHELL} -c " + shlex.quote(f"trap '' TSTP; exec {line}")
    script = f"printf '%s\\n' {shlex.quote(step_marker(1, 1, line, environ))}\nexec {run}\n"
    started_by = {"preexec_fn": lead_foreground_group} if own_group else {}
    return subprocess.Popen(session_shell(environ) + ["-c", script], env=environ, **started_by)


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


def signal_group(group: int, number: int) -> None:
    """Send signal `number` to process group `group`; a group already gone is passed over."""
    try:
        os.killpg(group, number)
    except OSError:
        pass


def group_stands(group: int) -> bool:
    """Whether a process of `group` still stands."""
    try:
        os.killpg(group, 0)
    except ProcessLookupError:
        return False
    except OSError:
        return True
    return True


def take_back_request(path: str) -> bool:
    """Remove an end-session request file, so each request ends at most one session; whether the file
    is gone, False when it stands and cannot be removed."""
    try:
        os.remove(path)
    except FileNotFoundError:
        return True
    except OSError:
        return False
    return True


def end_session_group(process: "subprocess.Popen[bytes]") -> None:
    """End a reopened session started at the head of its own process group (`start_resumed_session`):
    send that group SIGTERM and, when a process of it still stands CLOSE_GRACE_SECONDS later, SIGKILL.
    The session's own exit is left to the caller's wait."""
    group = process.pid
    deadline = time.monotonic() + CLOSE_GRACE_SECONDS
    signal_group(group, signal.SIGTERM)
    while time.monotonic() < deadline:
        # The session's process is waited on first, since one that exited unwaited still counts as standing.
        if wait_up_to(process, END_GROUP_POLL_SECONDS) is not None:
            if not group_stands(group):
                return
            time.sleep(END_GROUP_POLL_SECONDS)
    signal_group(group, signal.SIGKILL)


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
    request: Optional[str] = None,
) -> ResumeEnd:
    """Wait on a reopened session to the end of each of its turns, not only to its exit: each time
    its end-of-turn sign has marked another turn end in `marker`, on Codex a line naming
    `thread_id`, the thread the session was resumed by, ask `completed` whether the task now reads
    as completed and, when it does, close the session at once. A session that exits first, by the
    person leaving it or with no marker ever written or matching, is waited on with no limit until
    its process has exited, an interrupt meant for the session never ending the wait. With `request`,
    the end-session request file of a session started in a process group of its own, that file is
    looked for at each look at `marker`: found standing, it is removed and the session's group is
    ended (`end_session_group`), once, the session then read as one the person left."""
    seen = 0
    while True:
        status = wait_up_to(process, TURN_POLL_SECONDS)
        if status is not None:
            return ResumeEnd(False, status, process.pid)
        try:
            if request is not None and os.path.exists(request):
                take_back_request(request)
                request = None
                end_session_group(process)
                continue
            ended = turn_ends(marker, thread_id)
            if ended > seen and completed():
                break
            seen = max(seen, ended)
        except KeyboardInterrupt:
            continue
    return ResumeEnd(True, close_session(process), process.pid)


def resume_task(
    mission: str,
    title: str,
    chosen: Assignment,
    session_id: str,
    started: int,
    completed: Callable[[], bool],
    remote: Optional[RemoteControl] = None,
    request: Optional[str] = None,
) -> ResumeEnd:
    """Reopen a stopped task's session for the person, in a run directory of its own outside the
    project that is removed once the session has ended, its environment holding the task's record,
    `started` among it, with the resume marked as the person's and naming the marker file, in that
    directory, the session's end-of-turn hook or program appends to, an Antigravity session's hook
    read from the directory written for it there; wait on it to the end of each turn, a Codex
    session's turn ending only at a line naming `session_id`, the thread it was resumed by, closing
    it at the end of the turn after which `completed` reads the task as completed, and otherwise
    until its process has exited. With `remote`, on a connected project's run, a Claude Code session
    is reopened for Remote Control (see `resume_line`), and once it has ended the id file is
    removed, so it names only a session still open and the next reopened session's id is written
    afresh. With `request`, the end-session request file of a Claude Code session, the session is
    started in a process group of its own and ended when that file stands (see
    `watch_resumed_session`), the terminal taken back once it has ended; with none it is started in
    the runner's group and nothing is looked for."""
    values = session_values(mission, title, chosen, started)
    values[RESUME_VARIABLE] = BY_PERSON
    run_dir = tempfile.mkdtemp(prefix="gurita-resume-")
    marker = os.path.join(run_dir, TURN_MARKER_FILE)
    values[TURN_MARKER_VARIABLE] = marker
    thread_id = session_id if chosen.harness == CODEX else None
    try:
        hook_dir = write_turn_hook(run_dir) if chosen.harness == ANTIGRAVITY else None
        line = resume_line(chosen, session_id, hook_dir, remote)
        if request is None:
            return watch_resumed_session(start_resumed_session(line, values), marker, completed, thread_id)
        try:
            process = start_resumed_session(line, values, own_group=True)
            return watch_resumed_session(process, marker, completed, thread_id, request)
        finally:
            give_terminal(os.getpgrp())
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
        if remote is not None and chosen.harness == CLAUDE:
            take_back_id_file(remote.id_file)


def request_to_look_for(end_session_file: Optional[str], chosen: Assignment) -> Optional[str]:
    """The end-session request file to look for while the session of a task run by `chosen`, about to
    be reopened for the person, is open: the file the run was handed, for a Claude Code session, one
    already standing, meant for a session that has ended, removed first; None with no file handed, on
    Antigravity and Codex, and when the one standing cannot be removed, so it ends no later session."""
    if end_session_file is None or chosen.harness != CLAUDE or not take_back_request(end_session_file):
        return None
    return end_session_file


def take_back_id_file(id_file: str) -> None:
    """Remove the id file a reopened Claude Code session's id hook wrote, once that session has
    ended; one that was never written, or cannot be removed, changes nothing the terminal shows."""
    try:
        os.remove(id_file)
    except OSError:
        pass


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


def pause_requested(pause_file: Optional[str]) -> bool:
    """Whether a pause of the task run is requested as it is about to start a task: whether a file
    stands at the pause-request path it was handed, read afresh at each check and never written or
    removed by the run, so a request withdrawn before the check counts for nothing; never, with no
    path handed."""
    return pause_file is not None and os.path.exists(pause_file)


def paused_ending(title: str) -> str:
    """The line a task run paused on request ends on, naming the task it did not start."""
    return f"Loop paused on request before task: {title}"


def say(lines: List[str]) -> None:
    """Print `lines` to the terminal, nothing when there are none."""
    if not lines:
        return
    sys.stdout.write("\n".join(lines) + "\n")
    sys.stdout.flush()


def wall_clock() -> float:
    """The wall clock the task run takes each task's time and its own by, seconds since the Unix
    epoch."""
    return time.time()


def whole_seconds(moment: float) -> int:
    """A moment of the wall clock in whole seconds since the Unix epoch, its fraction dropped."""
    return int(moment)


def shown_duration(seconds: int) -> str:
    """A time in whole seconds as the run shows it: `34s`, `12m 34s`, or `1h 2m 3s`."""
    seconds = max(0, seconds)
    hours, rest = divmod(seconds, 3600)
    minutes, seconds = divmod(rest, 60)
    if hours:
        return f"{hours}h {minutes}m {seconds}s"
    if minutes:
        return f"{minutes}m {seconds}s"
    return f"{seconds}s"


def elapsed_since(started: int) -> int:
    """The whole seconds the wall clock has run since `started`, none when it reads earlier."""
    return max(0, whole_seconds(wall_clock()) - started)


def started_line(started: int) -> str:
    """The line beneath `Task: <title>` naming the moment the run reached the task, in the local
    time and its offset from UTC."""
    shown = datetime.fromtimestamp(started, timezone.utc).astimezone().strftime("%Y-%m-%d %H:%M:%S %z")
    return f"Task started: {shown}"


def took_line(started: int) -> str:
    """The line printed when a task ends for the run, completed or stopped: the wall-clock time
    from the moment the run reached it, its headless retry and its interactive resume included."""
    return f"Task took {shown_duration(elapsed_since(started))}"


def run_took_line(started: int) -> str:
    """The line beneath `Tasks completed: N` naming the whole run's wall-clock time."""
    return f"Run took {shown_duration(elapsed_since(started))}"


def reopened_document(title: str, harness: str, ended_on: Optional[str]) -> Dict[str, object]:
    """The JSON object a task run's progress file holds, and its session file as `reopened`, while a
    stopped task's session is reopened for the person: the task's title, its harness, and the line its
    last headless session is reported as having ended on, the end file's `ended_on` for a run stopped
    at it, or None."""
    return {"title": title, "harness": harness, ENDED_ON_FIELD: ended_on}


def write_reopened(progress_file: Optional[str], title: str, harness: str, ended_on: Optional[str]) -> None:
    """Write the task run's progress file, when it was handed one, whole at once as a stopped task's
    session is reopened for the person, a file whose name opens with `PROGRESS_FILE_PREFIX` written
    beside it and renamed over it; one that cannot be written changes nothing the terminal shows."""
    if progress_file is not None:
        write_whole(progress_file, reopened_document(title, harness, ended_on), PROGRESS_FILE_PREFIX, "", None)


def take_back_reopened(progress_file: Optional[str]) -> None:
    """Remove the task run's progress file, when it was handed one, as the task whose session was
    reopened for the person ends; one that cannot be removed, or stands no longer, changes nothing
    the terminal shows."""
    if progress_file is None:
        return
    try:
        os.remove(progress_file)
    except OSError:
        pass


class TaskStop(NamedTuple):
    """How a task stopped the run: the lines the run ends on, and the line the task's last headless
    session, its first one or its headless retry, is reported as having ended on, the line an end
    file names for a run handed a progress file."""

    ending: List[str]
    ended_on: Optional[str]


def carry_out_task(
    mission: str,
    title: str,
    chosen: Assignment,
    started: int,
    reached: Optional[str],
    fixed: Dict[str, str],
    sessions: SessionFile,
    prints: KeptPrints,
    progress_file: Optional[str] = None,
    remote: Optional[RemoteControl] = None,
    end_session_file: Optional[str] = None,
) -> Optional[TaskStop]:
    """Carry one reached task to its end for the run, its headless session, its one headless retry,
    and its interactive resume, every session holding `started`, the moment the run reached it, and
    the task judged against `reached`, the HEAD recorded then; how the task stopped the run, None
    when the task completed. From the moment its session is reopened for the person until the task
    ends, the session file of `sessions` names the task, its harness, and the line its session ended
    on, and with `progress_file` that file stands, naming the same. With `remote` a Claude Code
    session reopened for the person is reopened for Remote Control too, and with `end_session_file`
    it is ended when that request file stands, the task then judged as when the person leaves the
    session (see `resume_task`)."""
    end = run_task(mission, title, chosen, started, fixed, sessions, prints)
    say(end.printed)
    if not end.completed and end.session_id is None:
        ending = [f"Loop stopped after task: {title}", f"It did not end on {TASK_COMPLETED}", no_id_notice(chosen)]
        return TaskStop(ending, end.ended_on)
    if not end.completed and not end.interrupted and not end.on_fixed_line:
        say(retry_notice(end.session_id))
        end = retry_task(mission, title, chosen, end.session_id, started, fixed, prints)
        say(end.printed)
    if end.completed:
        return None
    if end.interrupted:
        opened, answered = ask_after_interrupt(title)
        say([answered])
        if not opened:
            ending = [
                f"Loop stopped after task: {title}",
                "Its session was interrupted, and the run was stopped at the question.",
            ]
            return TaskStop(ending, end.ended_on)
    say(reopened_notice(title, end.session_id))
    completed_now = partial(completion_committed, reached, title)
    # Settled before either file names the session, so no request made for this one is removed.
    request = request_to_look_for(end_session_file, chosen)
    failure = sessions.reopen(title, chosen.harness, end.ended_on)
    say([failure] if failure is not None else [])
    write_reopened(progress_file, title, chosen.harness, end.ended_on)
    try:
        resumed = resume_task(mission, title, chosen, end.session_id, started, completed_now, remote, request)
        say(resumed_report(chosen, end.session_id, resumed))
        if not resumed.closed and not completed_now():
            ending = [
                f"Loop stopped after task: {title}",
                f"No commit {COMPLETION_SUBJECT}{title} was made after the run reached it.",
            ]
            return TaskStop(ending, end.ended_on)
        say([f"Task completed by the commit: {COMPLETION_SUBJECT}{title}"])
        return None
    finally:
        take_back_reopened(progress_file)
        failure = sessions.take_back_reopened()
        say([failure] if failure is not None else [])


def run_loop(
    mission: str,
    tasks: List[List[str]],
    defaults: List[List[str]],
    close_when_finished: bool = False,
    notices: Optional[List[str]] = None,
    pause_file: Optional[str] = None,
    session_file: Optional[str] = None,
    print_dir: Optional[str] = None,
    end_file: Optional[str] = None,
    progress_file: Optional[str] = None,
    remote: Optional[RemoteControl] = None,
    end_session_file: Optional[str] = None,
) -> int:
    """Run the mission's remaining tasks one session each and report how the run ended. With
    `progress_file` the end file holds, beside its four fields, the line the task that stopped the
    run had its last headless session end on, None for any other end, and the progress file stands
    while a stopped task's session is reopened for the person (see `carry_out_task`); the terminal
    is shown the same either way. With `remote` each Claude Code session reopened for the person
    runs for Remote Control under its name, with the hook writing the remote session's id into its
    file (see `resume_task`); every headless session is the same either way. With `end_session_file`
    such a session is ended when that request file stands, the run going on as when the person leaves
    it; with none nothing is looked for."""
    run_started = whole_seconds(wall_clock())
    handed = handed_assignments(tasks)
    default = handed_default(defaults)
    fixed = read_fixed_lines(FIXED_LINES_FILE)
    sessions = SessionFile(session_file)
    prints = KeptPrints(print_dir)
    completed = 0
    finished = False
    paused = False
    ended_on: Optional[str] = None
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
        if pause_requested(pause_file):
            ending = [paused_ending(title)]
            paused = True
            break
        chosen = choose_assignment(handed, default, title)
        if chosen is None:
            say(["", f"Task: {title}", describe_assignment(chosen)])
            ending = [f"Loop stopped before running task: {title}", "It has no assignment."]
            break
        started = whole_seconds(wall_clock())
        reached = current_head()
        say(["", f"Task: {title}", started_line(started), describe_assignment(chosen)])
        stopped = carry_out_task(
            mission, title, chosen, started, reached, fixed, sessions, prints, progress_file, remote, end_session_file
        )
        say([took_line(started)])
        if stopped is not None:
            ending, ended_on = stopped
            break
        completed += 1
    failure = write_end_file(end_file, with_ended_on(end_document(finished), progress_file, ended_on))
    say(["", *ending, f"Tasks completed: {completed}", run_took_line(run_started), *(notices or []), *failure])
    close_or_wait(finished or paused, close_when_finished)
    return 0 if finished else 1


def handed_titles(titles: List[str]) -> List[str]:
    """The remaining tasks' titles the `--title` options hand, outer whitespace stripped, in the
    order handed; a blank title or one handed twice is refused."""
    handed: List[str] = []
    for title in titles:
        stripped = title.strip()
        if not stripped:
            raise RunnerError("a handed task title is blank")
        if stripped in handed:
            raise RunnerError(f'the task "{stripped}" is handed twice')
        handed.append(stripped)
    return handed


def handed_lists(
    harnesses: List[str], models: List[List[str]], efforts: List[List[str]]
) -> Dict[str, Tuple[List[str], List[str]]]:
    """Each enabled harness the `--harness` options hand, mapped to its model list and its effort
    list, filled from the `--model` and `--effort` groups in the order handed; a harness outside
    the three or handed twice, and a blank value or one handed for a harness no `--harness`
    hands, is refused."""
    lists: Dict[str, Tuple[List[str], List[str]]] = {}
    for harness in harnesses:
        if harness not in TASK_HARNESSES:
            raise RunnerError(f'the harness "{harness}" is not one of {", ".join(TASK_HARNESSES)}')
        if harness in lists:
            raise RunnerError(f'the harness "{harness}" is handed twice')
        lists[harness] = ([], [])
    for kind, index, groups in (("model", 0, models), ("effort", 1, efforts)):
        for harness, value in groups:
            if harness not in lists:
                raise RunnerError(f'the {kind} "{value}" is handed for "{harness}", a harness no --harness hands')
            if not value.strip():
                raise RunnerError(f'a blank {kind} is handed for "{harness}"')
            if value not in lists[harness][index]:
                lists[harness][index].append(value)
    return lists


class AssignPrint(NamedTuple):
    """What the assigning line's session left once its shell exited: the shell's exit status, the
    line's own exit status as its script recorded it, None when it recorded none, and the line's
    print as the run-local file holds it, the same bytes the terminal was shown."""

    status: int
    line_status: Optional[str]
    output: str


def assign_script(line: str, run_dir: str, values: Optional[Dict[str, str]] = None) -> str:
    """The script the assigning line runs as: its step marker, its session-variable references
    shown as their values in `values`, then the line in a group whose output goes through `tee` to
    the terminal and to the run-local print file, the line's own exit status recorded inside the
    group, so a line that failed is told from one that ran to its end whatever `tee` exits with."""
    output = shlex.quote(print_file(run_dir, 1))
    status = shlex.quote(os.path.join(run_dir, ASSIGN_STATUS_FILE))
    rows = (
        f"printf '%s\\n' {shlex.quote(step_marker(1, 1, line, values))}",
        "{",
        line,
        f"printf '%s\\n' \"$?\" >| {status}",
        f"}} | command tee {output}",
    )
    return "\n".join(rows) + "\n"


def run_assign_session(line: str, run_dir: str) -> AssignPrint:
    """Run the assigning line in a fresh shell session started as a chain's is, its print teed
    unchanged to the terminal and to a file in `run_dir`, waiting on it with no limit for as long
    as it stands; what the session left there."""
    environ = dict(os.environ)
    process = subprocess.Popen(session_shell(environ) + ["-c", assign_script(line, run_dir, environ)])
    status = wait_for_shell(process)
    return AssignPrint(
        status,
        read_text(os.path.join(run_dir, ASSIGN_STATUS_FILE)),
        read_text(print_file(run_dir, 1)) or "",
    )


def assign_line_failure(left: AssignPrint) -> Optional[str]:
    """Why the assigning line failed, which takes nothing whatever its print holds: it exited with a
    status other than 0, or it did not run to its end, an interrupt or its shell's end cutting it
    off before its status was recorded; None when it exited with status 0."""
    status = (left.line_status or "").strip()
    if not status.isdigit():
        return f"the assigning line did not run to its end, its shell exiting with status {left.status}"
    if status != "0":
        return f"the assigning line exited with status {status}"
    return None


class EntryFields(list):
    """The fields of one JSON object as parsed, in order, each name kept however often it stands."""


class Entry(NamedTuple):
    """One entry of the assigning line's print: its text, stripped; the title it names, stripped,
    None when none can be read; its four values, stripped, when it is in form; and why it is not,
    None when it is."""

    text: str
    title: Optional[str]
    values: Optional[Dict[str, str]]
    failure: Optional[str]


def read_entry(text: str) -> Entry:
    """One entry read from its stripped text, the mark and then one JSON object: in form when the
    object holds exactly the four fields, each once and each a string not blank. Its title is read
    from a `title` that is a string not blank in an object holding no field twice, whatever else
    the object holds."""
    try:
        parsed = json.loads(text[len(ENTRY_MARK):], object_pairs_hook=EntryFields)
    except (ValueError, RecursionError):
        parsed = None
    if not isinstance(parsed, EntryFields):
        return Entry(text, None, None, "what follows its mark is not one JSON object")
    names = [name for name, _ in parsed]
    fields = dict(parsed)
    twice = next((name for name in names if names.count(name) > 1), None)
    if twice is not None:
        return Entry(text, None, None, f'it holds the field "{twice}" more than once')
    title = fields.get("title")
    named = title.strip() if isinstance(title, str) and title.strip() else None
    other = next((name for name in names if name not in ENTRY_FIELDS), None)
    if other is not None:
        return Entry(text, named, None, f'it holds the field "{other}", not one of {", ".join(ENTRY_FIELDS)}')
    for name in ENTRY_FIELDS:
        value = fields.get(name)
        if name not in fields:
            return Entry(text, named, None, f"it holds no {name}")
        if not isinstance(value, str) or not value.strip():
            return Entry(text, named, None, f"its {name} is blank or not a string")
    return Entry(text, named, {name: fields[name].strip() for name in ENTRY_FIELDS}, None)


def print_entries(output: str) -> List[Entry]:
    """Every entry of the print, in print order: each line that, stripped of outer whitespace,
    opens with the entry mark, every other line passed over."""
    return [read_entry(line.strip()) for line in output.splitlines() if line.strip().startswith(ENTRY_MARK)]


def entry_value_failure(values: Dict[str, str], lists: Dict[str, Tuple[List[str], List[str]]]) -> Optional[str]:
    """Why an entry in form names values the person does not have, None when it names none: its
    harness is not one of those handed, or its model or effort is not in that harness's list."""
    harness = values["harness"]
    if harness not in lists:
        enabled = ", ".join(lists) or "none"
        return f'its entry names the harness "{harness}", not one of the enabled harnesses ({enabled})'
    models, efforts = lists[harness]
    if values["model"] not in models:
        return f'its entry names the model "{values["model"]}", not in the model list of {harness}'
    if values["effort"] not in efforts:
        return f'its entry names the effort "{values["effort"]}", not in the effort list of {harness}'
    return None


class Checked(NamedTuple):
    """What the check of the assigning line's print gives: each entry taken, as its four values in
    the handed titles' order; each task left as it was, with its reason, in that order too; each
    entry refused that leaves no task, with its reason, in print order; and why the line failed,
    None when it did not."""

    taken: List[Dict[str, str]]
    left: List[Tuple[str, str]]
    refused: List[Tuple[str, str]]
    line_failure: Optional[str]


def check_entries(
    output: str,
    titles: List[str],
    lists: Dict[str, Tuple[List[str], List[str]]],
    line_failure: Optional[str] = None,
) -> Checked:
    """Check every entry of the print on its own, for its form and its values, against the
    remaining `titles` and the enabled harnesses' `lists`. A task is taken from its one entry when
    that entry is in form and names one of the harnesses with a model and an effort in its lists;
    it is left, with its reason, when its one entry fails, when more than one entry names it, or
    when no entry names it. An entry whose title cannot be read or is not one of `titles` is
    refused, leaving no task. A line that failed takes nothing, every task left with its failure."""
    if line_failure is not None:
        return Checked([], [(title, line_failure) for title in titles], [], line_failure)
    entries = print_entries(output)
    named: Dict[str, List[Entry]] = {title: [] for title in titles}
    refused: List[Tuple[str, str]] = []
    for entry in entries:
        if entry.title is None:
            refused.append((entry.text, f"it is not in form: {entry.failure}"))
        elif entry.title not in named:
            refused.append((entry.text, f'it names "{entry.title}", not one of the remaining tasks'))
        else:
            named[entry.title].append(entry)
    readable = any(entry.title is not None for entry in entries)
    taken: List[Dict[str, str]] = []
    left: List[Tuple[str, str]] = []
    for title in titles:
        found = named[title]
        if not found:
            left.append((title, "the print holds no entry for it" if readable else "the print holds no readable entry"))
        elif len(found) > 1:
            left.append((title, f"the print names it in {len(found)} entries"))
        elif found[0].values is None:
            left.append((title, f"its entry is not in form: {found[0].failure}"))
        else:
            failure = entry_value_failure(found[0].values, lists)
            if failure is not None:
                left.append((title, failure))
            else:
                taken.append(dict(found[0].values))
    return Checked(taken, left, refused, None)


def result_document(checked: Checked) -> Dict[str, object]:
    """The JSON object the result file holds."""
    return {
        "taken": checked.taken,
        "left": [{"title": title, "reason": reason} for title, reason in checked.left],
        "refused": [{"entry": text, "reason": reason} for text, reason in checked.refused],
        "line_failure": checked.line_failure,
    }


def write_result_file(path: str, checked: Checked) -> Optional[str]:
    """Write the result file at `path` whole at once, a file written beside it and renamed over it,
    so a reader that finds it standing reads all of it; the line reporting a failure, or None."""
    return write_whole(path, result_document(checked), ".gurita-assign-", "The result file")


def assign_report(checked: Checked, total: int) -> List[str]:
    """The end the assign run prints: what it took, then each task taken, each task left and why,
    and each entry refused and why."""
    if checked.line_failure is not None:
        printed = [f"Auto-assign took nothing: {checked.line_failure}"]
    else:
        printed = [f"Auto-assign took {len(checked.taken)} of {total} remaining task{'' if total == 1 else 's'}"]
    printed += [
        f"Task taken: {taken['title']} — {taken['harness']}, {taken['model']}, {taken['effort']}"
        for taken in checked.taken
    ]
    printed += [f"Task left: {title} — {reason}" for title, reason in checked.left]
    printed += [f"Entry refused: {text} — {reason}" for text, reason in checked.refused]
    return printed


def run_assign(
    line: str,
    titles: List[str],
    harnesses: List[str],
    models: List[List[str]],
    efforts: List[List[str]],
    result_file: str,
    close_when_finished: bool = False,
    end_file: Optional[str] = None,
    progress_file: Optional[str] = None,
    session_file: Optional[str] = None,
) -> int:
    """Run the assigning line, check every entry of its print, and report what was taken and left.
    A Claude Code line naming no session of its own runs under a fresh session id, which
    `session_file`, when given, names before the line starts, a file that cannot be written being
    reported in one line and the run going on. With `progress_file` the end file holds `ended_on` beside its four fields, always None, since an
    assign run ends on no line read; the terminal is shown the same either way."""
    if not line.strip():
        raise RunnerError("the assigning line is blank")
    remaining = handed_titles(titles)
    lists = handed_lists(harnesses, models, efforts)
    if takes_session_id(line):
        session_id = new_session_id()
        line = with_session_id(line, session_id)
        if session_file is not None:
            # The assigning line invokes no skill, though a brief its prompt holds may name one.
            entry = {**step_session(1, 1, None, session_id), "started": whole_seconds(wall_clock())}
            failure = write_whole(session_file, {"line": 1, "sessions": [entry]}, SESSION_FILE_PREFIX, "The session file")
            say([] if failure is None else [failure])
    run_dir = tempfile.mkdtemp(prefix="gurita-assign-")
    try:
        left = run_assign_session(line, run_dir)
    finally:
        shutil.rmtree(run_dir, ignore_errors=True)
    checked = check_entries(left.output, remaining, lists, assign_line_failure(left))
    failure = write_result_file(result_file, checked)
    finished = failure is None and checked.line_failure is None and not checked.left
    ended = write_end_file(end_file, with_ended_on(end_document(finished), progress_file, None))
    printed = assign_report(checked, len(remaining))
    if failure is not None:
        printed.append(failure)
    say(["", *printed, *ended])
    close_or_wait(finished, close_when_finished)
    return 0 if finished else 1


def add_end_file(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--end-file",
        metavar="FILE",
        help="the end file: written whole at once on every end of the run, finished or stopped, a "
        "refusal included, before its report and any keypress wait, holding the outcome (finished "
        "or stopped) and, for a chain that stopped or ended early, its recipe line's number, the "
        "number of its lines, and that line's skill",
    )


def add_progress_file(parser: argparse.ArgumentParser, written: str) -> None:
    parser.add_argument(
        "--progress-file",
        metavar="FILE",
        help="the progress file, handed only on a connected project's runs: with it the end file "
        f"also holds ended_on, the line a stopped run ended on, or null, and {written}; the "
        "terminal is shown the same either way",
    )


def add_step_session_file(parser: argparse.ArgumentParser, written: str) -> None:
    parser.add_argument(
        "--session-file",
        metavar="FILE",
        help=f"the session file: written whole afresh {written}, holding each step's line, total, skill, "
        "harness, session id, and started moment (whole seconds since the Unix epoch), and the number "
        "of the line running; a line on another harness, or one naming its own session (--session-id, "
        "--resume, --continue), runs as written and reports none",
    )


def add_remote_control(parser: argparse.ArgumentParser, added: str, unchanged: str) -> None:
    parser.add_argument(
        "--remote-control",
        nargs=2,
        metavar=("NAME", "FILE"),
        help=f"handed only on a connected project's runs: {added}, the hook run on "
        f"{', '.join(REMOTE_ID_EVENTS)}, the first event to find {BRIDGE_SESSION_VARIABLE} set "
        f"writing it into FILE; {unchanged}",
    )


def add_close_when_finished(parser: argparse.ArgumentParser, ended: str) -> None:
    parser.add_argument(
        "--close-when-finished",
        action="store_true",
        help=f"exit without waiting for a keypress when {ended}; a run that stopped still waits",
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="runner.py",
        description="Run a Gurita recipe's lines as one chain in one shell session, a "
        "mission's tasks one shell session each as the task run, or the line that assigns a "
        "mission's tasks, checking every entry of its print.",
    )
    commands = parser.add_subparsers(dest="command", metavar="COMMAND")
    commands.required = True
    chain = commands.add_parser(
        "chain",
        help="run the chain's lines, given one argument each after --",
        description="Run the chain's lines in one shell session. A headless line whose print's "
        "last success, no-op, or stop fixed line is not a success or no-op line, or whose print "
        "holds none, has stopped: it is run once more as written, in a fresh session, unless an "
        "interrupt ended it, and the chain stops when that second run stops too. No line is run "
        "a third time. The alternatives pass, a line invoking "
        "provide-alternatives-to-all-open-questions, has stopped as well when it ends on a success "
        "or no-op line while an open question of the mission its --mission names holds no "
        "alternative. Each run of a headless line whose command is claude, the second run included, "
        "runs under a fresh --session-id the runner chooses, unless the line names its own session.",
    )
    add_close_when_finished(chain, "the chain ran all its lines")
    chain.add_argument(
        "--finished-file",
        metavar="FILE",
        help="write FILE, empty, once the chain ran all its lines, before its report; "
        "a chain that stopped or ended early writes nothing",
    )
    add_step_session_file(
        chain, "as each line starts, and as the second run of a headless line under a session id the "
        "runner chose does, its session taking the place of the first run's"
    )
    add_end_file(chain)
    add_progress_file(chain, "FILE is written whole at once as each line starts, holding its line, total, and skill")
    add_remote_control(
        chain,
        "add --remote-control NAME and a --settings hook right after the command of every "
        "interactive line whose command is claude",
        "every other line, and the step markers, stand as written",
    )
    chain.add_argument("lines", nargs="+", metavar="LINE")
    check = commands.add_parser(
        "check",
        help="the check step a chain's script runs after each headless line",
        description="Read the last success, no-op, or stop fixed line of one headless line's "
        "print, record the verdict, and exit 1 unless the line is a success or no-op fixed line. "
        "With --first-run a stopping print exits 75 instead, the line recorded as retried, for "
        "the chain's script to run it once more. With --alternatives-of a success or no-op line "
        "stops all the same while an open question of that mission holds no alternative.",
    )
    check.add_argument("--fixed-lines", required=True, metavar="FILE")
    check.add_argument("--output", required=True, metavar="FILE")
    check.add_argument("--verdicts", required=True, metavar="FILE")
    check.add_argument("--line", required=True, type=int, metavar="N")
    check.add_argument(
        "--first-run",
        type=int,
        metavar="STATUS",
        help="the print is that of the line's first run, whose tee group ended with exit status "
        "STATUS: a stopping print exits 75 for the line to be run once more, or 1 when STATUS is "
        "130, an interrupt having ended the line",
    )
    check.add_argument(
        "--alternatives-of",
        metavar="MISSION",
        help="the line is the alternatives pass of the mission at MISSION: a success or no-op "
        "line stops all the same, its gap recorded as the line read, while an <open-question> "
        "of MISSION/open_questions.xml holds no <alternative> or the document cannot be read",
    )
    loop = commands.add_parser(
        "loop",
        help="the task run: run the remaining tasks one at a time, each under its handed "
        "assignment in a fresh shell session",
        description="Before each task re-read the top remaining heading of the mission's "
        "TASKS_TODO.md, take the assignment a --task group hands for its title or else the "
        "--default, and run the task's complete-task line, composed from that harness, model, "
        "and effort alone, in a fresh shell session holding GURITA_PATH, GURITA_TASK_TITLE, "
        "GURITA_HARNESS, GURITA_MODEL, GURITA_EFFORT, GURITA_SOURCE, and GURITA_STARTED, the "
        "moment the run reached the task in whole seconds since the Unix epoch, which its retry and "
        "its resume hold too, with no limit on how long it runs. Each session leaves an id it can be reopened by: on Claude Code the one "
        "the runner chooses and passes as --session-id, on Antigravity the conversation_id of "
        "its stream-json print's first event, and on Codex the thread_id of its --json print's "
        "first event. Go on when a task's session ends on the line "
        f"'{TASK_COMPLETED}'. A session that ended on no fixed line, an empty print included, and "
        "that no interrupt ended is first resumed once headless, right away, by its id with a "
        "prompt to carry on (claude -p PROMPT --resume ID, agy -p PROMPT --conversation ID, codex "
        "exec resume ID PROMPT), under the same harness, model, effort, and permission flag, with "
        f"GURITA_RESUME={BY_HEADLESS}, going on when that retry ends on '{TASK_COMPLETED}'. When an "
        "interrupt of the run's terminal ended the session or its retry, ask in "
        "the terminal, once its process is gone, whether to open it interactively "
        f"({OPEN_ANSWER}) or to stop the run ({STOP_ANSWER}), a second interrupt at the question "
        "meaning stop. Otherwise, or once opening is answered, reopen the session interactively "
        "by its id for the person, under the same permission flag, with GURITA_RESUME=person and "
        "GURITA_TURN_MARKER naming the "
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
        "with no assignment, and end when no heading remains. Print each task's start beneath its "
        "'Task:' line ('Task started: ...'), its time when it ends, completed or stopped ('Task "
        "took 12m 34s'), and the run's whole time beneath the count of tasks completed ('Run "
        "took ...'). With --pause-file, end paused, "
        "before a task, when that file stands as the run is about to start the task, once the "
        "task before it has fully ended, its retry and its resume included. With --session-file, "
        "write each task's title, harness, session id, and started moment into that file as soon as "
        "the id is known, and name in it the task whose session is reopened for the person until "
        "that task ends. "
        "With --print-dir, keep each Antigravity task's headless print, its retry's included, in "
        "that directory.",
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
    loop.add_argument(
        "--notice",
        action="append",
        default=[],
        metavar="TEXT",
        dest="notices",
        help="one line the run prints in its end, beneath the number of tasks completed and the "
        "run's time; "
        "repeatable, printed in the order handed",
    )
    loop.add_argument(
        "--pause-file",
        metavar="FILE",
        help="the pause-request file: when it stands each time the run is about to start a task, "
        "the run ends there, paused, the task in flight never interrupted; the run only reads "
        "whether it stands",
    )
    loop.add_argument(
        "--session-file",
        metavar="FILE",
        help="the session file: written whole afresh each time a task's session id is known, on "
        "Claude Code when the runner chooses it and on Antigravity and Codex when the print's first "
        "event names it, holding each task's title, harness, session id, and started moment (whole "
        "seconds since the Unix epoch) reported so far, and, while a stopped task's session is "
        "reopened for the person, that task's title, harness, and ended_on as reopened",
    )
    loop.add_argument(
        "--print-dir",
        metavar="DIR",
        help="the print directory: each Antigravity task session's stream-json print, its headless "
        "retry's appended, is teed there too, as CONVERSATION_ID.jsonl, so it outlives the session "
        "and the run; made when it does not stand",
    )
    add_end_file(loop)
    add_progress_file(
        loop,
        "FILE is written whole at once as a stopped task's session is reopened for the person, holding "
        "its title, harness, and ended_on, and removed when that task ends",
    )
    add_remote_control(
        loop,
        "add --remote-control NAME to the claude --resume line of a Claude Code task session "
        "reopened for the person, and the id hook to that line's one --settings JSON beside its "
        "end-of-turn Stop hook",
        "FILE is removed once that session has ended, and the Antigravity and Codex resume lines "
        "and every headless line stand as they do without the option",
    )
    loop.add_argument(
        "--end-session-file",
        metavar="FILE",
        help="the end-session request file, handed only on a connected project's runs: while a "
        "stopped task's session reopened for the person on Claude Code is open, in a process group "
        "of its own, look for FILE, and when it stands remove it and end that session, SIGTERM to "
        f"its process group and SIGKILL {CLOSE_GRACE_SECONDS:g} seconds later when it still stands, "
        "the run going on as when the person leaves the session; a FILE standing before the session "
        "is reopened is removed and ends nothing",
    )
    add_close_when_finished(loop, "the run ends with no task remaining or paused on request")
    assign = commands.add_parser(
        "assign",
        help="auto-assign's check: run the assigning line and check every entry of its print",
        description="Run the composed headless line that assigns a mission's tasks in a fresh "
        "shell session, its print teed to the terminal, and check every entry of the print on its "
        f"own, each a line opening with '{ENTRY_MARK}' and then one JSON object holding exactly "
        "title, harness, model, and effort: its title one of the --title values, its harness one "
        "of the --harness values, and its model and effort in that harness's --model and --effort "
        "lists. Take every entry that passes, leave each other task as it was with its reason (its "
        "one entry failed, more than one entry names it, or none does), refuse an entry naming no "
        "remaining task, and take nothing when the line failed. Write what was taken and left to "
        "the result file, whole at once, then report it. A line whose command is claude runs under a "
        "fresh --session-id the runner chooses, unless it names its own session.",
    )
    add_close_when_finished(assign, "every remaining task was taken")
    assign.add_argument("--line", required=True, metavar="LINE", help="the composed headless line that assigns the tasks")
    assign.add_argument(
        "--title",
        action="append",
        default=[],
        metavar="TITLE",
        dest="titles",
        help="one remaining task's ## title; repeatable, once per task",
    )
    assign.add_argument(
        "--harness",
        action="append",
        default=[],
        metavar="HARNESS",
        dest="harnesses",
        help="one enabled harness (" + ", ".join(TASK_HARNESSES) + "); repeatable, once per harness",
    )
    assign.add_argument(
        "--model",
        nargs=2,
        action="append",
        default=[],
        metavar=("HARNESS", "MODEL"),
        dest="models",
        help="one model of a handed harness's model list; repeatable",
    )
    assign.add_argument(
        "--effort",
        nargs=2,
        action="append",
        default=[],
        metavar=("HARNESS", "EFFORT"),
        dest="efforts",
        help="one effort of a handed harness's effort list; repeatable",
    )
    assign.add_argument(
        "--result-file",
        required=True,
        metavar="FILE",
        help="the file the entries taken and the tasks left are written to, once the line has ended",
    )
    add_step_session_file(assign, "as the assigning line starts under a session id the runner chose")
    add_end_file(assign)
    add_progress_file(assign, "auto-assign's check writes nothing into FILE")
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        if args.command == "chain":
            return run_chain(
                args.lines,
                args.close_when_finished,
                args.finished_file,
                args.end_file,
                args.progress_file,
                read_remote_control(args.remote_control),
                args.session_file,
            )
        if args.command == "loop":
            return run_loop(
                args.mission,
                args.tasks,
                args.defaults,
                args.close_when_finished,
                args.notices,
                args.pause_file,
                args.session_file,
                args.print_dir,
                args.end_file,
                args.progress_file,
                read_remote_control(args.remote_control),
                args.end_session_file,
            )
        if args.command == "assign":
            return run_assign(
                args.line,
                args.titles,
                args.harnesses,
                args.models,
                args.efforts,
                args.result_file,
                args.close_when_finished,
                args.end_file,
                args.progress_file,
                args.session_file,
            )
        return run_check(
            args.fixed_lines, args.output, args.verdicts, args.line, args.first_run, args.alternatives_of
        )
    except RunnerError as error:
        refused = with_ended_on(end_document(False), getattr(args, "progress_file", None), None)
        failure = write_end_file(getattr(args, "end_file", None), refused)
        sys.stderr.write("".join(f"{line}\n" for line in [f"Error: {error}", *failure]))
        return 1


if __name__ == "__main__":
    sys.exit(main())
