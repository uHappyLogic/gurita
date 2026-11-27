"""The commit command of the skill layer: one git commit of exactly the named paths, made with
those paths as its pathspec, each git write repeated while another process holds git's lock,
with an optional removal of named paths made inside the same commit.

Usage: python3 <plugin root>/tools/commit.py --subject SUBJECT [--body BODY] [--remove PATH ...] [--] PATH [PATH ...]
       python3 <plugin root>/tools/commit.py --subject SUBJECT [--body BODY] [--remove PATH ...] --path-file FILE
       python3 <plugin root>/tools/commit.py --subject SUBJECT [--body BODY] [--remove PATH ...] --path-file - < PATHS
       python3 <plugin root>/tools/commit.py --subject SUBJECT [--body BODY] --remove PATH [--remove PATH ...]

Unlike the document writers beside it, which touch no git, this module exists to run git: it
reads or writes no mission file and takes no mission directory. It runs git in the
working directory it is started from, so git reads every PATH relative to that directory, as
a path of the repository holding it.

Steps, each run only when the one before it succeeded:
  1. the dirty-own-path guard, "git status --porcelain -- PATH... REMOVED...", over the named
     paths and the paths to remove only, and, for each path given as --remove,
     "git ls-files -- REMOVED", which tells whether the index still holds a file under it.
     When the status prints nothing and no path to remove is still in the index, none of the
     paths changed: the call removes nothing, stages nothing, commits nothing, prints its
     fixed no-op line on standard output, and exits 0. The guard is a read: it runs with
     git's optional locks off, so it never takes the index lock another process's write may
     be waiting for, and it is never repeated
  2. the removal, "git rm -r -q -- REMOVED", once for each path given as --remove that the
     index still holds, in the order given and before any path is staged: it takes the
     path's tracked files out of the index and the working tree, and leaves every untracked
     file under it in place. A path whose files have already left the index (the staged
     removal a failed earlier run of the same call left behind) is not removed again; its
     staged removal is recorded by the commit as it stands. Git refuses to remove a tracked
     file holding a change of its own, so a removal never discards uncommitted work
  3. the path-scoped stage: for each named PATH, "git ls-files --cached --others -- PATH", a
     read run with git's optional locks off and never repeated, which tells whether the index
     or the working tree still holds a file under it, then "git add -- HELD...", staging
     exactly the named paths that are still held, skipped when none is. A named path neither
     holds, one "git rm" or "git mv" already took out of the index, is not staged: its staged
     removal is recorded by the commit as it stands. A path git knows nowhere, a mistyped
     one, is not staged either, and the commit's pathspec refuses it
  4. the commit, "git commit -m SUBJECT [-m BODY] -- PATH... REMOVED...", BODY closed by the
     task run's record when its session holds one (below), with every named
     path, held or not, and the paths to remove together as its pathspec, so the one commit
     records the removals and those paths and nothing else whatever else the index holds,
     and every other staged change stays staged and uncommitted; git matches the pathspec
     against HEAD as well as the index, so a path recorded only as a staged removal is
     matched, while a path matching nothing in either is refused with git's exit 1

The paths are given either as arguments (behind "--" when one may begin with "-") or, with
--path-file, in a file holding one path per line, never both. A path file is read
line-exact: it is split at its newlines only, each line taken whole as one path with no word
splitting, quoting, or trimming of its own, a line holding nothing is skipped (it names no
path), and its last line needs no newline. A FILE of "-" is standard input, read whole and
line-exact by the same rule, so a caller can feed the list from a quoted heredoc and no path
reaches its command line, a path holding a space or shell syntax included. The paths to remove are given as --remove, one
path per option, repeated for each, beside either form or alone. However they are given, the
paths reach every git command as separate arguments, read literally rather than as
patterns, so a path holding a glob character names that one file only. No path is checked
beyond that: git reports a path it cannot use. A call without --remove runs exactly steps 1,
3, and 4 over its named paths, the guard's status alone with no ls-files of a removal.

SUBJECT is the commit's one-line subject, passed to git as given. BODY, when given and holding
anything but whitespace, is the commit's body, passed to git as given, line breaks included,
apart from the record closing it; an empty or whitespace-only BODY makes the same commit as no
BODY, subject-only when no record stands.

The task run's record: the shipped task run sets, in each task's session beside GURITA_PATH
and GURITA_TASK_TITLE, the variables below, and every commit the tool makes in a session
holding any of them carries the record, whatever its SUBJECT, which is never read to decide.
Each variable holding anything but whitespace is written as one git trailer, "Token: value",
its value folded to one line and otherwise written as found, checked against no list, in this
order and under these tokens:
  GURITA_HARNESS  Gurita-Harness:  the harness the task's session ran on
  GURITA_MODEL    Gurita-Model:    its model (opus, for instance)
  GURITA_EFFORT   Gurita-Effort:   its effort (xhigh, for instance)
  GURITA_SOURCE   Gurita-Source:   the source that gave the task its assignment: a pick, the
                                   model run, or the default (pick, auto-assign, or default)
  GURITA_RESUME   Gurita-Resume:   set only where the task's session was resumed: the
                                   furthest the resume went (headless, or person for the
                                   person's interactive session)
  GURITA_STARTED  Gurita-Duration: the moment the task run reached the task, as whole
                                   seconds since the Unix epoch, from which the trailer is
                                   written as the whole seconds elapsed until the tool reads
                                   the clock, ahead of any git command, followed by "s"
                                   (754s, for instance)
GURITA_STARTED alone is not written as found: it is read as a moment only when, folded, it is
one or more ASCII digits and lies no later than the time the tool reads the clock, and any
other value (a date, a fraction, a sign, a moment in the future) writes no Gurita-Duration:
trailer and leaves the rest of the record as it stands.
The trailers close the body in one paragraph of trailers alone: they join BODY's last
paragraph when every line of it is a trailer, "Token: value" with a token of letters, digits,
and hyphens as the missions tool reads one (a Co-Authored-By: line, for instance), are a
paragraph of their own after BODY otherwise, past its trailing blank lines, and with no BODY
are the whole body. The missions tool drops that paragraph from every body it prints, so a
verified bar reads back as it was given. Nothing else is written: no GURITA_PATH,
GURITA_TASK_TITLE, or other variable, and no guideline version. A session holding none of the
variables, or each only blank, and GURITA_STARTED no readable moment, commits exactly as the
tool does without the record.

The retry: each git write (steps 2, 3, and 4) is repeated when git exits with status 128,
its fatal-error status and the one a held .git/index.lock produces, up to ATTEMPTS attempts
in all with a fixed pause of PAUSE seconds between two. The schedule is one constant applied
at every write, with no option or variable to change it. Every other non-zero status (1: a
hook's refusal, nothing to commit, a removal git refuses, a commit pathspec matching no
file) is passed on at once. Only the exit status is tested; no message text is read.

Refusals, made before any git command runs: an empty or multi-line SUBJECT, an empty path
argument, an empty --remove value, no path and no --remove given at all, and a path file
(standard input for "-") that is missing, unreadable, not UTF-8 text, or naming no path.
Nothing else is checked.

Output and error contract:
  - a commit that lands prints nothing; a call whose guard found none of the paths changed
    prints exactly the one line "Nothing committed — none of the paths changed." on stdout
    and exits 0
  - every failure is exactly one line "Error: <reason>" on stderr with exit status 1: a
    refusal, or a git command that failed, the reason naming the command and its exit status
    and carrying git's own message folded to one line, after the last attempt for a write
    that kept exiting 128; a malformed invocation (no --subject, or paths given both as
    arguments and through --path-file) gets argparse's own usage message and exit status 2;
    no traceback ever reaches the caller
  - a failing call commits nothing and discards or unstages nothing; a failure after the
    removal leaves each removal staged as step 2 made it, and a failure at the commit leaves
    the paths staged as step 3 left them, so a later run of the same call records them

Standard library only; runs on Python 3.9 and later.
"""

