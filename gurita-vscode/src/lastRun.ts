// What the last run of a mission did, as the mission page's status area reports it once the run has
// ended: how it ended, read from the end file the runner writes (`--end-file`), and the questions it
// answered, read from git. The extension notes the repository's HEAD when a run starts
// (`readHead`, `git rev-parse HEAD`) and, once the run has ended, reads the commits made since that
// changed the mission's `open_questions.xml` whose subject opens with `Recommendation-answer:`,
// `Alternative-answer:`, or `Manual-answer:` (`readAnswers`, one `git log`), oldest first, as it
// already reads `Task-completion:` subjects. The Short Title is the rest of the subject; the short
// form of the answer is, for the first two, the body's text before its first ` — ` (the
// alternative id, or the recommended option), and for a typed answer the opening of the free-text
// body cut to its first sentence and to `ANSWER_LENGTH` characters (`shortAnswer`). The question
// document is not compared before and after the run, and nothing else the run changed is
// reported. Every git read runs `git` through `execFile` from the project root, a read that fails
// giving undefined, so the report then carries no answered questions rather than a wrong count.
// Beside them stand the four reads of what the runner writes only on a connected project's runs and
// Discord alone reads (`discordRunReports.ts`): the end file's `ended_on`, the line a stopped run
// ended on (`readEndedOn`), a chain's progress file, the line it has reached (`readChainProgress`),
// a task run's progress file, the task whose session it reopened for the person
// (`readReopenedTask`), and the id file a Claude Code session started for Remote Control writes its
// remote session's id into (`readRemoteSessionId`); the page reads none of them. For Discord alone
// too, the subjects of the commits made since a commit (`readCommits`, one `git log`) say what an
// interactive session of a connected run changed, read from the HEAD noted as the session opened.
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

/** One question a run answered: its Short Title and the short form of its answer. */
export interface Answered {
  title: string;
  answer: string;
}

/**
 * What the last run of a mission did, as the extension keeps it in memory by the mission's path:
 * how it ended and, when git could be read, the questions it answered, oldest first; `answered` is
 * left out when they could not be read.
 */
export interface LastRun extends RunEnd {
  answered?: Answered[];
}

/** The reads of git a run's report takes: HEAD as a run starts, and the answers committed since as it ends. */
export interface RunHistory {
  /** The commit HEAD names in the project at `root`, undefined when git could not be read. */
  head(root: string): Promise<string | undefined>;
  /** The questions of the mission at `mission` answered by the commits made since `since`, oldest first, undefined when git could not be read. */
  answers(root: string, mission: string, since: string): Promise<Answered[] | undefined>;
  /**
   * The subjects of the commits made in the project at `root` since `since`, oldest first, undefined
   * when git could not be read; left out, what an interactive session changed is not read.
   */
  commits?(root: string, since: string): Promise<string[] | undefined>;
}

/** The three subject markers of an answer commit, each followed by `: ` and the question's Short Title. */
export const ANSWER_MARKERS = ['Recommendation-answer', 'Alternative-answer', 'Manual-answer'] as const;

/** The longest short form of a typed answer, in characters, an ellipsis ending one cut there. */
export const ANSWER_LENGTH = 80;

/** The separator between an embedded answer's option and its rationale or description. */
const ANSWER_SEPARATOR = ' — ';

/** The characters marking the start of each commit's record, and the end of its subject, in the log's print. */
const RECORD = '\x1e';
const FIELD = '\x1f';

/** An answer commit's subject: its marker, then `: ` and the Short Title. */
const ANSWER_SUBJECT = /^(Recommendation-answer|Alternative-answer|Manual-answer): (.*\S.*)$/;

/** A commit name as `git rev-parse HEAD` prints it. */
const COMMIT = /^[0-9a-f]{4,64}$/;

