// The prompt of the run that writes or updates the assignment guideline, `task_assignment_guideline.md`
// in the project root: text the extension owns, not a skill of the plugin, kept as
// `gurita-vscode/guideline_prompt.md` and copied verbatim by `scripts/bundle.js` into the package as
// `bundled/guideline_prompt.md` (`GUIDELINE_PROMPT_FILE`), and filled at run time with what its run
// is handed (`fillGuidelinePrompt`). The filled prompt is the one prompt of the run's interactive
// line, which the extension composes from the run's three values (`composeLine` in `lineValues.ts`).
//
// The prompt has its session write `task_assignment_guideline.md` directly in the project root and
// commit that one file once the person agrees: on a first write from the saved picks it is handed
// and the completed tasks' `Task-completion:` commits, read with the bundled missions tool's
// `tasks . --with-body --with-trailers`, grouping the work into kinds, asking the person what each
// kind should run under, and stating for each kind what it demands and a preferred harness, model,
// and effort that currently meet the demand; on an update from the existing text and only the picks
// and completed tasks since the file last changed, asking only about kinds that are new or whose
// picks disagree with what the text says. The session reads the trailers beneath each bar itself.
//
// The template holds three placeholders, each replaced wherever it stands, in one pass, so a value
// holding a placeholder's text is written as it is and never filled in turn:
//
//   {{WRITE}}          the part of the prompt the run follows: `First write` or `Update`
//   {{MISSIONS_TOOL}}  the bundled missions tool's path, as one shell word
//   {{SAVED_PICKS}}    the saved picks the run is handed, as a JSON array, oldest first
//
// Which picks a run is handed is its caller's to judge (every saved pick on a first write, only those
// made since the file last changed on an update); the fill writes each pick in form that it is handed,
// its known fields alone, a pick not in form passed over as the store reads it (`readSavedPicks`), and
// names no guideline version. A template lacking one of the three, or holding any other `{{NAME}}`,
// is refused with a `GuidelinePromptError`, as are a write other than the two and an empty tool path.
// This module imports nothing from `vscode`: the extension hands it the bundled file's path and the
// values, and composes the run's line from what it returns.

import * as fs from 'node:fs';
import type { Assignment } from './defaultAssignment';
import { ReplacedAssignment, SavedPick, SavedPicks, readSavedPicks } from './assignmentStores';

/** The assignment guideline's name, directly in the project root. */
export const GUIDELINE_FILE = 'task_assignment_guideline.md';

/** The guideline run's prompt in the package, relative to the extension's root. */
export const GUIDELINE_PROMPT_FILE = 'bundled/guideline_prompt.md';

/** Which write a guideline run makes: the first, while no guideline stands, or an update of the one standing. */
export type GuidelineWrite = 'first write' | 'update';

/** The name of the prompt's part each write follows. */
export const GUIDELINE_PARTS: Readonly<Record<GuidelineWrite, string>> = Object.freeze({ 'first write': 'First write', update: 'Update' });

/** The placeholders the template holds, each replaced wherever it stands. */
export const GUIDELINE_PLACEHOLDERS = ['{{WRITE}}', '{{MISSIONS_TOOL}}', '{{SAVED_PICKS}}'] as const;

/** What a guideline run is handed, for its prompt to be filled with. */
export interface GuidelineValues {
  /** Which write the run makes. */
  write: GuidelineWrite;
  /** The path of the bundled missions tool the session reads the completed tasks with. */
  missionsTool: string;
  /** The saved picks the run is handed. */
  picks: SavedPicks;
}

/** One pick as the prompt writes it: a saved pick's known fields and its mission's path. */
export interface HandedPick extends Assignment {
  mission: string;
  title: string;
  brief: string;
  replaced: ReplacedAssignment;
  pickedAt: string;
}

/** A template not in form, or values a prompt cannot be filled with. */
export class GuidelinePromptError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GuidelinePromptError';
  }
}

const PLACEHOLDER = /\{\{[A-Z_]+\}\}/g;
const PLAIN_WORD = /^[A-Za-z0-9_./-]+$/;

/** The guideline run's prompt template, as the file at `file` holds it. */
export function readGuidelinePrompt(file: string): string {
  return fs.readFileSync(file, 'utf8');
}

/** `text` as one shell word: as it is where it holds nothing the shell reads, otherwise single-quoted. */
export function shellWord(text: string): string {
  return PLAIN_WORD.test(text) ? text : `'${text.replace(/'/g, `'\\''`)}'`;
}

/** The saved picks `picks` holds in form, each with its mission's path, oldest first, then by mission and title. */
export function handedPicks(picks: SavedPicks): HandedPick[] {
  const handed: { mission: string; pick: SavedPick }[] = [];
  for (const [mission, entries] of Object.entries(readSavedPicks(picks))) {
    for (const pick of Object.values(entries)) {
      handed.push({ mission, pick });
    }
  }
  const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  handed.sort((a, b) => order(a.pick.pickedAt, b.pick.pickedAt) || order(a.mission, b.mission) || order(a.pick.title, b.pick.title));
  return handed.map(({ mission, pick }) => ({
    mission,
    title: pick.title,
    brief: pick.brief,
    harness: pick.harness,
    model: pick.model,
    effort: pick.effort,
    replaced: { harness: pick.replaced.harness, model: pick.replaced.model, effort: pick.replaced.effort, source: pick.replaced.source },
    pickedAt: pick.pickedAt,
  }));
}

/** The guideline run's prompt: `template` with its three placeholders filled from `values`, its trailing whitespace dropped. */
export function fillGuidelinePrompt(template: string, values: GuidelineValues): string {
  for (const placeholder of GUIDELINE_PLACEHOLDERS) {
    if (!template.includes(placeholder)) {
      throw new GuidelinePromptError(`The guideline prompt holds no ${placeholder}.`);
    }
  }
  const unknown = (template.match(PLACEHOLDER) ?? []).find((each) => !(GUIDELINE_PLACEHOLDERS as readonly string[]).includes(each));
  if (unknown !== undefined) {
    throw new GuidelinePromptError(`The guideline prompt holds ${unknown}, which is none of ${GUIDELINE_PLACEHOLDERS.join(', ')}.`);
  }
  if (!Object.prototype.hasOwnProperty.call(GUIDELINE_PARTS, values.write)) {
    throw new GuidelinePromptError(`A guideline run is a first write or an update, not ${JSON.stringify(values.write)}.`);
  }
  if (typeof values.missionsTool !== 'string' || values.missionsTool === '') {
    throw new GuidelinePromptError('A guideline run is handed the missions tool\'s path, not an empty one.');
  }
  const filled: Record<string, string> = {
    '{{WRITE}}': GUIDELINE_PARTS[values.write],
    '{{MISSIONS_TOOL}}': shellWord(values.missionsTool),
    '{{SAVED_PICKS}}': JSON.stringify(handedPicks(values.picks), null, 2),
  };
  return template.replace(PLACEHOLDER, (placeholder) => filled[placeholder]).replace(/\s+$/, '');
}
