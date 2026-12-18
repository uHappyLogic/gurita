// What the last run of a mission did, as the mission page's status area reports it once the run has
// ended: how it ended, read from the end file the runner writes (`--end-file`), and how many questions
// it answered, read from git. The extension notes the repository's HEAD when a run starts
// (`readHead`, `git rev-parse HEAD`) and, once the run has ended, counts the commits made since that
// changed the mission's `open_questions.xml` whose subject opens with `Recommendation-answer:`,
// `Alternative-answer:`, or `Manual-answer:` (`countAnswers`, one `git log`), as it already reads
// `Task-completion:` subjects. Which questions those were and what was answered is not worked out:
// the report is the count alone, and no commit's body is read. The question document is not
// compared before and after the run, and nothing else the run changed is reported. Every git read
// runs `git` through `execFile` from the project root, a read that fails giving undefined, so the
// report then carries no count rather than a wrong one.
// Beside them stand the four reads of what the runner writes only on a connected project's runs and
// Discord alone reads (`discordRunFacts.ts`): the end file's `ended_on`, the line a stopped run
// ended on (`readEndedOn`), a chain's progress file, the line it has reached (`readChainProgress`),
// a task run's progress file, the task whose session it reopened for the person
// (`readReopenedTask`), and the id file a Claude Code session started for Remote Control writes its
// remote session's id into (`readRemoteSessionId`); the page reads none of them.
// This module imports nothing from `vscode`.

import { execFile } from 'node:child_process';
import * as fs from 'node:fs';

/** How a run ended, as its end file says: `finished` for a run that exited 0, `stopped` for every other end. */
export type RunOutcome = 'finished' | 'stopped';

/**
 * How a run ended: its outcome and, for a chain that stopped or ended early, the recipe line its
 * report names, the number of the chain's lines, and the skill that line invokes, its name after
 * `gurita:`, each left out when the end file holds none.
 */
export interface RunEnd {
  outcome: RunOutcome;
  line?: number;
  total?: number;
  skill?: string;
}

/**
 * What the last run of a mission did, as the extension keeps it in memory by the mission's path:
 * how it ended and, when git could be read, how many questions it answered; `answered` is left out
 * when they could not be read.
 */
export interface LastRun extends RunEnd {
  answered?: number;
}

/** The reads of git a run's report takes: HEAD as a run starts, and the count of the answers committed since as it ends. */
export interface RunHistory {
  /** The commit HEAD names in the project at `root`, undefined when git could not be read. */
  head(root: string): Promise<string | undefined>;
  /** How many questions of the mission at `mission` the commits made since `since` answered, undefined when git could not be read. */
  answers(root: string, mission: string, since: string): Promise<number | undefined>;
}

/** The three subject markers of an answer commit, each followed by `: ` and the question's Short Title. */
export const ANSWER_MARKERS = ['Recommendation-answer', 'Alternative-answer', 'Manual-answer'] as const;

/** An answer commit's subject: its marker, then `: ` and the Short Title. */
const ANSWER_SUBJECT = new RegExp(`^(${ANSWER_MARKERS.join('|')}): .*\\S`);

/** A commit name as `git rev-parse HEAD` prints it. */
const COMMIT = /^[0-9a-f]{4,64}$/;

/** Whether `value` is a whole number of at least 1. */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/**
 * How a run ended, as the text of its end file says: the one JSON object the runner writes, its
 * `outcome` `finished` or `stopped`, and its `line`, `total`, and `skill` kept where they hold a
 * line number, a line count, and a skill name. A text that is no such object reads as stopped,
 * since the runner never told the run finished.
 */
export function parseRunEnd(text: string): RunEnd {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return { outcome: 'stopped' };
  }
  if (typeof document !== 'object' || document === null) {
    return { outcome: 'stopped' };
  }
  const fields = document as Record<string, unknown>;
  const end: RunEnd = { outcome: fields.outcome === 'finished' ? 'finished' : 'stopped' };
  if (isCount(fields.line) && isCount(fields.total) && fields.line <= fields.total) {
    end.line = fields.line;
    end.total = fields.total;
  }
  if (typeof fields.skill === 'string' && fields.skill.trim() !== '') {
    end.skill = fields.skill;
  }
  return end;
}

/** How a run ended, as the end file at `file` says, read as stopped when it cannot be read. */
export function readRunEnd(file: string): RunEnd {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { outcome: 'stopped' };
  }
  return parseRunEnd(text);
}

/**
 * The line a stopped run ended on, as the text of its end file says in the field `ended_on` the
 * runner writes beside the four only when it was handed a progress file (`--progress-file`), a run
 * of a project connected to Discord: undefined for a text holding no such object, a field `null` or
 * blank, and every end file of a run handed none. Read for Discord alone, never for the page.
 */
export function parseEndedOn(text: string): string | undefined {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof document !== 'object' || document === null) {
    return undefined;
  }
  const endedOn = (document as Record<string, unknown>).ended_on;
  return typeof endedOn === 'string' && endedOn.trim() !== '' ? endedOn : undefined;
}

