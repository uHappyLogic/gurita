// The pause request of a task run. Each task run the extension starts is handed, as the runner
// `loop`'s `--pause-file`, the path of a pause-request file in a directory of its own made afresh
// under the system's temporary directory, outside the project (`pauseRequest`). The file does not
// stand when the run starts. A click on a mission page's **Pause execution** writes it (`request`),
// a click on **Cancel pause** removes it (`withdraw`), and the runner, which only reads whether it
// stands each time it is about to start a task, ends the run before the next task while it stands.
// Whether a pause is pending is whether the file stands now (`requested`), and the directory is
// taken away once the run's terminal closes (`remove`). This module imports nothing from `vscode`.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/** The name a pause request's directory opens with. */
export const PAUSE_SIGNAL_PREFIX = 'gurita-pause-';

/** The runner `loop`'s option handing the path of the pause-request file. */
export const PAUSE_FILE_OPTION = '--pause-file';

/** What the pause-request file holds while it stands; the runner reads only whether it stands. */
const PAUSE_CONTENT = 'pause\n';

/**
 * The pause request of one task run: `file`, the path the runner is handed, in a directory of its
 * own; `requested`, whether the file stands now, a pause pending; `request`, which writes it;
 * `withdraw`, which removes it; and `remove`, which takes the directory away with it.
 */
export interface PauseRequest {
  file: string;
  requested(): boolean;
  request(): void;
  withdraw(): void;
  remove(): void;
}

/**
 * A fresh pause request, its directory made under the system's temporary directory with a name
 * opening `gurita-pause-` and its file not standing. A directory that cannot be made throws.
 */
export function pauseRequest(prefix = PAUSE_SIGNAL_PREFIX): PauseRequest {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const file = path.join(directory, 'pause');
  return {
    file,
    requested: () => fs.existsSync(file),
    request: () => fs.writeFileSync(file, PAUSE_CONTENT),
    withdraw: () => fs.rmSync(file, { force: true }),
    remove: () => fs.rmSync(directory, { recursive: true, force: true }),
  };
}

/** The runner `loop`'s arguments `args` with `--pause-file` naming `file` after them. */
export function withPauseFile(args: readonly string[], file: string): string[] {
  return [...args, PAUSE_FILE_OPTION, file];
}
