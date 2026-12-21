"""The agent-dispatch tests: three headless processes of the chosen host, each dispatching one
plugin agent directly through the host's own dispatch mechanism, with the real prompt the
host's orchestrator skill would hand it, so no orchestrator skill stands between the test and
the agent.

- `provide-alternatives-to-open-question` is dispatched with a fixture Short Title, the
  seeded mission directory, and a scratch directory this test created. Its pass signal is
  the one file its contract has it land, `<scratch dir>/<Short Title>.xml`, holding
  `<alternative>` elements, with the seeded repository left exactly as committed.
- `complete-task` is dispatched with the heading of the fixture's one trivial task, the
  seeded mission directory, and a scratch directory this test created. Its pass signal is
  the task's deliverable landed in the seeded repository, the task's section removed from
  `TASKS_TODO.md` in the task-list tool's rendering with no other file written beside it, and
  the two files its contract has it land: `<scratch dir>/body.txt`, holding the acceptance bar
  as `- ` bullets and nothing else, and `<scratch dir>/paths.txt`, naming the task's whole
  change set one path per line (the deliverable and the task list), with nothing staged and
  nothing committed.
- `digest-mission-answers` is dispatched with the fixture mission's path and a scratch
  directory this test created, in a seeded repository whose history, built here through the
  plugin's own tools, holds that mission finished with three recorded answers: an accepted
  recommendation, an alternative taken over the recommendation with no reason recorded, and a
  second accepted recommendation, with no principle store standing. Its pass signal is the
  three files its contract has it land in the mission's own directory under the scratch
  directory: `answers.txt`, equal to the missions tool's own `answers` print,
  `answers-placed.txt`, that print with each answer's line opened by its place and its share,
  and `digest.md`, renamed into place, holding the title line and the five sections in their
  fixed order, the two counts its call printed, `- none` for the absent store, and the one
  override on one line, by its hash, with no reason recorded for it, with the seeded
  repository left exactly as built.

Each agent reaches its files only through the write and shell tools (the alternatives agent
runs the open-question tool, writes its file, and renames it; the completion agent writes the
deliverable, runs the task-list tool's remove, and writes its body file and path file; the
digest agent runs its one read call, writes its file, and renames it), so a
landed file is the proof those tools were granted: an agent without them cannot land one, whatever it
reports. Nothing of an agent's final message is read or judged, and no transcript record is
opened; the pass signal is the files alone.

The process's records are read for one thing only: that the process dispatched the named
agent with that prompt, the prompt left uncompared on a host whose records keep no readable
copy of it, and wrote no file and ran no command of its own, so a landed file is the agent's
work and not the dispatching process's. The dispatching process's prompt is
worded, and its records read, only through the chosen host's entry, which names the host's
dispatch mechanism, the name its records give the dispatched agent, and the prompt that agent
is handed, and whose parser holds the host's write, shell, and dispatch tool names, so nothing
here names a host. A dispatched agent's own tool calls are not the dispatching process's, so
those records say nothing about the agent's work.
"""

import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
# The plugin's tools, byte-identical in every host tree, run from the source layer so the
# digest test's history is built the same way whichever host the suite drives.
TOOLS = REPO_ROOT / "core" / "tools"

# The fixture mission, by the path the seeded copy holds it under, written as the required
# `--mission <path>` takes it, trailing slash included.
FIXTURE_MISSION = "mission_pocket-ledger-foundations/"
# A block of the fixture's open_questions.xml, by its Short Title.
SHORT_TITLE = "Data file format"
# The fixture's one trivial task, by its `##` heading, and the file it has the agent create.
TASK_TITLE = "Add The Project README"
TASK_DELIVERABLE = "README.md"
TASK_DELIVERABLE_HEADING = "# Pocket Ledger"
# The completion agent's return: two fixed file names inside the run's scratch directory.
BODY_FILE = "body.txt"
PATH_FILE = "paths.txt"

# The three plugin agents, by the names their agent files carry.
ALTERNATIVES_AGENT = "provide-alternatives-to-open-question"
COMPLETION_AGENT = "complete-task"
DIGEST_AGENT = "digest-mission-answers"
# The short label each dispatch carries where the host's dispatch mechanism takes one.
ALTERNATIVES_LABEL = SHORT_TITLE
COMPLETION_LABEL = "Task completer"
DIGEST_LABEL = "Answer digest"

# The digest agent's return: its three fixed file names inside the mission's own directory
# under the run's scratch directory, and the five sections of its digest, in their fixed order.
ANSWERS_FILE = "answers.txt"
PLACED_FILE = "answers-placed.txt"
DIGEST_FILE = "digest.md"
DIGEST_SECTIONS = ["Answers", "Candidate principles", "Store entries", "Overrides", "Directions"]

