"""The add subcommand: one bare block appended in canonical form, its question text the one
body read from standard input, with a terminal stdin, an empty body, a duplicate id, and a
new Short Title holding a character a later position reads as syntax refused."""

import io
import os
import subprocess
import sys
from pathlib import Path

import pytest

import open_questions
from open_questions import Document, Question

FIXTURES = Path(__file__).resolve().parent / "fixtures"
TOOL = Path(open_questions.__file__).resolve()


def read_fixture(name):
    return (FIXTURES / name / open_questions.DOCUMENT_NAME).read_bytes()


def document_of(target):
    return (target / open_questions.DOCUMENT_NAME).read_bytes()


def test_add_to_an_empty_document_writes_the_bare_block_in_canonical_form(run_tool, mission_dir):
    target = mission_dir("empty")
    result = run_tool("add", str(target), "First bare question", stdin=b"What is the first thing to decide?\n")
    assert (result.returncode, result.stdout, result.stderr) == (0, b"", b"")
    assert document_of(target) == (
        b"<open-questions>\n"
        b'  <open-question id="First bare question">\n'
        b"    <question>What is the first thing to decide?</question>\n"
        b"  </open-question>\n"
        b"</open-questions>\n"
    )


def test_add_appends_after_every_existing_block(run_tool, mission_dir):
    target = mission_dir("bare")
    first = run_tool("add", str(target), "Third bare question", stdin=b"What is third?")
    assert (first.returncode, first.stdout, first.stderr) == (0, b"", b"")
    second = run_tool("add", str(target), "Fourth bare question", stdin=b"What is fourth?")
    assert (second.returncode, second.stdout, second.stderr) == (0, b"", b"")
    assert document_of(target) == read_fixture("bare")[: -len(b"</open-questions>\n")] + (
        b'  <open-question id="Third bare question">\n'
        b"    <question>What is third?</question>\n"
        b"  </open-question>\n"
        b'  <open-question id="Fourth bare question">\n'
        b"    <question>What is fourth?</question>\n"
        b"  </open-question>\n"
        b"</open-questions>\n"
    )
    assert run_tool("list", str(target)).stdout == (
        b"First bare question\nSecond bare question\nThird bare question\nFourth bare question\n"
    )


def test_add_two_bare_blocks_reproduces_the_bare_fixture(run_tool, mission_dir):
    target = mission_dir("empty")
    run_tool("add", str(target), "First bare question", stdin=b"What is the first thing to decide?")
    run_tool("add", str(target), "Second bare question", stdin=b"What follows from the first decision?")
    assert document_of(target) == read_fixture("bare")


def test_add_leaves_annotated_siblings_byte_for_byte_unchanged(run_tool, mission_dir):
    target = mission_dir("annotated")
    before = document_of(target)
    result = run_tool("add", str(target), "Fourth question", stdin=b"Is the fourth block bare?")
    assert result.returncode == 0
    after = document_of(target)
    assert after.startswith(before[: -len(b"</open-questions>\n")])
    assert after.endswith(
        b'  <open-question id="Fourth question">\n'
        b"    <question>Is the fourth block bare?</question>\n"
        b"  </open-question>\n"
        b"</open-questions>\n"
    )


def test_add_writes_only_the_wrapper_and_the_question_child(run_tool, mission_dir):
    target = mission_dir("empty")
    run_tool("add", str(target), "Only a question", stdin=b"Is there anything else?")
    document = open_questions.load_document(str(target))
    assert document == Document(questions=[Question(id="Only a question", question="Is there anything else?")])
    assert open_questions.is_bare(document.questions[0])


def test_add_folds_the_body_to_one_line(run_tool, mission_dir):
    target = mission_dir("empty")
    body = b"  Does a\tmulti-line\n\n   body   fold\r\nto one line?  \n\n"
    result = run_tool("add", str(target), "Folded body", stdin=body)
    assert result.returncode == 0
    assert b"    <question>Does a multi-line body fold to one line?</question>\n" in document_of(target)


def test_add_folds_the_short_title_to_one_line(run_tool, mission_dir):
    target = mission_dir("empty")
    result = run_tool("add", str(target), "  Spaced \n title  ", stdin=b"Is the id folded?")
    assert result.returncode == 0
    assert b'  <open-question id="Spaced title">\n' in document_of(target)
    assert run_tool("list", str(target)).stdout == b"Spaced title\n"


