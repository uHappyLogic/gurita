"""The lines the task run, `runner.py loop`, prints of time, and the moment the tests' wall clock
reads: `Task started: ...` beneath each `Task: <title>` line, `Task took ...` as each task ends for
the run, and `Run took ...` beneath `Tasks completed: N`. The tests of what the run does besides
timing read its print with these lines taken out, through `untimed`, while
`test_runner_task_times.py` reads them as printed."""

# The moment the runner's wall clock reads, whole seconds since the Unix epoch, in every test that
# replaces it with no clock of its own: `conftest.py` replaces it for every test.
FIXED_MOMENT = 1_800_000_000

TIME_LINE_PREFIXES = ("Task started: ", "Task took ", "Run took ")


def untimed(out):
    """The run's print with every line of time taken out, every other line kept as printed."""
    return "".join(line for line in out.splitlines(keepends=True) if not line.startswith(TIME_LINE_PREFIXES))
