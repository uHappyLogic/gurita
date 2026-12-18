"""The alternatives pass's gap check: a chain's `provide-alternatives-to-all-open-questions` line
that ends on a success or no-op line is checked against the mission's `open_questions.xml` as
well, read by the runner with the standard library from the path the line's `--mission` names,
and an `<open-question>` holding no `<alternative>` counts as a failed check: the line gets its
one retry, and a gap still standing after it stops the chain as a stop line does. Only that
skill's line is gap-checked, in every recipe and every harness's form.

The chains here run for real through `runner.main`, as in the retry's tests: the session shell is
`/bin/sh`, `SHELL` being unset, its check steps this runner started as `runner.py check`, and the
headless line a stand-in `/bin/sh` script holding the alternatives pass's invocation as its
argument, which counts its runs, prints the print scripted for each, and writes the question
document scripted for each run over the mission's. No host command and no model session is
started. The script-text and check-step tests start nothing."""

import shlex

import pytest

from as_written import as_written

EMBEDDED = "Alternatives embedded."
SKIPPED = "No alternatives embedded — every dispatched question was skipped."
NO_QUESTIONS = "No alternatives embedded — the document holds no questions."
LIST_FAILED = "Alternatives pass stopped — the question list failed."
ROWS = (
    ("success", EMBEDDED),
    ("no-op", SKIPPED),
    ("no-op", NO_QUESTIONS),
    ("stop", LIST_FAILED),
)

CLAUDE_LINE = (
    'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission ${GURITA_PATH}"'
    ' --dangerously-skip-permissions --model "opus" --effort high;'
)
AGY_LINE = (
    "agy -p '/gurita:provide-alternatives-to-all-open-questions --mission '\"${GURITA_PATH}\"''"
    " --dangerously-skip-permissions"
)
CODEX_LINE = (
    "codex exec '$gurita:provide-alternatives-to-all-open-questions --mission '\"${GURITA_PATH}\"''"
    " --dangerously-bypass-approvals-and-sandbox"
)
OTHER_LINE = 'claude -p "/gurita:review-mission-requirements --mission ${GURITA_PATH}"'

STAND_IN = """#!/bin/sh
dir=$(dirname "$0")
echo run >> "$dir/runs"
count=$(wc -l < "$dir/runs" | tr -d ' ')
if [ -f "$dir/doc-$count" ]; then cp "$dir/doc-$count" "$dir/mission_m/open_questions.xml"; fi
cat "$dir/print-$count"
"""


def question(title, alternatives=0):
    held = "".join(
        f'    <alternative id="Option {number}">\n      <advantage>A.</advantage>\n    </alternative>\n'
        for number in range(1, alternatives + 1)
    )
    return f'  <open-question id="{title}">\n    <question>Which?</question>\n{held}  </open-question>\n'


def document(*questions):
    if not questions:
        return "<open-questions/>\n"
    return "<open-questions>\n" + "".join(questions) + "</open-questions>\n"


@pytest.fixture
def gap_lines_file(tmp_path):
    path = tmp_path / "gap_fixed_lines.tsv"
    path.write_text("".join(f"{kind}\t{line}\n" for kind, line in ROWS), encoding="utf-8")
    return path


# Which line is gap-checked, and the mission path its check is handed.


@pytest.mark.parametrize("line", [CLAUDE_LINE, AGY_LINE, CODEX_LINE], ids=["claude", "antigravity", "codex"])
def test_the_alternatives_pass_is_handed_the_mission_its_line_names_in_every_harness_form(runner, line):
    values = {"GURITA_PATH": "gurita-vscode/mission_sample/"}
    assert runner.line_kind(line) == runner.HEADLESS
    assert runner.alternatives_mission(line, values) == "gurita-vscode/mission_sample/"


def test_a_literal_path_in_a_line_run_by_hand_is_read_as_written(runner):
    line = 'claude -p "/gurita:provide-alternatives-to-all-open-questions --mission mission_x/" --model "opus"'
    assert runner.alternatives_mission(line, {}) == "mission_x/"


@pytest.mark.parametrize(
    "line",
    [
        OTHER_LINE,
        'claude -p "/gurita:provide-alternatives-to-open-question --mission ${GURITA_PATH}"',
        'claude -p "/gurita:provide-alternatives-to-all-open-questions-twice --mission ${GURITA_PATH}"',
        "source env.sh",
    ],
    ids=["another skill", "the one-question skill", "a longer name", "a shell step"],
)
def test_no_other_line_is_gap_checked(runner, line, tmp_path):
    values = {"GURITA_PATH": "m/"}
    assert runner.alternatives_mission(line, values) is None
    script = runner.compose_script([line], str(tmp_path), "fixed_lines.tsv", values)
    assert "--alternatives-of" not in script


def test_an_alternatives_pass_naming_no_mission_is_handed_an_empty_path(runner):
    assert runner.alternatives_mission('claude -p "/gurita:provide-alternatives-to-all-open-questions"', {}) == ""


