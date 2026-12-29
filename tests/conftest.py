"""Shared fixtures for the suite of the six tools under core/tools/, and for the tests that run
a fixed shell call extracted from the rendered Claude Code tree in a temporary git repository.

Each tool is importable by its module name (`open_questions`, `define_mission`,
`task_list`, `requirements`, `commit`, `missions`) through the `pythonpath = ["core/tools"]`
line in pyproject.toml and driven end-to-end as a subprocess under the interpreter running the
suite, so every exit status, stdout, and stderr the tests see is exactly what a caller sees.
"""

import os
import shlex
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

# The host build renders every file under core/ into every host tree, so importing the tool
# from core/tools/ must leave no __pycache__ behind there.
sys.dont_write_bytecode = True

REPO_ROOT = Path(__file__).resolve().parent.parent
TOOL = REPO_ROOT / "core" / "tools" / "open_questions.py"
DEFINE_TOOL = REPO_ROOT / "core" / "tools" / "define_mission.py"
TASK_LIST_TOOL = REPO_ROOT / "core" / "tools" / "task_list.py"
REQUIREMENTS_TOOL = REPO_ROOT / "core" / "tools" / "requirements.py"
COMMIT_TOOL = REPO_ROOT / "core" / "tools" / "commit.py"
MISSIONS_TOOL = REPO_ROOT / "core" / "tools" / "missions.py"
FIXTURES = Path(__file__).resolve().parent / "fixtures"
CLAUDE_TREE = REPO_ROOT / "hosts" / "claude"
CLAUDE_PLUGIN_ROOT_VARIABLE = "CLAUDE_PLUGIN_ROOT"


@pytest.fixture
def run_tool():
    """Run the tool as a subprocess: run_tool("add", str(dir), "Short Title", stdin=b"...")."""

    def run(*args, stdin=None):
        return subprocess.run(
            [sys.executable, "-B", str(TOOL), *args],
            input=stdin,
            capture_output=True,
            check=False,
        )

    return run


@pytest.fixture
def mission_dir(tmp_path):
    """A fresh copy of a named fixture directory: mission_dir("annotated") -> Path."""

    def copy(name):
        destination = tmp_path / name
        shutil.copytree(FIXTURES / name, destination)
        return destination

    return copy


@pytest.fixture
def run_define():
    """Run the definition tool as a subprocess from a workspace directory:
    run_define("--title", "A title", stdin=b"The goal.", cwd=workspace). Standard input is
    always piped (empty when stdin is None), so the child never inherits a terminal."""

    def run(*args, stdin=None, cwd):
        return subprocess.run(
            [sys.executable, "-B", str(DEFINE_TOOL), *args],
            input=b"" if stdin is None else stdin,
            capture_output=True,
            check=False,
            cwd=str(cwd),
        )

    return run


@pytest.fixture
def workspace(tmp_path):
    """A fresh workspace directory under tmp_path laid out as asked:
    workspace("mission_first", files=("mission_file",)) -> the workspace Path, holding each
    named directory and each named empty file directly at its root, with no container;
    workspace() is an empty workspace."""

    def build(*directories, files=()):
        path = tmp_path / "workspace"
        path.mkdir()
        for name in directories:
            (path / name).mkdir()
        for name in files:
            (path / name).write_bytes(b"")
        return path

    return build


@pytest.fixture
def run_task_list():
    """Run the task-list tool as a subprocess: run_task_list("insert", str(dir), "Task Title",
    "--end", stdin=b"The body."). Standard input is always piped (empty when stdin is None),
    so the child never inherits a terminal."""

    def run(*args, stdin=None):
        return subprocess.run(
            [sys.executable, "-B", str(TASK_LIST_TOOL), *args],
            input=b"" if stdin is None else stdin,
            capture_output=True,
            check=False,
        )

    return run


