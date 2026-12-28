// What the canvas's page is posted, worked out from the canvas's queue as it stands: every node, every
// line, and every flow, and whether anything can be cleared. The page knows nothing of its own, so all
// it shows of them is worded here, with the words `canvasWords.ts` has for an action.
//
// A node carries its action's name, its state, the title of its idea or mission, its shortened subject,
// and the line following its state: the variant's name while it waits, or what keeps it from starting
// where the engine holds it or a node it waits for was removed, the task in flight while it runs, and how
// it ended afterwards. All of it stands uncut in the hover text, with the variant's lines, the typed text,
// and everything a waiting node waits for. A line is a wait, told by the two nodes it joins and by how far
// the work has come along it, which follows from the node it leads from alone and, where that is a
// condition decided, from the exit it leaves: only by the one taken did work come. A wait on a node removed
// since is posted as a line too, one from an id no posted node carries, since it holds its node until the
// user cuts it. A flow is all nodes joined by lines, and each node stands in exactly one.
// A node whose mission is finished says so, for the page to offer that mission's window. A condition
// carries its exits, each with its outcome in words and whether a line can still leave it, and a line from a
// condition names the exit it leaves.
//
// With each node goes everything it holds, field by field and uncut, for the settings area the page opens
// beside the canvas (`PostedField`). On a waiting node the variant and what it is queued on carry what can
// be picked in their place, the variants the queue offers for its recipe now and the questions,
// alternatives, or decisions standing open now, and its typed text says that it can be edited. A waiting
// condition carries every thing it can ask, also where that is one alone.
//
// The saved flows are worded here for the page's palette too (`postedSavedFlows`), each with its actions and
// how these stand to each other, for the page to show where a flow dragged onto the canvas would land.
//
// Why a change of the canvas was refused is worded here too (`canvasRefusalText`). This module imports
// nothing from `vscode`: the window hands it the recipes and what it knows of each run.

import type { CanvasRefusal } from './canvasChanges';
import { subjectKey } from './canvasDue';
import { flowOf, isExitClosed } from './canvasLines';
import { ActionState, CONDITIONS, CanvasNode, CanvasQueue, NodePlace, NodeSubject, OUTCOMES, Outcome, SubjectKind, countsAsDone, isClearable, isCondition } from './canvasQueue';
import { OUTCOME_WORDS, RunFacts, SELECTED_VALUES, actionName, hoverOf, lineOf, named, shortened, subjectName, subjectOf, typedName, variantLines } from './canvasWords';
import { LIST, NODE_GONE, goneAhead, isLaidOut, waitsOf } from './canvasWork';
import type { Harness } from './lineValues';
import { recipeAction } from './queueActions';
import { offeredVariants } from './queueVariants';
import type { Recipe } from './recipes';
import type { SavedFlow } from './savedFlows';

/** What the canvas is worded from beside its queue. */
export interface CanvasFacts {
  /** The recipes as merged now, undefined when they could not be read. */
  readonly recipes: readonly Recipe[] | undefined;
  /** The harnesses disabled in the Settings window, no variant with a line on one of which is offered. */
  readonly disabled: readonly Harness[];
  /** The run going on the idea or mission `subject`, undefined while none is known. */
  run(subject: NodeSubject): RunFacts | undefined;
  /** Why the engine holds the waiting node of the id `id` though its turn came, undefined where it does not. */
  held(id: string): string | undefined;
  /** Whether the mission `subject` was removed by its finish, so that it has a finished mission's window. */
  finished(subject: NodeSubject): boolean;
  /** Everything the waiting `node` could be queued on now, or, in words, why that is not known; undefined for one queued on neither a question nor a decision. */
  standing(node: CanvasNode): readonly StandingValues[] | string | undefined;
}

/** One thing a node could be queued on: its selected values by placeholder, and, with an alternative among them, what that one says and whether it is the recommended one. */
export interface StandingValues {
  readonly values: Readonly<Record<string, string>>;
  readonly says?: string;
  readonly recommended?: true;
}

/** One entry to pick in a field: its words, the question it stands under where that is not the entry itself, and the value posted back as it is picked. */
export interface PostedChoice {
  readonly label: string;
  readonly group?: string;
  readonly value: string | Readonly<Record<string, string>>;
  /** Set on the one the node holds now. */
  readonly chosen?: true;
}

