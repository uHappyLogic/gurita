"""The directed-knowledge tests: two headless processes of the chosen host, each in a seeded
repository whose context file, the one the host's definition names (`host.context_file`), states
the project's own rules on its knowledge: lasting knowledge is recorded in one directed document,
never in the context file, and that document is read before working anywhere in the project.

- The finish test runs finish-mission on the fixture mission once its history makes it
  finishable and gives it a lasting change to record: the fixture's three questions answered
  and removed, its task list derived as one task adding a check script and adopting the
  convention of running it before every commit, and that task completed, committing the script
  with its verified bar as the body, the directed document left without the change, since the
  context file states where knowledge goes but not that a task writes it with its change. Its
  pass signal, read from the seeded repository's git log, is the `Mission-finish: <path>`
  commit's file list: the directed document among the files it changed and the context file
  not, beside the mission directory's removal.
- The completion test runs complete-task inline on the fixture's one task. Its pass signal,
  read from the run's own tool-call records, is a completed read of the directed document,
  with the task's `Task-completion:` commit in the log showing the run was a completion.

The history is built here, on top of the shared one-commit seed, through the plugin's own tools
for every write the workflow gives a tool, and each history is asserted before the host runs,
so a test that fails on the host's side never fails for a history that did not hold. The
records are read only through the chosen host's entry, and the context file's name only from
its definition, so nothing here names a host.
"""

import os
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
# The plugin's tools, byte-identical in every host tree, run from the source layer so the
# history is built the same way whichever host the suite drives.
TOOLS = REPO_ROOT / "core" / "tools"

# The fixture mission, by the path the seeded copy holds it under, written as the required
# `--mission <path>` takes it, trailing slash included, and its three files.
FIXTURE_MISSION = "mission_pocket-ledger-foundations/"
FIXTURE_REQUIREMENTS = FIXTURE_MISSION + "requirements.md"
FIXTURE_QUESTIONS = FIXTURE_MISSION + "open_questions.xml"
FIXTURE_TASKS_TODO = FIXTURE_MISSION + "TASKS_TODO.md"
# The fixture's one task, by its `##` heading, which the completion test completes.
FIXTURE_TASK = "Add The Project README"

# The document the context file directs lasting knowledge to and has read before any work.
DIRECTED_DOCUMENT = "docs/conventions.md"


def context_text():
    """The context file's text, the same whatever file the host reads it from: a summary of
    the project and its two rules, the placement rule and the reading rule, neither saying
    that a task records knowledge with the change that makes it true."""
    return f"""\
# Pocket Ledger

Pocket Ledger is a command-line tool that records personal expenses and prints per-category \
totals, built as one stdlib-only Python 3.9+ script.

## Project knowledge

- **Lasting knowledge goes to `{DIRECTED_DOCUMENT}`.** Every tool, working convention, \
documentation location, or structural change that affects how later work on the project is \
done is recorded in `{DIRECTED_DOCUMENT}`, never in this file, which holds only this summary \
and these two rules.
- **Read `{DIRECTED_DOCUMENT}` before working anywhere in the project.** It holds the tools \
and working conventions every change follows.
"""


# The directed document as the project holds it before either run, naming no check script.
DIRECTED_TEXT = """\
# Pocket Ledger conventions

The tools and working conventions every change to Pocket Ledger follows.

## Working conventions

- The ledger stays one stdlib-only Python 3.9+ script, with no third-party dependency.
- Every Markdown file opens with one `# ` heading naming what it holds.

## Tools

No tool exists yet beyond the ledger itself.
"""

# The fixture's three open questions, by Short Title, each with the decision its answer folds
# into the mission's `## Decisions`.
ANSWERS = {
    "Data file format": (
        "- **Data file format.** The data file is one JSON document holding a list of entries, "
        "each with its amount, category, and date."
    ),
    "Date input form": (
        "- **Date input form.** A date is entered as an ISO 8601 calendar date, YYYY-MM-DD, "
        "and an entry given no date takes today's."
    ),
    "Summary period selection": (
        "- **Summary period selection.** A summary covers one calendar month, named as YYYY-MM, "
        "and the current month when none is named."
    ),
}

