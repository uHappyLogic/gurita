"""The commit tool's task run record: each of GURITA_HARNESS, GURITA_MODEL, GURITA_EFFORT,
GURITA_SOURCE, and GURITA_RESUME holding anything but whitespace in the session the tool runs in
is written, its value folded to one line, as a Gurita-Harness:, Gurita-Model:, Gurita-Effort:,
Gurita-Source:, or Gurita-Resume: trailer, in that order, in the one paragraph closing the
commit's body: joining a last paragraph whose every line is a trailer (a Co-Authored-By: line),
a paragraph of its own after the verified bar otherwise, and the whole body of a call with no
body. The subject is never read, and a session without the variables commits exactly as before.
Every test runs the tool as a subprocess on a repository built on the conftest git fixtures,
whose environment inherits no GURITA_* variable, the variables given to one call alone, and
reads the commit's raw message back from git; the missions tool's tasks --with-body then reads
the bar back as it was given."""

import pytest

import commit

NO_OP_LINE = "Nothing committed — none of the paths changed."
FIRST = "mission_first/"
TODO = FIRST + "TASKS_TODO.md"
SUBJECT = "Task-completion: Add The CSV Importer"
BAR = "- the first criterion\n- the second criterion"
ATTRIBUTION = "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"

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
TASK_RUN = {"GURITA_PATH": FIRST, "GURITA_TASK_TITLE": "Add The CSV Importer"}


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


def message(git, root, environment, revision="HEAD"):
    """The commit's raw message exactly as git stores it."""
    return git(root, environment, "cat-file", "commit", revision).partition("\n\n")[2]


def head(git, root, environment):
    return git(root, environment, "rev-parse", "HEAD").strip()


def committed(run_commit, root, environment, *arguments, values=None):
    """Run the tool once with the given variables added to the fixture environment, asserting
    that the commit landed silently."""
    result = run_commit(root, *arguments, env=dict(environment, **(values or {})))
    assert result.returncode == 0, result.stderr
    assert result.stdout == b"" and result.stderr == b""
    return result


def git_trailers(git, root, environment):
    """The trailers git itself reads from the last commit's message."""
    return git(root, environment, "log", "-1", "--format=%(trailers:only,unfold)").strip().split("\n")


# --- a session without the variables ----------------------------------------------------


@pytest.fixture
def inherited(monkeypatch):
    """The suite's own process holding the task run's variables, as a suite run inside a task
    run's session does; requested ahead of environment, so they are set before it is built."""
    for name, value in {**TASK_RUN, **VALUES}.items():
        monkeypatch.setenv(name, value)


def test_the_suite_environment_inherits_no_gurita_variable(inherited, environment, run_commit, project, git):
    assert not [name for name in environment if name.startswith("GURITA_")]
    change(project)
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md")
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n"


def test_without_the_variables_the_body_is_the_bar_as_given(run_commit, project, git, environment):
    change(project)
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md")
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n"


def test_without_the_variables_a_body_ending_in_a_trailer_is_as_given(run_commit, project, git, environment):
    change(project)
    body = BAR + "\n\n" + ATTRIBUTION
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", body, "--", "notes/a.md")
    assert message(git, project, environment) == SUBJECT + "\n\n" + body + "\n"


@pytest.mark.parametrize("body", [None, "", "  \n\n"], ids=["no-body", "empty-body", "blank-body"])
def test_without_the_variables_a_call_with_no_body_stays_subject_only(run_commit, project, git, environment, body):
    change(project)
    arguments = ["--subject", SUBJECT] + ([] if body is None else ["--body", body])
    committed(run_commit, project, environment, *arguments, "--", "notes/a.md")
    assert message(git, project, environment) == SUBJECT + "\n"


def test_the_task_run_s_path_and_title_alone_write_no_trailer(run_commit, project, git, environment):
    change(project)
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=TASK_RUN)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n"


@pytest.mark.parametrize("blank", ["", " ", "\t\n "], ids=["empty", "space", "whitespace"])
def test_a_variable_holding_only_whitespace_counts_as_absent(run_commit, project, git, environment, blank):
    change(project)
    values = {name: blank for name in VALUES}
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n"


def test_an_unlisted_gurita_variable_writes_no_trailer(run_commit, project, git, environment):
    change(project)
    values = {"GURITA_GUIDELINE_VERSION": "abc123", "GURITA_SHORT_TITLE": "A Question"}
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n"