def test_add_escapes_the_five_entities_in_the_id_and_the_text(run_tool, mission_dir):
    target = mission_dir("empty")
    title = "Ampersand & angle <brackets>, 'apostrophes'"
    body = "Does <text> with &, \"double\" and 'single' quotes survive?".encode("utf-8")
    result = run_tool("add", str(target), title, stdin=body)
    assert (result.returncode, result.stdout, result.stderr) == (0, b"", b"")
    assert document_of(target) == (
        b"<open-questions>\n"
        b'  <open-question id="Ampersand &amp; angle &lt;brackets&gt;, &apos;apostrophes&apos;">\n'
        b"    <question>Does &lt;text&gt; with &amp;, &quot;double&quot; and &apos;single&apos; quotes survive?</question>\n"
        b"  </open-question>\n"
        b"</open-questions>\n"
    )
    assert run_tool("list", str(target)).stdout.decode("utf-8") == title + "\n"


def test_add_decodes_the_body_as_utf8(run_tool, mission_dir):
    target = mission_dir("empty")
    body = "Is the em dash — and the ellipsis … kept as UTF-8?".encode("utf-8")
    result = run_tool("add", str(target), "UTF-8 body", stdin=body)
    assert result.returncode == 0
    assert "<question>Is the em dash — and the ellipsis … kept as UTF-8?</question>" in document_of(target).decode("utf-8")


def test_add_reads_the_body_verbatim_with_nothing_expanded(run_tool, mission_dir):
    target = mission_dir("empty")
    body = b"Does `code`, ${VAR}, $(cmd), and a literal &apos; travel untouched?"
    result = run_tool("add", str(target), "Verbatim body", stdin=body)
    assert result.returncode == 0
    assert (
        b"    <question>Does `code`, ${VAR}, $(cmd), and a literal &amp;apos; travel untouched?</question>\n"
        in document_of(target)
    )


def test_add_refuses_a_terminal_stdin_without_blocking(mission_dir):
    pty = pytest.importorskip("pty")
    target = mission_dir("bare")
    before = document_of(target)
    master, slave = pty.openpty()
    try:
        # A pseudo-terminal on fd 0 with nothing ever written to it: a read would block, so
        # the refusal is what lets the call finish inside the timeout.
        result = subprocess.run(
            [sys.executable, "-B", str(TOOL), "add", str(target), "Typed at a terminal"],
            stdin=slave,
            capture_output=True,
            check=False,
            timeout=30,
        )
    finally:
        os.close(slave)
        os.close(master)
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == (
        b"Error: the question text must be piped on standard input (as a quoted heredoc or a "
        b"redirected file), not typed at a terminal\n"
    )
    assert document_of(target) == before


