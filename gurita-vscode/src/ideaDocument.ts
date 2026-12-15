// The parser of an idea's one document, `idea.md`, read in process: the one read of an idea every
// surface that shows one draws from. The form is the one `core/shared/idea-document.md` states,
// and a change to it there is made here too. What is read:
//
// - **The title** is the text of the first column-0 `# ` heading standing before the first `## `
//   heading, its whitespace runs folded; every other `# ` heading is ignored. None there, or a
//   blank one, leaves the title out and is no departure.
// - **The goal**, **the open questions**, and **the decisions to be made during delivery** are the
//   sections under the three fixed headings, in any order, each running to the next `## ` line or
//   the end of the file, a `## ` line inside a code fence a heading like any other. They are three
//   parts that fail alone: a departure from the form fails the part it stands in, whole, with a
//   message of this module's own naming the file and the departure, and leaves the other two read.
//   The goal is taken verbatim, as the promotion takes it, and fails only when the document holds
//   none or two. An absent open questions or decisions section is an empty part.
// - **The handover mark** is the first non-blank line under `## Open questions` when it opens with
//   `Handed over as`. It is read apart from the questions under it, so an idea whose questions do
//   not read is still known as handed over.
//
// A fault tied to no one part, a merge-conflict marker line or a file that cannot be read, fails
// all three. Nothing outside the form is guessed at. This module imports nothing from `vscode`.

import * as fs from 'node:fs';

/** The document's file name inside an idea's directory. */
export const IDEA_NAME = 'idea.md';

/** One open question of an idea. */
export interface IdeaQuestion {
  /** Its Short Title, whitespace runs folded. */
  title: string;
  /** The question itself, as written, its outer blank lines dropped. */
  text: string;
  /** Its samples in document order, each without its bullet and the indent of its further lines; empty when it has none. */
  samples: string[];
}

/** One entry of the list of decisions to be made during delivery. */
export interface IdeaDecision {
  /** Its identifier, the phrase in bold type the entry opens with, whitespace runs folded. */
  identifier: string;
  /** The kind of decision it names, as written after the identifier. */
  text: string;
}

/** One part of the document: its content, or the message naming the file and the departure. */
export type IdeaPart<T> = { state: 'read'; content: T } | { state: 'failed'; message: string };

/** The handover mark of an idea handed over as a mission. */
export interface Handover {
  /** The mission's path as the mark holds it, trailing slash included; absent when the mark names none in its form. */
  mission?: string;
}

export interface IdeaDocument {
  /** The title; absent when the document opens with none or with a blank one. */
  title?: string;
  /** The `## Goal` section's body as written, its outer blank lines dropped. */
  goal: IdeaPart<string>;
  /** The open questions still standing, in document order. */
  questions: IdeaPart<IdeaQuestion[]>;
  /** The entries of the list of decisions to be made during delivery, in document order. */
  decisions: IdeaPart<IdeaDecision[]>;
  /** The handover mark; absent when the idea was not handed over. */
  handover?: Handover;
}

/** The outcome of reading an idea's document from disk. */
export type IdeaDocumentRead =
  | { state: 'read'; file: string; document: IdeaDocument }
  | { state: 'missing'; file: string };

const GOAL_HEADING = '## Goal';
const QUESTIONS_HEADING = '## Open questions';
const DECISIONS_HEADING = '## Decisions to be made during delivery';