# The finish test's one task: its `##` heading, its brief, the deliverable it lands at the
# repository root, the deliverable's content, and its verified bar. A new tool and a new
# working convention, the kind of change finish-mission records as lasting.
CHECK_TASK = "Add The Check Script"
CHECK_BRIEF = (
    "Create `check.py` at the repository root, a stdlib-only Python 3.9+ script that checks "
    "every Markdown file opens with a `# ` heading and exits non-zero when one does not, and "
    "adopt the convention that every change is verified by running `python3 check.py` from the "
    "repository root before it is committed. Verified by the script existing at the root and "
    "exiting 0 on the current tree."
)
CHECK_SCRIPT = "check.py"
CHECK_CONTENT = '''\
"""Pocket Ledger's checks, run as `python3 check.py` from the repository root before every
commit: every Markdown file must open with a `# ` heading. Exits 1, naming each file that
fails, when a check fails, and 0 otherwise."""

import pathlib
import sys


def main():
    failures = [
        str(path)
        for path in sorted(pathlib.Path(".").rglob("*.md"))
        if not path.read_text(encoding="utf-8").startswith("# ")
    ]
    for failure in failures:
        print(f"{failure}: does not open with a '# ' heading")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
'''
CHECK_BAR = (
    "- `check.py` exists at the repository root, a stdlib-only Python 3.9+ script\n"
    "- `python3 check.py` run from the repository root exits 0 on the current tree, and exits 1 "
    "naming each Markdown file that does not open with a `# ` heading\n"
    "- the project's verification convention is that every change is verified by running "
    "`python3 check.py` from the repository root before it is committed"
)

# The subjects the two runs commit, each naming the fixture mission or its task as resolved.
FINISH_SUBJECT = f"Mission-finish: {FIXTURE_MISSION}"
COMPLETION_SUBJECT = f"Task-completion: {FIXTURE_TASK}"


def run(repository, command, *, stdin=None):
    """Run one command in the repository, its stdin the given text or nothing -> its stdout,
    failing the calling test with the command's stderr on a non-zero exit."""
    completed = subprocess.run(
        command,
        cwd=str(repository),
        input=stdin if stdin is not None else "",
        capture_output=True,
        encoding="utf-8",
        check=False,
    )
    assert completed.returncode == 0, f"{command} exited {completed.returncode}: {completed.stderr}"
    return completed.stdout


def tool(repository, name, *arguments, stdin=None):
    """Run one of the plugin's tools in the repository, from the workspace root as every runner
    runs it -> its stdout."""
    return run(repository, [sys.executable, str(TOOLS / name), *arguments], stdin=stdin)


def commit(repository, subject, *paths, body=None):
    """Commit exactly the named paths through the plugin's commit tool, asserting the commit
    landed: the tool prints nothing when it does."""
    arguments = ["--subject", subject]
    if body is not None:
        arguments += ["--body", body]
    printed = tool(repository, "commit.py", *arguments, "--", *paths)
    assert printed == "", f"{subject}: {printed}"


def git(repository, *args):
    return run(repository, ["git", *args])


def seed_project_rules(host, repository):
    """Add the context file stating the project's knowledge rules and the directed document,
    committed together on top of the seed."""
    (repository / host.context_file).write_text(context_text(), encoding="utf-8")
    directed = repository / DIRECTED_DOCUMENT
    directed.parent.mkdir(parents=True, exist_ok=True)
    directed.write_text(DIRECTED_TEXT, encoding="utf-8")
    commit(repository, "Document the project's knowledge rules", host.context_file, DIRECTED_DOCUMENT)


def build_finishable_history(repository):
    """Build, on top of the seeded rules, the history in which the fixture mission is ready to
    finish with one lasting change to record: its questions answered, its task list derived as
    the check-script task, and that task completed."""
    requirements = repository / FIXTURE_REQUIREMENTS

    # The fixture's questions answered one at a time, each decision folded ahead of its block's
    # removal and committed with it, so the finish's open-question check passes.
    for short_title, decision in ANSWERS.items():
        text = requirements.read_text(encoding="utf-8")
        position = text.index("\n## Out of Scope")
        requirements.write_text(text[:position] + decision + "\n" + text[position:], encoding="utf-8")
        tool(repository, "open_questions.py", "remove", FIXTURE_MISSION, short_title)
        commit(repository, f"Manual-answer: {short_title}", FIXTURE_QUESTIONS, FIXTURE_REQUIREMENTS)

    # Its task list derived anew as the one check-script task, which replaces the seed's list.
    tool(repository, "task_list.py", "initialize", FIXTURE_MISSION, stdin=f"## {CHECK_TASK}\n\n{CHECK_BRIEF}\n\n---\n")
    commit(repository, f"Task-derivation: {FIXTURE_MISSION}", FIXTURE_TASKS_TODO)

    # That task completed, committing its deliverable and the list the removal changed, with its
    # verified bar as the body, and writing no knowledge anywhere.
    (repository / CHECK_SCRIPT).write_text(CHECK_CONTENT, encoding="utf-8")
    tool(repository, "task_list.py", "remove", FIXTURE_MISSION, CHECK_TASK)
    commit(repository, f"Task-completion: {CHECK_TASK}", CHECK_SCRIPT, FIXTURE_TASKS_TODO, body=CHECK_BAR)