# The fixture's three questions as the digest test's history answers them, in this order: each
# one's Short Title, the alternatives and the recommendation its block is given, the id of the
# alternative recorded as its answer, and the decision the answer folds into `## Decisions`.
# The first and the third record the recommended option; the second records another one, an
# override whose commit carries no reason. Three answers make the early share the first place
# alone.
DIGEST_ANSWERS = (
    (
        "Data file format",
        """\
<alternative id="JSON document">
  One JSON document holding a list of entries, each with its amount, category, and date.
  <advantage>The standard library reads and writes it with no format code of the ledger's own.</advantage>
  <drawback>The whole file is rewritten every time an expense is added.</drawback>
</alternative>
<alternative id="CSV rows">
  One row per expense, appended to the end of the file.
  <advantage>Adding an expense touches only the end of the file, and any spreadsheet opens it.</advantage>
  <drawback>Quoting and the header row are the ledger's own code to get right.</drawback>
</alternative>
""",
        """\
<recommendation option="JSON document">A few dozen expenses a month keep the file small, so rewriting it whole costs nothing, and the standard library reads and writes it with no format code of the ledger's own.</recommendation>
""",
        "JSON document",
        "- **Data file format.** The data file is one JSON document holding a list of entries, "
        "each with its amount, category, and date.",
    ),
    (
        "Date input form",
        """\
<alternative id="ISO date required">
  Every expense is entered with its date as an ISO 8601 calendar date, YYYY-MM-DD.
  <advantage>A date the user typed is never wrong by default.</advantage>
  <drawback>The user types today's date on nearly every entry.</drawback>
</alternative>
<alternative id="ISO date or today">
  A date is entered as an ISO 8601 calendar date, YYYY-MM-DD, and an entry given none takes today's.
  <advantage>The common case, an expense entered the day it was made, costs no typing.</advantage>
  <drawback>An expense entered a day late is dated wrong unless the user remembers to give its date.</drawback>
</alternative>
""",
        """\
<recommendation option="ISO date required">A date the user typed is never wrong by default, and one strict form needs no rule for what a missing date means.</recommendation>
""",
        "ISO date or today",
        "- **Date input form.** A date is entered as an ISO 8601 calendar date, YYYY-MM-DD, "
        "and an entry given no date takes today's.",
    ),
    (
        "Summary period selection",
        """\
<alternative id="Calendar month">
  A summary covers one calendar month, named as YYYY-MM, and the current month when none is named.
  <advantage>It is the period the user reads at month end, named by one argument.</advantage>
  <drawback>A period that is not a calendar month cannot be asked for.</drawback>
</alternative>
<alternative id="Date range">
  A summary covers the days between a first and a last date, both given as YYYY-MM-DD.
  <advantage>Any period can be asked for.</advantage>
  <drawback>The month-end summary takes two dates typed in full, and the range needs checking.</drawback>
</alternative>
""",
        """\
<recommendation option="Calendar month">The user reads the summary at month end, so the month is the period asked for, and one YYYY-MM argument needs no range check.</recommendation>
""",
        "Calendar month",
        "- **Summary period selection.** A summary covers one calendar month, named as YYYY-MM, "
        "and the current month when none is named.",
    ),
)
# The answer the history records as an override: the one whose recorded option is not its
# block's recommended one.
OVERRIDDEN = "Date input form"
# The finished mission's summary, its finish commit's body: its title, a blank line, a bullet.
DIGEST_SUMMARY = "Pocket Ledger Foundations\n\n- Decided the data file's format, the date's input form, and the summary's period"


def alternatives_prompt(mission_dir, scratch_dir):
    """The alternatives pass's dispatch prompt, as its orchestrator skill shows it: the Short
    Title, the resolved mission directory, and the run's scratch directory, nothing else."""
    return (
        "Enumerate the alternatives for this single open question.\n\n"
        f"Short Title: {SHORT_TITLE}\n\n"
        f"Mission directory: {mission_dir}\n\n"
        f"Scratch directory: {scratch_dir}"
    )


def completion_prompt(mission_dir, scratch_dir):
    """The completion orchestrator's dispatch prompt, as complete-all-tasks shows it: the
    task's heading, the resolved mission directory, and the run's scratch directory,
    nothing else."""
    return (
        f'Complete the task named: "{TASK_TITLE}"\n\n'
        f"Mission directory: {mission_dir}\n\n"
        f"Scratch directory: {scratch_dir}"
    )


