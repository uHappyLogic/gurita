// The picks a person makes in the line editor of a variant read from a recipe file, shipped, the
// project's, or your own: how they name their line and how they are laid over the lines the file
// holds now. The variant store keeps only what was picked, per line (`LinePick` in
// `variantStore.ts`): the harness with its form, the model, and the effort, each only where picked,
// a harness pick bringing the model and effort it set. At every read `layPicks` lays them over the
// variant's lines as the file holds them, so new, removed, and reordered steps, changed prompts and
// flags, and every value not picked come from the file.
//
// A pick finds its line by the skill the line runs and, where a variant runs one skill more than
// once, by its order among the lines running it (`lineKeys`); the lines of a known harness that run
// no skill are told apart by their order among themselves, and a shell step takes no pick. A model
// or an effort belongs to the harness it was picked on: the picked one, or, with no harness picked,
// the one the line ran on at the pick (`on`). A pick whose line is gone is not laid, and neither is
// one its line can no longer take, the file's own value standing there: an interactive form, Claude
// Desktop's included, on a line that is no longer its variant's last, a harness on a line whose
// harness cannot be picked, a model or an effort on a line of another harness than the one it was
// picked on, or on a line carrying no such value. This module imports nothing from `vscode`.

import { Harness, LineForm, SwitchableHarness, readLine, readSkill, replaceEffort, replaceModel, rewriteForm, rewriteHarness } from './lineValues';
import type { LinePick } from './variantStore';

/** What names a line of a variant to its picks: the skill it runs, left out for none, and its order from 1 among the lines running it. */
export interface LineKey {
  skill?: string;
  nth: number;
}

/** The key of each of a variant's lines, in their order, undefined for a line of no known harness, which takes no pick. */
export function lineKeys(lines: readonly string[]): (LineKey | undefined)[] {
  const counts = new Map<string | undefined, number>();
  return lines.map((line) => {
    if (readLine(line) === undefined) {
      return undefined;
    }
    const skill = readSkill(line);
    const nth = (counts.get(skill) ?? 0) + 1;
    counts.set(skill, nth);
    return skill === undefined ? { nth } : { skill, nth };
  });
}

function isPickOf(pick: LinePick, key: LineKey): boolean {
  return pick.skill === key.skill && (pick.nth ?? 1) === key.nth;
}

/** The values of a pick, without what names its line. */
export type PickedValues = Omit<LinePick, 'skill' | 'nth'>;

/** `line` on the harness and in the form `picked` holds, or undefined when the line cannot take them. */
function layHarness(line: string, harness: Harness, picked: PickedValues, last: boolean): string | undefined {
  if (!last && (harness === 'claude-desktop' || picked.form === 'interactive')) {
    return undefined;
  }
  let changed: string | undefined;
  try {
    changed = rewriteHarness(line, harness, {
      models: picked.model === undefined ? [] : [picked.model],
      efforts: picked.effort === undefined ? [] : [picked.effort],
    });
  } catch {
    // The line now runs on another harness and the pick brings no model or effort to rewrite it with.
    return undefined;
  }
  return changed === undefined || picked.form === undefined || harness === 'claude-desktop' ? changed : rewriteForm(changed, picked.form);
}

/** `line` with `picked` laid over it, `last` telling whether it is its variant's last, and the part of `picked` that was laid. */
function layPick(line: string, picked: PickedValues, last: boolean): { line: string; laid: PickedValues } {
  let changed = line;
  const laid: PickedValues = {};
  if (picked.harness !== undefined) {
    const rewritten = layHarness(line, picked.harness, picked, last);
    if (rewritten !== undefined) {
      changed = rewritten;
      laid.harness = picked.harness;
      if (picked.form !== undefined) {
        laid.form = picked.form;
      }
    }
  }
  const on = picked.harness ?? picked.on;
  if (on !== undefined && readLine(changed)?.harness !== on) {
    return { line: changed, laid };
  }
  for (const kind of ['model', 'effort'] as const) {
    const value = picked[kind];
    const valued = value === undefined ? undefined : kind === 'model' ? replaceModel(changed, value) : replaceEffort(changed, value);
    if (valued !== undefined) {
      changed = valued;
      laid[kind] = value;
    }
  }
  return { line: changed, laid };
}

/** A variant's lines `lines`, as its file holds them, with `picks` laid over them. */
export function layPicks(lines: readonly string[], picks: readonly LinePick[]): string[] {
  const keys = lineKeys(lines);
  return lines.map((line, index) => {
    const key = keys[index];
    const pick = key === undefined ? undefined : picks.find((each) => isPickOf(each, key));
    return pick === undefined ? line : layPick(line, pick, index === lines.length - 1).line;
  });
}

/** One pick in a line's editor: a model, an effort, or a harness, with its form where one was picked. */
export type LineEdit =
  | { kind: 'model' | 'effort'; value: string }
  | {
      kind: 'harness';
      harness: SwitchableHarness;
      form?: LineForm;
      /** The model and effort the pick set, given when it moved the line from another harness. */
      set?: { model?: string; effort?: string };
    };

/**
 * `picks`, those of a variant whose file holds `lines`, with `edit` made on line `index`: it joins
 * the picks laid on that line, in place of the same value's, a harness pick that moved the line from
 * another harness replacing the model and effort too. A pick the line could not take leaves with it,
 * and every other line's picks stand as they are.
 */
export function withPick(lines: readonly string[], picks: readonly LinePick[], index: number, edit: LineEdit): LinePick[] {
  const key = lineKeys(lines)[index];
  if (key === undefined) {
    return [...picks];
  }
  const standing = picks.find((each) => isPickOf(each, key));
  const { laid } = layPick(lines[index], standing ?? {}, index === lines.length - 1);
  let values: PickedValues;
  if (edit.kind === 'harness') {
    const form = edit.harness === 'claude-desktop' ? 'interactive' : (edit.form ?? laid.form);
    const { model, effort } = edit.set ?? laid;
    values = { harness: edit.harness, form, model, effort };
  } else {
    values = { ...laid, [edit.kind]: edit.value };
    if (values.harness === undefined) {
      values.on = readLine(lines[index])?.harness;
    }
  }
  const pick: LinePick = { ...(key.skill === undefined ? {} : { skill: key.skill }), ...(key.nth === 1 ? {} : { nth: key.nth }) };
  for (const [field, value] of Object.entries(values)) {
    if (value !== undefined) {
      Object.assign(pick, { [field]: value });
    }
  }
  const at = picks.findIndex((each) => isPickOf(each, key));
  return at < 0 ? [...picks, pick] : picks.map((each, place) => (place === at ? pick : each));
}
