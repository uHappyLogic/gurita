// The queue's window's page script. On every load it posts a ready message and draws the canvas the
// extension answers with, and each one posted after it. At the top stand the control that pauses the
// whole queue or resumes it, the one that adds an action for a mission or an idea, and the one that
// clears everything done, beside the line saying whether the queue is paused; the canvas takes all the
// room beneath them.
//
// On the right edge of every node stands a `+` that adds the next node behind it, and on the corner of
// a waiting one a `✕` that removes it. The page posts either with the node's id, and the extension asks
// for what a new node needs; the canvas posted once one was added names it, and the page selects it,
// gives it the focus, and pans it into the frame.
//
// A node the user has not started yet, one only laid out, says so in the place of its state and has a
// look of its own. Each flow holding any has one control, on the first of these, that starts the flow:
// the extension releases every node the flow then holds, and a control stands there again only once a
// further node is laid out in it.
//
// What a node offers beside these follows from its state, in a row on its top edge: a stopped one is run
// again, counted as done, or removed there, and the text of one not recorded is copied, used for a new
// action, or dismissed with its node. One that is done or was passed over clears what is done of its idea
// or mission, and one whose mission is finished opens that mission's window from its bottom edge; these
// two show only while the node is pointed at, selected, or holds the focus, since many nodes have them.
//
// Where the lines leave a node, at the middle of its right edge, stands its exit. A press on it that moves
// draws a line from there to the pointer, and let go on another node it is posted with the ids of both,
// for the extension to have the second wait for the first or to refuse it; let go anywhere else it is
// nothing. A line to a waiting node has a `✕` at its middle that cuts it. The page draws or takes away no
// line of its own: the next canvas posted tells which ones stand.
//
// A condition, which asks something and runs nothing, has the size and the five lines of an action and a
// shape of its own. In the place of the one plain exit it has one for each outcome, the outcome in words
// beside it, each with a `+` of its own beneath, and a line leaves the exit it was drawn from, which is
// posted with it. Once it is decided only the exit taken goes on: the other one, both where the condition
// was passed over, is faded, with no `+`, and the lines leaving it are those of work that never came along.
//
// By keyboard both are done from a waiting node that holds the focus, itself or by one of its controls: `W`
// has the extension ask for another node to wait for or to wait for no more, and `O` for one of the same
// idea or mission to run before or after. The focus stays where it is through the redraw that follows. Two
// controls on the node's bottom edge name the keys and ask the same by the pointer.
//
// Nodes are marked to be saved as a flow, in whatever state they are: by the box on a node's left edge, or
// by `M` on a node that holds the focus, each of which marks the node or takes its mark away. The marked ones
// are always of one idea or mission, since a flow is, so marking a node of another one begins anew there.
// The head tells how many are marked, marks all of that idea or mission or none, and has the marked ones
// saved; the extension asks for the name. The marks are the page's own and stay through a redraw, and only
// the ids of the marked nodes are posted.
//
// The saved flows stand in a palette at the canvas's left edge, beside the frame. One is dragged from there onto
// the canvas: while it is over it, an outline of each of its nodes stands where that one would land, the first
// under the pointer, the extension moving them aside together where one would cover a node, and the nodes of the idea or mission it would go to are brought out, the one whose node is
// nearest, where the pointer lies among that one's nodes. Let go there it is posted by its name with the
// place of its first node and with a node it was dropped on or among, or none, for the extension to ask which
// idea or mission it is for; let go off the canvas it is nothing. A press that moves nothing, and Enter on it,
// post its name alone, and the extension asks and finds the place.
//
// A click on a node, a press that moves nothing, opens the settings area at the canvas's side, and so does
// Enter on a node, which has the focus go on into it. It shows the node's state and every field posted of
// what the node holds, and stays open from node to node until its `✕` or Escape closes it or its node is gone. It stands beside the
// frame, which gives up the room, so that it covers no node. What can be picked in place of a waiting
// node's variant, or of what it is queued on, is picked there in a select, and a button has the typed text
// opened in the input panel; the page changes nothing by itself, a select going back to what the node holds
// until the next canvas posted tells otherwise. The area is drawn anew only once something it shows has
// changed, so that no other redraw closes a select standing open in it. Which node it shows is saved with
// `setState`, since the input panel hides the page, which is then loaded anew.
//
// The canvas is one surface under a frame that cuts it off. Each node is an element placed on the
// surface by a transform of its own, and the lines are paths in one SVG layer lying on the same surface,
// so the one transform of the surface pans and zooms all of them as a whole. Dragging the empty canvas
// pans it, and so does the wheel; the wheel with Ctrl or Cmd held, which is also what a pinch on a
// trackpad gives, zooms about the pointer. The first nodes drawn are brought to the frame's top left
// corner, and a node reached by keyboard outside the frame is panned into it.
//
// Dragging a node moves it alone, its lines following, and keeps the point it was taken at under the
// pointer, also while the wheel pans or zooms. Where it is dropped is posted once, for the extension to
// keep, and the next canvas posted tells where it stands; a drag the browser breaks off puts it back.
//
// Every node has one fixed size, set here since the lines are measured from it, and the same five lines,
// each cut to one: the title of its idea or mission, the action's name, its state in words, a running
// one's saying where a task of it waits for the user, its shortened subject, and the line following the
// state, a running action's a clock ticking on the page with the task in flight after it. A part a node
// has nothing for keeps its space, and everything uncut stands in the hover text. A node and a line are
// coloured by their state alone. Which nodes belong to one idea or mission is shown only while one of
// them is pointed at or selected, by a press or by the keyboard's focus: the rest is dimmed then. A press
// on the empty canvas and Escape select nothing again.
//
// A redraw changes what the frame holds and never the frame, so a drag under way goes on through it, and
// keeps the pan, the zoom, the selected node, and the focus, which goes to the control clearing what is
// done where the focused node is gone; a control gone from a node that stands gives it to that node. All listening is done on the frame, so a node drawn anew needs no
// listener of its own. Every value is drawn as text, never as markup, since it comes from the workspace,
// and every style is set through the DOM's own properties, since the page's content policy lets no style
// attribute through.

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  type State = 'waiting' | 'running' | 'done' | 'stopped' | 'skipped' | 'notRecorded';

  interface Place {
    x: number;
    y: number;
  }

  type Outcome = 'yes' | 'no';

  /** One exit of a condition, closed once no line can leave it any more. */
  interface Exit {
    outcome: Outcome;
    words: string;
    closed?: true;
  }

  interface CanvasNode {
    id: string;
    place: Place;
    kind: 'mission' | 'idea';
    path: string;
    title: string;
    name: string;
    state: State;
    laidOut?: true;
    waitsForUser?: true;
    finished?: true;
    /** On a condition alone; an action has one plain exit. */
    exits?: Exit[];
    subject?: string;
    line?: string;
    started?: number;
    hover: string;
    told?: string;
    settings: Field[];
  }

  /** One entry to pick in a field, `value` going back to the extension as it came. */
  interface Choice {
    label: string;
    group?: string;
    value: unknown;
    chosen?: true;
  }

  /** One thing a node holds, as the settings area shows it. */
  interface Field {
    label: string;
    text: string;
    code?: true;
    change?: { asks: string; choices: Choice[] };
    edits?: true;
    note?: string;
  }

  interface Line {
    from: string;
    to: string;
    exit?: Outcome;
    progress: 'waiting' | 'running' | 'stopped' | 'done' | 'passedOver' | 'gone';
  }

  /** All nodes joined by lines, by their ids, and whether any of them is only laid out. */
  interface Flow {
    nodes: string[];
    toStart: boolean;
  }

  interface Canvas {
    paused: boolean;
    clearable: boolean;
    nodes: CanvasNode[];
    lines: Line[];
    flows: Flow[];
  }

  /** One saved flow, each of its nodes with its place counted from the first one's. */
  interface SavedFlow {
    name: string;
    hover: string;
    nodes: { name: string; place: Place }[];
  }

  /** The saved flows, or why they could not be read. */
  interface Saved {
    flows: SavedFlow[];
    failed?: string;
  }

  /** What a control on a node or on a line has posted. */
  type Asked = { type: string; id: string; exit?: string } | { type: string; from: string; to: string };

  const READING_LINE = 'Reading the queue…';
  const EMPTY_LINE = 'Nothing is queued.';
  const PAUSE = 'Pause queue';
  const RESUME = 'Resume queue';
  const ADD = 'Add an action';
  const ADD_HINT = 'Add an action for a mission or an idea, laid out until you start it';
  const ADD_BEHIND = 'Add the next action behind this one';
  const REMOVE = 'Remove this action';
  const REMOVE_CONDITION = 'Remove this condition';
  const CLEAR_SUBJECT = 'Clear done';
  const CLEAR_SUBJECT_HINTS: Record<CanvasNode['kind'], string> = { mission: 'Clear everything done of this mission', idea: 'Clear everything done of this idea' };
  const OPEN_FINISHED = 'Open finished mission';
  const OPEN_FINISHED_HINT = 'Open the window of this finished mission';
  const START = '▶ Start flow';
  const START_HINT = 'Start this flow: every action in it not started yet starts once all it waits for is done';
  const DRAW = 'Draw a line from here to the action that is to wait for this one';
  const CUT = 'Cut this line';
  const CLEAR_DONE = 'Clear everything done';
  const MARK = 'Mark this action, to save the marked ones as a flow (M)';
  const MARK_KEY = 'M';
  const MARKED_SIGN = '✓';
  const SAVE_FLOW = 'Save as flow';
  const SAVE_FLOW_HINT = 'Save the marked actions with the lines between them under a name';
  const NOTHING_MARKED_HINT = `Mark the actions to save first: with the box on the left edge of each, or with ${MARK_KEY} on the one in focus`;
  const MARK_ALL = 'Mark all';
  const UNMARK_ALL = 'Unmark all';
  const PALETTE = 'Saved flows';
  const PALETTE_HINT = 'Drag a flow onto a mission or an idea, or beside them to pick one. Pressed, it is put there without dragging.';
  const PALETTE_EMPTY = 'No flow is saved yet. Mark actions on the canvas and save them as a flow to use them again here.';
  const PALETTE_FAILED = 'The saved flows could not be read:';
  const RUNS_LINE = 'The queue is running: each action of a started flow starts once all it waits for is done.';
  const PAUSED_LINE = 'The queue is paused: runs already going go on to their end, and nothing new starts.';
  const STATE_WORDS: Record<State, string> = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped', skipped: 'Skipped', notRecorded: 'Not recorded' };
  /** The state of a running action a task of which waits for the user, told apart from that of an action still to start. */
  const WAITS_FOR_USER = 'Waiting for you';
  /** The state of a waiting action that is only laid out, told apart from that of one the user has started. */
  const LAID_OUT = 'Not started';

  const SETTINGS = 'Settings';
  const CLOSE_SETTINGS = 'Close the settings';
  const EDIT_TEXT = 'Edit text';
  const NO_TEXT = 'Nothing typed';

  /** What a control on a node has posted, but for `markNode`, which the page does itself, beside the node's id and, on an exit of a condition, its outcome. */
  type NodeAsk = 'addBehind' | 'pickWait' | 'fixOrder' | 'removeNode' | 'startFlow' | 'runAgain' | 'countAsDone' | 'copyText' | 'useAgain' | 'dismissNode' | 'clearSubject' | 'openFinished' | 'markNode';

  /** One of the choices in the row on a node's top edge. */
  interface NodeChoice {
    asks: NodeAsk;
    label: string;
    hint: string;
  }

  /** What `node` offers in the row on its top edge, by its state; nothing while it waits or runs. */
  function choicesOf({ state, kind }: CanvasNode): NodeChoice[] {
    switch (state) {
      case 'stopped':
        return [
          { asks: 'runAgain', label: 'Run again', hint: 'Run this action again from its first line' },
          { asks: 'countAsDone', label: 'Count as done', hint: 'Count this action as done, which lets what waits for it go on' },
          { asks: 'removeNode', label: 'Remove', hint: 'Remove this action, what waits for it staying held until the line to it is cut' },
        ];
      case 'notRecorded':
        return [
          { asks: 'copyText', label: 'Copy', hint: 'Copy what this action did not record' },
          { asks: 'useAgain', label: 'Use again', hint: 'Use what this action did not record for a new action in its place' },
          { asks: 'dismissNode', label: 'Dismiss', hint: 'Dismiss this action with what it did not record' },
        ];
      case 'done':
      case 'skipped':
        return [{ asks: 'clearSubject', label: CLEAR_SUBJECT, hint: CLEAR_SUBJECT_HINTS[kind] }];
      case 'waiting':
      case 'running':
        return [];
    }
  }

  /** What a waiting node takes by a key while it holds the focus, each with the control that names the key. */
  const ARRANGING: readonly (NodeChoice & { key: string })[] = [
    { asks: 'pickWait', key: 'W', label: 'Waits for', hint: 'Pick another action this one is to wait for, or is to wait for no more' },
    { asks: 'fixOrder', key: 'O', label: 'Order', hint: 'Have this action run before or after another one of its mission or idea' },
  ];

  const SVG = 'http://www.w3.org/2000/svg';
  /** The size every node is drawn in, in the surface's own pixels; `NODE_STEP` of `canvasChanges.ts` is to stay larger. */
  const NODE = { width: 210, height: 112 };
  /** How far down a condition's right edge each of its exits stands, its `+` beneath it, the two clear of each other and of the controls on the corners. */
  const EXITS: Record<Outcome, number> = { yes: 22, no: 70 };
  /** How far beneath the middle of an exit of a condition the top of its `+` stands. */
  const EXIT_ADD = 11;
  /** How far a line that leads from no node reaches out ahead of the node it leads to. */
  const STUB = 40;
  /** The room kept between a node brought into view and the frame's edge, in the frame's pixels. */
  const MARGIN = 24;
  const ZOOM = { least: 0.2, most: 2.5 };
  /** How far, in the frame's pixels, a press may move and still be one that pans nothing. */
  const STILL = 3;

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;

  const head = element('div', undefined, 'queue-head');
  const frame = element('div', undefined, 'canvas');
  const surface = element('div', undefined, 'canvas-surface');
  /** What stands beneath the head: the palette, the frame, and, while it is open, the settings area at its side. */
  const body = element('div', undefined, 'queue-body');
  const area = element('aside', undefined, 'canvas-settings');
  // The focus goes to the area itself as it is opened by a key, and to a control of it from there.
  area.setAttribute('tabindex', '-1');
  area.dataset.focus = 'settings';

  /** What stands at the canvas's edge: the saved flows, each to be dragged onto the canvas, and these as drawn last, as text to compare too. */
  const palette = element('aside', undefined, 'canvas-palette');
  palette.setAttribute('aria-label', PALETTE);
  let saved: Saved = { flows: [] };
  let savedAs = '';
  /** The outlines of the nodes of a saved flow being dragged, which stand on the surface only while it is over the canvas. */
  const outlines = element('div', undefined, 'canvas-outlines');
  outlines.setAttribute('aria-hidden', 'true');

  /** Where the surface's origin stands in the frame, and how large the surface is drawn. */
  let pan: Place = { x: 0, y: 0 };
  let zoom = 1;
  /** Whether the nodes standing were brought into the frame once. */
  let framed = false;
  /**
   * The press panning the canvas, dragging a node or a saved flow, or drawing a line: its pointer, where that one was
   * last, whether it moved anything yet, what the control pressed asks for, and, on a node, that one's id
   * with the point of it, from its corner, it was taken at, and whether it was taken at an exit, from
   * which a line is drawn, on a condition with the outcome that exit stands for; on a saved flow, that one.
   */
  let press: { pointer: number; x: number; y: number; moved: boolean; asks?: Asked; flow?: SavedFlow; node?: { id: string; at: Place; draws: boolean; exit?: Outcome } } | undefined;
  /** The canvas as drawn last, with what was drawn for each of its nodes and lines. */
  let canvas: Canvas | undefined;
  let nodes = new Map<string, { node: CanvasNode; drawn: HTMLElement }>();
  let lines: { line: Line; drawn: SVGPathElement; cut?: HTMLElement }[] = [];
  /** The layer the lines are drawn in, made anew with each redraw. */
  let layer: SVGSVGElement | undefined;
  /** The path of the line being drawn, which stands in the lines' layer only meanwhile. */
  const drawnLine = document.createElementNS(SVG, 'path');
  drawnLine.setAttribute('class', 'canvas-drawn-line');
  /** The ids of the node pointed at and of the one selected. */
  let pointed: string | undefined;
  let selected: string | undefined;
  /** The ids of the nodes marked to be saved as a flow, all of one idea or mission. */
  let marked: ReadonlySet<string> = new Set();
  /** The id of the node the settings area shows, undefined while it is closed, and that node as the area was drawn from it, as text to compare. */
  let shown = savedShown();
  let shownAs = '';
  /** The `data-focus` of the control pointed at that cuts a line. */
  let pointedCut: string | undefined;
  /** Set while the canvas is drawn anew, when the focus is only given back. */
  let drawing = false;
  /** The clocks the page as drawn holds, each with the moment it counts from. */
  let clocks: { node: HTMLElement; started: number }[] = [];
  /** The interval ticking the clocks, standing while the page holds one. */
  let ticking: number | undefined;

  function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (className !== undefined) {
      node.className = className;
    }
    return node;
  }

  /** The id of the node whose settings the page saved as open, before its tab was hidden. */
  function savedShown(): string | undefined {
    const saved = vscode.getState() as { shown?: unknown } | null | undefined;
    return typeof saved?.shown === 'string' ? saved.shown : undefined;
  }

  /** The time since `started`, whole seconds since the Unix epoch, by the page's clock. */
  function since(started: number): string {
    return shownDuration(Math.floor(Date.now() / 1000) - started);
  }

  /** Stands the interval ticking the clocks while the page as drawn holds one, and takes it away while it holds none. */
  function keepTicking(): void {
    if (clocks.length > 0 && ticking === undefined) {
      ticking = window.setInterval(() => {
        for (const { node, started } of clocks) {
          node.textContent = since(started);
        }
      }, 1000);
    } else if (clocks.length === 0 && ticking !== undefined) {
      window.clearInterval(ticking);
      ticking = undefined;
    }
  }

  /** A control labelled `label` that posts `message`, or calls it where it is something the page does itself, `focus` naming it across a redraw; with no message it is idle by `aria-disabled` alone, so it keeps the focus. */
  function control(label: string, className: string, focus: string, message: unknown): HTMLButtonElement {
    const node = element('button', label, `control ${className}`);
    node.type = 'button';
    node.dataset.focus = focus;
    if (message === undefined) {
      node.setAttribute('aria-disabled', 'true');
    } else {
      node.addEventListener('click', () => (typeof message === 'function' ? message() : vscode.postMessage(message)));
    }
    return node;
  }

  /** The nodes of the idea or mission `of` belongs to, in the order they were added in. */
  function ownNodes(of: CanvasNode): CanvasNode[] {
    return (canvas?.nodes ?? []).filter(({ kind, path }) => kind === of.kind && path === of.path);
  }

  /** The control saving the marked nodes as a flow and, while any is marked, how many are, with the controls marking all of their idea or mission and none. */
  function markControls(): HTMLElement[] {
    const first = nodes.get([...marked][0] ?? '')?.node;
    const own = first === undefined ? [] : ownNodes(first);
    const ids = own.filter(({ id }) => marked.has(id)).map(({ id }) => id);
    const save = control(SAVE_FLOW, 'queue-save-flow', 'save-flow', first === undefined ? undefined : { type: 'saveFlow', nodes: ids });
    save.title = first === undefined ? NOTHING_MARKED_HINT : SAVE_FLOW_HINT;
    if (first === undefined) {
      return [save];
    }
    return [
      save,
      element('span', `${ids.length} of ${own.length} marked of ${first.title}`, 'queue-marked'),
      control(MARK_ALL, 'queue-mark-all', 'mark-all', ids.length === own.length ? undefined : () => mark(own.map(({ id }) => id))),
      control(UNMARK_ALL, 'queue-unmark-all', 'unmark-all', () => mark([])),
    ];
  }

  /** The controls of the whole queue and of the marked nodes, beside the line saying whether the queue is paused. */
  function drawHead({ paused, clearable }: Canvas): void {
    const line = element('span', paused ? PAUSED_LINE : RUNS_LINE, paused ? 'queue-status paused' : 'queue-status');
    line.setAttribute('role', 'status');
    const add = control(ADD, 'queue-add', 'add', { type: 'addNode' });
    add.title = ADD_HINT;
    head.replaceChildren(
      control(paused ? RESUME : PAUSE, 'queue-pause', 'pause', { type: 'setPaused', paused: !paused }),
      add,
      control(CLEAR_DONE, 'queue-clear-done', 'clear-done', clearable ? { type: 'clearDone' } : undefined),
      ...markControls(),
      line,
    );
  }

  /** The transform that has a node stand at `place`. */
  function placedAt({ x, y }: Place): string {
    return `translate(${x}px, ${y}px)`;
  }

  /** A control on `node` that has `asks` posted with the node's id, by the frame's own listeners. */
  function nodeControl(node: CanvasNode, sign: string, asks: NodeAsk, hint: string): HTMLButtonElement {
    const drawn = element('button', sign, `canvas-control ${asks}`);
    drawn.type = 'button';
    drawn.dataset.asks = asks;
    drawn.dataset.focus = `${asks}-${node.id}`;
    drawn.title = hint;
    drawn.setAttribute('aria-label', `${hint}: ${node.name} of ${node.title}`);
    return drawn;
  }

  /** The row of `node`'s choices, or nothing where its state offers none. */
  function nodeChoices(node: CanvasNode): HTMLElement[] {
    const choices = choicesOf(node);
    if (choices.length === 0) {
      return [];
    }
    // No `div`, as the exit is none.
    const row = element('span', undefined, 'canvas-choices');
    row.append(...choices.map(({ asks, label, hint }) => nodeControl(node, label, asks, hint)));
    return [row];
  }

  /**
   * The row of the controls that arrange the waiting `node`, for the pointer alone, since the keys they name
   * do the same from the node itself. A node of a finished mission has the control opening it there instead.
   */
  function arrangingControls(node: CanvasNode): HTMLElement[] {
    if (node.state !== 'waiting' || node.finished) {
      return [];
    }
    // No `div`, as the exit is none.
    const row = element('span', undefined, 'canvas-arranging');
    row.append(
      ...ARRANGING.map(({ asks, key, label, hint }) => {
        const drawn = nodeControl(node, `${label} (${key})`, asks, hint);
        drawn.setAttribute('tabindex', '-1');
        return drawn;
      }),
    );
    return [row];
  }

  /** An exit of a node, which only the pointer uses, so that nothing but the node itself takes the focus: the plain one of an action, or a condition's own `exit`. */
  function nodeExit(exit?: Exit): HTMLElement {
    // No `div`, which the stylesheet takes for one of the node's five lines.
    const drawn = element('span', undefined, `canvas-exit${exit?.closed ? ' closed' : ''}`);
    drawn.dataset.exit = exit?.outcome ?? '';
    drawn.title = exit === undefined ? DRAW : `Draw a line from here to the action that is to follow on ${exit.words}`;
    drawn.setAttribute('aria-hidden', 'true');
    return drawn;
  }

  /** The box on the left edge of `node` that marks it, for the pointer alone, since a key does the same from the node itself; `drawMarks` has it show whether the node is marked. */
  function markBox(node: CanvasNode): HTMLButtonElement {
    const drawn = nodeControl(node, '', 'markNode', MARK);
    drawn.setAttribute('tabindex', '-1');
    return drawn;
  }

  /** The exits of `node` with the `+` of each: the one plain exit of an action, or each of a condition's with its outcome beside it, a closed one with no `+`. */
  function nodeExits(node: CanvasNode): HTMLElement[] {
    if (node.exits === undefined) {
      return [nodeExit(), nodeControl(node, '+', 'addBehind', ADD_BEHIND)];
    }
    return node.exits.flatMap((exit) => {
      const drawn = nodeExit(exit);
      const words = element('span', exit.words, `canvas-exit-words${exit.closed ? ' closed' : ''}`);
      const add = nodeControl(node, '+', 'addBehind', `Add the next action on ${exit.words} behind this condition`);
      add.dataset.outcome = exit.outcome;
      add.dataset.focus = `addBehind-${node.id}-${exit.outcome}`;
      // Set from the node's inner edge, the border being 1 pixel wide.
      const middle = EXITS[exit.outcome] - 1;
      drawn.style.top = `${middle - 8}px`;
      words.style.top = `${middle - 8}px`;
      add.style.top = `${middle + EXIT_ADD}px`;
      return [drawn, words, ...(exit.closed ? [] : [add])];
    });
  }

  /** The control cutting `line`, for the pointer alone, so that no line is a stop on the keyboard's way from node to node. */
  function cutControl({ from, to, exit }: Line): HTMLButtonElement {
    const drawn = element('button', '✕', 'canvas-control cutLine');
    drawn.type = 'button';
    drawn.dataset.asks = 'cutLine';
    drawn.dataset.from = from;
    drawn.dataset.to = to;
    drawn.dataset.focus = `cutLine-${from}-${to}`;
    drawn.title = CUT;
    drawn.setAttribute('tabindex', '-1');
    const [first, second] = [from, to].map((id) => nodes.get(id)?.node);
    const on = first?.exits?.find(({ outcome }) => outcome === exit)?.words;
    drawn.setAttribute('aria-label', `${CUT}: ${first === undefined ? 'a removed action' : `${first.name} of ${first.title}${on === undefined ? '' : `, on ${on},`}`} to ${second?.name} of ${second?.title}`);
    return drawn;
  }

  /**
   * The ids of the nodes carrying the control that starts their flow, one for each flow holding a node
   * only laid out: of these the first added one that no line from another of them leads to.
   */
  function flowStarts({ nodes: posted, lines: joined, flows }: Canvas): Set<string> {
    const laidOut = new Set(posted.filter((node) => node.laidOut).map(({ id }) => id));
    return new Set(
      flows.flatMap((flow) => {
        const open = flow.nodes.filter((id) => laidOut.has(id));
        // A stored queue is not checked for a circle, in which no node is first.
        const first = open.find((id) => !joined.some(({ from, to }) => to === id && laidOut.has(from))) ?? open[0];
        return flow.toStart && first !== undefined ? [first] : [];
      }),
    );
  }

  /** The state of `node` in words. */
  function stateOf({ state, waitsForUser, laidOut }: CanvasNode): string {
    return waitsForUser ? WAITS_FOR_USER : laidOut ? LAID_OUT : STATE_WORDS[state];
  }

  /** One node, its five lines standing whether or not it has something for each, with its exit, or a condition's two, and its controls after them, the one starting its flow among them where `starts` is set. */
  function drawNode(node: CanvasNode, starts: boolean): HTMLElement {
    const state = stateOf(node);
    const drawn = element('div', undefined, `canvas-node ${node.state}${node.exits === undefined ? '' : ' condition'}${node.waitsForUser ? ' waits-for-user' : ''}${node.laidOut ? ' laid-out' : ''}`);
    drawn.dataset.node = node.id;
    drawn.dataset.focus = `node-${node.id}`;
    drawn.title = node.hover;
    drawn.setAttribute('tabindex', '0');
    drawn.setAttribute('role', 'group');
    drawn.setAttribute('aria-keyshortcuts', [...(node.state === 'waiting' ? ARRANGING.map(({ key }) => key) : []), MARK_KEY].join(' '));
    drawn.style.width = `${NODE.width}px`;
    drawn.style.height = `${NODE.height}px`;
    drawn.style.transform = placedAt(node.place);
    const line = element('div', undefined, 'canvas-node-line');
    if (node.started !== undefined) {
      const clock = element('span', since(node.started), 'canvas-node-clock');
      clock.setAttribute('aria-label', 'Time since the action started');
      clocks.push({ node: clock, started: node.started });
      line.append(clock);
    }
    if (node.line !== undefined) {
      line.append(element('span', node.started === undefined ? node.line : ` · ${node.line}`));
    }
    drawn.append(
      element('div', node.title, 'canvas-node-title'),
      element('div', node.name, 'canvas-node-name'),
      element('div', state, 'canvas-node-state'),
      element('div', node.subject ?? '', 'canvas-node-subject'),
      line,
      ...(starts ? [nodeControl(node, START, 'startFlow', START_HINT)] : []),
      ...nodeExits(node),
      ...(node.state === 'waiting' ? [nodeControl(node, '✕', 'removeNode', node.exits === undefined ? REMOVE : REMOVE_CONDITION)] : []),
      ...nodeChoices(node),
      ...arrangingControls(node),
      ...(node.finished ? [nodeControl(node, OPEN_FINISHED, 'openFinished', OPEN_FINISHED_HINT)] : []),
      markBox(node),
    );
    return drawn;
  }

  /** What `node` is called to a user who does not see it: its name, its idea or mission, its state, and whether it is marked. */
  function nodeLabel(node: CanvasNode): string {
    return `${node.exits === undefined ? '' : 'Condition: '}${node.name} of ${node.title}, ${stateOf(node)}${marked.has(node.id) ? ', marked' : ''}`;
  }

  /** Has every node show whether it is marked, and the head what can be done with the marked ones; a mark on a node that is gone, or no longer of the idea or mission of the first one, goes. */
  function drawMarks(): void {
    const [first] = [...marked].flatMap((id) => nodes.get(id)?.node ?? []);
    marked = new Set(first === undefined ? [] : ownNodes(first).filter(({ id }) => marked.has(id)).map(({ id }) => id));
    for (const [id, { node, drawn }] of nodes) {
      const is = marked.has(id);
      drawn.classList.toggle('marked', is);
      drawn.setAttribute('aria-label', nodeLabel(node));
      const box = drawn.querySelector<HTMLElement>(`[data-focus="${quoted(`markNode-${id}`)}"]`);
      if (box !== null) {
        box.textContent = is ? MARKED_SIGN : '';
        box.setAttribute('aria-pressed', String(is));
      }
    }
    if (canvas !== undefined) {
      drawHead(canvas);
    }
  }

  /** Marks the nodes of the ids `ids` and no other, the focus staying where it is, or going to the control saving them where its own is gone. */
  function mark(ids: readonly string[]): void {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focus : undefined;
    marked = new Set(ids);
    drawMarks();
    if (active !== undefined) {
      (focusable(active) ?? focusable('save-flow'))?.focus({ preventScroll: true });
    }
  }

  /** Marks the node of the id `id`, or takes its mark away; one of another idea or mission than those marked is then marked alone. */
  function toggleMark(id: string): void {
    const node = nodes.get(id)?.node;
    if (node !== undefined) {
      const beside = ownNodes(node).filter((each) => marked.has(each.id)).map((each) => each.id);
      mark(marked.has(id) ? beside.filter((each) => each !== id) : [...beside, id]);
    }
  }

  /** `text` as it stands in a quoted attribute of a selector. */
  function quoted(text: string): string {
    return text.replace(/["\\]/g, '\\$&');
  }

  /** What the page holds under the `data-focus` `focus`, or null. */
  function focusable(focus: string): HTMLElement | null {
    return root.querySelector<HTMLElement>(`[data-focus="${quoted(focus)}"]`);
  }

  /** Has the palette hold `posted`, drawn anew only where that changed, so that no other redraw takes a flow from under a key held on it. */
  function drawPalette(posted: Saved): void {
    const as = JSON.stringify(posted);
    if (as === savedAs) {
      return;
    }
    [saved, savedAs] = [posted, as];
    const { flows, failed } = posted;
    const note = failed === undefined ? (flows.length === 0 ? PALETTE_EMPTY : PALETTE_HINT) : `${PALETTE_FAILED} ${failed}`;
    palette.replaceChildren(
      element('h2', PALETTE),
      element('p', note, 'canvas-palette-note'),
      ...flows.map(({ name, hover }, at) => {
        const drawn = element('button', name, 'canvas-flow');
        drawn.type = 'button';
        // By its place, a name being whatever text the file holds.
        drawn.dataset.flow = String(at);
        drawn.dataset.focus = `flow-${at}`;
        drawn.title = `${name}\n${hover}`;
        drawn.setAttribute('aria-label', `Put the flow ${name} on a mission or an idea. ${hover}`);
        return drawn;
      }),
    );
  }

  /** The saved flow `target` is or stands in, undefined where it is none. */
  function flowAt(target: EventTarget | null): SavedFlow | undefined {
    const at = dataAt(target, 'flow');
    return at === undefined ? undefined : saved.flows[Number(at)];
  }

  /** The select that has one of `choices` picked for the field `label` of `node`, standing on what the node holds until a canvas posted tells otherwise. */
  function fieldChoice(node: CanvasNode, label: string, asks: string, choices: readonly Choice[]): HTMLSelectElement {
    const drawn = element('select', undefined, 'canvas-settings-choice');
    drawn.dataset.focus = `${asks}-${node.id}`;
    drawn.setAttribute('aria-label', `${label} of ${node.name} of ${node.title}`);
    const groups = new Map<string, HTMLOptGroupElement>();
    choices.forEach((choice, at) => {
      const option = element('option', choice.label);
      option.value = String(at);
      if (choice.group === undefined) {
        drawn.append(option);
        return;
      }
      let group = groups.get(choice.group);
      if (group === undefined) {
        group = element('optgroup');
        group.setAttribute('label', choice.group);
        groups.set(choice.group, group);
        drawn.append(group);
      }
      group.append(option);
    });
    const held = String(choices.findIndex(({ chosen }) => chosen));
    drawn.value = held;
    drawn.addEventListener('change', () => {
      const { value } = choices[Number(drawn.value)];
      drawn.value = held;
      vscode.postMessage({ type: asks, id: node.id, value });
    });
    return drawn;
  }

  /** The name of `field` and what stands for it: its text whole, or the select standing on it, with its button and its note. */
  function drawField(node: CanvasNode, { label, text, code, change, edits, note }: Field): HTMLElement[] {
    const value = element('dd');
    if (change !== undefined) {
      value.append(fieldChoice(node, label, change.asks, change.choices));
    } else if (text === '') {
      value.append(element('p', NO_TEXT, 'canvas-settings-note'));
    } else {
      value.append(element('p', text, code ? 'canvas-settings-text code' : 'canvas-settings-text'));
    }
    if (edits) {
      value.append(control(EDIT_TEXT, 'canvas-settings-edit', `editText-${node.id}`, { type: 'editText', id: node.id }));
    }
    if (note !== undefined) {
      value.append(element('p', note, 'canvas-settings-note'));
    }
    return [element('dt', label), value];
  }

  /** Has the settings area show the node it stands open for as posted last, and takes it away with none, or once that node is gone. */
  function drawSettings(): void {
    const node = nodes.get(shown ?? '')?.node;
    if (node === undefined) {
      if (shown !== undefined) {
        shown = undefined;
        vscode.setState({});
      }
      area.remove();
      shownAs = '';
      return;
    }
    // Where the node stands is seen on the canvas, and a drag is to leave the area alone.
    const as = JSON.stringify({ ...node, place: undefined });
    if (as !== shownAs) {
      const scrolled = area.dataset.node === node.id ? area.scrollTop : 0;
      shownAs = as;
      area.dataset.node = node.id;
      area.setAttribute('aria-label', `${SETTINGS} of ${node.name} of ${node.title}`);
      const close = element('button', '✕', 'canvas-settings-close');
      close.type = 'button';
      close.title = CLOSE_SETTINGS;
      close.dataset.focus = 'close-settings';
      close.setAttribute('aria-label', CLOSE_SETTINGS);
      close.addEventListener('click', leaveSettings);
      const top = element('div', undefined, 'canvas-settings-head');
      top.append(element('h2', node.name), close);
      const fields = element('dl');
      const state: Field = { label: 'State', text: [stateOf(node), node.told].filter((each) => each !== undefined).join(' · ') };
      fields.append(...[state, ...node.settings].flatMap((field) => drawField(node, field)));
      area.replaceChildren(top, fields);
      area.scrollTop = scrolled;
    }
    if (area.parentElement === null) {
      body.append(area);
    }
  }

  /** Opens the settings area on the node of the id `id`, or has it go on to that one, and closes it with none. */
  function showSettings(id: string | undefined): void {
    const opens = shown === undefined && id !== undefined;
    shown = id;
    vscode.setState(id === undefined ? {} : { shown: id });
    drawSettings();
    showBroughtOut();
    if (opens) {
      // The area has taken room from the frame, the node's own place perhaps.
      bringIntoView(id);
    }
  }

  /** Closes the settings area from within, the focus going back to the node it showed. */
  function leaveSettings(): void {
    const node = nodes.get(shown ?? '')?.drawn;
    showSettings(undefined);
    node?.focus({ preventScroll: true });
  }

  /** How far down a node's right edge its exit stands: at the middle, or, on a condition, where the one of the outcome `exit` does. */
  function exitAt(exit: Outcome | undefined): number {
    return exit === undefined ? NODE.height / 2 : EXITS[exit];
  }

  /** The path of a line leading to `to`: from the exit on the right edge of `from`, a condition's one for `exit`, to the middle of its left edge, or, from no node, a short way ahead of it, with an arrow at its end. */
  function way(from: Place | undefined, to: Place, exit?: Outcome): string {
    const end = { x: to.x, y: to.y + NODE.height / 2 };
    const arrow = `M ${end.x - 8} ${end.y - 5} L ${end.x} ${end.y} L ${end.x - 8} ${end.y + 5}`;
    if (from === undefined) {
      return `M ${end.x - STUB} ${end.y} L ${end.x} ${end.y} ${arrow}`;
    }
    const start = { x: from.x + NODE.width, y: from.y + exitAt(exit) };
    const bend = Math.max(40, Math.abs(end.x - start.x) / 2);
    return `M ${start.x} ${start.y} C ${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y} ${arrow}`;
  }

  /** The path of `line` as its nodes stand now, undefined where the node it leads to does not. */
  function wayOf(line: Line): string | undefined {
    const to = nodes.get(line.to)?.node.place;
    return to === undefined ? undefined : way(nodes.get(line.from)?.node.place, to, line.exit);
  }

  /** Has the control cutting a line, where it has one, stand at the line's middle. */
  function putCut({ line, cut }: { line: Line; cut?: HTMLElement }): void {
    const to = nodes.get(line.to)?.node.place;
    if (cut !== undefined && to !== undefined) {
      const from = nodes.get(line.from)?.node.place;
      // The bend is the same at both ends, so the middle of the line is that of its ends.
      const x = from === undefined ? to.x - STUB / 2 : (from.x + NODE.width + to.x) / 2;
      cut.style.transform = placedAt({ x, y: from === undefined ? to.y + NODE.height / 2 : (from.y + exitAt(line.exit) + to.y + NODE.height / 2) / 2 });
    }
  }

  /** The layer holding every line whose node stands, one path each, each to a waiting node getting the control that cuts it. */
  function drawLines(posted: readonly Line[]): SVGSVGElement {
    const made = document.createElementNS(SVG, 'svg');
    made.setAttribute('class', 'canvas-lines');
    // Each node says in its hover text what it waits for.
    made.setAttribute('aria-hidden', 'true');
    lines = posted.flatMap((line) => {
      const d = wayOf(line);
      if (d === undefined) {
        return [];
      }
      const drawn = document.createElementNS(SVG, 'path');
      drawn.setAttribute('class', `canvas-line ${line.progress}`);
      drawn.setAttribute('d', d);
      const cut = nodes.get(line.to)?.node.state === 'waiting' ? cutControl(line) : undefined;
      putCut({ line, cut });
      return [{ line, drawn, cut }];
    });
    made.append(...lines.map(({ drawn }) => drawn));
    return made;
  }

  /** Has the surface stand where the pan and the zoom put it. */
  function showView(): void {
    surface.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
  }

  /** The point of the surface that the point `x`, `y` of the window lies on. */
  function onSurface(x: number, y: number): Place {
    const { left, top } = frame.getBoundingClientRect();
    return { x: (x - left - pan.x) / zoom, y: (y - top - pan.y) / zoom };
  }

  /** Has the node of the id `id` stand at `place` on the page alone, every line of it following. */
  function putNode(id: string, place: Place): void {
    const held = nodes.get(id);
    if (held === undefined) {
      return;
    }
    held.node = { ...held.node, place };
    held.drawn.style.transform = placedAt(place);
    for (const each of lines) {
      if (each.line.from === id || each.line.to === id) {
        each.drawn.setAttribute('d', wayOf(each.line) ?? '');
        putCut(each);
      }
    }
  }

  /** The node a line being drawn leads from, undefined while none is drawn or once that node is gone. */
  function drawnFrom(): CanvasNode | undefined {
    return press?.node?.draws && press.moved ? nodes.get(press.node.id)?.node : undefined;
  }

  /**
   * The node under the pointer that a line being drawn would lead to, the topmost where several lie there,
   * undefined over the empty canvas and over the node it leads from. It is told by the places alone, since
   * the frame has captured the pointer and is all the browser names.
   */
  function drawnTo(): CanvasNode | undefined {
    const from = drawnFrom();
    if (press === undefined || from === undefined) {
      return undefined;
    }
    const at = onSurface(press.x, press.y);
    const under = [...nodes.values()].filter(({ node: { place } }) => at.x >= place.x && at.x <= place.x + NODE.width && at.y >= place.y && at.y <= place.y + NODE.height);
    const top = under[under.length - 1]?.node;
    return top?.id === from.id ? undefined : top;
  }

  /** Where the first node of a saved flow being dragged would stand, its middle under the pointer, undefined while none is dragged or the pointer is off the canvas. */
  function flowPlace(): Place | undefined {
    if (press?.flow === undefined || !press.moved) {
      return undefined;
    }
    const { left, top, width, height } = frame.getBoundingClientRect();
    if (press.x < left || press.x > left + width || press.y < top || press.y > top + height) {
      return undefined;
    }
    const { x, y } = onSurface(press.x, press.y);
    return { x: x - NODE.width / 2, y: y - NODE.height / 2 };
  }

  /**
   * A node of the idea or mission a saved flow being dragged would go to: the one nearest to the pointer, where
   * that lies on it or among all the nodes of its idea or mission; undefined beside these, where the extension asks.
   */
  function flowTarget(): CanvasNode | undefined {
    if (press === undefined || flowPlace() === undefined) {
      return undefined;
    }
    const at = onSurface(press.x, press.y);
    const beyond = (value: number, start: number, end: number): number => Math.max(start - value, 0, value - end);
    let nearest: { node: CanvasNode; off: number } | undefined;
    for (const { node } of nodes.values()) {
      const off = Math.hypot(beyond(at.x, node.place.x, node.place.x + NODE.width), beyond(at.y, node.place.y, node.place.y + NODE.height));
      // Of two under the pointer the later one lies on top.
      if (nearest === undefined || off <= nearest.off) {
        nearest = { node, off };
      }
    }
    if (nearest === undefined) {
      return undefined;
    }
    const own = ownNodes(nearest.node).map(({ place }) => place);
    const [xs, ys] = [own.map(({ x }) => x), own.map(({ y }) => y)];
    const among = beyond(at.x, Math.min(...xs), Math.max(...xs) + NODE.width) === 0 && beyond(at.y, Math.min(...ys), Math.max(...ys) + NODE.height) === 0;
    return among ? nearest.node : undefined;
  }

  /** Has the outlines of the saved flow being dragged stand where it would land, or nowhere while the pointer is off the canvas. */
  function showOutlines(): void {
    const first = flowPlace();
    if (first === undefined) {
      outlines.remove();
      return;
    }
    outlines.style.transform = placedAt(first);
    if (outlines.parentElement === null) {
      surface.append(outlines);
    }
  }

  /** Has the node being dragged stand under the pointer by the point it was taken at, the line being drawn reach to the pointer, or the outlines of the saved flow being dragged stand there, where there is any of them. */
  function followPointer(): void {
    if (press?.flow !== undefined) {
      showOutlines();
      showBroughtOut();
      return;
    }
    if (press?.node === undefined || !press.moved) {
      return;
    }
    const { x, y } = onSurface(press.x, press.y);
    if (!press.node.draws) {
      putNode(press.node.id, { x: x - press.node.at.x, y: y - press.node.at.y });
      return;
    }
    const from = drawnFrom();
    drawnLine.setAttribute('d', from === undefined ? '' : way(from.place, { x, y: y - NODE.height / 2 }, press.node.exit));
    showBroughtOut();
  }

  /**
   * Marks the selected node, the one the settings area shows, the waiting one a line being drawn would lead to, and the line whose control
   * is pointed at, and dims all but the nodes of the idea or mission of the one pointed at, or else
   * selected, with the lines between them; while a line is drawn nothing is dimmed, since it may lead to
   * any node. While a saved flow is dragged the nodes of the idea or mission it would go to are marked and all
   * others dimmed, and nothing is where it would be asked for.
   */
  function showBroughtOut(): void {
    const dragsFlow = press?.flow !== undefined && press.moved;
    const goesTo = nodes.get(flowTarget()?.id ?? '');
    const of = dragsFlow ? goesTo : drawnFrom() === undefined ? nodes.get(pointed ?? '') ?? nodes.get(selected ?? '') : undefined;
    const target = drawnTo();
    const belongs = (id: string): boolean => {
      const node = nodes.get(id)?.node;
      return of === undefined || (node?.kind === of.node.kind && node.path === of.node.path);
    };
    for (const [id, { drawn }] of nodes) {
      drawn.classList.toggle('dimmed', !belongs(id));
      drawn.classList.toggle('selected', id === selected);
      drawn.classList.toggle('shown', id === shown);
      drawn.classList.toggle('target', goesTo === undefined ? id === target?.id && target.state === 'waiting' : belongs(id));
    }
    for (const { line, drawn, cut } of lines) {
      const dim = !belongs(line.to) || (line.progress !== 'gone' && !belongs(line.from));
      drawn.classList.toggle('dimmed', dim);
      cut?.classList.toggle('dimmed', dim);
      drawn.classList.toggle('to-cut', cut !== undefined && cut.dataset.focus === pointedCut);
    }
  }

  /** The value of the data attribute `name` on `target` or the nearest element it stands in that has one. */
  function dataAt(target: EventTarget | null, name: 'node' | 'asks' | 'exit' | 'outcome' | 'from' | 'to' | 'focus' | 'flow'): string | undefined {
    for (let at = target instanceof HTMLElement ? target : null; at !== null; at = at.parentElement) {
      if (at.dataset[name] !== undefined) {
        return at.dataset[name];
      }
    }
    return undefined;
  }

  /** The id of the node `target` is or stands in, or undefined for the empty canvas. */
  function nodeAt(target: EventTarget | null): string | undefined {
    return dataAt(target, 'node');
  }

  /** What the control `target` is or stands in has posted, undefined where it is none: one on a line names both its nodes, one on a node that node, with the outcome at an exit of a condition. */
  function askedAt(target: EventTarget | null): Asked | undefined {
    const [type, id, from, to] = [dataAt(target, 'asks'), nodeAt(target), dataAt(target, 'from'), dataAt(target, 'to')];
    if (type === undefined) {
      return undefined;
    }
    const exit = dataAt(target, 'outcome');
    return from !== undefined && to !== undefined ? { type, from, to } : id === undefined ? undefined : { type, id, ...(exit === undefined ? {} : { exit }) };
  }

  function select(id: string | undefined): void {
    selected = id;
    showBroughtOut();
  }

  /** The pan along one way after which a node at `place`, `size` long there, stands in the frame, `extent` long, `now` where it does already. */
  function panTo(now: number, place: number, size: number, extent: number): number {
    const start = now + place * zoom;
    const over = start + size * zoom - (extent - MARGIN);
    return start < MARGIN ? now + MARGIN - start : now - Math.max(0, Math.min(over, start - MARGIN));
  }

  /** Pans the canvas until the node of the id `id` stands in the frame. */
  function bringIntoView(id: string): void {
    const place = nodes.get(id)?.node.place;
    if (place !== undefined) {
      const { width, height } = frame.getBoundingClientRect();
      pan = { x: panTo(pan.x, place.x, NODE.width, width), y: panTo(pan.y, place.y, NODE.height, height) };
      showView();
    }
  }

  /** Draws `posted`, bringing its node of the id `show` out where one was just added. */
  function draw(posted: Canvas, show?: string): void {
    const active = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focus : undefined;
    const activeNode = nodeAt(document.activeElement) ?? dataAt(document.activeElement, 'to');
    drawing = true;
    canvas = posted;
    clocks = [];
    const starts = flowStarts(posted);
    nodes = new Map(posted.nodes.map((node) => [node.id, { node, drawn: drawNode(node, starts.has(node.id)) }]));
    drawMarks();
    layer = drawLines(posted.lines);
    if (drawnFrom() !== undefined) {
      layer.append(drawnLine);
    }
    surface.replaceChildren(layer, ...lines.flatMap(({ cut }) => (cut === undefined ? [] : [cut])), ...[...nodes.values()].map(({ drawn }) => drawn), ...(outlines.parentElement === null ? [] : [outlines]));
    frame.replaceChildren(surface, ...(posted.nodes.length === 0 ? [element('p', EMPTY_LINE, 'queue-empty')] : []));
    // Ahead of what looks at the frame's size, which it bears on.
    drawSettings();
    if (!framed && posted.nodes.length > 0) {
      const least = (of: (place: Place) => number): number => Math.min(...posted.nodes.map(({ place }) => of(place)));
      pan = { x: MARGIN - least(({ x }) => x) * zoom, y: MARGIN - least(({ y }) => y) * zoom };
      if (shown !== undefined) {
        // The page was loaded anew with the area open.
        selected = shown;
        bringIntoView(shown);
      }
    }
    framed = posted.nodes.length > 0;
    showView();
    const added = show === undefined ? undefined : nodes.get(show);
    if (added !== undefined) {
      selected = show;
      bringIntoView(added.node.id);
    }
    followPointer();
    showBroughtOut();
    keepTicking();
    if (added !== undefined) {
      added.drawn.focus({ preventScroll: true });
    } else if (active !== undefined) {
      (focusable(active) ?? focusable(`node-${activeNode}`) ?? focusable('clear-done'))?.focus({ preventScroll: true });
    }
    drawing = false;
  }

  /** Does what a control pressed `asks` for: a mark is the page's own, and everything else is posted. */
  function answer(asks: Asked): void {
    if (asks.type === 'markNode' && 'id' in asks) {
      toggleMark(asks.id);
    } else {
      vscode.postMessage(asks);
    }
  }

  /** Whether the press `event` begins one of the page's own; a second finger set down beside the one dragging changes nothing. */
  function isTaken(event: PointerEvent): boolean {
    return event.button === 0 && (press === undefined || press.pointer === event.pointerId);
  }

  frame.addEventListener('pointerdown', (event) => {
    if (!isTaken(event)) {
      return;
    }
    press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false, asks: askedAt(event.target) };
    const id = nodeAt(event.target);
    const place = nodes.get(id ?? '')?.node.place;
    if (id !== undefined && place !== undefined) {
      const { x, y } = onSurface(event.clientX, event.clientY);
      const exit = dataAt(event.target, 'exit');
      press.node = { id, at: { x: x - place.x, y: y - place.y }, draws: exit !== undefined, ...(exit ? { exit: exit as Outcome } : {}) };
      // The focus tells nothing of a press on a node that has it already.
      select(id);
    }
    frame.setPointerCapture(event.pointerId);
  });
  palette.addEventListener('pointerdown', (event) => {
    const flow = flowAt(event.target);
    if (flow === undefined || !isTaken(event)) {
      return;
    }
    press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false, flow };
    // From here on the press is the frame's, as any other is, which the palette's redraw does not touch.
    frame.setPointerCapture(event.pointerId);
  });
  // A press tells its flow as it is let go, below; only a click no pointer made, a key's, is told here.
  palette.addEventListener('click', (event) => {
    const flow = flowAt(event.target);
    if (event.detail === 0 && flow !== undefined) {
      vscode.postMessage({ type: 'placeFlow', name: flow.name });
    }
  });
  frame.addEventListener('pointermove', (event) => {
    if (press === undefined || event.pointerId !== press.pointer) {
      return;
    }
    const by = { x: event.clientX - press.x, y: event.clientY - press.y };
    if (!press.moved && Math.hypot(by.x, by.y) <= STILL) {
      return;
    }
    const starts = !press.moved;
    press = { ...press, x: event.clientX, y: event.clientY, moved: true };
    if (press.flow !== undefined) {
      if (starts) {
        frame.classList.toggle('dragging', true);
        outlines.replaceChildren(
          ...press.flow.nodes.map(({ name, place }) => {
            const outline = element('div', name, 'canvas-outline');
            outline.style.width = `${NODE.width}px`;
            outline.style.height = `${NODE.height}px`;
            outline.style.transform = placedAt(place);
            return outline;
          }),
        );
      }
      followPointer();
    } else if (press.node?.draws) {
      if (starts) {
        frame.classList.toggle('drawing', true);
        layer?.append(drawnLine);
      }
      followPointer();
    } else if (press.node === undefined) {
      frame.classList.toggle('panning', true);
      pan = { x: pan.x + by.x, y: pan.y + by.y };
      showView();
    } else {
      frame.classList.toggle('dragging', true);
      followPointer();
    }
  });
  const release = (event: PointerEvent): void => {
    if (press === undefined || event.pointerId !== press.pointer) {
      return;
    }
    const { moved, node, asks, flow } = press;
    const line = { from: drawnFrom()?.id, to: drawnTo()?.id };
    const [first, on] = [flowPlace(), flowTarget()?.id];
    press = undefined;
    frame.classList.toggle('panning', false);
    frame.classList.toggle('dragging', false);
    const dropped = event.type === 'pointerup';
    if (flow !== undefined) {
      outlines.remove();
      showBroughtOut();
      if (dropped && (!moved || first !== undefined)) {
        vscode.postMessage({ type: 'placeFlow', name: flow.name, ...(first === undefined ? {} : { place: first }), ...(on === undefined ? {} : { on }) });
      }
      return;
    }
    if (!moved && dropped && asks !== undefined) {
      answer(asks);
      return;
    }
    if (node?.draws) {
      frame.classList.toggle('drawing', false);
      drawnLine.remove();
      showBroughtOut();
      if (dropped && line.to !== undefined) {
        vscode.postMessage({ type: 'drawLine', ...line, ...(node.exit === undefined ? {} : { exit: node.exit }) });
      }
      return;
    }
    if (node === undefined) {
      if (!moved && dropped) {
        select(undefined);
      }
      return;
    }
    const place = nodes.get(node.id)?.node.place;
    if (place === undefined) {
      return;
    }
    if (!moved) {
      if (dropped) {
        showSettings(node.id);
      }
      return;
    }
    if (dropped) {
      vscode.postMessage({ type: 'moveNode', id: node.id, place });
    } else {
      putNode(node.id, canvas?.nodes.find(({ id }) => id === node.id)?.place ?? place);
    }
  };
  frame.addEventListener('pointerup', release);
  frame.addEventListener('pointercancel', release);
  // A press tells its control as it is let go, above; only a click no pointer made, a key's, is told here.
  frame.addEventListener('click', (event) => {
    const asks = askedAt(event.target);
    if (event.detail === 0 && asks !== undefined) {
      answer(asks);
    }
  });

  frame.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        const { left, top } = frame.getBoundingClientRect();
        const at = { x: event.clientX - left, y: event.clientY - top };
        // A notch of a mouse wheel is far larger than a step of a pinch.
        const next = Math.min(ZOOM.most, Math.max(ZOOM.least, zoom * Math.exp(-Math.max(-50, Math.min(50, event.deltaY)) / 200)));
        pan = { x: at.x - ((at.x - pan.x) * next) / zoom, y: at.y - ((at.y - pan.y) * next) / zoom };
        zoom = next;
      } else {
        pan = { x: pan.x - event.deltaX, y: pan.y - event.deltaY };
      }
      showView();
      followPointer();
    },
    { passive: false },
  );

  const point = (target: EventTarget | null): void => {
    const [id, cut] = [nodeAt(target), dataAt(target, 'from') === undefined ? undefined : dataAt(target, 'focus')];
    if (id !== pointed || cut !== pointedCut) {
      [pointed, pointedCut] = [id, cut];
      showBroughtOut();
    }
  };
  frame.addEventListener('pointerover', (event) => point(event.target));
  frame.addEventListener('pointerleave', () => point(null));

  frame.addEventListener('focusin', (event) => {
    const id = nodeAt(event.target);
    if (drawing || id === undefined) {
      return;
    }
    select(id);
    // One pressed stands under the pointer already, and is not to move away from it.
    if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) {
      bringIntoView(id);
    }
  });
  frame.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      showSettings(undefined);
      select(undefined);
    } else if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.dataset.node !== undefined) {
      // On a control of the node the key presses that one.
      event.preventDefault();
      showSettings(event.target.dataset.node);
      area.focus({ preventScroll: true });
    } else if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.repeat) {
      const id = nodeAt(event.target);
      const arranges = ARRANGING.find(({ key }) => key === event.key.toUpperCase());
      if (id !== undefined && arranges !== undefined && nodes.get(id)?.node.state === 'waiting') {
        event.preventDefault();
        vscode.postMessage({ type: arranges.asks, id });
      } else if (id !== undefined && event.key.toUpperCase() === MARK_KEY) {
        event.preventDefault();
        toggleMark(id);
      }
    }
  });
  area.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      leaveSettings();
    }
  });

  root.replaceChildren(element('p', READING_LINE, 'queue-reading'));

  window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data;
    if (message?.type === 'queue' && typeof message.queue === 'object' && message.queue !== null) {
      if (canvas === undefined) {
        const page = element('div', undefined, 'queue');
        body.append(palette, frame);
        page.append(head, body);
        root.replaceChildren(page);
      }
      drawPalette((message.saved ?? { flows: [] }) as Saved);
      draw(message.queue as Canvas, typeof message.show === 'string' ? message.show : undefined);
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