/** One thing a node holds, as its settings show it: `text` whole, whatever its length and its lines. */
export interface PostedField {
  readonly label: string;
  readonly text: string;
  /** Set where the text is lines of a recipe. */
  readonly code?: true;
  /** What can be picked in its place, `asks` being the type of the message that asks for it; left out where nothing else can be. */
  readonly change?: { readonly asks: 'changeVariant' | 'changeSelected' | 'changeCondition'; readonly choices: readonly PostedChoice[] };
  /** Set on a typed text that can be edited. */
  readonly edits?: true;
  /** What is to be known of it beside its value. */
  readonly note?: string;
}

/** One exit of a condition as the page shows it: the outcome it stands for with its word, and whether it is closed, so that no line can leave it any more. */
export interface PostedExit {
  readonly outcome: Outcome;
  readonly words: string;
  readonly closed?: true;
}

/** One node as the page shows it. */
export interface PostedNode {
  readonly id: string;
  readonly place: NodePlace;
  /** Its idea or mission, whose nodes are told by the same kind and path, whatever title each noted. */
  readonly kind: SubjectKind;
  readonly path: string;
  readonly title: string;
  readonly name: string;
  readonly state: ActionState;
  /** Set on a waiting node the user has not started yet. */
  readonly laidOut?: true;
  /** Set while a task of the running node waits for the user; its state stays `running`, as the queue treats it. */
  readonly waitsForUser?: true;
  /** Set on a node whose mission is finished, the window of which it can open. */
  readonly finished?: true;
  /** On a condition alone, its exits; an action has the one plain exit, which is not posted. */
  readonly exits?: readonly PostedExit[];
  readonly subject?: string;
  /** The line following the state; beside a clock, the task in flight. Left out where there is nothing to say. */
  readonly line?: string;
  /** When the going run started, in whole seconds since the Unix epoch, which the page's clock counts from. */
  readonly started?: number;
  readonly hover: string;
  /** What its settings tell beside its state: why it is held while it waits, the task in flight, or how it ended. */
  readonly told?: string;
  /** Everything it holds, for the settings area. */
  readonly settings: readonly PostedField[];
}

/**
 * How far the work has come along a line, by the node it leads from: `waiting`, that one is still to
 * run; `running`, it runs; `stopped`, the work stopped there; `done`, it was done and the work went on;
 * `passedOver`, it was passed over without a run, or is a condition that went the other way, so the wait
 * is over though no work came along; and
 * `gone`, it was removed, and the line holds the node it leads to until it is cut.
 */
export type LineProgress = 'waiting' | 'running' | 'stopped' | 'done' | 'passedOver' | 'gone';

/** One line as the page shows it, by the ids of its nodes: `to` waits for `from`, which names no posted node where the line is `gone`. */
export interface PostedLine {
  readonly from: string;
  readonly to: string;
  /** The exit of the condition `from` it leaves by, left out where that is none. */
  readonly exit?: Outcome;
  readonly progress: LineProgress;
}

/** One flow: the ids of its nodes, in the order they were added in, and whether it holds any the user has not started yet. */
export interface PostedFlow {
  readonly nodes: readonly string[];
  readonly toStart: boolean;
}

/** The whole canvas as its page is posted it. */
export interface PostedCanvas {
  readonly paused: boolean;
  /** Whether clearing everything done would take anything out. */
  readonly clearable: boolean;
  readonly nodes: readonly PostedNode[];
  readonly lines: readonly PostedLine[];
  readonly flows: readonly PostedFlow[];
}

/** One saved flow as the page's palette shows it: its name, its actions in words, and each of its nodes by name with its place counted from the first one's. */
export interface PostedSavedFlow {
  readonly name: string;
  readonly hover: string;
  readonly nodes: readonly { readonly name: string; readonly place: NodePlace }[];
}

/** How far the work has come along a line that leads from a node in each state. */
const PROGRESS: Readonly<Record<ActionState, LineProgress>> = {
  waiting: 'waiting',
  running: 'running',
  stopped: 'stopped',
  done: 'done',
  skipped: 'passedOver',
  notRecorded: 'passedOver',
};