def test_both_checks_of_the_alternatives_pass_are_handed_the_mission(runner, tmp_path):
    values = {"GURITA_PATH": "m/"}
    script = as_written(runner.compose_script([OTHER_LINE, CLAUDE_LINE], str(tmp_path), "fixed_lines.tsv", values))
    checks = [row for row in script.splitlines() if " check " in row]
    assert len(checks) == 4
    assert all("--alternatives-of" not in row for row in checks[:2])
    assert all(row.count(" --alternatives-of m/ ") == 1 for row in checks[2:])
    # The line itself stands as written, its reference unexpanded.
    assert script.splitlines().count(CLAUDE_LINE) == 2


# The check step.


def check(runner, gap_lines_file, tmp_path, message, mission, first_run=None):
    output = tmp_path / "out-1.txt"
    output.write_text(message, encoding="utf-8")
    verdicts = tmp_path / "verdicts.tsv"
    if verdicts.exists():
        verdicts.unlink()
    argv = ["check", "--fixed-lines", str(gap_lines_file), "--output", str(output)]
    argv += ["--verdicts", str(verdicts), "--line", "1", "--alternatives-of", mission]
    if first_run is not None:
        argv += ["--first-run", str(first_run)]
    return runner.main(argv), verdicts.read_text(encoding="utf-8")


@pytest.fixture
def mission(tmp_path):
    directory = tmp_path / "mission_m"
    directory.mkdir()
    return directory


@pytest.mark.parametrize("line", [EMBEDDED, SKIPPED])
def test_a_gap_after_a_continuing_line_is_a_failed_check_retried_on_the_first_run(
    runner, gap_lines_file, tmp_path, mission, line
):
    (mission / "open_questions.xml").write_text(
        document(question("Has a set", 2), question("Bare one"), question("Bare two")), encoding="utf-8"
    )
    message = f"{line}\nQuestions left without alternatives:\n- Bare one\n"
    gap = '2 open questions still lack alternatives: "Bare one", "Bare two"'
    status, recorded = check(runner, gap_lines_file, tmp_path, message, str(mission), first_run=0)
    assert status == runner.RETRY_STATUS
    assert recorded == f"1\t{runner.RETRY}\t{gap}\n"
    status, recorded = check(runner, gap_lines_file, tmp_path, message, str(mission))
    assert status == 1
    assert recorded == f"1\t{runner.STOP}\t{gap}\n"


def test_a_gap_of_one_question_is_named_alone(runner, gap_lines_file, tmp_path, mission):
    (mission / "open_questions.xml").write_text(document(question("Bare one"), question("Set", 1)), encoding="utf-8")
    status, recorded = check(runner, gap_lines_file, tmp_path, f"{EMBEDDED}\n", str(mission))
    assert status == 1
    assert recorded == f'1\t{runner.STOP}\t1 open question still lacks alternatives: "Bare one"\n'


@pytest.mark.parametrize(
    "line, held",
    [(EMBEDDED, document(question("A", 1), question("B", 3))), (NO_QUESTIONS, document())],
    ids=["alternatives embedded", "no questions"],
)
def test_a_continuing_line_with_no_gap_goes_on(runner, gap_lines_file, tmp_path, mission, line, held):
    (mission / "open_questions.xml").write_text(held, encoding="utf-8")
    status, recorded = check(runner, gap_lines_file, tmp_path, f"{line}\n", str(mission), first_run=0)
    assert status == 0
    assert recorded == f"1\t{runner.CONTINUE}\t{line}\n"


def test_a_stop_line_is_read_as_a_stop_line_whatever_the_document_holds(runner, gap_lines_file, tmp_path, mission):
    (mission / "open_questions.xml").write_text(document(question("Bare")), encoding="utf-8")
    status, recorded = check(runner, gap_lines_file, tmp_path, f"{LIST_FAILED}\n", str(mission))
    assert status == 1
    assert recorded == f"1\t{runner.STOP}\t{LIST_FAILED}\n"


@pytest.mark.parametrize("held", [None, "<open-questions>\n"], ids=["missing", "not XML"])
def test_a_document_that_cannot_be_read_is_a_failed_check(runner, gap_lines_file, tmp_path, mission, held):
    if held is not None:
        (mission / "open_questions.xml").write_text(held, encoding="utf-8")
    status, recorded = check(runner, gap_lines_file, tmp_path, f"{EMBEDDED}\n", str(mission))
    assert status == 1
    assert recorded.startswith(f"1\t{runner.STOP}\t{mission / 'open_questions.xml'} could not be read")


def test_a_line_naming_no_mission_is_a_failed_check(runner, gap_lines_file, tmp_path):
    status, recorded = check(runner, gap_lines_file, tmp_path, f"{EMBEDDED}\n", "")
    assert status == 1
    assert recorded.split("\t")[1] == runner.STOP


# The chain, run for real under /bin/sh with a stand-in alternatives pass.


