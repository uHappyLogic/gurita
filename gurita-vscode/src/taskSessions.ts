// The sessions of the task run's tasks. Each task run the extension starts is handed, as the runner
// `loop`'s `--session-file`, the path of a session file in a directory of its own made afresh under
// the system's temporary directory, outside the project (`sessionReport`), not standing when the run
// starts. The runner writes it whole afresh, at once, each time a task's session id is known (on
// Claude Code when it chooses the UUID, on Antigravity and Codex when the print's first event names
// it), as one JSON object whose `sessions` field lists each task's `title`, `harness`,
// `session_id`, and `started`, the moment the run reached the task in whole seconds since the Unix
// epoch (`readReportedSessions`), the task reported last being the one in flight
// (`taskInFlight`), whose moment the extension holds in memory only while that run goes, for the
// live timer its row draws, and never stores. The extension reads it while the run goes and once more
// when the run's terminal closes, and keeps the latest session per mission path and task title in
// the project's `workspaceState` under a key of its own (`TASK_SESSIONS_KEY`), beside the variant
// selections and the two assignment stores, so it survives the run's end and a window reload; a task
// started again after a stopped run keeps only its newest session, a later report replacing an
// earlier one. While a stopped task's session is reopened for the person, the file names that task
// beside the sessions, as `reopened` (`readWaitingTask`). Nothing is written for it into the project's tree, and no commit carries it. The
// directory is taken away once the run's terminal closes (`remove`). A stored value is read entry by
// entry, an entry not in form passed over. Each task run is handed, too, as the runner `loop`'s
// `--print-dir`, the directory the runner keeps every Antigravity task session's headless print in,
// `~/.gurita/antigravity-prints/`, outside the project and the same for every run, so a print
// outlives the session and the run (`withPrintDirectory`, `antigravityPrintsDirectory` in
// `sessionTranscript.ts`); the extension never removes a print kept there. This module imports
// nothing from `vscode`: the extension hands it its `workspaceState` as a `WorkspaceStorage`.

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { WorkspaceStorage } from './assignmentStores';
import { CliHarnessKey, isCliHarnessKey } from './harnessCheck';

/** The name a session file's directory opens with. */
export const SESSION_SIGNAL_PREFIX = 'gurita-sessions-';

/** The runner `loop`'s option handing the path of the session file. */
export const SESSION_FILE_OPTION = '--session-file';

/** The runner `loop`'s option handing the directory Antigravity task sessions' prints are kept in. */
export const PRINT_DIR_OPTION = '--print-dir';

/** The `workspaceState` key the remembered task sessions are kept under. */
export const TASK_SESSIONS_KEY = 'gurita.taskSessions';

/** One task's session: the harness it ran on and the id it can be reopened by. */
export interface TaskSession {
  harness: CliHarnessKey;
  sessionId: string;
}

/** One session the runner reported: its task's title, beside the session, and the moment the run reached that task, when the entry gives one in form. */
export interface ReportedSession extends TaskSession {
  title: string;
  started?: number;
}

/** The task in flight of a task run: its title and the moment the run reached it, in whole seconds since the Unix epoch. */
export interface TaskInFlight {
  title: string;
  started: number;
}

/** The remembered task sessions: by mission path, each task's latest session, by its title. */
export type TaskSessions = Record<string, Record<string, TaskSession>>;

/**
 * The session file of one task run: `file`, the path the runner is handed, in a directory of its
 * own; `read`, the file's text as it stands now, or undefined while it does not stand or cannot be
 * read; and `remove`, which takes the directory away with it.
 */
export interface SessionReport {
  file: string;
  read(): string | undefined;
  remove(): void;
}

/**
 * A fresh session report, its directory made under the system's temporary directory with a name
 * opening `gurita-sessions-` and its file not standing. A directory that cannot be made throws.
 */
export function sessionReport(prefix = SESSION_SIGNAL_PREFIX): SessionReport {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const file = path.join(directory, 'sessions.json');
  return {
    file,
    read: () => {
      try {
        return fs.readFileSync(file, 'utf8');
      } catch {
        return undefined;
      }
    },
    remove: () => fs.rmSync(directory, { recursive: true, force: true }),
  };
}

/** The runner `loop`'s arguments `args` with `--session-file` naming `file` after them. */
export function withSessionFile(args: readonly string[], file: string): string[] {
  return [...args, SESSION_FILE_OPTION, file];
}

