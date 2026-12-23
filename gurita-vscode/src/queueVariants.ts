// Which variants of an action the queue takes. A queued action starts by itself with nobody there,
// and the next one starts from its end, so a variant can be queued only when it holds no interactive
// line and its last line does not go to Claude Desktop, whose session's end the extension never
// learns of. Both are read from the variant's lines as the recipes hold them now, never from the
// action's name, so an action switched to a headless form in the Settings window can be queued, and
// a project's own recipe is judged as a shipped one is. The two are told apart for the user: a
// variant for Claude Desktop is not offered at all, as one with a line on a disabled harness is not,
// while one holding an interactive line is offered and refused with the reason once chosen. A Claude
// Desktop line carries the `# interactive` mark too, so it is looked for first. Nothing here touches
// a start by hand, which takes every variant as before. This module imports nothing from `vscode`.

import { desktopLine } from './desktop';
import type { Harness } from './lineValues';
import { Variant, isConversation, onDisabledHarness } from './recipes';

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
  const refused = `${action} cannot be queued in its variant ${variant.name}`;
  if (desktopLine(variant.lines) !== undefined) {
    return `${refused}: its last line goes to Claude Desktop, and the queue would never learn of its end. Choose another variant, or start it by hand.`;
  }
  if (isConversation(variant.lines)) {
    return `${refused}: it holds an interactive line, which needs you in its session. Start it by hand.`;
  }
  if (onDisabledHarness(variant, disabled)) {
    return `${refused}: it has a line on a disabled harness.`;
  }
  return undefined;
}
