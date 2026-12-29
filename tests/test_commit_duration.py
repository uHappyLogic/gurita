"""The commit tool's Gurita-Duration: trailer: GURITA_STARTED, the moment the task run reached the
task as whole seconds since the Unix epoch, is written as a sixth trailer of the record, the
whole seconds elapsed from it followed by "s" (754s, for instance), closing the record's one
paragraph after Gurita-Resume:, on every commit made in a session holding it, whatever the
subject. A value that is no such moment (blank, not ASCII digits alone, a fraction, a sign, a
date) or that lies in the future writes no such trailer and leaves the commit exactly as the
session without it makes it. The trailer itself is pinned in process through record_trailers
with the clock given; every commit test runs the tool as a subprocess on a repository built on
the conftest git fixtures, whose environment inherits no GURITA_* variable, the variables given
to one call alone, and reads the commit's raw message back from git."""

import time

import pytest

import commit

FIRST = "mission_first/"
TODO = FIRST + "TASKS_TODO.md"
SUBJECT = "Task-completion: Add The CSV Importer"
BAR = "- the first criterion\n- the second criterion"
ATTRIBUTION = "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
NOW = 1_800_000_000

VALUES = {
    "GURITA_HARNESS": "claude",
    "GURITA_MODEL": "opus",
    "GURITA_EFFORT": "xhigh",
    "GURITA_SOURCE": "pick",
    "GURITA_RESUME": "person",
}
RECORD = [
    "Gurita-Harness: claude",
    "Gurita-Model: opus",
    "Gurita-Effort: xhigh",
    "Gurita-Source: pick",
    "Gurita-Resume: person",
]
UNREADABLE = ["", "  ", "abc", "12.5", "-754", "+754", "1e9", "0x10", "2026-11-27T10:00:00Z", "١٢٣", "12 34"]
# The case of a moment still to come, which started() reads from the clock as the test runs. Every
# worker collects this file by itself, so a clock reading among the parameters would give a test
# another id in each of them, on which pytest-xdist stops before any test.
FUTURE = "an hour from now"


# --- the trailer, with the clock given ----------------------------------------------------


def test_the_trailer_is_the_whole_seconds_elapsed_followed_by_s():
    assert commit.record_trailers({"GURITA_STARTED": str(NOW - 754)}, NOW) == ["Gurita-Duration: 754s"]


def test_a_fractional_clock_counts_whole_seconds_only():
    assert commit.record_trailers({"GURITA_STARTED": str(NOW - 754)}, NOW + 0.9) == ["Gurita-Duration: 754s"]


def test_a_moment_equal_to_now_is_zero_seconds():
    assert commit.record_trailers({"GURITA_STARTED": str(NOW)}, NOW) == ["Gurita-Duration: 0s"]


def test_the_value_is_folded_before_it_is_read():
    assert commit.record_trailers({"GURITA_STARTED": f"  {NOW - 60}\n"}, NOW) == ["Gurita-Duration: 60s"]


def test_the_duration_closes_the_record_after_gurita_resume():
    trailers = commit.record_trailers(dict(VALUES, GURITA_STARTED=str(NOW - 754)), NOW)
    assert trailers == RECORD + ["Gurita-Duration: 754s"]


def test_the_duration_follows_whichever_of_the_five_stand():
    values = {"GURITA_EFFORT": "high", "GURITA_HARNESS": "agy", "GURITA_STARTED": str(NOW - 5)}
    assert commit.record_trailers(values, NOW) == ["Gurita-Harness: agy", "Gurita-Effort: high", "Gurita-Duration: 5s"]


@pytest.mark.parametrize("value", UNREADABLE)
def test_a_value_that_is_no_moment_writes_no_trailer(value):
    assert commit.record_trailers({"GURITA_STARTED": value}, NOW) == []
    assert commit.record_trailers(dict(VALUES, GURITA_STARTED=value), NOW) == RECORD


@pytest.mark.parametrize("ahead", [1, 754, 10**12])
def test_a_moment_in_the_future_writes_no_trailer(ahead):
    assert commit.record_trailers({"GURITA_STARTED": str(NOW + ahead)}, NOW) == []
    assert commit.record_trailers(dict(VALUES, GURITA_STARTED=str(NOW + ahead)), NOW) == RECORD


