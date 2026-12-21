"""The missions tool's answers query: every Manual-answer:, Alternative-answer:, and
Recommendation-answer: commit that changed PATH, joined to its mission by the discovery pattern
read with open_questions.xml, live and finished alike, printed oldest first, the order the
answers were recorded, as one column-0 line of five tab-separated fields (hash, date, mission,
marker without its colon, Short Title), the body indented by four spaces with its trailer
paragraph dropped, and the question block the commit removed, verbatim and unparsed, each line
prefixed by "  - ". A block the commit only changed is not printed, an answer joining no
mission (one made under a milestones/ directory) is never printed, and PATH is refused as the
missions query refuses it. Every test runs on a repository seeded through the conftest factory,
then given answer-shaped commits made through the conftest helper."""

import re

import pytest

ALPHA = "mission_alpha/"
BETA = "pkg/mission_beta/"
ATTRIBUTION = "Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>"

FIRST = (
    '  <open-question id="First &amp; Foremost">\n'
    "    <question>Which way, &apos;left&apos; or right?</question>\n"
    '    <recommendation option="Left">It is shorter.</recommendation>\n'
    '    <alternative id="Left">\n'
    "      Go left.\n"
    "      <advantage>Short.</advantage>\n"
    "      <drawback>Dark.</drawback>\n"
    "    </alternative>\n"
    "  </open-question>\n"
)
SECOND = (
    '  <open-question id="Second">\n'
    '    <depends-on question="First &amp; Foremost" option="Left"/>\n'
    "    <question>How fast?</question>\n"
    "  </open-question>\n"
)
SECOND_RECONCILED = '  <open-question id="Second">\n    <question>How fast?</question>\n  </open-question>\n'
THIRD = '  <open-question id="Third">\n    <question>Who goes?</question>\n  </open-question>\n'


def document(*blocks):
    if not blocks:
        return b"<open-questions/>\n"
    return ("<open-questions>\n" + "".join(blocks) + "</open-questions>\n").encode("utf-8")


def mission_files(directory, *blocks):
    return {
        directory + "requirements.md": b"# Mission\n\n## Goal\n\nG.\n",
        directory + "TASKS_TODO.md": b"# TASKS TODO\n\n",
        directory + "open_questions.xml": document(*blocks),
    }


@pytest.fixture
def seeded(repo):
    return repo({}, files={**mission_files(ALPHA, FIRST, SECOND, THIRD), **mission_files(BETA, THIRD)})


def answer(make_commit, repo, directory, subject, blocks, body=None, date=None, decision=b""):
    files = {directory + "open_questions.xml": document(*blocks)}
    if decision:
        files[directory + "requirements.md"] = b"# Mission\n\n## Goal\n\nG.\n\n## Decisions\n\n" + decision
    return make_commit(repo, subject, files=files, body=body, date=date)


def printed(run_missions, repo, path="."):
    result = run_missions(repo, "answers", path)
    assert result.returncode == 0, result.stderr
    assert result.stderr == b""
    return result.stdout.decode("utf-8")


def headers(text):
    return [line.split("\t") for line in text.splitlines() if line and not line.startswith(" ")]


def entries(text):
    """Each answer as (its header fields, its body lines, its block lines), the prefixes taken off."""
    found = []
    for line in text.splitlines():
        if line.startswith("  - "):
            found[-1][2].append(line[4:])
        elif line.startswith("    ") or line == "":
            found[-1][1].append(line[4:])
        else:
            found.append((line.split("\t"), [], []))
    return found


def test_each_answer_prints_its_five_fields_body_and_removed_block(seeded, make_commit, run_missions):
    full = answer(
        make_commit,
        seeded,
        ALPHA,
        "Recommendation-answer: First & Foremost",
        [SECOND_RECONCILED, THIRD],
        body="Left — It is shorter.\n\n" + ATTRIBUTION + "\n",
        date="2026-11-20T10:00:00+00:00",
        decision=b"### First\n\nLeft.\n",
    )
    [(fields, body, block)] = entries(printed(run_missions, seeded))
    assert re.fullmatch(r"[0-9a-f]{4,}", fields[0]) and full.startswith(fields[0])
    assert fields[1:] == ["2026-11-20", ALPHA, "Recommendation-answer", "First & Foremost"]
    assert body == ["Left — It is shorter."]
    assert "\n".join(block) + "\n" == FIRST