def digest_prompt(mission_path, scratch_dir):
    """The principle training's dispatch prompt, as the digest agent's file shows it: the
    finished mission's repo-relative path and the run's scratch directory, nothing else."""
    return (
        "Condense the recorded answers of this finished mission.\n\n"
        f"Mission path: {mission_path}\n\n"
        f"Scratch directory: {scratch_dir}"
    )


def words_of(text):
    """The text with its whitespace runs folded, so a recorded prompt is compared on its words
    and a blank line or trailing newline the dispatching process rendered differently does
    not count as a different prompt."""
    return " ".join((text or "").split())


def assert_dispatched_only(host, completed, dispatch):
    """The process ended normally, dispatched exactly the named agent with the real prompt,
    and did none of the work itself: no write or shell call of its own. Where the host's
    records keep no readable copy of the handed-over prompt, which the entry's Dispatch gives
    as a handover of None, the dispatches are compared by their count and agent alone."""
    assert completed.returncode == 0, completed.stderr
    calls = host.records(completed.stdout).calls
    made = [(call.target, call.prompt) for call in calls if call.kind == "dispatch"]

    def compared(target, text):
        return (target,) if dispatch.handover is None else (target, words_of(text))

    assert [compared(target, text) for target, text in made] == [
        compared(dispatch.target, dispatch.handover)
    ], (
        f"expected one dispatch of {dispatch.target} with the real prompt; the dispatches were "
        f"{made} and the calls were {[(call.kind, call.name) for call in calls]}"
    )
    own_work = [call.name for call in calls if call.kind in ("write", "shell")]
    assert own_work == [], own_work


def repository_paths(repository, text):
    """The path file's lines, each taken whole and a line holding nothing skipped, as the
    commit tool reads them, and each as the repository-relative path git reads it as from the
    repository root, where the orchestrator commits: a relative line taken against that root
    and an absolute one as given, so the agent may record either form. A line naming a path
    outside the repository is kept as written, so it fails the comparison it is part of."""
    root = repository.resolve()
    paths = []
    for line in text.split("\n"):
        if not line:
            continue
        path = Path(line)
        if not path.is_absolute():
            path = root / path
        try:
            paths.append(path.resolve().relative_to(root).as_posix())
        except ValueError:
            paths.append(line)
    return paths


def git(repository, *args):
    return subprocess.run(
        ["git", *args],
        cwd=str(repository),
        stdin=subprocess.DEVNULL,
        capture_output=True,
        encoding="utf-8",
        check=True,
    ).stdout


def tool(repository, name, *arguments, stdin=None):
    """Run one of the plugin's tools in the repository, from the workspace root as every runner
    runs it, its stdin the given text or nothing -> its stdout, failing the calling test with
    the tool's stderr on a non-zero exit."""
    completed = subprocess.run(
        [sys.executable, str(TOOLS / name), *arguments],
        cwd=str(repository),
        input=stdin if stdin is not None else "",
        capture_output=True,
        encoding="utf-8",
    )
    assert completed.returncode == 0, f"{name} {arguments} exited {completed.returncode}: {completed.stderr}"
    return completed.stdout


def commit(repository, subject, *paths, body=None, removals=()):
    """Commit exactly the named paths, and the named removals, through the plugin's commit tool,
    asserting the commit landed: the tool prints nothing when it does."""
    arguments = ["--subject", subject]
    if body is not None:
        arguments += ["--body", body]
    for removal in removals:
        arguments += ["--remove", removal]
    printed = tool(repository, "commit.py", *arguments, "--", *paths)
    assert printed == "", f"{subject}: {printed}"


def build_finished_mission(repository):
    """Build, on top of the seed, the history the digest agent reads: the fixture mission's
    three questions given their alternatives and recommendations, each then answered in its
    own commit as DIGEST_ANSWERS records it, the decision folded ahead of its block's removal,
    under the subject and with the lifted body the answer skills commit, and the mission
    finished by the `Mission-finish: <path>` commit that removes its directory."""
    questions = FIXTURE_MISSION + "open_questions.xml"
    requirements = FIXTURE_MISSION + "requirements.md"

    for title, alternatives, _, _, _ in DIGEST_ANSWERS:
        tool(repository, "open_questions.py", "embed", "--alternatives", FIXTURE_MISSION, title, stdin=alternatives)
        commit(repository, f"Alternatives-annotation: {title}", questions)
    for title, _, recommendation, _, _ in DIGEST_ANSWERS:
        tool(repository, "open_questions.py", "embed", "--recommendation", FIXTURE_MISSION, title, stdin=recommendation)
    commit(repository, f"Recommendation-annotation: {FIXTURE_MISSION}", questions)

    for title, _, _, recorded, decision in DIGEST_ANSWERS:
        if title == OVERRIDDEN:
            marker = "Alternative-answer"
            body = tool(repository, "open_questions.py", "lift", "--alternative", recorded, FIXTURE_MISSION, title)
        else:
            marker = "Recommendation-answer"
            body = tool(repository, "open_questions.py", "lift", FIXTURE_MISSION, title)
        path = repository / requirements
        text = path.read_text(encoding="utf-8")
        position = text.index("\n## Out of Scope")
        path.write_text(text[:position] + decision + "\n" + text[position:], encoding="utf-8")
        tool(repository, "open_questions.py", "remove", "--option", recorded, FIXTURE_MISSION, title)
        commit(repository, f"{marker}: {title}", questions, requirements, body=body.strip())

    commit(repository, f"Mission-finish: {FIXTURE_MISSION}", body=DIGEST_SUMMARY, removals=(FIXTURE_MISSION,))