def test_without_the_variable_the_record_is_the_five_alone():
    assert commit.record_trailers(VALUES, NOW) == RECORD
    assert commit.record_trailers({}, NOW) == []


def test_without_a_clock_given_the_tool_reads_its_own():
    before = int(time.time())
    trailers = commit.record_trailers({"GURITA_STARTED": str(before - 754)})
    after = int(time.time())
    assert len(trailers) == 1
    seconds = int(trailers[0].removeprefix("Gurita-Duration: ").removesuffix("s"))
    assert 754 <= seconds <= 754 + after - before


# --- commits made in a session holding the variable -------------------------------------


@pytest.fixture
def project(repo):
    """A repository whose initial commit holds a fixture mission's task list, its
    requirements.md, a README.md, and one note."""
    return repo(
        {FIRST: "parallel_first"},
        files={
            FIRST + "requirements.md": b"# First\n\n## Goal\n\nG.\n",
            "README.md": b"# A project\n",
            "notes/a.md": b"a\n",
        },
    )


def change(root, path="notes/a.md", text="a changed note\n"):
    (root / path).write_text(text, encoding="utf-8")


def message(git, root, environment):
    """The last commit's raw message exactly as git stores it."""
    return git(root, environment, "cat-file", "commit", "HEAD").partition("\n\n")[2]


def committed(run_commit, root, environment, *arguments, values=None):
    """Run the tool once with the given variables added to the fixture environment, asserting
    that the commit landed silently."""
    result = run_commit(root, *arguments, env=dict(environment, **(values or {})))
    assert result.returncode == 0, result.stderr
    assert result.stdout == b"" and result.stderr == b""


def timed(run_commit, root, environment, *arguments, values=None, ago=754):
    """Commit with GURITA_STARTED set `ago` seconds back, returning the clock's whole seconds
    read before and after the call, the span split_duration checks the value against."""
    before = int(time.time())
    started = {"GURITA_STARTED": str(before - ago)}
    committed(run_commit, root, environment, *arguments, values=dict(values or {}, **started))
    after = int(time.time())
    return before, after


def split_duration(text, before, after, ago=754):
    """The message with its Gurita-Duration: value replaced by <N>, the value asserted to lie
    between `ago` and `ago` plus the seconds the call took."""
    head, marker, tail = text.rpartition("Gurita-Duration: ")
    assert marker, text
    value, _, rest = tail.partition("s\n")
    assert value.isdigit() and ago <= int(value) <= ago + after - before + 1, text
    return head + marker + "<N>s\n" + rest


def test_the_duration_alone_closes_the_bar_in_a_paragraph_of_its_own(run_commit, project, git, environment):
    change(project)
    span = timed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md")
    text = split_duration(message(git, project, environment), *span)
    assert text == SUBJECT + "\n\n" + BAR + "\n\nGurita-Duration: <N>s\n"


def test_the_duration_is_the_sixth_trailer_of_the_record_s_one_paragraph(run_commit, project, git, environment):
    change(project)
    span = timed(
        run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=VALUES
    )
    text = split_duration(message(git, project, environment), *span)
    assert text == SUBJECT + "\n\n" + BAR + "\n\n" + "\n".join(RECORD) + "\nGurita-Duration: <N>s\n"
    trailers = git(project, environment, "log", "-1", "--format=%(trailers:only,unfold)").strip().split("\n")
    assert trailers[:5] == RECORD and trailers[5].startswith("Gurita-Duration: ") and len(trailers) == 6


def test_the_duration_joins_a_body_s_closing_trailer_paragraph(run_commit, project, git, environment):
    change(project)
    body = BAR + "\n\n" + ATTRIBUTION
    span = timed(
        run_commit, project, environment, "--subject", SUBJECT, "--body", body, "--", "notes/a.md", values=VALUES
    )
    text = split_duration(message(git, project, environment), *span)
    assert text == (
        SUBJECT + "\n\n" + BAR + "\n\n" + ATTRIBUTION + "\n" + "\n".join(RECORD) + "\nGurita-Duration: <N>s\n"
    )