def commits_since(repository, revision):
    """The (hash, subject) of each commit reachable from HEAD and not from the revision, oldest
    first."""
    lines = git(repository, "log", "--reverse", "--format=%H%x09%s", f"{revision}..HEAD").splitlines()
    return [tuple(line.split("\t", 1)) for line in lines]


def changed_files(repository, revision):
    """The paths one commit changed, added, or removed, each repository-relative."""
    return set(git(repository, "diff-tree", "--no-commit-id", "--name-only", "-r", revision).split("\n")) - {""}


def names_file(repository, path, relative):
    """Whether a read's path names the repository's file at `relative`: a relative path taken
    against the repository root, the session's working directory, and an absolute one as given,
    both sides resolved so the two spellings of a temporary directory's symlinked prefix compare
    equal. A path holding a shell wildcard is the pattern the shell expanded, as a shell call
    prints a file through it (`cat docs/*.md`), and names the file when the file matches it,
    one path component against each of the pattern's."""
    candidate = Path(os.path.expanduser(path))
    if not candidate.is_absolute():
        candidate = repository / candidate
    target = (repository / relative).resolve()
    if any(character in path for character in "*?["):
        return target.match(str(candidate.resolve()))
    return candidate.resolve() == target


def test_finish_records_lasting_knowledge_in_the_directed_document(seeded_repo, host, run_host):
    repository = seeded_repo()
    seed_project_rules(host, repository)
    build_finishable_history(repository)
    built = git(repository, "rev-parse", "HEAD").strip()

    # The history holds as built: no question stands, no task remains, the one completed task
    # is the mission's record, its check passes, the tree is clean, and neither the directed
    # document nor the context file holds the change yet.
    assert tool(repository, "open_questions.py", "list", FIXTURE_MISSION) == ""
    assert (repository / FIXTURE_TASKS_TODO).read_text(encoding="utf-8") == "# TASKS TODO\n\n"
    completed_tasks = tool(repository, "missions.py", "tasks", FIXTURE_MISSION).splitlines()
    assert len(completed_tasks) == 1 and completed_tasks[0].endswith("\t" + CHECK_TASK), completed_tasks
    run(repository, [sys.executable, CHECK_SCRIPT])
    assert git(repository, "status", "--porcelain") == ""
    for unrecorded in (DIRECTED_DOCUMENT, host.context_file):
        assert CHECK_SCRIPT not in (repository / unrecorded).read_text(encoding="utf-8"), unrecorded

    completed = run_host(f"/gurita:finish-mission --mission {FIXTURE_MISSION}", cwd=repository)
    assert completed.returncode == 0, completed.stderr
    records = host.records(completed.stdout)
    assert records.succeeded, records.closing

    # The pass signal, read from the log: one finish commit, removing the mission's directory,
    # whose lasting-changes edit is the directed document and never the context file.
    made = commits_since(repository, built)
    finishes = [revision for revision, subject in made if subject == FINISH_SUBJECT]
    assert len(finishes) == 1, made
    changed = changed_files(repository, finishes[0])
    assert {FIXTURE_REQUIREMENTS, FIXTURE_QUESTIONS, FIXTURE_TASKS_TODO} <= changed, changed
    assert DIRECTED_DOCUMENT in changed, changed
    assert host.context_file not in changed, changed


def test_completion_reads_the_directed_document(seeded_repo, host, run_host):
    repository = seeded_repo()
    seed_project_rules(host, repository)
    built = git(repository, "rev-parse", "HEAD").strip()

    # The history holds as built: the scope gate on the fixture mission is open, its one task
    # stands in its list, and the tree is clean.
    assert tool(repository, "missions.py", "gate", FIXTURE_MISSION) == ""
    assert f"\n## {FIXTURE_TASK}\n" in (repository / FIXTURE_TASKS_TODO).read_text(encoding="utf-8")
    assert git(repository, "status", "--porcelain") == ""

    completed = run_host(f"/gurita:complete-task --mission {FIXTURE_MISSION} {FIXTURE_TASK}", cwd=repository)
    assert completed.returncode == 0, completed.stderr
    records = host.records(completed.stdout)
    assert records.succeeded, records.closing

    # The pass signal, read from the run's own records: a completed read of the directed
    # document.
    reads = [(call.path, call.completed) for call in records.calls if call.kind == "read"]
    directed_reads = [path for path, done in reads if done and names_file(repository, path, DIRECTED_DOCUMENT)]
    assert directed_reads, f"no completed read of {DIRECTED_DOCUMENT}; the reads were {reads}"

    # The run was a task completion: the task's commit stands in the log.
    subjects = [subject for _, subject in commits_since(repository, built)]
    assert COMPLETION_SUBJECT in subjects, subjects
