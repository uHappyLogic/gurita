// The reads behind the Settings window's Answer decision principles part: whether the principle
// store `answer_decision_principles.md` stands directly in the project root, and how many finished
// missions are new since the store was last trained. The count is the line count of the bundled
// missions tool's `untrained` query, run with `python3` from the project root, the tool finding the
// last `Principle-training: answer_decision_principles.md` commit itself and printing one line per
// finished mission new since it, four tab-separated fields as `missions .` prints a finished
// mission; this module runs no git of its own and keeps no count. A read that fails carries its
// cause verbatim: the tool's stderr when it ran and failed, the spawn error when it could not be
// started, or this module's own message for a print not in its form. This module imports nothing
// from `vscode`.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** The principle store's file, directly in the project root. */
export const PRINCIPLE_STORE_FILE = 'answer_decision_principles.md';

/** The outcome of counting the finished missions new since the last training. */
export type UntrainedRead = { state: 'read'; count: number } | { state: 'failed'; cause: string };

/** Whether the principle store stands as a file in the project root `root`. */
export function principleStoreStands(root: string): boolean {
  try {
    return fs.statSync(path.join(root, PRINCIPLE_STORE_FILE)).isFile();
  } catch {
    return false;
  }
}

/** The number of missions a `missions.py untrained` print lists, each of its lines checked for the four fields of a finished mission. */
export function countUntrained(stdout: string): number {
  let count = 0;
  for (const raw of stdout.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line === '') {
      continue;
    }
    const fields = line.split('\t');
    if (fields.length !== 4 || fields[0] !== 'finished' || fields[2] === '') {
      throw new Error(`missions.py untrained printed a line not in its form: ${line}`);
    }
    count++;
  }
  return count;
}

/**
 * The number of finished missions new since the last training of the project at `root`, read by
 * running `missionsTool untrained` with `python` from that root; or the cause it could not be read.
 */
export function readUntrainedCount(root: string, missionsTool: string, python = 'python3'): Promise<UntrainedRead> {
  return new Promise((resolve) => {
    execFile(python, [missionsTool, 'untrained'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const printed = (stderr ?? '').trim();
        resolve({ state: 'failed', cause: printed !== '' ? printed : error.message });
        return;
      }
      try {
        resolve({ state: 'read', count: countUntrained(stdout) });
      } catch (failure) {
        resolve({ state: 'failed', cause: failure instanceof Error ? failure.message : String(failure) });
      }
    });
  });
}