import argparse
import os
import re
import subprocess
import sys
import time

NO_OP_LINE = "Nothing committed — none of the paths changed."

LOCK_EXIT = 128
ATTEMPTS = 16
PAUSE = 0.25


class ToolError(Exception):
    """A failure the caller is told about as one `Error: <reason>` line with exit status 1."""


# --- text -----------------------------------------------------------------------------


def fold(text):
    """The text as one line: whitespace runs and newlines collapsed to a space, ends trimmed."""
    return " ".join((text or "").split())


def decoded(data):
    return data.decode("utf-8", "replace")


# --- the inputs -----------------------------------------------------------------------


def check_subject(subject):
    if not subject.strip():
        raise ToolError("the subject given as --subject is empty")
    if "\n" in subject or "\r" in subject:
        raise ToolError("the subject given as --subject holds a line break; a subject is one line")
    return subject


def commit_body(body):
    """The body as given, or None for no body."""
    if body is None or not body.strip():
        return None
    return body


# --- the task run's record ------------------------------------------------------------

# Each variable the task run sets in a task's session, with the token its trailer is written
# under, in the order the trailers are written.
RECORD = (
    ("GURITA_HARNESS", "Gurita-Harness"),
    ("GURITA_MODEL", "Gurita-Model"),
    ("GURITA_EFFORT", "Gurita-Effort"),
    ("GURITA_SOURCE", "Gurita-Source"),
    ("GURITA_RESUME", "Gurita-Resume"),
)