class Chain:
    """A chain of one stand-in alternatives pass and one later shell step, run through `runner.main`
    with `GURITA_PATH` naming the stand-in's mission."""

    def __init__(self, runner, tmp_path, capfd, monkeypatch):
        self.runner = runner
        self.dir = tmp_path
        self.capfd = capfd
        (tmp_path / "mission_m").mkdir()
        self.document = tmp_path / "mission_m" / "open_questions.xml"
        cli = tmp_path / "stand-in.sh"
        cli.write_text(STAND_IN, encoding="utf-8")
        self.later = tmp_path / "later"
        monkeypatch.setenv("GURITA_PATH", f"{tmp_path}/mission_m/")
        self.headless = (
            f"/bin/sh {shlex.quote(str(cli))}"
            ' -p "/gurita:provide-alternatives-to-all-open-questions --mission ${GURITA_PATH}"'
        )
        self.lines = [self.headless, f"echo ran > {shlex.quote(str(self.later))}"]

    def run(self, before, *runs):
        """Run the chain over a document holding `before`, each run of the stand-in printing its
        print and leaving the document its own, given as (print, document or None)."""
        self.document.write_text(before, encoding="utf-8")
        for number, (text, held) in enumerate(runs, start=1):
            (self.dir / f"print-{number}").write_text(text, encoding="utf-8")
            if held is not None:
                (self.dir / f"doc-{number}").write_text(held, encoding="utf-8")
        status = self.runner.main(["chain", "--", *self.lines])
        return status, self.capfd.readouterr().out

    @property
    def runs(self):
        path = self.dir / "runs"
        return len(path.read_text(encoding="utf-8").splitlines()) if path.exists() else 0

    @property
    def retried(self):
        shown = self.headless.replace("${GURITA_PATH}", f"{self.dir}/mission_m/")
        return f"Running step 1 of 2 once more, its first run having stopped: {shown}"


@pytest.fixture
def chain(runner, monkeypatch, gap_lines_file, tmp_path, capfd):
    monkeypatch.delenv("SHELL", raising=False)
    monkeypatch.setattr(runner, "FIXED_LINES_FILE", str(gap_lines_file))
    monkeypatch.setattr(runner, "wait_for_key", lambda: None)
    return Chain(runner, tmp_path, capfd, monkeypatch)


BARE = document(question("First"), question("Second"))
HALF = document(question("First", 2), question("Second"))
FULL = document(question("First", 2), question("Second", 1))


@pytest.mark.parametrize("first", [EMBEDDED, SKIPPED], ids=["alternatives embedded", "every question skipped"])
def test_a_gap_the_retry_closes_lets_the_chain_go_on(chain, first):
    status, out = chain.run(BARE, (f"{first}\n", HALF), (f"{EMBEDDED}\n", FULL))
    assert status == 0, out
    assert chain.runs == 2
    assert chain.later.read_text(encoding="utf-8") == "ran\n"
    assert out.count(chain.retried) == 1
    assert out.rstrip().splitlines()[-2:] == [
        f"Chain finished after recipe line 2 of 2: {chain.lines[1]}",
        "Run ended on: a shell step, which is not read",
    ]


@pytest.mark.parametrize("second", [EMBEDDED, SKIPPED], ids=["alternatives embedded", "every question skipped"])
def test_a_gap_left_after_the_retry_stops_the_chain(chain, second):
    # A third print stands ready that would close the gap: a third run would let the chain go on.
    status, out = chain.run(BARE, (f"{EMBEDDED}\n", HALF), (f"{second}\n", None), (f"{EMBEDDED}\n", FULL))
    assert status == 1, out
    assert chain.runs == 2
    assert not chain.later.exists(), "no later line ran"
    assert out.count(chain.retried) == 1
    assert out.rstrip().splitlines()[-3:] == [
        f"Chain stopped at recipe line 1 of 2: {chain.headless}",
        'Run ended on: 1 open question still lacks alternatives: "Second"',
        'The line was run twice, its first run ending on: 1 open question still lacks alternatives: "Second"',
    ]


@pytest.mark.parametrize(
    "line, after",
    [(EMBEDDED, FULL), (NO_QUESTIONS, document())],
    ids=["alternatives embedded", "a no-op line"],
)
def test_a_pass_leaving_no_gap_is_run_once_and_the_chain_goes_on(chain, line, after):
    status, out = chain.run(BARE, (f"{line}\n", after), (f"{LIST_FAILED}\n", None))
    assert status == 0, out
    assert chain.runs == 1
    assert chain.later.exists()
    assert "once more" not in out


def test_a_pass_that_stops_on_its_stop_line_is_retried_as_any_line(chain):
    status, out = chain.run(BARE, (f"{LIST_FAILED}\n", None), (f"{EMBEDDED}\n", FULL))
    assert status == 0, out
    assert chain.runs == 2
    assert chain.later.exists()


# The help.


def test_the_check_help_lists_the_alternatives_option(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["check", "--help"])
    assert "--alternatives-of MISSION" in capsys.readouterr().out


def test_the_chain_help_tells_of_the_gap_check(runner, capsys):
    with pytest.raises(SystemExit):
        runner.main(["chain", "--help"])
    out = " ".join(capsys.readouterr().out.split())
    assert "provide-alternatives-to-all-open-questions" in out
    assert "holds no alternative" in out
