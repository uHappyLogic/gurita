// Loaded by `npm test` and `npm run test:some` ahead of the tests (`node --require`): puts the real
// Python interpreter first on the `PATH` every test file inherits. The `python3` found there may be a
// version manager's shim, a script that works out the version at every call before it starts the
// interpreter, and the tests start `python3` thousands of times. The interpreter is the one that
// `python3` starts anyway, asked once from the temporary directory, where the tests' projects stand,
// so a `.python-version` of the checkout does not choose it. It goes on `PATH` through a directory
// of its own holding the one link `python3`, so no other command is found anywhere else than before.
// Where no interpreter answers, `PATH` stays as it is.
'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Each test file is a process of its own that loads this too, with `PATH` already set by the runner's.
if (process.env.NODE_TEST_CONTEXT === undefined) {
  const asked = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { cwd: os.tmpdir(), encoding: 'utf8' });
  const interpreter = asked.status === 0 ? asked.stdout.trim() : '';
  if (path.isAbsolute(interpreter)) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-real-python-'));
    process.on('exit', () => fs.rmSync(directory, { recursive: true, force: true }));
    fs.symlinkSync(interpreter, path.join(directory, 'python3'));
    process.env.PATH = `${directory}${path.delimiter}${process.env.PATH ?? ''}`;
  }
}