def test_a_block_the_answer_only_reconciled_is_not_printed(seeded, make_commit, run_missions):
    answer(make_commit, seeded, ALPHA, "Manual-answer: First & Foremost", [SECOND_RECONCILED, THIRD], body="My own.")
    [(_, _, block)] = entries(printed(run_missions, seeded))
    assert not any("Second" in line for line in block)
    assert block[0] == '  <open-question id="First &amp; Foremost">'


def test_answers_print_oldest_first_and_ties_keep_commit_order(seeded, make_commit, run_missions):
    same = "2026-11-21T10:00:00+00:00"
    answer(make_commit, seeded, ALPHA, "Alternative-answer: Third", [FIRST, SECOND], body="b", date=same)
    answer(make_commit, seeded, ALPHA, "Manual-answer: Second", [FIRST], body="c", date=same)
    answer(make_commit, seeded, BETA, "Recommendation-answer: Third", [], body="a", date="2026-11-19T10:00:00+00:00")
    answer(make_commit, seeded, ALPHA, "Recommendation-answer: First & Foremost", [], body="d", date="2026-11-22T10:00:00+00:00")
    assert [(f[2], f[3], f[4]) for f in headers(printed(run_missions, seeded))] == [
        (BETA, "Recommendation-answer", "Third"),
        (ALPHA, "Alternative-answer", "Third"),
        (ALPHA, "Manual-answer", "Second"),
        (ALPHA, "Recommendation-answer", "First & Foremost"),
    ]


def test_a_mission_path_lists_that_missions_answers_finished_or_live(seeded, make_commit, run_missions):
    answer(make_commit, seeded, ALPHA, "Recommendation-answer: Third", [FIRST, SECOND], body="a")
    answer(make_commit, seeded, BETA, "Manual-answer: Third", [], body="b")
    make_commit(seeded, "Mission-finish: " + BETA, removed=list(mission_files(BETA)), body="Beta\n\n- done")
    assert [f[2] for f in headers(printed(run_missions, seeded, BETA))] == [BETA]
    assert [f[2] for f in headers(printed(run_missions, seeded, ALPHA))] == [ALPHA]
    assert [f[2] for f in headers(printed(run_missions, seeded))] == [ALPHA, BETA]


def test_only_answer_markers_joined_to_one_mission_are_printed(seeded, make_commit, run_missions):
    old = "milestones/milestone_30_old/open_questions.xml"
    make_commit(seeded, "Recommendation-answer: Old", files={old: document(FIRST)})
    make_commit(seeded, "Recommendation-answer: Old", files={old: document()})
    make_commit(seeded, "Question-ordering: " + ALPHA, files={ALPHA + "open_questions.xml": document(THIRD, FIRST, SECOND)})
    make_commit(
        seeded,
        "Recommendation-answer: Both",
        files={ALPHA + "open_questions.xml": document(FIRST, SECOND), BETA + "open_questions.xml": document()},
    )
    assert printed(run_missions, seeded) == ""


def test_a_body_with_only_trailers_prints_no_body_line(seeded, make_commit, run_missions):
    answer(make_commit, seeded, BETA, "Recommendation-answer: Third", [], body=ATTRIBUTION + "\n")
    [(_, body, block)] = entries(printed(run_missions, seeded))
    assert body == []
    assert "\n".join(block) + "\n" == THIRD


def test_a_path_with_no_answer_prints_nothing_and_an_unknown_one_is_refused(seeded, run_missions):
    assert printed(run_missions, seeded, ALPHA) == ""
    result = run_missions(seeded, "answers", "mission_nowhere/")
    assert result.returncode == 1
    assert result.stdout == b""
    [line] = result.stderr.decode("utf-8").splitlines()
    assert line.startswith("Error: ") and "mission_nowhere/" in line
    empty = run_missions(seeded, "answers", "")
    assert empty.returncode == 1 and empty.stderr.decode("utf-8").startswith("Error: ")


def test_the_help_names_the_query_its_markers_and_its_pattern(tmp_path, run_missions):
    top = " ".join(run_missions(tmp_path, "--help").stdout.decode("utf-8").split())
    assert "answers" in top
    text = " ".join(run_missions(tmp_path, "answers", "--help").stdout.decode("utf-8").split())
    for needle in ("Manual-answer:", "Alternative-answer:", "Recommendation-answer:", "**/mission_*/open_questions.xml", "shallow clone"):
        assert needle in text
