"""The suite's collection: every pytest worker must collect the same tests, under the same ids and
in the same order, or pytest-xdist stops the run before any test.

Two workers differ in what a process reads for itself, the clock and the hash seed that orders a
set, so a difference between them shows only now and then: a clock reading in an id needs a second
to turn between two workers. The test collects the whole suite, both `testpaths`, in two processes
made to differ in all of it on every run, and compares what they collected.
"""

import os
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

# Loaded into each collecting process ahead of any test module: the clock moved by a given time.
CLOCK_PLUGIN = """\
import os
import time

_seconds = int(os.environ["COLLECTION_CLOCK_SHIFT"])
_time, _time_ns = time.time, time.time_ns
time.time = lambda: _time() + _seconds
time.time_ns = lambda: _time_ns() + _seconds * 10**9
"""


def collect(plugin_dir, shift, zone, seed):
    """The ids of the whole suite in the order one process collects them, its clock moved by
    `shift` seconds, in the time zone and under the hash seed given."""
    env = {name: value for name, value in os.environ.items() if not name.startswith("PYTEST_")}
    env.update(
        {
            "COLLECTION_CLOCK_SHIFT": str(shift),
            "PYTHONPATH": str(plugin_dir),
            "PYTHONHASHSEED": str(seed),
            "TZ": zone,
        }
    )
    options = ["--collect-only", "-q", "-n", "0", "-p", "no:cacheprovider", "-p", "collection_clock"]
    result = subprocess.run(
        [sys.executable, "-B", "-m", "pytest", *options],
        cwd=str(REPO_ROOT),
        env=env,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        check=False,
    )
    output = result.stdout.decode("utf-8", "replace")
    assert result.returncode == 0, output[-4000:] + result.stderr.decode("utf-8", "replace")
    return [line for line in output.splitlines() if "::" in line]


def test_every_process_collects_the_same_tests_in_the_same_order(tmp_path):
    (tmp_path / "collection_clock.py").write_text(CLOCK_PLUGIN, encoding="utf-8")
    first = collect(tmp_path, 0, "Etc/GMT+12", 1)
    # 400 days and a second on, 26 hours east: no part of a date or a time reads the same.
    second = collect(tmp_path, 400 * 86400 + 1, "Pacific/Kiritimati", 2)
    assert any(line.startswith("tests/") for line in first)
    assert any(line.startswith("gurita-vscode/runner_tests/") for line in first)
    differing = [pair for pair in zip(first, second) if pair[0] != pair[1]]
    assert not differing and len(first) == len(second), (
        "Two processes collected different tests, so a parallel run can stop before any test. "
        f"Read a varying value inside the test, not among its parameters: {differing[:5]}"
    )
