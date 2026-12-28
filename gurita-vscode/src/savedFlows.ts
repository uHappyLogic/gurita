// The saved flows of the person: the arrangements of nodes they saved from the canvas under a name, to
// be put on any idea or mission of any project on this machine. They are kept in a JSON file of the
// extension's own, `~/.gurita/flows.json`, beside the variant store, and nowhere else: nothing of them
// is written into a project's tree. The extension is the file's only writer and ships no flow, so a
// person who saved none has no file. The file is one object of one part:
//
//   `flows` — the saved flows, in order, each `{ "name", "nodes", "lines" }`, no two of one name:
//     `nodes` — at least one, in the order they are to be added in, each `{ "run", "place" }`: `run`
//       as a node of the canvas holds it, a recipe with the name of its variant, Auto-assign, or a
//       condition with what it asks, and `place` the spot `{ "x", "y" }` it stood at, of which only
//       how the nodes stand to each other counts;
//     `lines` — each `{ "from", "to" }`, the places in `nodes`, counted from 0, of the node the line
//       leaves and of the one that waits for it, and, from a condition alone, `"exit"`, the outcome
//       whose exit it leaves by.
//
// A flow names no idea, mission, typed value, or picked value, and what is written is picked field by
// field, so none handed over with a node gets into the file. The lines keep to the canvas's rules: two
// nodes are joined once, a condition has one way in, and no line leads back.
//
// The file is read back through a check of its form. A missing file holds no flow, nor does one that is
// not in form as a whole; a flow not in form is passed over by itself, and so is a further one of a name
// read already. A file that is there but cannot be read is an error, so that nothing is written over it.
// This module imports nothing from `vscode`.
//
// What nodes standing on the canvas are saved as is told here too (`flowOfNodes`): the lines between them
// alone, and none of the nodes that take a typed or a picked value.

import * as fs from 'node:fs';
import { CanvasNode, NodePlace, OUTCOMES, Outcome, QueuedRun, isCondition, readPlace, readRun } from './canvasQueue';
import { writeWhole } from './variantStore';

/** The path of the saved flows' file, under the person's home directory beside the variant store. */
export const SAVED_FLOWS_FILE = '~/.gurita/flows.json';

/** One node of a saved flow: what it runs or asks, and where it stood among the others. */
export interface SavedNode {
  readonly run: QueuedRun;
  readonly place: NodePlace;
}

/** One line of a saved flow, its nodes named by their places in the flow's `nodes`: `to` waits for `from`. */
export interface SavedLine {
  readonly from: number;
  readonly to: number;
  /** The exit the line leaves by, on a line from a condition alone. */
  readonly exit?: Outcome;
}

/** One saved flow. */
export interface SavedFlow {
  readonly name: string;
  /** Its nodes in the order they are to be added in, which is each one's turn on the canvas. */
  readonly nodes: readonly SavedNode[];
  readonly lines: readonly SavedLine[];
}

/** Whether `node` can stand in a saved flow: a value typed or picked for it, even one left blank, was given for its own idea or mission alone. */
export function isSavable({ values }: Pick<CanvasNode, 'values'>): boolean {
  return Object.keys(values).length === 0;
}

/**
 * What the canvas's `nodes`, those of one idea or mission in the order they were added in, are saved as:
 * the savable ones, whatever their states, with the lines between these. A line to any other node is left
 * out, and nothing takes its place, so two nodes joined only through one left out are joined no more.
 */
export function flowOfNodes(nodes: readonly CanvasNode[]): Omit<SavedFlow, 'name'> {
  const saved = nodes.filter(isSavable);
  const at = new Map(saved.map(({ id }, index) => [id, index]));
  return {
    nodes: saved.map(({ run, place }) => ({ run, place })),
    lines: saved.flatMap(({ waitsFor, exits }, to) =>
      waitsFor.flatMap((id): SavedLine[] => {
        const from = at.get(id);
        const exit = exits?.[id];
        return from === undefined ? [] : [{ from, to, ...(exit === undefined ? {} : { exit }) }];
      }),
    ),
  };
}