/** What is noted beside a variant and beside a question, an alternative, or a decision that a waiting node holds and that could not be picked for it now. */
export const NOT_OFFERED = 'The queue does not offer this variant any more.';
export const NOT_OPEN = 'It does not stand open any more.';

/** Whether `values` holds every one of the values `picked`. */
export function holdsValues(values: Readonly<Record<string, string>>, picked: Readonly<Record<string, string>>): boolean {
  return Object.entries(picked).every(([name, value]) => values[name] === value);
}

/** What `asks` changes a field to, out of `choices`, `kept` standing for what the node holds where none of them is that; `note` tells of that. */
function changeTo(asks: 'changeVariant' | 'changeSelected', choices: readonly PostedChoice[], kept: PostedChoice, note: string): Pick<PostedField, 'change' | 'note'> {
  const held = choices.some(({ chosen }) => chosen);
  return {
    ...(choices.some(({ chosen }) => !chosen) ? { change: { asks, choices: held ? choices : [{ ...kept, chosen: true }, ...choices] } } : {}),
    ...(held ? {} : { note }),
  };
}

/** What a condition's settings say beside what it asks. */
export const CONDITION_NOTE = 'It is asked once the action ahead of it is done, and runs nothing.';

/** What the condition `node` asks, with everything it can ask to pick from while it waits; nothing for an action. */
function conditionFields({ run, state }: CanvasNode): PostedField[] {
  if (run.kind !== 'condition') {
    return [];
  }
  const choices = CONDITIONS.map((asks): PostedChoice => ({ label: actionName({ kind: 'condition', asks }), value: asks, ...(asks === run.asks ? { chosen: true } : {}) }));
  return [{ label: 'Condition', text: actionName(run), ...(state === 'waiting' ? { change: { asks: 'changeCondition' as const, choices }, note: CONDITION_NOTE } : {}) }];
}

/** The recipe, the variant, and the lines `node` runs, none for Auto-assign and a condition. */
function variantFields({ run, ranIn, state }: CanvasNode, { recipes, disabled }: CanvasFacts): PostedField[] {
  if (run.kind !== 'recipe') {
    return [];
  }
  const { recipe, variant } = run;
  const offered = state !== 'waiting' || recipes === undefined ? undefined : offeredVariants(recipeAction(recipes, recipe)?.variants ?? [], disabled);
  const choices = offered?.map(({ name }): PostedChoice => ({ label: name, value: name, ...(name === variant ? { chosen: true } : {}) }));
  return [
    ...(recipe === actionName(run) ? [] : [{ label: 'Recipe', text: recipe }]),
    { label: 'Variant', text: variant, ...(choices === undefined ? {} : changeTo('changeVariant', choices, { label: variant, value: variant }, NOT_OFFERED)) },
    ...(ranIn === undefined ? [] : [{ label: 'Ran in', text: ranIn }]),
    { label: 'Runs', text: variantLines(run, ranIn, recipes).join('\n'), code: true },
  ];
}

/** What `node` is queued on, the last of its values carrying what can be picked for all of them at once, so that no alternative is ever left beside another question. */
function selectedFields(node: CanvasNode, facts: CanvasFacts): PostedField[] {
  const names = Object.keys(SELECTED_VALUES).filter((name) => Object.hasOwn(node.values, name));
  const standing = node.state === 'waiting' && names.length > 0 ? facts.standing(node) : undefined;
  const choice = ({ values, says, recommended }: StandingValues): PostedChoice => {
    const alternative = values['Alternative Id'];
    const text = names.map((name) => values[name]).at(-1) ?? '';
    return {
      label: `${text}${says === undefined ? '' : `: ${shortened(says)}`}${recommended ? ' (recommended)' : ''}`,
      ...(alternative === undefined ? {} : { group: values['Short Title'] }),
      value: values,
      ...(holdsValues(node.values, values) ? { chosen: true } : {}),
    };
  };
  const kept = { values: Object.fromEntries(names.map((name) => [name, node.values[name]])), says: node.alternative };
  const change = standing === undefined ? {} : typeof standing === 'string' ? { note: standing } : changeTo('changeSelected', standing.map(choice), choice(kept), NOT_OPEN);
  return [
    ...names.map((name, at) => ({ label: SELECTED_VALUES[name], text: node.values[name], ...(at === names.length - 1 ? change : {}) })),
    ...(node.alternative === undefined ? [] : [{ label: 'What it says', text: node.alternative }]),
  ];
}