/** The line a stopped run ended on, as the end file at `file` says (`parseEndedOn`), undefined when it cannot be read. */
export function readEndedOn(file: string): string | undefined {
  try {
    return parseEndedOn(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * The step a chain has reached, as its progress file says: the number of the line that started
 * last, the number of the chain's lines, and the skill that line invokes, left out where it invokes
 * none.
 */
export interface ChainProgress {
  line: number;
  total: number;
  skill?: string;
}

/**
 * The step a chain has reached, as the text of the progress file its runner writes as each line
 * starts says: the one JSON object `{"line": N, "total": M, "skill": SKILL or null}`. Undefined for
 * any other text, the object a task run writes as it reopens a task's session among them.
 */
export function parseChainProgress(text: string): ChainProgress | undefined {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return undefined;
  }
  return chainStep(document);
}

/** The step `value`, parsed JSON, names by its `line`, `total`, and `skill`, whatever else it holds; undefined when it names none in form. */
export function chainStep(value: unknown): ChainProgress | undefined {
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const fields = value as Record<string, unknown>;
  if (!isCount(fields.line) || !isCount(fields.total) || fields.line > fields.total) {
    return undefined;
  }
  const progress: ChainProgress = { line: fields.line, total: fields.total };
  if (typeof fields.skill === 'string' && fields.skill.trim() !== '') {
    progress.skill = fields.skill;
  }
  return progress;
}

/** The step a chain has reached, as the progress file at `file` says (`parseChainProgress`), undefined while it does not stand or reads as none. */
export function readChainProgress(file: string): ChainProgress | undefined {
  try {
    return parseChainProgress(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * The task whose session a task run reopened for the person, as its progress file says while that
 * session stands open: the task's title, the harness its session runs on, and the line its last
 * headless session ended on, left out where none was reported.
 */
export interface ReopenedTask {
  title: string;
  harness: string;
  endedOn?: string;
}

/**
 * The task whose session a task run reopened for the person, as the text of the progress file the
 * runner writes as it reopens it says: the one JSON object `{"title": TITLE, "harness": HARNESS,
 * "ended_on": TEXT or null}`, title and harness not blank. Undefined for any other text, the object a
 * chain writes as each line starts among them.
 */
export function parseReopenedTask(text: string): ReopenedTask | undefined {
  let document: unknown;
  try {
    document = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof document !== 'object' || document === null || Array.isArray(document)) {
    return undefined;
  }
  const fields = document as Record<string, unknown>;
  if (typeof fields.title !== 'string' || fields.title.trim() === '' || typeof fields.harness !== 'string' || fields.harness.trim() === '') {
    return undefined;
  }
  const reopened: ReopenedTask = { title: fields.title, harness: fields.harness };
  if (typeof fields.ended_on === 'string' && fields.ended_on.trim() !== '') {
    reopened.endedOn = fields.ended_on;
  }
  return reopened;
}

/**
 * The remote session's id as the id file a connected run's interactive Claude Code session reports
 * it through says (the runner's `--remote-control NAME FILE`): the file's first line, trimmed, where
 * it is one word; undefined for any other text.
 */
export function parseRemoteSessionId(text: string): string | undefined {
  const id = text.split('\n')[0].trim();
  return /^\S+$/.test(id) ? id : undefined;
}

/** The remote session's id the id file at `file` holds (`parseRemoteSessionId`), undefined while it does not stand or reads as none. */
export function readRemoteSessionId(file: string): string | undefined {
  try {
    return parseRemoteSessionId(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/** The task whose session a task run reopened for the person, as the progress file at `file` says (`parseReopenedTask`), undefined while it does not stand or reads as none. */
export function readReopenedTask(file: string): ReopenedTask | undefined {
  try {
    return parseReopenedTask(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * How many of the subjects `print` holds, one commit's a line as `countAnswers` asks `git log` for
 * them, are an answer commit's, every other subject passed over.
 */
export function countAnswerSubjects(print: string): number {
  return print.split('\n').filter((subject) => ANSWER_SUBJECT.test(subject)).length;
}

/** Runs `git` with `args` from `root`, giving its standard output, or undefined when it failed or could not be started. */
function runGit(git: string, root: string, args: string[]): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(git, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30_000 }, (error, stdout) => {
      resolve(error ? undefined : stdout);
    });
  });
}

/** The commit HEAD names in the project at `root`, as `git rev-parse HEAD` prints it, undefined when git could not be read, a repository with no commit included. */
export async function readHead(root: string, git = 'git'): Promise<string | undefined> {
  const printed = (await runGit(git, root, ['rev-parse', 'HEAD']))?.trim();
  return printed !== undefined && COMMIT.test(printed) ? printed : undefined;
}

/**
 * How many questions of the mission at `mission`, its path as `missions.py live` prints it, were
 * answered by the commits made in the project at `root` since the commit `since`: the commits of
 * `since..HEAD` that changed the mission's `open_questions.xml` and whose subject opens with an
 * answer marker, counted from one `git log`, whose `--grep` matches a body's line too, so each
 * subject is looked at again. Undefined when git could not be read or `since` names no commit.
 */
export async function countAnswers(root: string, mission: string, since: string, git = 'git'): Promise<number | undefined> {
  if (!COMMIT.test(since)) {
    return undefined;
  }
  const printed = await runGit(git, root, [
    'log',
    '--format=%s',
    '-E',
    `--grep=^(${ANSWER_MARKERS.join('|')}): `,
    `${since}..HEAD`,
    '--',
    `:(literal)${mission}open_questions.xml`,
  ]);
  return printed === undefined ? undefined : countAnswerSubjects(printed);
}

/** The reads of git a run's report takes, run with `git` from the project root. */
export const gitRunHistory: RunHistory = {
  head: (root) => readHead(root),
  answers: (root, mission, since) => countAnswers(root, mission, since),
};