def test_main_refuses_an_isatty_stdin_in_process(capsys, monkeypatch, mission_dir):
    target = mission_dir("bare")
    before = document_of(target)

    class Terminal:
        closed = False

        def isatty(self):
            return True

        @property
        def buffer(self):
            raise AssertionError("a terminal stdin must be refused before it is read")

    monkeypatch.setattr(sys, "stdin", Terminal())
    assert open_questions.main(["add", str(target), "Typed at a terminal"]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err.startswith("Error: the question text must be piped on standard input")
    assert document_of(target) == before


def test_main_refuses_a_closed_stdin(capsys, monkeypatch, mission_dir):
    target = mission_dir("bare")
    monkeypatch.setattr(sys, "stdin", None)
    assert open_questions.main(["add", str(target), "No stdin"]) == 1
    captured = capsys.readouterr()
    assert captured.out == ""
    assert captured.err == "Error: the question text must be supplied on standard input, which is closed\n"
    assert document_of(target) == read_fixture("bare")


def test_main_reads_the_body_from_stdin_buffer_once(capsys, monkeypatch, mission_dir):
    target = mission_dir("empty")
    stream = io.TextIOWrapper(io.BytesIO("Is the body read from sys.stdin.buffer — as bytes?".encode("utf-8")))
    monkeypatch.setattr(sys, "stdin", stream)
    assert open_questions.main(["add", str(target), "In-process body"]) == 0
    assert capsys.readouterr() == ("", "")
    assert stream.buffer.read() == b""
    assert "<question>Is the body read from sys.stdin.buffer — as bytes?</question>" in document_of(target).decode("utf-8")


@pytest.mark.parametrize("body", [b"", b"   \n\t\n"])
def test_add_refuses_an_empty_body(run_tool, mission_dir, body):
    target = mission_dir("bare")
    before = document_of(target)
    result = run_tool("add", str(target), "Empty body", stdin=body)
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == b"Error: the question text on standard input is empty\n"
    assert document_of(target) == before


def test_add_refuses_a_non_utf8_body(run_tool, mission_dir):
    target = mission_dir("bare")
    before = document_of(target)
    result = run_tool("add", str(target), "Latin-1 body", stdin=b"Is caf\xe9 UTF-8?")
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == b"Error: the question text on standard input is not UTF-8 text\n"
    assert document_of(target) == before


def test_add_refuses_a_duplicate_id_naming_the_existing_block(run_tool, mission_dir):
    target = mission_dir("bare")
    before = document_of(target)
    result = run_tool("add", str(target), "First bare question", stdin=b"Again?")
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == b'Error: an <open-question> block with the id "First bare question" already exists\n'
    assert document_of(target) == before


def test_add_compares_the_id_case_folded_and_whitespace_folded(run_tool, mission_dir):
    target = mission_dir("bare")
    before = document_of(target)
    result = run_tool("add", str(target), "  FIRST  bare QUESTION ", stdin=b"Again?")
    assert result.returncode == 1
    assert result.stderr == b'Error: an <open-question> block with the id "First bare question" already exists\n'
    assert document_of(target) == before


def test_add_compares_the_id_against_the_un_escaped_value(run_tool, mission_dir):
    target = mission_dir("empty")
    first = run_tool("add", str(target), "Ampersand & angle <brackets>, 'apostrophes'", stdin=b"First?")
    assert first.returncode == 0
    before = document_of(target)
    un_escaped = run_tool("add", str(target), "ampersand & ANGLE <brackets>, 'APOSTROPHES'", stdin=b"Again?")
    assert un_escaped.returncode == 1
    assert un_escaped.stderr == (
        b"Error: an <open-question> block with the id \"Ampersand & angle <brackets>, 'apostrophes'\" already exists\n"
    )
    assert document_of(target) == before
    escaped = run_tool("add", str(target), "Ampersand &amp; angle &lt;brackets&gt;, &apos;apostrophes&apos;", stdin=b"A new one?")
    assert escaped.returncode == 0
    assert run_tool("list", str(target)).stdout.count(b"\n") == 2


def test_add_to_a_document_holding_an_id_it_would_refuse_leaves_that_block_standing(run_tool, mission_dir):
    target = mission_dir("entities")
    standing = "Ampersand & angle <brackets>, \"quotes\", 'apostrophes'"
    result = run_tool("add", str(target), "A new valid question", stdin=b"Does the standing id load?")
    assert (result.returncode, result.stdout, result.stderr) == (0, b"", b"")
    listed = run_tool("list", str(target)).stdout.decode("utf-8").splitlines()
    assert listed[0] == standing
    assert listed[-1] == "A new valid question"


def test_add_refuses_an_empty_short_title(run_tool, mission_dir):
    target = mission_dir("bare")
    before = document_of(target)
    result = run_tool("add", str(target), "   ", stdin=b"Whose question is this?")
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == b"Error: the Short Title is empty\n"
    assert document_of(target) == before


def test_add_requires_a_short_title(run_tool, mission_dir):
    result = run_tool("add", str(mission_dir("bare")), stdin=b"Whose question is this?")
    assert result.returncode == 2
    assert result.stdout == b""
    assert b"SHORT_TITLE" in result.stderr


def test_add_fails_when_the_document_is_missing_and_creates_nothing(run_tool, tmp_path):
    result = run_tool("add", str(tmp_path), "Anything", stdin=b"Is there a document?")
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == f"Error: {tmp_path / open_questions.DOCUMENT_NAME} does not exist\n".encode("utf-8")
    assert list(tmp_path.iterdir()) == []


def test_add_fails_on_a_malformed_document_and_leaves_it_unchanged(run_tool, tmp_path):
    document = tmp_path / open_questions.DOCUMENT_NAME
    document.write_text("<open-questions>", encoding="utf-8")
    result = run_tool("add", str(tmp_path), "Anything", stdin=b"Is the document well-formed?")
    assert result.returncode == 1
    assert result.stdout == b""
    assert b"not well-formed XML" in result.stderr
    assert result.stderr.count(b"\n") == 1
    assert document.read_text(encoding="utf-8") == "<open-questions>"


def test_add_leaves_no_temporary_file_behind(run_tool, mission_dir):
    target = mission_dir("bare")
    run_tool("add", str(target), "Third bare question", stdin=b"What is third?")
    run_tool("add", str(target), "Third bare question", stdin=b"Again?")
    assert sorted(path.name for path in target.iterdir()) == [open_questions.DOCUMENT_NAME]


def assert_refused(run_tool, target, title, error):
    before = document_of(target)
    result = run_tool("add", str(target), title, stdin=b"Is this title refused?")
    assert result.returncode == 1
    assert result.stdout == b""
    assert result.stderr == ("Error: " + error + "\n").encode("utf-8")
    assert document_of(target) == before


def test_add_refuses_a_short_title_holding_a_slash(run_tool, mission_dir):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        "tools/README.md headroom",
        'the Short Title "tools/README.md headroom" contains a "/", which no file name can carry',
    )