/** Everything `node` holds, `waits` being what it still waits for in words. */
function settingsOf(queue: CanvasQueue, node: CanvasNode, facts: CanvasFacts, waits: readonly string[]): PostedField[] {
  const { subject, values, waitsFor, exits = {}, state } = node;
  const title = subjectName(subject);
  const typed = typedName(node);
  const after = queue.nodes.filter((each) => waitsFor.includes(each.id) && countsAsDone(each.state));
  const follows = queue.nodes.flatMap((each) => OUTCOMES.filter((outcome) => exits[each.id] === outcome).map((outcome) => `${OUTCOME_WORDS[outcome]} at ${nodeName(queue, each)}`));
  return [
    { label: subject.kind === 'mission' ? 'Mission' : 'Idea', text: title === subject.path ? title : `${title}\n${subject.path}` },
    ...(subject.idea === undefined ? [] : [{ label: 'Made of the idea', text: subject.idea }]),
    ...conditionFields(node),
    ...variantFields(node, facts),
    ...selectedFields(node, facts),
    ...(typed === undefined ? [] : [{ label: 'Text', text: values[typed], ...(state === 'waiting' ? { edits: true as const } : {}) }]),
    ...(waits.length === 0 ? [] : [{ label: 'Waits for', text: waits.join('\n') }]),
    ...(after.length === 0 ? [] : [{ label: 'Comes after', text: after.map((each) => nodeName(queue, each)).join('\n') }]),
    ...(follows.length === 0 ? [] : [{ label: 'Follows on', text: follows.join('\n') }]),
  ];
}

/** `node` as the page shows it. */
function postedNode(queue: CanvasQueue, node: CanvasNode, facts: CanvasFacts): PostedNode {
  const { id, place, subject: of, state } = node;
  const waiting = state === 'waiting';
  const run = state === 'running' ? facts.run(of) : undefined;
  const held = waiting ? facts.held(id) ?? (goneAhead(queue, node).length > 0 ? NODE_GONE : undefined) : undefined;
  const title = subjectName(of);
  const subject = subjectOf(node);
  const line = lineOf(node, run, held);
  const waits = waiting ? waitsOf(queue, node) : [];
  const told = waiting ? held : line;
  return {
    id,
    place,
    kind: of.kind,
    path: of.path,
    title,
    name: actionName(node.run),
    state,
    ...(isLaidOut(node) ? { laidOut: true } : {}),
    ...(run?.waits === undefined ? {} : { waitsForUser: run.waits }),
    ...(facts.finished(of) ? { finished: true } : {}),
    ...(isCondition(node) ? { exits: OUTCOMES.map((outcome) => ({ outcome, words: OUTCOME_WORDS[outcome], ...(isExitClosed(node, outcome) ? { closed: true as const } : {}) })) } : {}),
    ...(subject === undefined ? {} : { subject }),
    ...(line === undefined ? {} : { line }),
    ...(run === undefined ? {} : { started: run.started }),
    hover: hoverOf(node, { title, told, wait: waits.length === 0 ? undefined : `Waits for ${LIST.format(waits)}` }, facts.recipes),
    ...(told === undefined ? {} : { told }),
    settings: settingsOf(queue, node, facts, waits),
  };
}

/** Every line of `queue`, in the order of the nodes they lead to. */
function postedLines({ nodes }: CanvasQueue): PostedLine[] {
  const held = new Map(nodes.map((node) => [node.id, node]));
  return nodes.flatMap(({ id: to, waitsFor, exits }) =>
    waitsFor.map((from) => {
      const first = held.get(from);
      const exit = exits?.[from];
      const progress = first === undefined ? 'gone' : isExitClosed(first, exit) ? 'passedOver' : PROGRESS[first.state];
      return { from, to, ...(exit === undefined ? {} : { exit }), progress };
    }),
  );
}

