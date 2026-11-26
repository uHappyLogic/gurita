"""The missions tool's tasks query with its trailers flag: with --with-trailers beside --with-body
each body printed keeps the trailing paragraph whose every line is a trailer, which every other
print drops, so a reader picks the task run's record out of the print beneath each bar itself;
only the body's outer blank lines are trimmed, every other line printed as it stands indented by
four spaces, and the tool parses nothing of the paragraph. A body holding no trailer paragraph
prints exactly as it does without the flag, a commit with no body is its task line alone, and
--bodies N still bounds the bodies. --with-trailers without --with-body gets argparse's exit 2
with nothing printed. The prints without the flag stay as test_missions_trailers.py pins them.
Every test runs on a repository seeded through the conftest factory, then given task commits made
through the conftest helper, whose messages git keeps verbatim, or through the commit tool under
the task run's variables."""

import pytest

import missions

FIRST = "mission_first/"
TODO = FIRST + "TASKS_TODO.md"
BODY_FLAG = "--with-body"
TRAILERS_FLAG = "--with-trailers"
BODIES_FLAG = "--bodies"
ATTRIBUTION = "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
RECORD = [
    "Gurita-Harness: claude",
    "Gurita-Model: opus",
    "Gurita-Effort: xhigh",
    "Gurita-Source: pick",
    "Gurita-Resume: person",
]
VALUES = {
    "GURITA_HARNESS": "claude",
    "GURITA_MODEL": "opus",
    "GURITA_EFFORT": "xhigh",
    "GURITA_SOURCE": "pick",
    "GURITA_RESUME": "person",
}
BAR = ["- the first criterion", "- the second criterion"]


@pytest.fixture
def seeded(repo):
    return repo({FIRST: "parallel_first"}, files={FIRST + "requirements.md": b"# First\n\n## Goal\n\nG.\n"})


def tasks(run_missions, repo, *args):
    result = run_missions(repo, "tasks", FIRST, *args)
    assert result.returncode == 0, result.stderr
    assert result.stderr == b""
    return result.stdout.decode("utf-8")


def beneath(printed):
    return [line[4:] for line in printed.splitlines() if line.startswith("    ")]


def blocks(printed):
    """The print split at each column-0 line: one [task line, body lines...] list per task."""
    grouped = []
    for line in printed.splitlines(keepends=True):
        if line.startswith("    "):
            grouped[-1].append(line)
        else:
            grouped.append([line])
    return grouped


# --- bodies holding a trailer paragraph -------------------------------------------------


@pytest.mark.parametrize(
    "trailers",
    [RECORD, [ATTRIBUTION], [ATTRIBUTION] + RECORD],
    ids=["record", "attribution", "attribution-and-record"],
)
def test_the_trailing_trailer_paragraph_is_kept_beneath_the_bar(seeded, make_commit, run_missions, trailers):
    make_commit(
        seeded,
        "Task-completion: Recorded Task",
        files={TODO: b"a\n"},
        body="\n".join(BAR) + "\n\n" + "\n".join(trailers) + "\n",
    )
    assert beneath(tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)) == BAR + [""] + trailers
    assert beneath(tasks(run_missions, seeded, BODY_FLAG)) == BAR


def test_only_the_bodys_outer_blank_lines_are_trimmed(seeded, make_commit, run_missions):
    make_commit(
        seeded,
        "Task-completion: Spaced Task",
        files={TODO: b"a\n"},
        body="\n\n" + "\n".join(BAR) + "\n\n\n" + "\n".join(RECORD) + "\n\n\n",
    )
    assert beneath(tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)) == BAR + ["", ""] + RECORD


def test_a_body_that_is_only_a_trailer_paragraph_prints_its_trailers(seeded, make_commit, run_missions):
    make_commit(seeded, "Task-completion: Trailers Only", files={TODO: b"a\n"}, body="\n".join(RECORD) + "\n")
    printed = tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)
    assert printed.splitlines()[0].endswith("\tTrailers Only")
    assert beneath(printed) == RECORD
    assert tasks(run_missions, seeded, BODY_FLAG).count("\n") == 1


def test_the_task_line_is_the_unflagged_querys_line(seeded, make_commit, run_missions):
    make_commit(
        seeded,
        "Task-completion: Recorded Task",
        files={TODO: b"a\n"},
        body="\n".join(BAR) + "\n\n" + "\n".join(RECORD) + "\n",
    )
    printed = tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)
    assert printed.splitlines(keepends=True)[0] == tasks(run_missions, seeded)
    assert printed == tasks(run_missions, seeded) + "".join(
        "    " + line + "\n" for line in BAR + [""] + RECORD
    )


def test_the_tool_parses_nothing_of_the_paragraph(seeded, make_commit, run_missions):
    # A token the commit tool never writes, a repeated one, and a value holding a colon are all
    # printed as they stand, in the order the body holds them.
    trailers = ["Gurita-Model: opus", "Unknown-Token: a: b", "Gurita-Model: sonnet", "X: y"]
    make_commit(
        seeded,
        "Task-completion: Odd Trailers",
        files={TODO: b"a\n"},
        body="\n".join(BAR) + "\n\n" + "\n".join(trailers) + "\n",
    )
    assert beneath(tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)) == BAR + [""] + trailers