/** The path of the saved flows' file, its leading `~` expanded to the home directory `home`. */
export function savedFlowsFile(home: string): string {
  return `${home.replace(/\/+$/, '')}/${SAVED_FLOWS_FILE.slice(2)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** `values`, each read by `read`, or undefined when they are no array or one of them is not in form. */
function readEach<T>(values: unknown, read: (value: unknown) => T | undefined): T[] | undefined {
  if (!Array.isArray(values)) {
    return undefined;
  }
  const each = values.map(read).filter((value) => value !== undefined);
  return each.length === values.length ? each : undefined;
}

/** A stored node, its known fields alone, or undefined when it is not in form. */
function readNode(value: unknown): SavedNode | undefined {
  const run = isRecord(value) ? readRun(value.run) : undefined;
  const place = isRecord(value) ? readPlace(value.place) : undefined;
  return run === undefined || place === undefined ? undefined : { run, place };
}

/** A stored line between two of `nodes`, its known fields alone, or undefined when it is not in form. */
function readLine(value: unknown, nodes: readonly SavedNode[]): SavedLine | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const isNode = (at: unknown): at is number => Number.isInteger(at) && (at as number) >= 0 && (at as number) < nodes.length;
  const { from, to } = value;
  const exit = OUTCOMES.find((each) => each === value.exit);
  if (!isNode(from) || !isNode(to) || exit !== value.exit || isCondition(nodes[from]) !== (exit !== undefined)) {
    return undefined;
  }
  return { from, to, ...(exit === undefined ? {} : { exit }) };
}

/** Whether the lines lead round in a circle, one from a node to itself included. */
function leadBack(lines: readonly SavedLine[]): boolean {
  // A line whose `from` nothing left leads to is in no circle; what never goes is one, or stands behind one.
  let left = lines;
  for (;;) {
    const ledTo = new Set(left.map(({ to }) => to));
    const next = left.filter(({ from }) => ledTo.has(from));
    if (next.length === left.length) {
      return left.length > 0;
    }
    left = next;
  }
}

/** A stored flow, its known fields alone, or undefined when it is not in form. */
function readFlow(value: unknown): SavedFlow | undefined {
  if (!isRecord(value) || typeof value.name !== 'string' || value.name.trim() === '') {
    return undefined;
  }
  const nodes = readEach(value.nodes, readNode);
  const lines = nodes === undefined ? undefined : readEach(value.lines, (line) => readLine(line, nodes));
  if (nodes === undefined || nodes.length === 0 || lines === undefined) {
    return undefined;
  }
  const joinedTwice = new Set(lines.map(({ from, to }) => `${from} ${to}`)).size < lines.length;
  const waysIn = (at: number): number => lines.filter(({ to }) => to === at).length;
  if (joinedTwice || nodes.some((node, at) => isCondition(node) && waysIn(at) > 1) || leadBack(lines)) {
    return undefined;
  }
  return { name: value.name, nodes, lines };
}

/** The flows the text of a saved flows' file holds, as the module's header states. */
export function parseSavedFlows(text: string): SavedFlow[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.flows)) {
    return [];
  }
  const flows = parsed.flows.map(readFlow).filter((flow) => flow !== undefined);
  return flows.filter(({ name }, at) => flows.findIndex((flow) => flow.name === name) === at);
}

/** Reads the saved flows from `file`: none where it is missing or not in form; any other read failure throws. */
export function readSavedFlows(file: string): SavedFlow[] {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return [];
    }
    throw error;
  }
  return parseSavedFlows(text);
}

/** What `run` holds, its known fields alone. */
function writtenRun(run: QueuedRun): QueuedRun {
  switch (run.kind) {
    case 'recipe':
      return { kind: run.kind, recipe: run.recipe, variant: run.variant };
    case 'autoAssign':
      return { kind: run.kind };
    case 'condition':
      return { kind: run.kind, asks: run.asks };
  }
}

/** The text `flows` are written as. */
export function serializeSavedFlows(flows: readonly SavedFlow[]): string {
  const written = flows.map(({ name, nodes, lines }) => ({
    name,
    nodes: nodes.map(({ run, place }) => ({ run: writtenRun(run), place: { x: place.x, y: place.y } })),
    lines: lines.map(({ from, to, exit }) => ({ from, to, ...(exit === undefined ? {} : { exit }) })),
  }));
  return `${JSON.stringify({ flows: written }, null, 2)}\n`;
}

/** Writes `flows` to `file` in place of all it holds, creating its directory when missing. */
export function writeSavedFlows(file: string, flows: readonly SavedFlow[]): void {
  writeWhole(file, serializeSavedFlows(flows));
}

/** Keeps `flow` in `file` as it stands by now: in the place of the one of its name, or behind all others where there is none. */
export function saveFlow(file: string, flow: SavedFlow): void {
  const flows = readSavedFlows(file);
  const held = flows.some(({ name }) => name === flow.name);
  writeSavedFlows(file, held ? flows.map((each) => (each.name === flow.name ? flow : each)) : [...flows, flow]);
}