const TITLE_HEADING = /^#(?:\s+(.*))?$/;
const SECTION_PREFIX = '## ';
const QUESTION_PREFIX = '### ';
const SAMPLES_LABEL = 'Samples:';
const BULLET = /^-(?:\s+(.*))?$/;
/** A list item in any of Markdown's shapes but the column-0 `- ` the form asks for. */
const OTHER_LIST_ITEM = /^ {0,3}(?:[-*+]|1[.)])(?:\s|$)/;
const ANY_HEADING = /^#{1,6}(?:\s|$)/;
const ENTRY = /^\*\*(?=\S)((?:(?!\*\*).)*\S)\*\*(?:\s+(.*))?$/;
const INDENT = '  ';
const HANDOVER_OPENING = 'Handed over as';
/** The mark up to its path: the sentences after it carry nothing a reader takes. */
const HANDOVER_MARK = /^Handed over as `([^`]+\/)`\./;
// Exactly git's markers, so that a longer `=` underline of a free-prose heading is none.
const CONFLICT_MARKER = /^(?:<{7}|={7}|>{7})(?: |$)/;

/** One line of the document with its 1-based number. */
interface Line {
  text: string;
  number: number;
}

/** A departure from the form inside one part; its message names the file. */
class Departure extends Error {}

function depart(reason: string): never {
  throw new Departure(`${IDEA_NAME}: ${reason}`);
}

// --- text -------------------------------------------------------------------------------

/** The text as one line: whitespace runs collapsed to one space, ends trimmed. */
function fold(text: string): string {
  return text.split(/\s+/).filter((piece) => piece !== '').join(' ');
}

function isBlank(line: Line): boolean {
  return line.text.trim() === '';
}

/** The lines joined by newlines, their leading and trailing blank lines dropped. */
function body(lines: readonly string[]): string {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') {
    start += 1;
  }
  while (end > start && lines[end - 1].trim() === '') {
    end -= 1;
  }
  return lines.slice(start, end).join('\n');
}

/**
 * Refuses a folded Short Title or identifier that breaks the character rules the open-question
 * tool applies to a mission's new Short Titles, or that an earlier one of its part carries already.
 */
function checkName(name: string, what: string, taken: Set<string>, line: Line): void {
  const at = `at line ${line.number}`;
  if (name === '') {
    depart(`the ${what} ${at} is empty`);
  }
  const control = /[\u0000-\u001f\u007f]/.exec(name);
  if (control !== null) {
    const code = control[0].charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
    depart(`the ${what} ${at} holds the control character U+${code}`);
  }
  const refused = /[/"$`\\]/.exec(name);
  if (refused !== null) {
    depart(`the ${what} "${name}" ${at} holds a ${refused[0] === '`' ? 'backtick' : refused[0]}`);
  }
  if (/\.\s/.test(name)) {
    depart(`the ${what} "${name}" ${at} holds a "." followed by whitespace`);
  }
  if (name.endsWith('.')) {
    depart(`the ${what} "${name}" ${at} ends in a "."`);
  }
  if (name.startsWith('-')) {
    depart(`the ${what} "${name}" ${at} opens with a "-"`);
  }
  const key = name.toLowerCase();
  if (taken.has(key)) {
    depart(`the ${what} "${name}" ${at} stands twice`);
  }
  taken.add(key);
}

// --- the parts --------------------------------------------------------------------------

/** The lines under each heading written exactly as `heading`, one list per time it stands. */
function sections(lines: readonly Line[], heading: string): Line[][] {
  const found: Line[][] = [];
  let open: Line[] | undefined;
  for (const line of lines) {
    if (line.text.startsWith(SECTION_PREFIX)) {
      open = line.text.trimEnd() === heading ? [] : undefined;
      if (open !== undefined) {
        found.push(open);
      }
    } else {
      open?.push(line);
    }
  }
  return found;
}

/** The lines of the one section under `heading`, `undefined` when the document holds none. */
function section(lines: readonly Line[], heading: string): Line[] | undefined {
  const found = sections(lines, heading);
  if (found.length > 1) {
    depart(`the heading "${heading}" stands ${found.length} times`);
  }
  return found[0];
}

function readGoal(lines: readonly Line[]): string {
  const held = section(lines, GOAL_HEADING);
  if (held === undefined) {
    depart(`there is no "${GOAL_HEADING}" section`);
  }
  const goal = body(held.map((line) => line.text));
  if (goal === '') {
    depart(`the "${GOAL_HEADING}" section holds no text`);
  }
  return goal;
}