# The variable holding the moment the task run reached the task, whole seconds since the Unix
# epoch, and the token of the trailer written from it last, the seconds elapsed since.
STARTED = "GURITA_STARTED"
DURATION = "Gurita-Duration"
MOMENT = re.compile(r"[0-9]+")

# One trailer line, as the missions tool reads one: a token of letters, digits, and hyphens, a
# colon, a space, and a value.
TRAILER = re.compile(r"[A-Za-z0-9][A-Za-z0-9-]*: .*\S.*")


def elapsed(environment, now):
    """The whole seconds from the moment STARTED holds to now, or None when it holds no moment:
    absent, not whole seconds since the Unix epoch written in ASCII digits, or later than now."""
    value = fold(environment.get(STARTED))
    if not MOMENT.fullmatch(value):
        return None
    seconds = int(now) - int(value)
    return seconds if seconds >= 0 else None


def record_trailers(environment, now=None):
    """The record's trailer lines, one for each variable of RECORD holding anything but
    whitespace in the environment, its value folded to one line, then the DURATION trailer when
    STARTED holds a moment no later than now (the clock when none is given); none when no
    variable does."""
    trailers = []
    for variable, token in RECORD:
        value = fold(environment.get(variable))
        if value:
            trailers.append(f"{token}: {value}")
    seconds = elapsed(environment, time.time() if now is None else now)
    if seconds is not None:
        trailers.append(f"{DURATION}: {seconds}s")
    return trailers


def recorded_body(body, trailers):
    """The body git is given, or None for a subject-only commit: the body unchanged when there
    is no trailer, the trailers alone when there is no body, and otherwise the body past its
    trailing blank lines closed by the trailers, joining its last paragraph when every line of
    it is a trailer and in a paragraph of their own after it when not."""
    if not trailers:
        return body
    if body is None:
        return "\n".join(trailers)
    lines = body.split("\n")
    while not lines[-1].strip():
        lines.pop()
    start = len(lines)
    while start > 0 and lines[start - 1].strip():
        start -= 1
    if not all(TRAILER.fullmatch(line) for line in lines[start:]):
        lines.append("")
    return "\n".join(lines + trailers)


STDIN_PATH_FILE = "-"


def read_path_file(path):
    """The paths a path file names, standard input for "-": one per line, each line taken
    whole, empty lines skipped."""
    if path == STDIN_PATH_FILE:
        source = "the path list on standard input"
        data = sys.stdin.buffer.read()
    else:
        source = f"the path file {path}"
        try:
            with open(path, "rb") as handle:
                data = handle.read()
        except FileNotFoundError:
            raise ToolError(f"{source} does not exist")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise ToolError(f"{source} is not UTF-8 text")
    paths = [line for line in text.split("\n") if line]
    if not paths:
        raise ToolError(f"{source} names no path")
    return paths


def gather_removals(removals):
    """The paths given as --remove, in the order given; none when the option is absent."""
    removals = list(removals or ())
    if any(not path for path in removals):
        raise ToolError("a path given as --remove is empty")
    return removals


def gather_paths(paths, path_file, removals):
    if path_file is not None:
        return read_path_file(path_file)
    if any(not path for path in paths):
        raise ToolError("a path given as an argument is empty")
    if not paths and not removals:
        raise ToolError(
            "no path is given: name the paths to commit as arguments or in a file given as "
            "--path-file, or the paths to remove as --remove"
        )
    return list(paths)


# --- git ------------------------------------------------------------------------------


def git(arguments, environment=None):
    """Run one git command reading its pathspecs literally, with no standard input."""
    return subprocess.run(
        ["git", "--literal-pathspecs", *arguments],
        stdin=subprocess.DEVNULL,
        capture_output=True,
        check=False,
        env=environment,
    )


def write(arguments):
    """Run one git write, repeating it after a fixed pause while git exits with LOCK_EXIT and
    attempts remain: -> (the last attempt's result, the number of attempts made)."""
    attempt = 1
    while True:
        result = git(arguments)
        if result.returncode != LOCK_EXIT or attempt == ATTEMPTS:
            return result, attempt
        time.sleep(PAUSE)
        attempt += 1


def failure(command, result, attempts=1):
    """The ToolError reporting a failed git command, carrying git's own message."""
    message = decoded(result.stderr)
    if not message.strip():
        message = decoded(result.stdout)
    reason = f"git {command} exited {result.returncode}"
    if attempts > 1:
        reason += f" on all {attempts} attempts"
    if message.strip():
        reason += ": " + message
    return ToolError(reason)


