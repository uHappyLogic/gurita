"""The missions tool's untrained query: the finished missions whose Mission-finish: <path>
commit comes after the last training, the latest commit other than a merge whose whole subject
is exactly "Principle-training: answer_decision_principles.md", printed one per line in the line
form and order the missions query prints them for "." (newest first), the count being the line
count. While no training commit exists every finished mission is printed; a Principle-capture:
commit, another commit touching the store, or a subject merely opening with the training marker
is no training; a live mission is never printed, whatever answers it holds; and a mission
finished again after a training counts by its latest finish. Every test runs on a repository
seeded through the conftest factory, then given finish-, answer-, and training-shaped commits
made through the conftest helper."""

STORE = "answer_decision_principles.md"
TRAINING = "Principle-training: " + STORE
ALPHA = "mission_alpha/"
BETA = "pkg/mission_beta/"
GAMMA = "mission_gamma/"
LIVE = "mission_live/"


def mission_files(directory, title):
    return {
        directory + "requirements.md": f"# {title}\n\n## Goal\n\nG.\n".encode("utf-8"),
        directory + "TASKS_TODO.md": b"# TASKS TODO\n\n",
        directory + "open_questions.xml": b"<open-questions/>\n",
    }


def seeded(repo):
    files = {STORE: b"# Principles\n"}
    for directory, title in ((ALPHA, "Alpha"), (BETA, "Beta"), (GAMMA, "Gamma"), (LIVE, "Live")):
        files.update(mission_files(directory, title))
    return repo({}, files=files)


def finish(make_commit, repo, directory, title, date):
    removed = sorted(str(path.relative_to(repo)) for path in (repo / directory).rglob("*") if path.is_file())
    return make_commit(repo, "Mission-finish: " + directory, removed=removed, body=title + "\n\n- done\n", date=date)


def train(make_commit, repo, subject=TRAINING, text=b"# Principles\n\n### One\n"):
    return make_commit(repo, subject, files={STORE: text})


def untrained(run_missions, repo):
    result = run_missions(repo, "untrained")
    assert result.returncode == 0, result.stderr
    assert result.stderr == b""
    return result.stdout.decode("utf-8")


def paths(text):
    return [line.split("\t")[2] for line in text.splitlines()]


def finished_lines(run_missions, repo):
    result = run_missions(repo, "missions", ".")
    assert result.returncode == 0, result.stderr
    return "".join(line + "\n" for line in result.stdout.decode("utf-8").splitlines() if line.startswith("finished\t"))


def test_with_no_training_every_finished_mission_prints_as_missions_lists_it(repo, make_commit, run_missions):
    project = seeded(repo)
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-20T10:00:00+00:00")
    finish(make_commit, project, BETA, "Beta", "2026-11-22T10:00:00+00:00")
    printed = untrained(run_missions, project)
    assert paths(printed) == [BETA, ALPHA]
    assert printed == finished_lines(run_missions, project)
    assert printed.splitlines()[0].split("\t") == ["finished", "2026-11-22", BETA, "Beta"]


def test_only_missions_finished_after_the_latest_training_print(repo, make_commit, run_missions):
    project = seeded(repo)
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-20T10:00:00+00:00")
    train(make_commit, project)
    finish(make_commit, project, BETA, "Beta", "2026-11-22T10:00:00+00:00")
    train(make_commit, project, text=b"# Principles\n\n### Two\n")
    finish(make_commit, project, GAMMA, "Gamma", "2026-11-24T10:00:00+00:00")
    assert paths(untrained(run_missions, project)) == [GAMMA]


def test_nothing_prints_when_no_mission_finished_since_the_training(repo, make_commit, run_missions):
    project = seeded(repo)
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-20T10:00:00+00:00")
    train(make_commit, project)
    assert untrained(run_missions, project) == ""


def test_a_project_with_no_finished_mission_prints_nothing(repo, make_commit, run_missions):
    project = seeded(repo)
    assert untrained(run_missions, project) == ""


def test_no_other_commit_passes_for_a_training(repo, make_commit, run_missions):
    project = seeded(repo)
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-20T10:00:00+00:00")
    train(make_commit, project, subject="Principle-capture: mission_alpha/")
    train(make_commit, project, subject="Update the principle store", text=b"# P\n")
    train(make_commit, project, subject=TRAINING + " again", text=b"# Q\n")
    train(make_commit, project, subject="Principle-training: other.md", text=b"# R\n")
    make_commit(project, "Note", files={"note.md": b"x\n"}, body=TRAINING + "\n")
    assert paths(untrained(run_missions, project)) == [ALPHA]


def test_a_live_mission_never_prints_whatever_answers_it_holds(repo, make_commit, run_missions):
    project = seeded(repo)
    make_commit(
        project,
        "Recommendation-answer: Some Question",
        files={LIVE + "open_questions.xml": b"<open-questions/>\n\n"},
        body="A - because.",
    )
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-20T10:00:00+00:00")
    assert paths(untrained(run_missions, project)) == [ALPHA]


def test_a_mission_finished_again_after_the_training_counts_by_its_latest_finish(
    repo, make_commit, run_missions
):
    project = seeded(repo)
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-20T10:00:00+00:00")
    train(make_commit, project)
    make_commit(project, "Revert the finish", files=mission_files(ALPHA, "Alpha"))
    assert untrained(run_missions, project) == ""
    finish(make_commit, project, ALPHA, "Alpha", "2026-11-26T10:00:00+00:00")
    assert paths(untrained(run_missions, project)) == [ALPHA]


def test_an_argument_is_refused_by_argparse(repo, make_commit, run_missions):
    project = seeded(repo)
    result = run_missions(project, "untrained", ".")
    assert result.returncode == 2
    assert result.stdout == b""