/** The runner `loop`'s arguments `args` with `--print-dir` naming `directory` after them. */
export function withPrintDirectory(args: readonly string[], directory: string): string[] {
  return [...args, PRINT_DIR_OPTION, directory];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFilled(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** Sets `key` on `record` as an own property, whatever text the key holds, `__proto__` included. */
function put<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

function own<T>(record: Record<string, T>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/** Whether `value` is a moment as the runner writes one: whole seconds since the Unix epoch, an integer not below zero. */
function isMoment(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * The sessions a session file's text holds, in the order the runner reported them: each entry of
 * its `sessions` list holding a title, a CLI harness, and a session id, each text that is not
 * blank, with its `started` moment when that is a whole number of seconds not below zero; an entry
 * not in form is passed over, a `started` not in form alone being left out, and text that is not
 * such a JSON object holds none.
 */
export function readReportedSessions(text: string): ReportedSession[] {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(document) || !Array.isArray(document.sessions)) {
    return [];
  }
  const reported: ReportedSession[] = [];
  for (const each of document.sessions) {
    if (isRecord(each) && isFilled(each.title) && isCliHarnessKey(each.harness) && isFilled(each.session_id)) {
      reported.push({ title: each.title, harness: each.harness, sessionId: each.session_id, ...(isMoment(each.started) ? { started: each.started } : {}) });
    }
  }
  return reported;
}

/**
 * The title of the task whose session the run has reopened for the person, as a session file's text
 * names it in its `reopened` field, from just before that session starts until the task ends;
 * undefined while the field does not stand or holds no title that is not blank.
 */
export function readWaitingTask(text: string): string | undefined {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return undefined;
  }
  const reopened = isRecord(document) ? document.reopened : undefined;
  return isRecord(reopened) && isFilled(reopened.title) ? reopened.title : undefined;
}

/**
 * The task in flight of the run that reported `reported`: the task reported last, the runner
 * putting a task reached anew at the list's end, with the moment it was reached; none when nothing
 * is reported or the last entry gives no moment in form.
 */
export function taskInFlight(reported: readonly ReportedSession[]): TaskInFlight | undefined {
  const last = reported[reported.length - 1];
  return last?.started === undefined ? undefined : { title: last.title, started: last.started };
}

/** The session `value` holds, its known fields alone, or undefined when it is not in form. */
function readSession(value: unknown): TaskSession | undefined {
  if (!isRecord(value) || !isCliHarnessKey(value.harness) || !isFilled(value.sessionId)) {
    return undefined;
  }
  return { harness: value.harness, sessionId: value.sessionId };
}

/**
 * The remembered task sessions a stored value holds: every mission path mapping to an object, and
 * within it every title mapping to a session in form; anything else in the value is not read.
 */
export function readTaskSessions(value: unknown): TaskSessions {
  const sessions: TaskSessions = {};
  if (!isRecord(value)) {
    return sessions;
  }
  for (const [mission, entries] of Object.entries(value)) {
    if (!isRecord(entries)) {
      continue;
    }
    const kept: Record<string, TaskSession> = {};
    for (const [title, entry] of Object.entries(entries)) {
      const session = readSession(entry);
      if (title !== '' && session !== undefined) {
        put(kept, title, session);
      }
    }
    if (Object.keys(kept).length > 0) {
      put(sessions, mission, kept);
    }
  }
  return sessions;
}

/** The session remembered for the task titled `title` on the mission at `mission`, if any. */
export function taskSession(sessions: TaskSessions, mission: string, title: string): TaskSession | undefined {
  const entries = own(sessions, mission);
  return entries === undefined ? undefined : own(entries, title);
}

/**
 * The remembered sessions with each of `reported` remembered for its task on the mission at
 * `mission`, in order, each replacing whatever was remembered for that title before, so a task
 * keeps only its newest session; every other entry is kept.
 */
export function withReportedSessions(sessions: TaskSessions, mission: string, reported: readonly ReportedSession[]): TaskSessions {
  const next: TaskSessions = { ...sessions };
  const entries: Record<string, TaskSession> = { ...(own(sessions, mission) ?? {}) };
  for (const each of reported) {
    put(entries, each.title, { harness: each.harness, sessionId: each.sessionId });
  }
  put(next, mission, entries);
  return next;
}

/** The remembered task sessions `storage` holds. */
export function storedTaskSessions(storage: WorkspaceStorage): TaskSessions {
  return readTaskSessions(storage.get(TASK_SESSIONS_KEY));
}

/**
 * Remembers in `storage` each of `reported` for its task on the mission at `mission`, replacing an
 * earlier session of the same title; nothing is written when `reported` holds none, or when every
 * one is already remembered as it stands.
 */
export async function rememberSessions(storage: WorkspaceStorage, mission: string, reported: readonly ReportedSession[]): Promise<void> {
  const stored = storedTaskSessions(storage);
  const unchanged = reported.every((each) => {
    const known = taskSession(stored, mission, each.title);
    return known !== undefined && known.harness === each.harness && known.sessionId === each.sessionId;
  });
  if (unchanged) {
    return;
  }
  await storage.update(TASK_SESSIONS_KEY, withReportedSessions(stored, mission, reported));
}