@pytest.mark.parametrize(
    "title, shown",
    [
        ('The "quoted" wording', "a '\"'"),
        ("The $HOME expansion", 'a "$"'),
        ("The `date` substitution", "a backtick"),
        ("The back\\slash escape", 'a "\\"'),
    ],
)
def test_add_refuses_a_short_title_holding_a_double_quote_special_character(run_tool, mission_dir, title, shown):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        title,
        f'the Short Title "{title}" contains {shown}, which a double-quoted shell argument does not carry as written',
    )


@pytest.mark.parametrize("character", ["\x01", "\x07", "\x1b", "\x7f"])
def test_add_refuses_a_short_title_holding_a_control_character(run_tool, mission_dir, character):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        f"Bell{character} title",
        f"the Short Title holds the control character U+{ord(character):04X}, which no Short Title may carry",
    )


def test_add_folds_whitespace_control_characters_before_the_check(run_tool, mission_dir):
    target = mission_dir("empty")
    result = run_tool("add", str(target), "Tabbed\ttitle\x0bhere", stdin=b"Is the title folded first?")
    assert (result.returncode, result.stdout, result.stderr) == (0, b"", b"")
    assert run_tool("list", str(target)).stdout == b"Tabbed title here\n"


def test_add_refuses_a_short_title_holding_a_dot_followed_by_whitespace(run_tool, mission_dir):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        "First part. second part",
        'the Short Title "First part. second part" contains a "." followed by whitespace, '
        "which the hand-answer skills read as the end of the Short Title",
    )


def test_add_refuses_a_short_title_whose_dot_meets_whitespace_only_once_folded(run_tool, mission_dir):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        "First part.\n\tsecond part",
        'the Short Title "First part. second part" contains a "." followed by whitespace, '
        "which the hand-answer skills read as the end of the Short Title",
    )


def test_add_refuses_a_short_title_ending_in_a_dot(run_tool, mission_dir):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        "Ends in a dot.  ",
        'the Short Title "Ends in a dot." ends in a ".", '
        "which the hand-answer skills read as the end of the Short Title",
    )


def test_add_refuses_a_short_title_opening_with_a_dash(run_tool, mission_dir):
    assert_refused(
        run_tool,
        mission_dir("bare"),
        "  -x dash first",
        'the Short Title "-x dash first" opens with a "-", which a command line reads as an option',
    )


def test_add_refuses_a_lone_dash_word_reaching_it_past_a_double_dash(run_tool, mission_dir):
    target = mission_dir("bare")
    before = document_of(target)
    result = run_tool("add", str(target), "--", "-dash", stdin=b"Is this title refused?")
    assert result.returncode == 1
    assert result.stderr == b'Error: the Short Title "-dash" opens with a "-", which a command line reads as an option\n'
    assert document_of(target) == before


@pytest.mark.parametrize(
    "title",
    ["CLAUDE.md wording", "Retry-after header", "Version 3.9 floor", "Ampersand & <angle> 'quoted'", "Em dash — kept"],
)
def test_add_accepts_a_short_title_the_rule_does_not_name(run_tool, mission_dir, title):
    target = mission_dir("empty")
    result = run_tool("add", str(target), title, stdin=b"Is this title accepted?")
    assert (result.returncode, result.stdout, result.stderr) == (0, b"", b"")
    assert run_tool("list", str(target)).stdout.decode("utf-8") == title + "\n"


def test_add_refuses_an_unsafe_short_title_before_reading_the_document(run_tool, tmp_path):
    result = run_tool("add", str(tmp_path), "a/b", stdin=b"Is the title checked first?")
    assert result.returncode == 1
    assert result.stderr == b'Error: the Short Title "a/b" contains a "/", which no file name can carry\n'
    assert list(tmp_path.iterdir()) == []


def test_add_keeps_the_marks_of_the_standing_blocks(run_tool, mission_dir):
    target = mission_dir("marked")
    before = (target / open_questions.DOCUMENT_NAME).read_text(encoding="utf-8")
    assert run_tool("add", str(target), "One more", stdin=b"And this?").returncode == 0
    after = (target / open_questions.DOCUMENT_NAME).read_text(encoding="utf-8")
    assert after.startswith(before[: -len("</open-questions>\n")])