def test_a_call_with_no_body_takes_the_duration_as_its_whole_body(run_commit, project, git, environment):
    change(project)
    span = timed(run_commit, project, environment, "--subject", SUBJECT, "--", "notes/a.md")
    text = split_duration(message(git, project, environment), *span)
    assert text == SUBJECT + "\n\nGurita-Duration: <N>s\n"


@pytest.mark.parametrize(
    "subject",
    ["Task-submission: A Split Task", "Recommendation-answer: A Question", "A subject naming no marker"],
)
def test_the_duration_is_written_whatever_the_subject(run_commit, project, git, environment, subject):
    change(project)
    span = timed(run_commit, project, environment, "--subject", subject, "--body", BAR, "--", "notes/a.md")
    text = split_duration(message(git, project, environment), *span)
    assert text == subject + "\n\n" + BAR + "\n\nGurita-Duration: <N>s\n"


# --- commits made with no readable moment -------------------------------------------------


def started(value):
    """The GURITA_STARTED value a case names: the value itself, or, for FUTURE, the moment an hour
    from now."""
    return str(int(time.time()) + 3600) if value == FUTURE else value


@pytest.mark.parametrize("value", UNREADABLE + [FUTURE])
def test_an_unreadable_or_future_value_commits_as_without_it(run_commit, project, git, environment, value):
    change(project)
    values = {"GURITA_STARTED": started(value)}
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n"


@pytest.mark.parametrize("value", ["abc", FUTURE], ids=["unreadable", "future"])
def test_an_unreadable_value_leaves_the_rest_of_the_record_as_it_stands(run_commit, project, git, environment, value):
    change(project)
    values = dict(VALUES, GURITA_STARTED=started(value))
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n\n" + "\n".join(RECORD) + "\n"


def test_an_unreadable_value_with_no_body_stays_subject_only(run_commit, project, git, environment):
    change(project)
    committed(run_commit, project, environment, "--subject", SUBJECT, "--", "notes/a.md", values={"GURITA_STARTED": "x"})
    assert message(git, project, environment) == SUBJECT + "\n"


def test_the_suite_environment_inherits_no_started_moment(monkeypatch, request):
    monkeypatch.setenv("GURITA_STARTED", str(int(time.time()) - 754))
    environment = request.getfixturevalue("environment")
    assert "GURITA_STARTED" not in environment


# --- reading the record back ------------------------------------------------------------


def test_the_missions_tool_prints_the_bar_as_given_and_keeps_the_duration_under_with_trailers(
    run_commit, run_missions, project, environment
):
    change(project, TODO, "# TASKS TODO\n")
    timed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", TODO, values=VALUES)
    plain = run_missions(project, "tasks", FIRST, "--with-body")
    assert plain.returncode == 0, plain.stderr
    beneath = [line[4:] for line in plain.stdout.decode("utf-8").splitlines() if line.startswith("    ")]
    assert beneath == BAR.split("\n")
    kept = run_missions(project, "tasks", FIRST, "--with-body", "--with-trailers")
    assert kept.returncode == 0, kept.stderr
    lines = [line[4:] for line in kept.stdout.decode("utf-8").splitlines() if line.startswith("    ")]
    assert lines[-1].startswith("Gurita-Duration: ") and lines[-1].endswith("s")


# --- the contract as stated -------------------------------------------------------------


def test_the_variable_and_token_are_named_apart_from_the_five_copied_as_found():
    assert (commit.STARTED, commit.DURATION) == ("GURITA_STARTED", "Gurita-Duration")
    assert commit.STARTED not in dict(commit.RECORD)


def test_the_docstring_and_the_help_name_the_variable_and_the_token(run_commit, project):
    result = run_commit(project, "--help")
    assert result.returncode == 0
    # argparse wraps its help at hyphens too, so the help is compared with all whitespace gone.
    help_text = "".join(result.stdout.decode("utf-8").split())
    for text in (commit.__doc__, help_text):
        assert "GURITA_STARTED" in text and "Gurita-Duration:" in text and "754s" in text