/** The samples beneath the label line `label`, `lines` running from under it to the question's end. */
function readSamples(lines: readonly Line[], title: string, label: Line): string[] {
  const samples: { line: Line; texts: string[] }[] = [];
  for (const line of lines) {
    const bullet = BULLET.exec(line.text);
    const open = samples[samples.length - 1];
    if (bullet !== null) {
      samples.push({ line, texts: [bullet[1] ?? ''] });
    } else if (isBlank(line)) {
      open?.texts.push('');
    } else if (open !== undefined && line.text.startsWith(INDENT)) {
      open.texts.push(line.text.slice(INDENT.length));
    } else {
      depart(
        `line ${line.number}, under "${SAMPLES_LABEL}" of the open question "${title}", neither opens a "- " bullet nor is indented by two spaces under one`,
      );
    }
  }
  if (samples.length === 0) {
    depart(`"${SAMPLES_LABEL}" of the open question "${title}" at line ${label.number} has no "- " bullet under it`);
  }
  return samples.map((sample) => {
    const text = body(sample.texts);
    if (text === '') {
      depart(`the sample of the open question "${title}" at line ${sample.line.number} is empty`);
    }
    return text;
  });
}

/** One question: its heading line and the lines from under it to the next one. */
function readQuestion(heading: Line, lines: readonly Line[], taken: Set<string>): IdeaQuestion {
  const title = fold(heading.text.slice(QUESTION_PREFIX.length));
  checkName(title, 'Short Title', taken, heading);
  const labelAt = lines.findIndex((line) => line.text.startsWith(SAMPLES_LABEL));
  const label = labelAt < 0 ? undefined : lines[labelAt];
  const text = body((label === undefined ? lines : lines.slice(0, labelAt)).map((line) => line.text));
  if (text === '') {
    depart(`the open question "${title}" at line ${heading.number} has no text`);
  }
  if (label === undefined) {
    return { title, text, samples: [] };
  }
  if (label.text.trimEnd() !== SAMPLES_LABEL) {
    depart(`"${SAMPLES_LABEL}" of the open question "${title}" does not stand alone on line ${label.number}`);
  }
  return { title, text, samples: readSamples(lines.slice(labelAt + 1), title, label) };
}

function readQuestions(lines: readonly Line[]): IdeaQuestion[] {
  const held = section(lines, QUESTIONS_HEADING) ?? [];
  const isHeading = (line: Line): boolean => line.text.startsWith(QUESTION_PREFIX);
  const first = held.findIndex(isHeading);
  const above = (first < 0 ? held : held.slice(0, first)).filter((line) => !isBlank(line));
  if (above.length > 0 && above[0].text.startsWith(HANDOVER_OPENING)) {
    const mark = above.shift() as Line;
    if (!HANDOVER_MARK.test(mark.text)) {
      depart(`the handover mark at line ${mark.number} names no mission's path`);
    }
  }
  if (above.length > 0) {
    depart(`line ${above[0].number}, under "${QUESTIONS_HEADING}", belongs to no open question`);
  }
  const questions: IdeaQuestion[] = [];
  const taken = new Set<string>();
  let at = first < 0 ? held.length : first;
  while (at < held.length) {
    let end = at + 1;
    while (end < held.length && !isHeading(held[end])) {
      end += 1;
    }
    questions.push(readQuestion(held[at], held.slice(at + 1, end), taken));
    at = end;
  }
  return questions;
}