@pytest.fixture
def task_list_dir(tmp_path):
    """A fresh mission directory holding the task list: by default a copy of the golden
    task-list fixture, or the given bytes (task_list_dir(todo=b"# TASKS TODO\\n\\n")) -> Path."""

    def build(todo=None, name="mission"):
        destination = tmp_path / name
        destination.mkdir()
        todo_bytes = (FIXTURES / "task_list_todo.md").read_bytes() if todo is None else todo
        (destination / "TASKS_TODO.md").write_bytes(todo_bytes)
        return destination

    return build


@pytest.fixture
def run_requirements():
    """Run the fold tool as a subprocess: run_requirements("fold", str(dir), "--section",
    "A Heading", stdin=b"The decision."). Standard input is always piped (empty when stdin is
    None), so the child never inherits a terminal."""

    def run(*args, stdin=None):
        return subprocess.run(
            [sys.executable, "-B", str(REQUIREMENTS_TOOL), *args],
            input=b"" if stdin is None else stdin,
            capture_output=True,
            check=False,
        )

    return run


@pytest.fixture
def requirements_dir(tmp_path):
    """A fresh mission directory holding requirements.md: by default a copy of the golden
    requirements fixture, or the given bytes (requirements_dir(b"## Decisions\\n")) -> Path."""

    def build(requirements=None, name="mission"):
        destination = tmp_path / name
        destination.mkdir()
        data = (FIXTURES / "requirements.md").read_bytes() if requirements is None else requirements
        (destination / "requirements.md").write_bytes(data)
        return destination

    return build


# --- git repositories for the fixed shell calls ---------------------------------------------


def run_git(repo, env, *args):
    """Run one git command in the repository under the given environment, asserting it exited
    0, and return its stdout as text."""
    result = subprocess.run(["git", *args], cwd=str(repo), env=env, capture_output=True, check=False)
    assert result.returncode == 0, result.stderr.decode("utf-8", "replace")
    return result.stdout.decode("utf-8")


def run_bash(cwd, env, call):
    """Run a fixed shell call under `bash -c` from the given directory with no standard input:
    -> (exit status, stdout, stderr), the two streams as text."""
    result = subprocess.run(
        ["bash", "-c", call], cwd=str(cwd), env=env, stdin=subprocess.DEVNULL, capture_output=True, check=False
    )
    return result.returncode, result.stdout.decode("utf-8"), result.stderr.decode("utf-8")


@pytest.fixture
def environment(tmp_path):
    """The environment a fixed call runs under: the Claude Code tree's plugin-root variable
    exported to the tree root, `python3` resolving to the interpreter running the suite (so each
    pytest run drives the rendered tools under its own interpreter), no bytecode written into the
    tree, git isolated from every global or system configuration with a fixed identity, no
    GURITA_* variable inherited, so a suite run inside a task run's session commits as a run
    without the commit tool's record does, and none of the variables naming a startup file, so no
    shell reads the person's own (an editor's terminal sets ZDOTDIR, which HOME does not undo)."""
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    wrapper = bin_dir / "python3"
    wrapper.write_text(f'#!/bin/sh\nexec {shlex.quote(sys.executable)} "$@"\n', encoding="utf-8")
    wrapper.chmod(0o755)
    home = tmp_path / "home"
    home.mkdir()
    env = {name: value for name, value in os.environ.items() if not name.startswith("GURITA_")}
    for name in ("BASH_ENV", "ENV", "ZDOTDIR"):
        env.pop(name, None)
    env.update(
        {
            CLAUDE_PLUGIN_ROOT_VARIABLE: str(CLAUDE_TREE),
            "PATH": str(bin_dir) + os.pathsep + env.get("PATH", ""),
            "PYTHONDONTWRITEBYTECODE": "1",
            "HOME": str(home),
            "XDG_CONFIG_HOME": str(home / ".config"),
            "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": os.devnull,
            "GIT_AUTHOR_NAME": "Gurita Test",
            "GIT_AUTHOR_EMAIL": "test@example.invalid",
            "GIT_COMMITTER_NAME": "Gurita Test",
            "GIT_COMMITTER_EMAIL": "test@example.invalid",
        }
    )
    return env