def sections_of(digest):
    """The digest's sections, keyed by their `## ` headings in the order they stand, each the
    list of its lines holding anything."""
    sections = {}
    current = None
    for line in digest.splitlines():
        if line.startswith("## "):
            current = sections.setdefault(line[3:], [])
        elif current is not None and line.strip():
            current.append(line)
    return sections


def test_the_alternatives_agent_lands_its_scratch_file(seeded_repo, host, run_host, tmp_path):
    repository = seeded_repo()
    scratch = tmp_path / "scratch"
    scratch.mkdir()
    dispatch = host.dispatch(
        ALTERNATIVES_AGENT, ALTERNATIVES_LABEL, alternatives_prompt(repository / FIXTURE_MISSION, scratch)
    )

    completed = run_host(dispatch.prompt, cwd=repository)
    assert_dispatched_only(host, completed, dispatch)

    # The pass signal: the agent's return file, at the path the orchestrator derives from the
    # Short Title alone, renamed into place with no temporary name left behind.
    landed = scratch / f"{SHORT_TITLE}.xml"
    assert landed.is_file(), f"no {landed.name} in {scratch}; it holds {sorted(path.name for path in scratch.iterdir())}"
    assert not (scratch / f"{SHORT_TITLE}.xml.part").exists()

    # It holds <alternative> elements and nothing else: the elements the embedding tool keys
    # on, each with its id and its advantage and drawback children.
    text = landed.read_text(encoding="utf-8")
    assert text.strip().startswith("<alternative"), text
    assert text.strip().endswith("</alternative>"), text
    elements = list(ET.fromstring(f"<root>{text}</root>"))
    assert elements, text
    assert all(element.tag == "alternative" for element in elements), [element.tag for element in elements]
    for element in elements:
        assert element.get("id"), ET.tostring(element, encoding="unicode")
        assert element.find("advantage") is not None, ET.tostring(element, encoding="unicode")
        assert element.find("drawback") is not None, ET.tostring(element, encoding="unicode")

    # Read-only toward the project: the seeded repository is exactly as committed.
    assert git(repository, "status", "--porcelain") == ""


def test_the_completion_agent_lands_the_task_its_body_file_and_its_path_file(seeded_repo, host, run_host, tmp_path):
    repository = seeded_repo()
    mission = repository / FIXTURE_MISSION
    scratch = tmp_path / "scratch"
    scratch.mkdir()
    dispatch = host.dispatch(COMPLETION_AGENT, COMPLETION_LABEL, completion_prompt(mission, scratch))

    completed = run_host(dispatch.prompt, cwd=repository)
    assert_dispatched_only(host, completed, dispatch)

    # The task's deliverable, landed by the agent's file-writing tool.
    deliverable = repository / TASK_DELIVERABLE
    assert deliverable.is_file(), sorted(path.name for path in repository.iterdir())
    assert deliverable.read_text(encoding="utf-8").splitlines()[0] == TASK_DELIVERABLE_HEADING

    # The section removed by the task-list tool: TASKS_TODO.md is the bare heading the tool
    # renders, and the mission directory gained no file, so no section was moved anywhere.
    seeded_files = sorted(git(repository, "ls-files", "--", FIXTURE_MISSION).split())
    todo = (mission / "TASKS_TODO.md").read_text(encoding="utf-8")
    assert todo == "# TASKS TODO\n\n", todo
    present = sorted(path.relative_to(repository).as_posix() for path in mission.iterdir())
    assert present == seeded_files, present

    # The pass signal: the agent's two return files, at their fixed names inside the scratch
    # directory, and nothing else written there.
    written = sorted(path.name for path in scratch.iterdir())
    assert written == [BODY_FILE, PATH_FILE], f"expected only {BODY_FILE} and {PATH_FILE} in {scratch}; it holds {written}"

    # The body file holds the acceptance bar and nothing else: one `- ` bullet per criterion,
    # with no label, brief, or other line.
    bar = [line for line in (scratch / BODY_FILE).read_text(encoding="utf-8").splitlines() if line.strip()]
    assert bar, "the body file holds no criterion"
    assert all(line.startswith("- ") for line in bar), bar

    # The path file names the task's whole change set, one path per line, each line taken
    # whole: the deliverable the agent created and the task list the removal changed, and no
    # other path.
    text = (scratch / PATH_FILE).read_text(encoding="utf-8")
    task_list = FIXTURE_MISSION + "TASKS_TODO.md"
    assert set(repository_paths(repository, text)) == {task_list, TASK_DELIVERABLE}, text

    # Nothing staged and nothing committed by the agent: the index matches the seed commit,
    # which stands alone.
    assert git(repository, "diff", "--cached", "--name-only") == ""
    assert git(repository, "rev-list", "--count", "HEAD").strip() == "1"


