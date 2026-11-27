import { test } from 'node:test';
import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PAUSE_FILE_OPTION, PAUSE_SIGNAL_PREFIX, pauseRequest, withPauseFile } from '../pause';

// The pause request of a task run: the file the runner `loop` is handed as `--pause-file`, written
// by Pause execution and removed by Cancel pause, in a directory of its own taken away once the
// run's terminal closes.

test('the module imports nothing from vscode', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'pause.ts'), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]vscode['"]|require\(\s*['"]vscode['"]\s*\)/);
});

test('a fresh pause request names a file in a directory of its own under the temporary directory, not standing', () => {
  const request = pauseRequest();
  try {
    assert.strictEqual(path.basename(request.file), 'pause');
    const directory = path.dirname(request.file);
    assert.ok(path.basename(directory).startsWith(PAUSE_SIGNAL_PREFIX), 'its directory opens with gurita-pause-');
    assert.strictEqual(PAUSE_SIGNAL_PREFIX, 'gurita-pause-');
    assert.strictEqual(path.dirname(directory), os.tmpdir());
    assert.strictEqual(fs.statSync(directory).isDirectory(), true);
    assert.strictEqual(fs.existsSync(request.file), false);
    assert.strictEqual(request.requested(), false, 'no pause is pending as the run starts');
    const other = pauseRequest();
    assert.notStrictEqual(path.dirname(other.file), directory, 'each run has a directory of its own');
    other.remove();
  } finally {
    request.remove();
  }
});

test('a request writes the file, a withdrawal removes it, each read afresh, and a removal takes the directory away', () => {
  const request = pauseRequest();
  const directory = path.dirname(request.file);
  request.request();
  assert.strictEqual(fs.existsSync(request.file), true, 'a request writes the file the runner reads');
  assert.strictEqual(request.requested(), true, 'a pause is pending while it stands');
  request.request();
  assert.strictEqual(request.requested(), true, 'asked for again, it still stands');
  request.withdraw();
  assert.strictEqual(fs.existsSync(request.file), false, 'a withdrawal removes the file');
  assert.strictEqual(request.requested(), false);
  request.withdraw();
  assert.strictEqual(request.requested(), false, 'withdrawn again, nothing fails');
  assert.strictEqual(fs.existsSync(directory), true, 'its directory stays while the run goes');
  fs.writeFileSync(request.file, '');
  assert.strictEqual(request.requested(), true, 'whether a pause is pending is whether the file stands now');
  request.remove();
  assert.strictEqual(fs.existsSync(directory), false, 'a removal takes the directory away, the file with it');
  assert.strictEqual(request.requested(), false);
  request.remove();
});

test("the runner loop's arguments carry --pause-file naming the file after them", () => {
  assert.strictEqual(PAUSE_FILE_OPTION, '--pause-file');
  const args = ['loop', '--mission', 'pkg/mission_alpha/', '--default', 'claude', 'opus', 'high'];
  assert.deepStrictEqual(withPauseFile(args, '/tmp/gurita-pause-x/pause'), [...args, '--pause-file', '/tmp/gurita-pause-x/pause']);
  assert.deepStrictEqual(args, ['loop', '--mission', 'pkg/mission_alpha/', '--default', 'claude', 'opus', 'high'], 'the arguments handed are left as they were');
});
