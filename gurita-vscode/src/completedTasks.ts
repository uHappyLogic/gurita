// The read of a mission's completed tasks: the print of the bundled missions tool's
// `tasks <path> --with-body --with-trailers` run with `python3` from the project root, the mission's
// path as `missions.py live` prints it. The tool prints, newest first, one line per
// `Task-completion:` commit that changed the mission's directory, four tab-separated fields at
// column 0, the abbreviated hash, the author date, the mission path, and the title last, and beneath
// it, each indented by four spaces, the lines of the commit's body, the task's verified bar, a
// commit with no body being its line alone, so the next column-0 line is always the next task. With
// `--with-trailers` a body keeps its closing paragraph of `Token: value` trailers, which this module
// takes off again, so the bar is exactly what the print without the option gives (`splitTrailers`,
// the tool's own rule), reading of it only the `Gurita-Duration:` trailer the commit tool writes, the
// whole seconds the task took, such as `754s` (`taskDuration`); a commit carrying no such trailer, or
// one not in that form, has no duration. A read that fails
// carries its cause verbatim, classified by nothing: the tool's stderr when it ran and failed, the
// spawn error when it could not be started, or this module's own message for a print not in that
// form. This module imports nothing from `vscode`.

import { execFile } from 'node:child_process';

/** One completed task as `missions.py tasks --with-body` prints it. */
export interface CompletedTask {
  /** The abbreviated hash of its `Task-completion:` commit. */
  hash: string;
  /** The commit's author date. */
  date: string;
  /** The mission path the tool joined the commit to, its placeholder when it joined none. */
  mission: string;
  /** The task's title, its `##` heading as the commit's subject carries it. */
  title: string;
  /** The commit's body, the task's verified bar, its lines with their four-space indent dropped and its closing trailer paragraph left out; empty when the commit has none. */
  bar: string;
  /** The whole seconds the task took, from its commit's `Gurita-Duration:` trailer; absent when the commit carries none in form. */
  duration?: number;
}

/** The outcome of reading a mission's completed tasks. */
export type CompletedRead = { state: 'read'; tasks: CompletedTask[] } | { state: 'failed'; cause: string };

/** The indent beneath a task line marking each line of its body. */
const BODY_INDENT = '    ';

/** One trailer line as the missions tool reads one: a token of letters, digits, and hyphens, then `: ` and a value holding more than whitespace. */
const TRAILER = /^[A-Za-z0-9][A-Za-z0-9-]*: .*\S.*$/;

/** The token of the trailer the commit tool writes the time a task took under. */
const DURATION_TOKEN = 'Gurita-Duration';

/** The value of a `Gurita-Duration:` trailer: one or more ASCII digits, the whole seconds, then `s`. */
const DURATION_VALUE = /^([0-9]+)s$/;

/** The lines with the leading and trailing ones holding only whitespace dropped. */
function trimmed(lines: readonly string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') {
    start += 1;
  }
  while (end > start && lines[end - 1].trim() === '') {
    end -= 1;
  }
  return lines.slice(start, end);
}

/**
 * A body's lines split as the missions tool splits them: its outer blank lines trimmed, then a
 * closing paragraph whose every line is a trailer taken off as `trailers` and the rest, trimmed
 * again, as `bar`; no trailers when the closing paragraph holds a line that is none.
 */
export function splitTrailers(lines: readonly string[]): { bar: string[]; trailers: string[] } {
  const body = trimmed(lines);
  let start = body.length;
  while (start > 0 && body[start - 1].trim() !== '') {
    start -= 1;
  }
  const closing = body.slice(start);
  if (closing.length > 0 && closing.every((line) => TRAILER.test(line))) {
    return { bar: trimmed(body.slice(0, start)), trailers: closing };
  }
  return { bar: body, trailers: [] };
}

/** The whole seconds the first `Gurita-Duration:` trailer of `trailers` names, or undefined when none is in form. */
export function taskDuration(trailers: readonly string[]): number | undefined {
  for (const line of trailers) {
    const colon = line.indexOf(': ');
    if (line.slice(0, colon) !== DURATION_TOKEN) {
      continue;
    }
    const value = DURATION_VALUE.exec(line.slice(colon + 2).trim());
    const seconds = value === null ? NaN : Number(value[1]);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }
  return undefined;
}

/** A print of `missions.py tasks --with-body` that is not in its stated form. */
export class TasksPrintError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TasksPrintError';
  }
}

/**
 * The completed tasks of a `missions.py tasks --with-body` print, in the order printed, newest
 * first, each body's closing trailer paragraph, which `--with-trailers` keeps, left out of its bar
 * and its `Gurita-Duration:` trailer read as its duration.
 */
export function parseCompletedTasks(stdout: string): CompletedTask[] {
  const tasks: CompletedTask[] = [];
  const bars: string[][] = [];
  for (const raw of stdout.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith(BODY_INDENT)) {
      if (bars.length === 0) {
        throw new TasksPrintError(`missions.py tasks printed a body line before any task line: ${line}`);
      }
      bars[bars.length - 1].push(line.slice(BODY_INDENT.length));
      continue;
    }
    if (line.trim() === '') {
      continue;
    }
    const fields = line.split('\t');
    if (fields.length !== 4 || fields.some((field) => field === '')) {
      throw new TasksPrintError(`missions.py tasks printed a line not in its form: ${line}`);
    }
    const [hash, date, mission, title] = fields;
    tasks.push({ hash, date, mission, title, bar: '' });
    bars.push([]);
  }
  tasks.forEach((task, index) => {
    const { bar, trailers } = splitTrailers(bars[index]);
    task.bar = bar.join('\n');
    const duration = taskDuration(trailers);
    if (duration !== undefined) {
      task.duration = duration;
    }
  });
  return tasks;
}

/**
 * The completed tasks of the mission at `missionPath`, its path as `missions.py live` prints it,
 * read by running `missionsTool tasks <missionPath> --with-body --with-trailers` with `python` from
 * the project root `root`; or the cause they could not be read.
 */
export function readCompletedTasks(root: string, missionsTool: string, missionPath: string, python = 'python3'): Promise<CompletedRead> {
  return new Promise((resolve) => {
    execFile(python, [missionsTool, 'tasks', missionPath, '--with-body', '--with-trailers'], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        const printed = (stderr ?? '').trim();
        resolve({ state: 'failed', cause: printed !== '' ? printed : error.message });
        return;
      }
      try {
        resolve({ state: 'read', tasks: parseCompletedTasks(stdout) });
      } catch (failure) {
        resolve({ state: 'failed', cause: failure instanceof Error ? failure.message : String(failure) });
      }
    });
  });
}