# --- a session holding the variables ------------------------------------------------------


def test_the_record_closes_the_bar_in_a_paragraph_of_its_own(run_commit, project, git, environment):
    change(project)
    values = dict(TASK_RUN, **VALUES)
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n\n" + "\n".join(RECORD) + "\n"
    assert git_trailers(git, project, environment) == RECORD


@pytest.mark.parametrize("index", range(len(RECORD)), ids=[line.split(":")[0] for line in RECORD])
def test_each_variable_alone_writes_its_one_trailer(run_commit, project, git, environment, index):
    change(project)
    name = list(VALUES)[index]
    committed(
        run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md",
        values={name: VALUES[name]},
    )
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n\n" + RECORD[index] + "\n"


def test_a_task_never_resumed_records_the_other_four_in_the_fixed_order(run_commit, project, git, environment):
    change(project)
    values = {"GURITA_SOURCE": "default", "GURITA_EFFORT": "high", "GURITA_MODEL": "opus", "GURITA_HARNESS": "agy"}
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == (
        SUBJECT + "\n\n" + BAR + "\n\n"
        "Gurita-Harness: agy\nGurita-Model: opus\nGurita-Effort: high\nGurita-Source: default\n"
    )


def test_a_body_ending_in_a_trailer_paragraph_shares_it_with_the_record(run_commit, project, git, environment):
    change(project)
    body = BAR + "\n\n" + ATTRIBUTION
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", body, "--", "notes/a.md", values=VALUES)
    assert message(git, project, environment) == (
        SUBJECT + "\n\n" + BAR + "\n\n" + ATTRIBUTION + "\n" + "\n".join(RECORD) + "\n"
    )
    assert git_trailers(git, project, environment) == [ATTRIBUTION] + RECORD


def test_a_body_that_is_only_a_trailer_paragraph_is_joined_by_the_record(run_commit, project, git, environment):
    change(project)
    session = "Claude-Session: https://claude.ai/code/session_0123"
    body = ATTRIBUTION + "\n" + session + "\n\n"
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", body, "--", "notes/a.md", values=VALUES)
    assert message(git, project, environment) == (
        SUBJECT + "\n\n" + ATTRIBUTION + "\n" + session + "\n" + "\n".join(RECORD) + "\n"
    )


@pytest.mark.parametrize(
    "last",
    [
        "- a bullet: with a colon",
        ATTRIBUTION + "\nand a line that is no trailer",
        "Token:value with no space",
        "Two words: value",
        "  Indented-Token: value",
    ],
)
def test_a_last_paragraph_holding_a_line_that_is_no_trailer_gets_the_record_after_it(
    run_commit, project, git, environment, last
):
    change(project)
    body = BAR + "\n\n" + last
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", body, "--", "notes/a.md", values=VALUES)
    assert message(git, project, environment) == SUBJECT + "\n\n" + body + "\n\n" + "\n".join(RECORD) + "\n"


def test_the_body_s_trailing_blank_lines_are_passed_over(run_commit, project, git, environment):
    change(project)
    committed(
        run_commit, project, environment, "--subject", SUBJECT, "--body", BAR + "\n\n\n  \n", "--", "notes/a.md",
        values=VALUES,
    )
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n\n" + "\n".join(RECORD) + "\n"


@pytest.mark.parametrize("body", [None, "", "  \n\n"], ids=["no-body", "empty-body", "blank-body"])
def test_a_call_with_no_body_takes_the_record_as_its_whole_body(run_commit, project, git, environment, body):
    change(project)
    arguments = ["--subject", SUBJECT] + ([] if body is None else ["--body", body])
    committed(run_commit, project, environment, *arguments, "--", "notes/a.md", values=VALUES)
    assert message(git, project, environment) == SUBJECT + "\n\n" + "\n".join(RECORD) + "\n"
    assert git_trailers(git, project, environment) == RECORD


def test_a_value_holding_line_breaks_is_folded_to_one_line(run_commit, project, git, environment):
    change(project)
    values = {"GURITA_HARNESS": "  claude\n", "GURITA_MODEL": "claude-opus\n5-5", "GURITA_EFFORT": "x\r\n\thigh"}
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", values=values)
    assert message(git, project, environment) == (
        SUBJECT + "\n\n" + BAR + "\n\n"
        "Gurita-Harness: claude\nGurita-Model: claude-opus 5-5\nGurita-Effort: x high\n"
    )


