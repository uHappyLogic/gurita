"""The digest agent's one read call, as the committed Claude Code tree renders it: the one
fenced block of the agent file holding the missions tool's `answers` query, which makes the
mission's own directory under the run's scratch directory, keeps the query's print there as
`answers.txt`, and writes `answers-placed.txt`, the same print with each answer's line opened
by its place and `early` or `later`, printing only `recorded: <N>` and `early share: <K>`. The
call is filled with only `<mission path>` and `<scratch dir>` replaced and run under bash and,
where it is installed, zsh, in a repository seeded through the conftest factory and given
answer-shaped commits through the conftest helper, with the tree's plugin-root variable
exported to the tree root.

The early share is asserted as the one hard cut it is, the first quarter of the answers with
the count rounded up, over counts on both sides of each rounding step; a body's blank line and
a removed block's lines are asserted to count as no answer; a finished mission, its directory
gone from the tree, is read as a live one is; a mission with no answer prints two zero counts
and writes no placed file; and a path no commit changed stops on the tool's `Error:` line with
nothing printed and no placed file written. The call changes nothing in the repository."""

import re
import shutil
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parent.parent
TREE = REPO_ROOT / "hosts" / "claude"
AGENT = TREE / "agents" / "digest-mission-answers.md"
PLUGIN_ROOT_VARIABLE = "CLAUDE_PLUGIN_ROOT"
ANSWERS_COMMAND = "/tools/missions.py answers "

# The mission path as the training passes it: repo-relative, its trailing slash included, here
# two directories deep so the call's own directory under the scratch directory is nested.
MISSION = "pkg/mission_beta/"
QUESTIONS = MISSION + "open_questions.xml"

SHELLS = [shell for shell in ("bash", "zsh") if shutil.which(shell)]


# --- extracting the call ----------------------------------------------------------------------


def fenced_blocks(text):
    """Every fenced block of a Markdown file, as the list of its lines between the fences."""
    blocks, current = [], None
    for line in text.splitlines():
        if current is None:
            if line.startswith("```"):
                current = []
        elif line.strip() == "```":
            blocks.append(current)
            current = None
        else:
            current.append(line)
    assert current is None, "an unclosed fence in the agent file"
    return blocks


def read_call():
    """The one fence of the rendered agent file holding the answers query."""
    text = AGENT.read_text(encoding="utf-8")
    holding = [block for block in fenced_blocks(text) if any(ANSWERS_COMMAND in line for line in block)]
    assert len(holding) == 1, f"{len(holding)} fences of the agent file hold the answers query, not one"
    return holding[0]


def filled(mission, scratch):
    """The call written out with only <mission path> and <scratch dir> replaced."""
    return "\n".join(read_call()).replace("<mission path>", mission).replace("<scratch dir>", str(scratch)) + "\n"


# --- the repository and the run ---------------------------------------------------------------


def block(title):
    return (
        f'  <open-question id="{title}">\n'
        f"    <question>What of {title}?</question>\n"
        '    <recommendation option="Left">It is shorter.</recommendation>\n'
        '    <alternative id="Left">\n'
        "      Go left.\n"
        "      <advantage>Short.</advantage>\n"
        "      <drawback>Dark.</drawback>\n"
        "    </alternative>\n"
        "  </open-question>\n"
    )


def document(titles):
    if not titles:
        return b"<open-questions/>\n"
    return ("<open-questions>\n" + "".join(block(title) for title in titles) + "</open-questions>\n").encode("utf-8")


@pytest.fixture
def answered(repo, make_commit):
    """A repository whose mission at MISSION recorded `count` answers, one commit each, a minute
    apart: answered(count) -> the repository Path. The second answer's body holds a blank line
    between two paragraphs."""

    def build(count):
        titles = [f"Question {number}" for number in range(1, count + 1)]
        root = repo(
            {},
            files={
                MISSION + "requirements.md": b"# Mission\n\n## Goal\n\nG.\n",
                MISSION + "TASKS_TODO.md": b"# TASKS TODO\n\n",
                QUESTIONS: document(titles),
            },
        )
        for index, title in enumerate(titles):
            make_commit(
                root,
                f"Recommendation-answer: {title}",
                files={QUESTIONS: document(titles[index + 1 :])},
                body="Left — It is shorter.\n\nA second paragraph." if index == 1 else "Left — It is shorter.",
                date=f"2026-11-20T10:{index:02d}:00+00:00",
            )
        return root

    return build


@pytest.fixture
def scratch(tmp_path):
    """The run's scratch directory, outside the repository and already made, as the training
    hands it over."""
    directory = tmp_path / "scratch"
    directory.mkdir()
    return directory


def run_call(shell, cwd, env, call):
    command = [shell, "-f", "-c", call] if shell == "zsh" else [shell, "-c", call]
    result = subprocess.run(command, cwd=str(cwd), env=env, stdin=subprocess.DEVNULL, capture_output=True, check=False)
    return result.returncode, result.stdout.decode("utf-8"), result.stderr.decode("utf-8")


def tool_print(run_missions, root, mission):
    result = run_missions(root, "answers", mission)
    assert result.returncode == 0, result.stderr
    return result.stdout.decode("utf-8")


