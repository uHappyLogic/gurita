// The modals the Discord bridge opens for a button whose run needs a typed value, importing nothing
// from `vscode`: an answer, an issue, a goal, a question, a discussion note, or a scope. A click on
// such a button is answered with a modal holding one input per value the page's click asks for, in
// the order it asks for them, each carrying the page's own prompt (`PROMPTS` in `typedValues.ts`)
// as its description beneath a short label, Discord taking 45 characters in a label and 100 in a
// description. The modal's **Submit** is the input panel's **Run**: what it submits starts the
// action through the page's own start, which refuses a required value holding nothing but blanks in
// the page's words, so the run starts only with something typed; dismissing the modal sends the bot
// nothing and so starts nothing. Every value reaches the run exactly as typed, through the run
// terminal's environment as for any run.
//
// - **Inputs.** A value the page asks for in the input panel, the answer, the issue, and the goal,
//   takes a paragraph input, and one it asks for in an input box, the question, the discussion
//   note, and the scope, a one-line input, with the input box's hint as its placeholder. The
//   discussion note alone is optional, as on the page, every other required.
// - **The goal.** The goal's input, New mission's and Define mission's alike, has its maximum
//   length set to Discord's 4,000 characters, so Discord's own client accepts nothing longer, and
//   its label says that a longer goal is defined at the machine. Nothing else is built for a longer
//   goal: no inputs are joined and no message or attached file is read.
// - **Layout.** Each input stands in a label component (`COMPONENT.label`), Discord's form for an
//   input with a label and a description; a submission is read whether its inputs come back in
//   label components or in the action rows of the older form.

import { OPTIONAL_PLACEHOLDERS } from './placeholders';
import { PANEL_VALUES, PROMPTS } from './typedValues';

/** The callback type answering an interaction with a modal. */
export const MODAL_CALLBACK = 9;
/** Discord's component types a modal uses: the older form's action row, a text input, and a label. */
export const COMPONENT = { row: 1, textInput: 4, label: 18 } as const;
/** A text input's two styles: one line, and a paragraph. */
export const TEXT_STYLE = { short: 1, paragraph: 2 } as const;
/** The most characters Discord takes in a modal's title, a label, a description, and a placeholder. */
export const TITLE_LIMIT = 45;
export const LABEL_LIMIT = 45;
export const DESCRIPTION_LIMIT = 100;
export const PLACEHOLDER_LIMIT = 100;
/** The most characters Discord takes in one text input, the goal's maximum length. */
export const INPUT_LIMIT = 4000;
/** The goal's label, saying that a longer goal is defined at the machine. */
export const GOAL_LABEL = 'Goal: a longer one is defined at the machine';

/** The short label each typed value's input carries above the page's prompt. */
const LABELS: Readonly<Record<string, string>> = {
  'answer text': 'Answer',
  goal: GOAL_LABEL,
  scope: 'Scope',
  'issue description': 'Issue',
  question: 'Question',
  note: 'Note (optional)',
};

/** `text` within `limit` characters, cut with `…` where it passes them. */
function fit(text: string, limit: number): string {
  const characters = [...text];
  return characters.length <= limit ? text : `${characters.slice(0, limit - 1).join('')}…`;
}

/** The input asking for the typed value `name`, as Discord's text input. */
function textInput(name: string): Record<string, unknown> {
  const hint = PROMPTS[name]?.placeHolder;
  return {
    type: COMPONENT.textInput,
    custom_id: name,
    style: PANEL_VALUES[name] === undefined ? TEXT_STYLE.short : TEXT_STYLE.paragraph,
    required: !OPTIONAL_PLACEHOLDERS.includes(name),
    ...(name === 'goal' ? { max_length: INPUT_LIMIT } : {}),
    ...(hint === undefined ? {} : { placeholder: fit(hint, PLACEHOLDER_LIMIT) }),
  };
}

/** The label component holding the input of the typed value `name`, the page's prompt as its description. */
function labelled(name: string): Record<string, unknown> {
  const prompt = PROMPTS[name]?.prompt;
  return {
    type: COMPONENT.label,
    label: fit(LABELS[name] ?? name, LABEL_LIMIT),
    ...(prompt === undefined ? {} : { description: fit(prompt, DESCRIPTION_LIMIT) }),
    component: textInput(name),
  };
}

/**
 * The modal a click on the button keyed `key`, labelled `title`, opens to ask for `values`, the
 * typed values its run needs in the order the page asks for them: the data of the modal callback,
 * its `custom_id` the button's key, so its submission is resolved as the click was.
 */
export function modalData(key: string, title: string, values: readonly string[]): Record<string, unknown> {
  return { custom_id: key, title: fit(title, TITLE_LIMIT), components: values.map(labelled) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Gathers into `found` every text input's value under `component`, a label's input, a row's inputs, or an input itself. */
function gather(component: unknown, found: Record<string, string>): void {
  if (Array.isArray(component)) {
    for (const each of component) {
      gather(each, found);
    }
    return;
  }
  if (!isRecord(component)) {
    return;
  }
  if (typeof component.custom_id === 'string' && typeof component.value === 'string') {
    found[component.custom_id] = component.value;
  }
  gather(component.component, found);
  gather(component.components, found);
}

/**
 * The values a modal's submission `data`, the interaction's own `data`, carries for `values`, each
 * exactly as typed, by its name; a value the submission does not carry is left out, so the start
 * refuses it as never typed.
 */
export function submittedValues(data: unknown, values: readonly string[]): Record<string, string> {
  const found: Record<string, string> = {};
  if (isRecord(data)) {
    gather(data.components, found);
  }
  const taken: Record<string, string> = {};
  for (const name of values) {
    if (Object.prototype.hasOwnProperty.call(found, name)) {
      taken[name] = found[name];
    }
  }
  return taken;
}