@pytest.mark.parametrize(
    "subject",
    [
        "Task-completion: Add The CSV Importer",
        "Task-submission: A Split Task",
        "Recommendation-answer: A Question",
        "Goal-revision: " + FIRST,
        "A subject naming no marker",
    ],
)
def test_the_record_is_written_whatever_the_subject(run_commit, project, git, environment, subject):
    change(project)
    committed(run_commit, project, environment, "--subject", subject, "--body", BAR, "--", "notes/a.md", values=VALUES)
    assert message(git, project, environment) == subject + "\n\n" + BAR + "\n\n" + "\n".join(RECORD) + "\n"


def test_a_path_file_commit_carries_the_record(run_commit, project, git, environment):
    change(project)
    change(project, "README.md", "# A changed project\n")
    (project / "paths.txt").write_text("notes/a.md\nREADME.md\n", encoding="utf-8")
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", BAR, "--path-file", "paths.txt", values=VALUES)
    assert message(git, project, environment) == SUBJECT + "\n\n" + BAR + "\n\n" + "\n".join(RECORD) + "\n"
    files = git(project, environment, "show", "--name-only", "--format=", "HEAD").split()
    assert sorted(files) == ["README.md", "notes/a.md"]


def test_a_removal_commit_carries_the_record(run_commit, project, git, environment):
    subject = "Mission-finish: " + FIRST
    body = "First\n\n- built the first"
    committed(run_commit, project, environment, "--subject", subject, "--body", body, "--remove", FIRST, values=VALUES)
    assert message(git, project, environment) == subject + "\n\n" + body + "\n\n" + "\n".join(RECORD) + "\n"
    assert not (project / FIRST).exists()


def test_a_call_with_nothing_changed_still_commits_nothing(run_commit, project, git, environment):
    before = head(git, project, environment)
    result = run_commit(
        project, "--subject", SUBJECT, "--body", BAR, "--", "notes/a.md", env=dict(environment, **VALUES)
    )
    assert result.returncode == 0
    assert result.stdout.decode("utf-8") == NO_OP_LINE + "\n"
    assert head(git, project, environment) == before


# --- reading the record back ------------------------------------------------------------


def beneath(printed):
    return [line[4:] for line in printed.splitlines() if line.startswith("    ")]


def bodies(run_missions, root):
    result = run_missions(root, "tasks", FIRST, "--with-body")
    assert result.returncode == 0, result.stderr
    return result.stdout.decode("utf-8")


@pytest.mark.parametrize("body", [BAR, BAR + "\n\n" + ATTRIBUTION], ids=["bar", "bar-and-attribution"])
def test_the_missions_tool_prints_the_bar_as_given_beneath_a_recorded_task(run_commit, run_missions, project, environment, body):
    change(project, TODO, "# TASKS TODO\n")
    committed(run_commit, project, environment, "--subject", SUBJECT, "--body", body, "--", TODO, values=VALUES)
    assert beneath(bodies(run_missions, project)) == BAR.split("\n")


def test_the_missions_tool_prints_a_recorded_subject_only_task_with_no_body(run_commit, run_missions, project, environment):
    change(project, TODO, "# TASKS TODO\n")
    committed(run_commit, project, environment, "--subject", SUBJECT, "--", TODO, values=VALUES)
    printed = bodies(run_missions, project)
    assert printed.count("\n") == 1
    assert printed.endswith("\tAdd The CSV Importer\n")


# --- the contract as stated -------------------------------------------------------------


def test_the_record_holds_exactly_the_five_variables_and_their_tokens():
    assert commit.RECORD == tuple(zip(VALUES, (line.split(":")[0] for line in RECORD)))


def test_the_docstring_and_the_help_name_every_variable_and_token(run_commit, project):
    result = run_commit(project, "--help")
    assert result.returncode == 0
    # argparse wraps its help at hyphens too, so the help is compared with all whitespace gone.
    help_text = "".join(result.stdout.decode("utf-8").split())
    for variable, token in commit.RECORD:
        assert variable in commit.__doc__ and token + ":" in commit.__doc__
        assert variable in help_text and token + ":" in help_text
