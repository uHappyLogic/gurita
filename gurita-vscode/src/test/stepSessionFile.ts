import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * The runner arguments `args`, its end file and what goes with it already taken out, without the
 * `--session-file` the extension hands every chain and Auto-assign run of a mission or an idea directly
 * after those, and that file, asserting it is `sessions.json` in a directory of its own opening
 * `gurita-sessions-` under the system's temporary directory, not standing as the run starts. `args`
 * unchanged and no file for a run of neither and for a task run, whose own session file stands among
 * the arguments the task run is started with. `held` tells whether the run is a mission's or an idea's,
 * which every such chain and Auto-assign run is asserted to be handed one for.
 */
export function takeStepSessionFile(args: readonly string[], held: boolean): { args: string[]; stepSessionFile?: string } {
  if (args[1] !== 'chain' && args[1] !== 'assign') {
    return { args: [...args] };
  }
  const at = args[2] === '--close-when-finished' ? 3 : 2;
  assert.strictEqual(args[at] === '--session-file', held, 'a chain and an Auto-assign run are handed a session file exactly when they run under a mission or an idea');
  if (!held) {
    return { args: [...args] };
  }
  const file = args[at + 1];
  assert.strictEqual(path.basename(file), 'sessions.json');
  assert.ok(path.basename(path.dirname(file)).startsWith('gurita-sessions-'), `${file} stands in a directory of its own`);
  assert.strictEqual(path.dirname(path.dirname(file)), os.tmpdir(), `${file} stands under the temporary directory`);
  assert.ok(fs.existsSync(path.dirname(file)), 'its directory is made');
  assert.strictEqual(fs.existsSync(file), false, 'no session is reported as the run starts');
  return { args: [...args.slice(0, at), ...args.slice(at + 2)], stepSessionFile: file };
}