# --- the commit -----------------------------------------------------------------------


def commit(args):
    subject = check_subject(args.subject)
    body = recorded_body(commit_body(args.body), record_trailers(os.environ))
    removals = gather_removals(args.remove)
    paths = gather_paths(args.paths, args.path_file, removals)

    guard_environment = dict(os.environ, GIT_OPTIONAL_LOCKS="0")
    status = git(["status", "--porcelain", "--", *paths, *removals], guard_environment)
    if status.returncode != 0:
        raise failure("status", status)
    indexed = []
    for removal in removals:
        listing = git(["ls-files", "--", removal], guard_environment)
        if listing.returncode != 0:
            raise failure("ls-files", listing)
        if listing.stdout.strip():
            indexed.append(removal)
    if not status.stdout.strip() and not indexed:
        print(NO_OP_LINE)
        return 0

    for removal in indexed:
        result, attempts = write(["rm", "-r", "-q", "--", removal])
        if result.returncode != 0:
            raise failure("rm", result, attempts)

    held = []
    for path in paths:
        listing = git(["ls-files", "--cached", "--others", "--", path], guard_environment)
        if listing.returncode != 0:
            raise failure("ls-files", listing)
        if listing.stdout.strip():
            held.append(path)

    if held:
        result, attempts = write(["add", "--", *held])
        if result.returncode != 0:
            raise failure("add", result, attempts)

    message = ["-m", subject] if body is None else ["-m", subject, "-m", body]
    result, attempts = write(["commit", *message, "--", *paths, *removals])
    if result.returncode != 0:
        raise failure("commit", result, attempts)
    return 0


# --- command line ---------------------------------------------------------------------


def build_parser():
    parser = argparse.ArgumentParser(
        prog="commit.py",
        description=(
            "Commit exactly the named paths, with those paths as the commit's pathspec: a "
            "status guard over them, git rm -r -q of each path given as --remove, a "
            "path-scoped git add of the other paths the index or the working tree still "
            "holds, and one git commit over the removals and every named path together, each "
            "git write repeated on a fixed schedule while git exits 128. Each of GURITA_HARNESS, "
            "GURITA_MODEL, GURITA_EFFORT, GURITA_SOURCE, and GURITA_RESUME the session holds "
            "is written as a Gurita-Harness:, Gurita-Model:, Gurita-Effort:, Gurita-Source:, or "
            "Gurita-Resume: trailer closing the body, and GURITA_STARTED, holding whole seconds "
            "since the Unix epoch no later than now, as a last Gurita-Duration: trailer of the "
            "whole seconds since, such as 754s. Prints nothing when the commit lands and one "
            "fixed line when none of the paths changed."
        ),
    )
    parser.add_argument(
        "--subject",
        required=True,
        metavar="SUBJECT",
        help="the commit's one-line subject",
    )
    parser.add_argument(
        "--body",
        metavar="BODY",
        help=(
            "the commit's body, passed to git as given apart from the task run's record "
            "closing it; empty or absent makes a subject-only commit when no record stands"
        ),
    )
    parser.add_argument(
        "--path-file",
        metavar="FILE",
        help=(
            "a file naming the paths to commit, one per line, each line taken whole, '-' for "
            "standard input read by the same rule; instead of PATH arguments"
        ),
    )
    parser.add_argument(
        "--remove",
        action="append",
        metavar="PATH",
        help=(
            "a path to remove, run as git rm -r -q -- PATH inside the retry schedule before the "
            "other paths are staged, its removal recorded by the same commit as those paths; "
            "repeatable, one path per option, beside PATH arguments, --path-file, or alone"
        ),
    )
    parser.add_argument(
        "paths",
        nargs="*",
        metavar="PATH",
        help="a path to commit, read literally by git relative to the working directory",
    )
    return parser


def describe(error):
    """The reason a failure reports, as the one Error line gives it."""
    if isinstance(error, ToolError):
        return str(error)
    if isinstance(error, OSError):
        if error.strerror and error.filename is not None:
            return f"{error.strerror}: {error.filename}"
        return str(error)
    return f"{type(error).__name__}: {error}"


def _fail(reason):
    print("Error: " + fold(reason), file=sys.stderr)
    return 1


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    parser = build_parser()
    args = parser.parse_args(argv)
    if args.path_file is not None and args.paths:
        parser.error("the paths are given either as PATH arguments or through --path-file, not both")
    try:
        return commit(args)
    except Exception as error:  # the contract: no traceback ever reaches the caller
        return _fail(describe(error))


if __name__ == "__main__":
    sys.exit(main())