def test_the_record_the_commit_tool_writes_reads_back_beneath_the_bar(seeded, run_commit, run_missions, environment):
    (seeded / TODO).write_text("# TASKS TODO\n", encoding="utf-8")
    result = run_commit(
        seeded,
        "--subject",
        "Task-completion: Committed Task",
        "--body",
        "\n".join(BAR) + "\n\n" + ATTRIBUTION,
        "--",
        TODO,
        env=dict(environment, **VALUES),
    )
    assert result.returncode == 0, result.stderr
    assert beneath(tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)) == BAR + ["", ATTRIBUTION] + RECORD
    assert beneath(tasks(run_missions, seeded, BODY_FLAG)) == BAR


# --- bodies holding no trailer paragraph ------------------------------------------------


@pytest.mark.parametrize(
    "body",
    [
        "\n".join(BAR) + "\n",
        "\n\n" + "\n".join(BAR) + "\n\n\n",
        "- the bar\n\n" + ATTRIBUTION + "\nand a line that is no trailer\n",
        ATTRIBUTION + "\n\n- the bar\n",
        "- the bar\n\n- a bullet: with a colon\n",
        "- the bar\n\nToken:value with no space\n",
    ],
    ids=["bar", "outer-blank-lines", "mixed-last-paragraph", "leading-trailer", "colon-bullet", "no-space"],
)
def test_a_body_with_no_trailer_paragraph_prints_as_without_the_flag(seeded, make_commit, run_missions, body):
    make_commit(seeded, "Task-completion: Plain Task", files={TODO: b"a\n"}, body=body)
    assert tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG) == tasks(run_missions, seeded, BODY_FLAG)


def test_a_commit_with_no_body_is_its_task_line_alone(seeded, make_commit, run_missions):
    make_commit(seeded, "Task-completion: Subject Only", files={TODO: b"a\n"})
    printed = tasks(run_missions, seeded, BODY_FLAG, TRAILERS_FLAG)
    assert printed == tasks(run_missions, seeded)
    assert printed.count("\n") == 1


# --- beside the bodies bound ------------------------------------------------------------


@pytest.fixture
def three(seeded, make_commit):
    for title, day in (("Oldest Task", 1), ("Middle Task", 2), ("Newest Task", 3)):
        make_commit(
            seeded,
            "Task-completion: " + title,
            files={TODO: f"{day}\n".encode("utf-8")},
            body="- " + title.lower() + "\n\n" + "\n".join(RECORD) + "\n",
            date=f"2026-03-0{day}T10:00:00+00:00",
        )
    return seeded


@pytest.mark.parametrize("bound", [0, 1, 2, 3])
def test_the_bodies_bound_still_bounds_the_bodies_kept_whole(three, run_missions, bound):
    whole = blocks(tasks(run_missions, three, BODY_FLAG, TRAILERS_FLAG))
    assert [len(block) for block in whole] == [len(RECORD) + 3] * 3
    for flags in (
        (BODY_FLAG, TRAILERS_FLAG, BODIES_FLAG, str(bound)),
        (BODY_FLAG, BODIES_FLAG, str(bound), TRAILERS_FLAG),
    ):
        bounded = blocks(tasks(run_missions, three, *flags))
        assert bounded == [block if index < bound else block[:1] for index, block in enumerate(whole)]


# --- the refusal and the help -----------------------------------------------------------


@pytest.mark.parametrize(
    "args",
    [
        (FIRST, TRAILERS_FLAG),
        (FIRST, TRAILERS_FLAG, BODIES_FLAG, "1"),
        (FIRST, TRAILERS_FLAG, TRAILERS_FLAG),
    ],
)
def test_the_flag_without_the_body_flag_exits_2_and_prints_nothing(three, run_missions, args):
    result = run_missions(three, "tasks", *args)
    assert result.returncode == 2
    assert result.stdout == b""
    assert b"Traceback" not in result.stderr
    assert b"--with-trailers" in result.stderr or b"--bodies" in result.stderr


def test_the_refusal_names_the_trailers_flag(three, run_missions):
    result = run_missions(three, "tasks", FIRST, TRAILERS_FLAG)
    assert b"argument --with-trailers: not allowed without --with-body" in result.stderr


def test_the_flag_is_no_option_of_another_query(three, run_missions):
    for args in (("summary", FIRST, TRAILERS_FLAG), ("record", ".", TRAILERS_FLAG), ("missions", ".", TRAILERS_FLAG)):
        result = run_missions(three, *args)
        assert result.returncode == 2
        assert result.stdout == b""


def test_the_help_states_the_trailers_flag(tmp_path, run_missions):
    text = " ".join(run_missions(tmp_path, "tasks", "--help").stdout.decode("utf-8").split())
    assert "[--with-trailers]" in text
    assert "keeps its trailing trailer paragraph" in text
    assert "parsing nothing of it" in text
    assert "--with-trailers without --with-body is refused" in text
    assert "trailing paragraph whose every line is a trailer" in text


def test_the_docstring_states_the_trailers_flag():
    text = " ".join(missions.__doc__.split())
    assert "tasks PATH [--with-body [--bodies N] [--with-trailers]]" in text
    assert "The one exception is tasks --with-body --with-trailers, which keeps that paragraph." in text
    assert "--with-trailers without --with-body is refused" in text