/** Every flow of `queue`, in the order of their first added nodes; a node no line joins is one by itself. */
function postedFlows(queue: CanvasQueue): PostedFlow[] {
  const told = new Set<string>();
  return queue.nodes.flatMap(({ id }) => {
    if (told.has(id)) {
      return [];
    }
    const flow = flowOf(queue, id);
    flow.forEach((node) => told.add(node.id));
    return [{ nodes: flow.map((node) => node.id), toStart: flow.some(isLaidOut) }];
  });
}

/** `queue` as the canvas's page is posted it, its nodes in the order they were added in. */
export function postedCanvas(queue: CanvasQueue, facts: CanvasFacts): PostedCanvas {
  return {
    paused: queue.paused,
    clearable: queue.nodes.some(({ state }) => isClearable(state)),
    nodes: queue.nodes.map((node) => postedNode(queue, node, facts)),
    lines: postedLines(queue),
    flows: postedFlows(queue),
  };
}

/** `flows` as the page's palette shows them, in their order. */
export function postedSavedFlows(flows: readonly SavedFlow[]): PostedSavedFlow[] {
  return flows.map(({ name, nodes }) => {
    const [{ place: first }] = nodes;
    const names = nodes.map(({ run }) => actionName(run));
    return {
      name,
      hover: `${names.length} ${names.length === 1 ? 'action' : 'actions'}: ${LIST.format(names)}`,
      nodes: nodes.map(({ place }, at) => ({ name: names[at], place: { x: place.x - first.x, y: place.y - first.y } })),
    };
  });
}

/** `node` as the user is told of it: its name with its subject and its idea or mission, and, where `queue` holds others there told by the same words, which of them it is in the order they were added in. */
export function nodeName({ nodes }: CanvasQueue, node: CanvasNode): string {
  const name = named(node);
  const alike = nodes.filter((each) => subjectKey(each.subject) === subjectKey(node.subject) && named(each) === name);
  const which = alike.length > 1 ? ` (number ${alike.findIndex(({ id }) => id === node.id) + 1} added)` : '';
  return `${name}${which} of ${subjectName(node.subject)}`;
}

/** The refusal of a line that would close `circle`, each node of which waits for the next one, and the last would, by that line, for the first. */
function circleText(queue: CanvasQueue, circle: readonly CanvasNode[]): string {
  const names = circle.map((node) => nodeName(queue, node));
  const last = names[names.length - 1];
  if (names.length === 1) {
    return `the line would lead back. ${last} would wait for itself.`;
  }
  const waits = names.slice(0, -1).map((name, at) => `${name}${at === 0 ? ' waits' : ''} for ${names[at + 1]}`);
  return `the line would lead back. ${waits.join(', ')}, and ${last} would wait for ${names[0]}.`;
}

/**
 * Why a change of `queue` was refused, in words for the user, `gone` standing for one that named what
 * the queue no longer holds. A circle names each of its nodes with its idea or mission.
 */
export function canvasRefusalText(queue: CanvasQueue, refusal: CanvasRefusal, gone: string): string {
  switch (refusal.reason) {
    case 'notHeld':
      return gone;
    case 'started':
      return 'the action is not waiting any more.';
    case 'notStopped':
      return 'the action is not stopped any more.';
    case 'recorded':
      return 'the action is not marked as not recorded.';
    case 'nothingDone':
      return 'nothing there is done.';
    case 'noPlace':
      return 'the canvas has no such place.';
    case 'noVariant':
      return 'the action runs in no such variant.';
    case 'noCondition':
      return 'there is no such condition to ask.';
    case 'noValue':
      return 'the action holds no such value.';
    case 'joined':
      return 'the line stands already.';
    case 'bothWays':
      return 'the action follows on the other outcome of that condition already.';
    case 'noExit':
      return 'a line from a condition leaves the exit of one of its outcomes, and a line from an action has none to name.';
    case 'notTaken':
      return 'the condition did not go that way, so nothing can follow there any more.';
    case 'oneWayIn':
      return 'a condition has one way in, and a line leads to this one already.';
    case 'notJoined':
      return 'the line does not stand any more.';
    case 'nothingToStart':
      return 'its flow holds no action still to be started.';
    case 'circle':
      return circleText(queue, refusal.circle);
  }
}
