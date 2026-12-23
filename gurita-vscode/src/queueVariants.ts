// Which variants of an action the queue takes. A queued action starts by itself with nobody there,
// and the next one starts from its end, so a variant can be queued only when it holds no interactive
// line and its last line does not go to Claude Desktop, whose session's end the extension never
// learns of. Both are read from the variant's lines as the recipes hold them now, never from the
// action's name, so an action switched to a headless form in the Settings window can be queued, and
// a project's own recipe is judged as a shipped one is. The two are told apart for the user: a
// variant for Claude Desktop is not offered at all, as one with a line on a disabled harness is not,
// while one holding an interactive line is offered and refused with the reason once chosen. A Claude
// Desktop line carries the `# interactive` mark too, so it is looked for first. Nothing here touches
// a start by hand, which takes every variant as before.
//
// A variant that could be queued may be no more by its action's turn, edited, deleted, renamed, or put
// on a disabled harness meanwhile. Which one the action then starts in, and what keeps it waiting where
// there is none, is told here too (`variantToStart`). This module imports nothing from `vscode`.

import { desktopLine } from './desktop';
import type { Harness } from './lineValues';
import { Recipe, Variant, defaultVariant, isConversation, onDisabledHarness } from './recipes';

/** What keeps a variant out of the queue, each worded to follow the variant's name and as the reason of a refusal. */
const UNFIT = {
  desktop: {
    short: 'ends in Claude Desktop',
    reason: 'its last line goes to Claude Desktop, and the queue would never learn of its end. Choose another variant, or start it by hand.',
  },
  interactive: { short: 'holds an interactive line', reason: 'it holds an interactive line, which needs you in its session. Start it by hand.' },
  disabled: { short: 'has a line on a disabled harness', reason: 'it has a line on a disabled harness.' },
} as const;

/** What keeps `variant` out of the queue, or undefined when nothing does. */
function unfitness(variant: { readonly lines: readonly string[] }, disabled: readonly Harness[]): (typeof UNFIT)[keyof typeof UNFIT] | undefined {
  if (desktopLine(variant.lines) !== undefined) {
    return UNFIT.desktop;
  }
  if (isConversation(variant.lines)) {
    return UNFIT.interactive;
  }
  return onDisabledHarness(variant, disabled) ? UNFIT.disabled : undefined;
}

/**
 * The variants of `variants` the queue offers for an action, in their order: every one but those
 * whose last line goes to Claude Desktop and those with a line on a harness `disabled` names. One
 * holding an interactive line is among them, though `queueRefusal` refuses it.
 */
export function offeredVariants(variants: readonly Variant[], disabled: readonly Harness[] = []): Variant[] {
  return variants.filter((variant) => desktopLine(variant.lines) === undefined && !onDisabledHarness(variant, disabled));
}

/**
 * Why the action shown as `action` cannot be queued in `variant`, in words for the user, or
 * undefined when it can. A variant `offeredVariants` leaves out is refused too, since it may be the
 * one selected for the action outside the queue.
 */
export function queueRefusal(action: string, variant: { readonly name: string; readonly lines: readonly string[] }, disabled: readonly Harness[] = []): string | undefined {
  const unfit = unfitness(variant, disabled);
  return unfit === undefined ? undefined : `${action} cannot be queued in its variant ${variant.name}: ${unfit.reason}`;
}

/**
 * The variant an action of `recipe` queued in the one named `kept` starts in now, out of `variants`,
 * those of the recipe that can run there: the kept one where it can still be queued, else the
 * recipe's default where that one can, else the first one that can. A variant naming a placeholder
 * `filled` leaves out cannot, since the action was given no value for it. Where none can, the cause
 * its action is held for is given back, saying of each variant of the recipe what keeps it out.
 */
export function variantToStart(
  recipe: Recipe,
  variants: readonly Variant[],
  kept: string,
  filled: readonly string[],
  disabled: readonly Harness[] = [],
): { readonly variant: Variant } | { readonly cause: string } {
  const fitting = variants.filter((variant) => variant.knownPlaceholders.every((name) => filled.includes(name)) && unfitness(variant, disabled) === undefined);
  const named = (name: string): Variant | undefined => fitting.find((each) => each.name === name);
  const variant = named(kept) ?? named(defaultVariant(recipe).name) ?? fitting[0];
  if (variant !== undefined) {
    return { variant };
  }
  const told = recipe.variants.map((each) => `${each.name} ${unfitness(each, disabled)?.short ?? 'cannot run here'}`);
  return { cause: `No variant of it can be queued now: ${[...new Set(told)].join('; ')}` };
}