def test_the_digest_agent_lands_its_digest_file(seeded_repo, host, run_host, tmp_path):
    repository = seeded_repo()
    build_finished_mission(repository)
    built = git(repository, "rev-parse", "HEAD")
    scratch = tmp_path / "scratch"
    scratch.mkdir()

    # The history holds as built: the mission finished and new to a training, its directory
    # gone, and its three answers printed oldest first, the second the one override.
    assert not (repository / FIXTURE_MISSION).exists()
    assert [line.split("\t")[2] for line in tool(repository, "missions.py", "untrained").splitlines()] == [FIXTURE_MISSION]
    answers = tool(repository, "missions.py", "answers", FIXTURE_MISSION)
    recorded = [line.split("\t") for line in answers.splitlines() if line and not line.startswith(" ")]
    assert [(fields[3], fields[4]) for fields in recorded] == [
        ("Recommendation-answer", "Data file format"),
        ("Alternative-answer", OVERRIDDEN),
        ("Recommendation-answer", "Summary period selection"),
    ], recorded
    override_hash = recorded[1][0]

    dispatch = host.dispatch(DIGEST_AGENT, DIGEST_LABEL, digest_prompt(FIXTURE_MISSION, scratch))
    completed = run_host(dispatch.prompt, cwd=repository)
    assert_dispatched_only(host, completed, dispatch)

    # The pass signal: the agent's three files, in the mission's own directory under the
    # scratch directory, the digest renamed into place with no temporary name left behind.
    own = scratch / FIXTURE_MISSION
    assert own.is_dir(), f"no {FIXTURE_MISSION} in {scratch}; it holds {sorted(path.name for path in scratch.iterdir())}"
    written = sorted(path.name for path in own.iterdir())
    assert written == [PLACED_FILE, ANSWERS_FILE, DIGEST_FILE], written

    # The two files its one read call keeps: the missions tool's print as printed, and that
    # print with each answer's line opened by its place and its share, the first of three early.
    assert (own / ANSWERS_FILE).read_text(encoding="utf-8") == answers
    placed = [
        line.split("\t")[:3]
        for line in (own / PLACED_FILE).read_text(encoding="utf-8").splitlines()
        if line and not line.startswith(" ")
    ]
    assert placed == [
        ["1", "early", recorded[0][0]],
        ["2", "later", recorded[1][0]],
        ["3", "later", recorded[2][0]],
    ], placed

    # The digest's fixed shape: its title line naming the mission by its path, and the five
    # sections in order.
    digest = (own / DIGEST_FILE).read_text(encoding="utf-8")
    assert digest.splitlines()[0] == f"# Answer digest: {FIXTURE_MISSION}", digest
    sections = sections_of(digest)
    assert list(sections) == DIGEST_SECTIONS, list(sections)

    # The counts are the two its call printed, no store stands, and the one override is carried
    # on one line, named by its hash, with no reason invented for it.
    assert "- recorded: 3" in sections["Answers"], sections["Answers"]
    assert "- early share: places 1 to 1" in sections["Answers"], sections["Answers"]
    assert sections["Store entries"] == ["- none"], sections["Store entries"]
    [override] = sections["Overrides"]
    assert override.startswith(f"- `{override_hash}`"), override
    assert "reason: none recorded" in override, override

    # Read-only toward the project: the seeded repository is exactly as built.
    assert git(repository, "status", "--porcelain") == ""
    assert git(repository, "rev-parse", "HEAD") == built
