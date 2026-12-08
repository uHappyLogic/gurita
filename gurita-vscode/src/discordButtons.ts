// How a message the Discord bridge keeps lays out its buttons, importing nothing from `vscode`:
// Discord's limits on a message's buttons and a button's label, a label fitted within them, a
// variant named in parentheses, the rows of five a message's buttons stand in, and the line saying
// how many were left out past those rows. The status message (`discordActions.ts`) and the question
// cards (`discordCards.ts`) draw theirs through it. It imports no other module of the extension, so
// a module drawing buttons pulls in nothing more by it: the cards load with `discordInteractions.ts`,
// which `src/test/pane.test.ts` imports before it stubs the Claude Desktop opener, so the cards must
// not reach `discordActions.ts`, which loads `desktop.js`.

/** The most buttons Discord takes on one row, and the most rows on one message. */
export const ROW_LIMIT = 5;
export const ROWS_LIMIT = 5;
/** The most characters Discord takes in a button's label. */
export const LABEL_LIMIT = 80;

/** Discord's component types and button styles a message's buttons use. */
export const COMPONENT = { row: 1, button: 2 } as const;
export const BUTTON_STYLE = { primary: 1, secondary: 2 } as const;

/** A button as a message lays it out: its key, its label, and whether it is drawn in the primary style. */
export interface LaidButton {
  key: string;
  label: string;
  primary?: boolean;
}

/** `label` within Discord's 80 characters, cut with `…` where it passes them. */
export function fitLabel(label: string): string {
  const characters = [...label];
  return characters.length <= LABEL_LIMIT ? label : `${characters.slice(0, LABEL_LIMIT - 1).join('')}…`;
}

/** `name` with `variant` in parentheses where its recipe offers more than one variant. */
export function variantLabel(name: string, variant: string | undefined, variants: number): string {
  return variant !== undefined && variants > 1 ? `${name} (${variant})` : name;
}

/** One button as Discord's component. */
function component(button: LaidButton): Record<string, unknown> {
  return {
    type: COMPONENT.button,
    style: button.primary === true ? BUTTON_STYLE.primary : BUTTON_STYLE.secondary,
    label: button.label,
    custom_id: button.key,
  };
}

/** `buttons` in rows of five, as Discord's action rows. */
export function buttonRows(buttons: readonly LaidButton[]): Record<string, unknown>[] {
  const laid: Record<string, unknown>[] = [];
  for (let at = 0; at < buttons.length; at += ROW_LIMIT) {
    laid.push({ type: COMPONENT.row, components: buttons.slice(at, at + ROW_LIMIT).map(component) });
  }
  return laid;
}

/** The line a message carries while `leftOut` of its actions stand on the mission page only, none while none do. */
export function leftOutLine(leftOut: number): string | undefined {
  if (leftOut <= 0) {
    return undefined;
  }
  return `${leftOut} more ${leftOut === 1 ? 'action stands' : 'actions stand'} on the mission page only.`;
}