@pytest.fixture
def git():
    """Run one git command: git(repo, environment, "log", "-1") -> its stdout as text, the
    command asserted to have exited 0."""
    return run_git


@pytest.fixture
def run_commit(environment):
    """Run the commit tool as a subprocess from a working directory under the isolated git
    environment: run_commit(repo, "--subject", "A subject", "--", "a.md"). Standard input is
    never a terminal; env replaces the environment fixture's for one call."""

    def run(cwd, *args, env=None):
        return subprocess.run(
            [sys.executable, "-B", str(COMMIT_TOOL), *args],
            cwd=str(cwd),
            env=environment if env is None else env,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            check=False,
        )

    return run


@pytest.fixture
def run_missions(environment):
    """Run the missions tool as a subprocess from a working directory under the isolated git
    environment: run_missions(repo, "tasks", "mission_first/"). Standard input
    is never a terminal; env replaces the environment fixture's for one call."""

    def run(cwd, *args, env=None):
        return subprocess.run(
            [sys.executable, "-B", str(MISSIONS_TOOL), *args],
            cwd=str(cwd),
            env=environment if env is None else env,
            stdin=subprocess.DEVNULL,
            capture_output=True,
            check=False,
        )

    return run


@pytest.fixture
def make_commit(environment):
    """Commit a change in a repository under the isolated git environment and return the new
    commit's full hash: make_commit(repo, "Task-completion: A Task", files={"a.md": b"..."},
    removed=("b.md",), body="- a criterion", date="2026-01-02T10:00:00+00:00"). Each file is
    written with its bytes and each removed path deleted, the commit records exactly those paths,
    its message is the subject, then a blank line and the body when one is given, kept verbatim
    (no blank line or whitespace stripped), and its author date is the given one when given."""

    def make(repo, subject, files=None, removed=(), body=None, date=None):
        files = {} if files is None else files
        for path, data in files.items():
            (repo / path).parent.mkdir(parents=True, exist_ok=True)
            (repo / path).write_bytes(data)
        for path in removed:
            (repo / path).unlink()
        env = dict(environment)
        if date is not None:
            env["GIT_AUTHOR_DATE"] = date
        paths = [*files, *removed]
        run_git(repo, env, "add", "--all", "--", *paths)
        message = subject if body is None else subject + "\n\n" + body
        result = subprocess.run(
            ["git", "commit", "-q", "--cleanup=verbatim", "-F", "-", "--", *paths],
            cwd=str(repo),
            env=env,
            input=message.encode("utf-8"),
            capture_output=True,
            check=False,
        )
        assert result.returncode == 0, result.stderr.decode("utf-8", "replace")
        return run_git(repo, env, "rev-parse", "HEAD").strip()

    return make


@pytest.fixture
def run_call():
    """Run a fixed shell call under bash: run_call(repo, environment, call) -> (exit status,
    stdout, stderr)."""
    return run_bash


@pytest.fixture
def repo(tmp_path, environment):
    """A fresh git repository under tmp_path whose one commit holds copies of the named fixture
    missions and the given files: repo({"mission_slug/": "sweep"},
    files={"README.md": b"..."}) -> the repository Path, each fixture directory copied to the
    path it is keyed by and each file written with its bytes."""

    def build(missions, files=None):
        files = {} if files is None else files
        root = tmp_path / "repo"
        root.mkdir()
        for destination, name in missions.items():
            shutil.copytree(FIXTURES / name, root / destination)
        for path, data in files.items():
            (root / path).parent.mkdir(parents=True, exist_ok=True)
            (root / path).write_bytes(data)
        run_git(root, environment, "init", "-q")
        run_git(root, environment, "add", "--", *missions, *files)
        run_git(root, environment, "commit", "-q", "-m", "Initial commit")
        return root

    return build