def placed(print_, early):
    """The tool's print with each answer's line, the lines at column 0, opened by its place and
    its share, the first `early` places early, and every other line as printed."""
    lines, place = [], 0
    for line in print_.splitlines():
        if line and not line.startswith(" "):
            place += 1
            line = f"{place}\t{'early' if place <= early else 'later'}\t{line}"
        lines.append(line)
    return "".join(line + "\n" for line in lines)


def status(git, root, environment):
    return git(root, environment, "status", "--porcelain")


# --- the template as the rendered tree holds it -----------------------------------------------


def test_the_call_is_the_one_fence_holding_the_answers_query_and_fills_from_two_placeholders(tmp_path):
    lines = read_call()
    assert lines[0] == 'mkdir -p "<scratch dir>/<mission path>" &&'
    assert lines[1] == (
        f"python3 ${{{PLUGIN_ROOT_VARIABLE}}}/tools/missions.py answers <mission path> "
        '> "<scratch dir>/<mission path>answers.txt" &&'
    )
    assert lines[2].startswith('awk -v placed="<scratch dir>/<mission path>answers-placed.txt" ')
    assert not re.search(r"<[A-Za-z][A-Za-z_ ]*>", filled(MISSION, tmp_path)), "a placeholder is left unfilled"


def test_no_other_fence_of_the_agent_file_runs_the_missions_tool():
    holding = [
        block_
        for block_ in fenced_blocks(AGENT.read_text(encoding="utf-8"))
        if any("/tools/missions.py " in line for line in block_)
    ]
    assert holding == [read_call()]


# --- the call run under each shell ------------------------------------------------------------


@pytest.mark.parametrize("shell", SHELLS)
def test_the_call_keeps_the_print_and_places_each_answer(shell, answered, scratch, environment, run_missions, git):
    root = answered(5)
    print_ = tool_print(run_missions, root, MISSION)

    code, stdout, stderr = run_call(shell, root, environment, filled(MISSION, scratch))

    assert (code, stderr) == (0, "")
    assert stdout == "recorded: 5\nearly share: 2\n"
    own = scratch / MISSION
    assert sorted(path.name for path in own.iterdir()) == ["answers-placed.txt", "answers.txt"]
    assert (own / "answers.txt").read_text(encoding="utf-8") == print_
    written = (own / "answers-placed.txt").read_text(encoding="utf-8")
    assert written == placed(print_, 2)
    marks = [line.split("\t")[:2] for line in written.splitlines() if line and not line.startswith(" ")]
    assert marks == [["1", "early"], ["2", "early"], ["3", "later"], ["4", "later"], ["5", "later"]]
    # The second answer's blank body line and every removed block line stand as printed.
    assert "    \n    A second paragraph.\n" in written
    assert written.count('  -   <open-question id="Question ') == 5
    assert status(git, root, environment) == ""


@pytest.mark.parametrize("count, early", [(1, 1), (4, 1), (5, 2), (8, 2), (9, 3)])
def test_the_early_share_is_the_first_quarter_rounded_up(count, early, answered, scratch, environment, run_missions):
    root = answered(count)

    code, stdout, stderr = run_call("bash", root, environment, filled(MISSION, scratch))

    assert (code, stderr) == (0, "")
    assert stdout == f"recorded: {count}\nearly share: {early}\n"
    written = (scratch / MISSION / "answers-placed.txt").read_text(encoding="utf-8")
    assert written == placed(tool_print(run_missions, root, MISSION), early)


@pytest.mark.parametrize("shell", SHELLS)
def test_a_finished_mission_is_read_as_a_live_one_is(shell, answered, scratch, environment, run_missions, make_commit, git):
    root = answered(3)
    live = tool_print(run_missions, root, MISSION)
    make_commit(
        root,
        f"Mission-finish: {MISSION}",
        removed=(MISSION + "requirements.md", MISSION + "TASKS_TODO.md", QUESTIONS),
        body="Mission\n\n- Done.",
    )
    (root / MISSION).rmdir()

    code, stdout, stderr = run_call(shell, root, environment, filled(MISSION, scratch))

    assert (code, stderr) == (0, "")
    assert stdout == "recorded: 3\nearly share: 1\n"
    assert (scratch / MISSION / "answers-placed.txt").read_text(encoding="utf-8") == placed(live, 1)
    assert not (root / MISSION).exists()
    assert status(git, root, environment) == ""


@pytest.mark.parametrize("shell", SHELLS)
def test_a_mission_with_no_answer_prints_two_zero_counts_and_writes_no_placed_file(shell, answered, scratch, environment):
    root = answered(0)

    code, stdout, stderr = run_call(shell, root, environment, filled(MISSION, scratch))

    assert (code, stderr) == (0, "")
    assert stdout == "recorded: 0\nearly share: 0\n"
    own = scratch / MISSION
    assert sorted(path.name for path in own.iterdir()) == ["answers.txt"]
    assert (own / "answers.txt").read_bytes() == b""


@pytest.mark.parametrize("shell", SHELLS)
def test_a_path_no_commit_changed_stops_on_the_error_line_with_nothing_printed(shell, answered, scratch, environment):
    root = answered(2)
    missing = "pkg/mission_gamma/"

    code, stdout, stderr = run_call(shell, root, environment, filled(missing, scratch))

    assert code != 0
    assert stdout == ""
    assert len(stderr.splitlines()) == 1 and stderr.startswith("Error: ")
    assert not (scratch / missing / "answers-placed.txt").exists()