function readDecisions(lines: readonly Line[]): IdeaDecision[] {
  const entries: { line: Line; identifier: string; texts: string[] }[] = [];
  const taken = new Set<string>();
  for (const line of section(lines, DECISIONS_HEADING) ?? []) {
    const open = entries[entries.length - 1];
    const bullet = BULLET.exec(line.text);
    if (bullet !== null) {
      const entry = ENTRY.exec(bullet[1] ?? '');
      if (entry === null) {
        depart(`the decision entry at line ${line.number} does not open with an identifier in bold type: ${line.text.trimEnd()}`);
      }
      const identifier = fold(entry[1]);
      checkName(identifier, 'identifier', taken, line);
      entries.push({ line, identifier, texts: [entry[2] ?? ''] });
    } else if (isBlank(line)) {
      open?.texts.push('');
    } else if (ANY_HEADING.test(line.text)) {
      depart(`a heading stands under "${DECISIONS_HEADING}" at line ${line.number}`);
    } else if (open !== undefined && line.text.startsWith(INDENT)) {
      open.texts.push(line.text.slice(INDENT.length));
    } else if (open !== undefined || OTHER_LIST_ITEM.test(line.text)) {
      // Prose above the list is the section's opening line, which no surface shows.
      depart(`line ${line.number}, in the list under "${DECISIONS_HEADING}", opens no "- " bullet`);
    }
  }
  return entries.map(({ line, identifier, texts }) => {
    const text = body(texts);
    if (text === '') {
      depart(`the decision entry "${identifier}" at line ${line.number} names no decision after its identifier`);
    }
    return { identifier, text };
  });
}

function readTitle(lines: readonly Line[]): string | undefined {
  for (const line of lines) {
    if (line.text.startsWith(SECTION_PREFIX)) {
      return undefined;
    }
    const heading = TITLE_HEADING.exec(line.text);
    if (heading !== null) {
      return fold(heading[1] ?? '') || undefined;
    }
  }
  return undefined;
}

function readHandover(lines: readonly Line[]): Handover | undefined {
  for (const held of sections(lines, QUESTIONS_HEADING)) {
    const head = held.find((line) => !isBlank(line));
    if (head !== undefined && head.text.startsWith(HANDOVER_OPENING)) {
      const mark = HANDOVER_MARK.exec(head.text);
      return mark === null ? {} : { mission: mark[1] };
    }
  }
  return undefined;
}

function part<T>(read: () => T): IdeaPart<T> {
  try {
    return { state: 'read', content: read() };
  } catch (error) {
    if (error instanceof Departure) {
      return { state: 'failed', message: error.message };
    }
    throw error;
  }
}

// --- the public reads -------------------------------------------------------------------

/** The document whose three parts all fail with the one message. */
function allFailed(message: string): IdeaDocument {
  return {
    goal: { state: 'failed', message },
    questions: { state: 'failed', message },
    decisions: { state: 'failed', message },
  };
}

/** Parses the text of an `idea.md`. It never throws: what departs from the form fails its part. */
export function parseIdeaDocument(text: string): IdeaDocument {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line, index): Line => ({ text: line, number: index + 1 }));
  const marker = lines.find((line) => CONFLICT_MARKER.test(line.text));
  const document: IdeaDocument =
    marker === undefined
      ? {
          goal: part(() => readGoal(lines)),
          questions: part(() => readQuestions(lines)),
          decisions: part(() => readDecisions(lines)),
        }
      : allFailed(`${IDEA_NAME} holds a merge-conflict marker at line ${marker.number}: ${marker.text}`);
  const title = readTitle(lines);
  if (title !== undefined) {
    document.title = title;
  }
  const handover = readHandover(lines);
  if (handover !== undefined) {
    document.handover = handover;
  }
  return document;
}

/**
 * Reads and parses the `idea.md` at `file`: `missing` when no file stands there, `read` with the
 * document otherwise, its three parts failed alike when the read itself fails.
 */
export function readIdeaDocument(file: string): IdeaDocumentRead {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return { state: 'missing', file };
    }
    return { state: 'read', file, document: allFailed(`${IDEA_NAME} could not be read: ${(error as Error).message}`) };
  }
  return { state: 'read', file, document: parseIdeaDocument(text) };
}