/** The end of a body's first sentence: a full stop, question mark, or exclamation mark followed by whitespace or the end. */
const SENTENCE_END = /[.!?](?=\s|$)/;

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
  if (typeof document !== 'object' || document === null) {
    return undefined;
  }
  const fields = document as Record<string, unknown>;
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
 * The short form of the answer an answer commit with the subject marker `marker` recorded, from its
 * body: for a `Recommendation-answer:` or an `Alternative-answer:` the body's text before its first
 * ` — `, the option or the alternative id, and for a `Manual-answer:` the opening of the typed body,
 * its whitespace collapsed, cut to its first sentence and then to `ANSWER_LENGTH` characters, an
 * ellipsis ending a cut one. An empty string when the body holds nothing.
 */
export function shortAnswer(marker: string, body: string): string {
  const text = body.trim();
  if (marker !== 'Manual-answer') {
    const firstLine = text.split('\n')[0];
    const at = firstLine.indexOf(ANSWER_SEPARATOR);
    return (at < 0 ? firstLine : firstLine.slice(0, at)).trim();
  }
  const opening = text.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  const end = SENTENCE_END.exec(opening);
  const sentence = end === null ? opening : opening.slice(0, end.index + 1);
  return sentence.length <= ANSWER_LENGTH ? sentence : `${sentence.slice(0, ANSWER_LENGTH - 1).trimEnd()}…`;
}

/**
 * The questions answered by the commits of a `git log` print in the form `readAnswers` asks for,
 * each commit's record opened by `\x1e` and its subject ended by `\x1f`, in the print's order: one
 * per commit whose subject is an answer subject, its Short Title the rest of the subject and its
 * answer the short form of its body (`shortAnswer`). A commit with any other subject is passed over.
 */
export function parseAnswers(print: string): Answered[] {
  const answered: Answered[] = [];
  for (const record of print.split(RECORD).slice(1)) {
    const at = record.indexOf(FIELD);
    const subject = (at < 0 ? record : record.slice(0, at)).trim();
    const body = at < 0 ? '' : record.slice(at + 1);
    const matched = ANSWER_SUBJECT.exec(subject);
    if (matched === null) {
      continue;
    }
    answered.push({ title: matched[2].trim(), answer: shortAnswer(matched[1], body) });
  }
  return answered;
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
 * The questions of the mission at `mission`, its path as `missions.py live` prints it, answered by
 * the commits made in the project at `root` since the commit `since`, oldest first: the commits of
 * `since..HEAD` that changed the mission's `open_questions.xml` and whose subject opens with an
 * answer marker, read with one `git log`. Undefined when git could not be read or `since` names no
 * commit.
 */
export async function readAnswers(root: string, mission: string, since: string, git = 'git'): Promise<Answered[] | undefined> {
  if (!COMMIT.test(since)) {
    return undefined;
  }
  const printed = await runGit(git, root, [
    'log',
    '--reverse',
    `--format=${RECORD}%s${FIELD}%b`,
    '-E',
    `--grep=^(${ANSWER_MARKERS.join('|')}): `,
    `${since}..HEAD`,
    '--',
    `:(literal)${mission}open_questions.xml`,
  ]);
  return printed === undefined ? undefined : parseAnswers(printed);
}

/**
 * The subjects of the commits made in the project at `root` since the commit `since`, oldest first,
 * as `git log --reverse` prints `since..HEAD`, each subject trimmed. Undefined when git could not be
 * read or `since` names no commit.
 */
export async function readCommits(root: string, since: string, git = 'git'): Promise<string[] | undefined> {
  if (!COMMIT.test(since)) {
    return undefined;
  }
  const printed = await runGit(git, root, ['log', '--reverse', `--format=${RECORD}%s`, `${since}..HEAD`]);
  if (printed === undefined) {
    return undefined;
  }
  return printed
    .split(RECORD)
    .slice(1)
    .map((subject) => subject.trim())
    .filter((subject) => subject !== '');
}

/** The reads of git a run's report takes, run with `git` from the project root. */
export const gitRunHistory: RunHistory = {
  head: (root) => readHead(root),
  answers: (root, mission, since) => readAnswers(root, mission, since),
  commits: (root, since) => readCommits(root, since),
};
