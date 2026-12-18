// The session of the step a chain or an Auto-assign run of a mission or an idea is running. Each such
// run the extension starts is handed, as the runner `chain`'s and `assign`'s `--session-file`, the path
// of a session file made afresh outside the project and taken away as a task run's is
// (`sessionReport` in `taskSessions.ts`), on a project connected to Discord or not. The runner writes it
// whole afresh, at once, as a chain's line starts and as the second run of a line under a session id it
// chose does, as one JSON object: `sessions`, an entry per step that had a session, naming the step by
// `line`, `total`, and `skill` beside its `harness` and `session_id`, and `line`, the number of the line
// running. The step running has a session known only while the last entry names that same line, so an
// earlier step's session gives way once the chain has moved on to a step reporting none, a shell step or
// an interactive, Codex, or Antigravity line. The extension holds that session in memory only, while
// the run goes (`runningStepSession` in `runs.ts`), and never stores it. Beside it is held the line the
// file says is running (`readRunningLine`), which tells, out of the run's own lines (`stepLines`), what a
// step with no session is (`runningStepLine` in `runs.ts`). This module imports nothing from `vscode`.

import { isCliHarnessKey } from './harnessCheck';
import { ChainProgress, chainStep } from './lastRun';
import { SESSION_FILE_OPTION, TaskSession } from './taskSessions';

/** The session of one step: the step, by its line's number, the number of the run's lines, and the skill the line invokes, left out where it invokes none, beside the session. */
export interface StepSession extends TaskSession, ChainProgress {}

/** The runner's commands a run of steps is started as, each taking the session file this module reads. */
const STEP_COMMANDS: readonly string[] = ['chain', 'assign'];

/** Whether the runner's argument list `args` (its file, its command, then the command's arguments) starts a chain or an Auto-assign run. */
export function runsSteps(args: readonly string[]): boolean {
  return STEP_COMMANDS.includes(args[1]);
}

/** The lines the chain or the Auto-assign run the runner's argument list `args` starts runs, in order: a chain's after its `--`, an Auto-assign run's the one its `--line` hands. */
export function stepLines(args: readonly string[]): readonly string[] {
  if (args[1] === 'assign') {
    const at = args.indexOf('--line');
    return at < 0 ? [] : args.slice(at + 1, at + 2);
  }
  const at = args.indexOf('--');
  return at < 0 ? [] : args.slice(at + 1);
}

/** The runner's argument list `args` (its file, its command, then the command's arguments) with `--session-file` naming `file` written directly after the command, the rest unchanged. */
export function withStepSessionFile(args: readonly string[], file: string): string[] {
  return [...args.slice(0, 2), SESSION_FILE_OPTION, file, ...args.slice(2)];
}

/** The number of the line running, as the text of a chain's or an Auto-assign run's session file says, or undefined for a text that names none. */
export function readRunningLine(text: string): number | undefined {
  try {
    const line: unknown = (JSON.parse(text) as { line?: unknown } | null)?.line;
    return typeof line === 'number' && Number.isInteger(line) && line >= 1 ? line : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The session of the step running, as the text of a chain's or an Auto-assign run's session file says:
 * its last entry, when it names the line the file says is running and is in form. Undefined for a step
 * reporting none and for any other text.
 */
export function readStepSession(text: string): StepSession | undefined {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return undefined;
  }
  const { line, sessions } = (document ?? {}) as { line?: unknown; sessions?: unknown };
  const last: unknown = Array.isArray(sessions) ? sessions[sessions.length - 1] : undefined;
  const step = chainStep(last);
  if (step === undefined || step.line !== line) {
    return undefined;
  }
  const { harness, session_id: sessionId } = last as { harness?: unknown; session_id?: unknown };
  if (!isCliHarnessKey(harness) || typeof sessionId !== 'string' || sessionId.trim() === '') {
    return undefined;
  }
  return { ...step, harness, sessionId };
}
