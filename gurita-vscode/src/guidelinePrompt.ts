// The prompt of the run that writes or updates the assignment guideline, `task_assignment_guideline.md`
// in the project root: text the extension owns, not a skill of the plugin, kept as
// `gurita-vscode/guideline_prompt.md` and copied verbatim by `scripts/bundle.js` into the package as
// `bundled/guideline_prompt.md` (`GUIDELINE_PROMPT_FILE`), and filled at run time with what its run
// is handed (`fillGuidelinePrompt`). The filled prompt is the one prompt of the run's interactive
// line, which the extension composes from the run's three values (`composeLine` in `lineValues.ts`).
//
// The prompt has its session write `task_assignment_guideline.md` directly in the project root and
// commit that one file once the person agrees, learning from the completed tasks'
// `Task-completion:` commits alone, read with the bundled missions tool's
// `tasks . --with-body --with-trailers`: on a first write from every completed task, grouping the
// work into kinds, asking the person what each kind should run under, and stating for each kind what
// it demands and a preferred harness, model, and effort that currently meet the demand; on an update
// from the existing text and only the tasks completed since the file last changed, asking only about
// kinds that are new or whose tasks ran under values other than the kind's preferred ones. The
// session reads the trailers beneath each bar itself, taking `Gurita-Harness:`, `Gurita-Model:`, and
// `Gurita-Effort:` as the record of what a task ran under and giving `Gurita-Source:` no weight. No
// saved pick is handed to the run, and the prompt names no guideline version.
//
// The template holds two placeholders, each replaced wherever it stands, in one pass, so a value
// holding a placeholder's text is written as it is and never filled in turn:
//
//   {{WRITE}}          the part of the prompt the run follows: `First write` or `Update`
//   {{MISSIONS_TOOL}}  the bundled missions tool's path, as one shell word
//
// A template lacking one of the two, or holding any other `{{NAME}}`, is refused with a
// `GuidelinePromptError`, as are a write other than the two and an empty tool path.
// This module imports nothing from `vscode`: the extension hands it the bundled file's path and the
// values, and composes the run's line from what it returns.

import * as fs from 'node:fs';

/** The assignment guideline's name, directly in the project root. */
export const GUIDELINE_FILE = 'task_assignment_guideline.md';

/** The guideline run's prompt in the package, relative to the extension's root. */
export const GUIDELINE_PROMPT_FILE = 'bundled/guideline_prompt.md';

/** Which write a guideline run makes: the first, while no guideline stands, or an update of the one standing. */
export type GuidelineWrite = 'first write' | 'update';

/** The name of the prompt's part each write follows. */
export const GUIDELINE_PARTS: Readonly<Record<GuidelineWrite, string>> = Object.freeze({ 'first write': 'First write', update: 'Update' });

/** The placeholders the template holds, each replaced wherever it stands. */
export const GUIDELINE_PLACEHOLDERS = ['{{WRITE}}', '{{MISSIONS_TOOL}}'] as const;

/** What a guideline run is handed, for its prompt to be filled with. */
export interface GuidelineValues {
  /** Which write the run makes. */
  write: GuidelineWrite;
  /** The path of the bundled missions tool the session reads the completed tasks with. */
  missionsTool: string;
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

/** The guideline run's prompt: `template` with its two placeholders filled from `values`, its trailing whitespace dropped. */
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
  };
  return template.replace(PLACEHOLDER, (placeholder) => filled[placeholder]).replace(/\s+$/, '');
}
