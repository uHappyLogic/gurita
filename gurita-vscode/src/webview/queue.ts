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
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  type State = 'waiting' | 'running' | 'done' | 'stopped' | 'skipped' | 'notRecorded';

  interface Place {
    x: number;
    y: number;
  }

  interface CanvasNode {
    id: string;
    place: Place;
    kind: 'mission' | 'idea';
    path: string;
    title: string;
    name: string;
    state: State;
    waitsForUser?: true;
    subject?: string;
    line?: string;
    started?: number;
    hover: string;
  }

  interface Line {
    from: string;
    to: string;
    progress: 'waiting' | 'running' | 'stopped' | 'done' | 'passedOver' | 'gone';
  }

  interface Canvas {
    paused: boolean;
    clearable: boolean;
    nodes: CanvasNode[];
    lines: Line[];
  }

  const READING_LINE = 'Reading the queue…';
  const EMPTY_LINE = 'Nothing is queued.';
  const PAUSE = 'Pause queue';
  const RESUME = 'Resume queue';
  const ADD = 'Add an action';
  const ADD_HINT = 'Add an action for a mission or an idea, laid out until you start it';
  const ADD_BEHIND = 'Add the next action behind this one';
  const REMOVE = 'Remove this action';
  const CLEAR_DONE = 'Clear everything done';
  const RUNS_LINE = 'The queue is running: each action of a started flow starts once all it waits for is done.';
  const PAUSED_LINE = 'The queue is paused: runs already going go on to their end, and nothing new starts.';
  const STATE_WORDS: Record<State, string> = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped', skipped: 'Skipped', notRecorded: 'Not recorded' };
  /** The state of a running action a task of which waits for the user, told apart from that of an action still to start. */
  const WAITS_FOR_USER = 'Waiting for you';

  const SVG = 'http://www.w3.org/2000/svg';
  /** The size every node is drawn in, in the surface's own pixels; `NODE_STEP` of `canvasChanges.ts` is to stay larger. */
  const NODE = { width: 210, height: 112 };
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

  /** Where the surface's origin stands in the frame, and how large the surface is drawn. */
  let pan: Place = { x: 0, y: 0 };
  let zoom = 1;
  /** Whether the nodes standing were brought into the frame once. */
  let framed = false;
  /**
   * The press panning the canvas or dragging a node: its pointer, where that one was last, whether it
   * moved anything yet, and, on a node, that one's id with the point of it, from its corner, it was taken
   * at, and what the node's control pressed asks for.
   */
  let press: { pointer: number; x: number; y: number; moved: boolean; node?: { id: string; at: Place; asks?: string } } | undefined;
  /** The canvas as drawn last, with what was drawn for each of its nodes and lines. */
  let canvas: Canvas | undefined;
  let nodes = new Map<string, { node: CanvasNode; drawn: HTMLElement }>();
  let lines: { line: Line; drawn: SVGPathElement }[] = [];
  /** The ids of the node pointed at and of the one selected. */
  let pointed: string | undefined;
  let selected: string | undefined;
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

  /** A control labelled `label` that posts `message`, `focus` naming it across a redraw; with no message it is idle by `aria-disabled` alone, so it keeps the focus. */
  function control(label: string, className: string, focus: string, message: unknown): HTMLButtonElement {
    const node = element('button', label, `control ${className}`);
    node.type = 'button';
    node.dataset.focus = focus;
    if (message === undefined) {
      node.setAttribute('aria-disabled', 'true');
    } else {
      node.addEventListener('click', () => vscode.postMessage(message));
    }
    return node;
  }

  /** The control pausing or resuming the whole queue and the one clearing what is done, beside the line saying whether it is paused. */
  function drawHead({ paused, clearable }: Canvas): void {
    const line = element('span', paused ? PAUSED_LINE : RUNS_LINE, paused ? 'queue-status paused' : 'queue-status');
    line.setAttribute('role', 'status');
    const add = control(ADD, 'queue-add', 'add', { type: 'addNode' });
    add.title = ADD_HINT;
    head.replaceChildren(
      control(paused ? RESUME : PAUSE, 'queue-pause', 'pause', { type: 'setPaused', paused: !paused }),
      add,
      control(CLEAR_DONE, 'queue-clear-done', 'clear-done', clearable ? { type: 'clearDone' } : undefined),
      line,
    );
  }

  /** The transform that has a node stand at `place`. */
  function placedAt({ x, y }: Place): string {
    return `translate(${x}px, ${y}px)`;
  }

  /** A control on `node` that has `asks` posted with the node's id, by the frame's own listeners. */
  function nodeControl(node: CanvasNode, sign: string, asks: 'addBehind' | 'removeNode', hint: string): HTMLButtonElement {
    const drawn = element('button', sign, `canvas-control ${asks}`);
    drawn.type = 'button';
    drawn.dataset.asks = asks;
    drawn.dataset.focus = `${asks}-${node.id}`;
    drawn.title = hint;
    drawn.setAttribute('aria-label', `${hint}: ${node.name} of ${node.title}`);
    return drawn;
  }

  /** One node, its five lines standing whether or not it has something for each, with its controls after them. */
  function drawNode(node: CanvasNode): HTMLElement {
    const state = node.waitsForUser ? WAITS_FOR_USER : STATE_WORDS[node.state];
    const drawn = element('div', undefined, node.waitsForUser ? `canvas-node ${node.state} waits-for-user` : `canvas-node ${node.state}`);
    drawn.dataset.node = node.id;
    drawn.dataset.focus = `node-${node.id}`;
    drawn.title = node.hover;
    drawn.setAttribute('tabindex', '0');
    drawn.setAttribute('role', 'group');
    drawn.setAttribute('aria-label', `${node.name} of ${node.title}, ${state}`);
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
      nodeControl(node, '+', 'addBehind', ADD_BEHIND),
      ...(node.state === 'waiting' ? [nodeControl(node, '✕', 'removeNode', REMOVE)] : []),
    );
    return drawn;
  }

  /** The path of a line leading to `to`: from the middle of the right edge of `from` to that of its left edge, or, from no node, a short way ahead of it, with an arrow at its end. */
  function way(from: Place | undefined, to: Place): string {
    const end = { x: to.x, y: to.y + NODE.height / 2 };
    const arrow = `M ${end.x - 8} ${end.y - 5} L ${end.x} ${end.y} L ${end.x - 8} ${end.y + 5}`;
    if (from === undefined) {
      return `M ${end.x - STUB} ${end.y} L ${end.x} ${end.y} ${arrow}`;
    }
    const start = { x: from.x + NODE.width, y: from.y + NODE.height / 2 };
    const bend = Math.max(40, Math.abs(end.x - start.x) / 2);
    return `M ${start.x} ${start.y} C ${start.x + bend} ${start.y} ${end.x - bend} ${end.y} ${end.x} ${end.y} ${arrow}`;
  }

  /** The path of `line` as its nodes stand now, undefined where the node it leads to does not. */
  function wayOf(line: Line): string | undefined {
    const to = nodes.get(line.to)?.node.place;
    return to === undefined ? undefined : way(nodes.get(line.from)?.node.place, to);
  }

  /** The layer holding every line whose node stands, one path each. */
  function drawLines(posted: readonly Line[]): SVGSVGElement {
    const layer = document.createElementNS(SVG, 'svg');
    layer.setAttribute('class', 'canvas-lines');
    // Each node says in its hover text what it waits for.
    layer.setAttribute('aria-hidden', 'true');
    lines = posted.flatMap((line) => {
      const d = wayOf(line);
      if (d === undefined) {
        return [];
      }
      const drawn = document.createElementNS(SVG, 'path');
      drawn.setAttribute('class', `canvas-line ${line.progress}`);
      drawn.setAttribute('d', d);
      return [{ line, drawn }];
    });
    layer.append(...lines.map(({ drawn }) => drawn));
    return layer;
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
    for (const { line, drawn } of lines) {
      if (line.from === id || line.to === id) {
        drawn.setAttribute('d', wayOf(line) ?? '');
      }
    }
  }

  /** Has the node being dragged, where one is, stand under the pointer by the point it was taken at. */
  function followPointer(): void {
    if (press?.node !== undefined && press.moved) {
      const { x, y } = onSurface(press.x, press.y);
      putNode(press.node.id, { x: x - press.node.at.x, y: y - press.node.at.y });
    }
  }

  /** Marks the selected node, and dims all but the nodes of the idea or mission of the one pointed at, or else selected, with the lines between them. */
  function showBroughtOut(): void {
    const of = nodes.get(pointed ?? '') ?? nodes.get(selected ?? '');
    const belongs = (id: string): boolean => {
      const node = nodes.get(id)?.node;
      return of === undefined || (node?.kind === of.node.kind && node.path === of.node.path);
    };
    for (const [id, { drawn }] of nodes) {
      drawn.classList.toggle('dimmed', !belongs(id));
      drawn.classList.toggle('selected', id === selected);
    }
    for (const { line, drawn } of lines) {
      drawn.classList.toggle('dimmed', !belongs(line.to) || (line.progress !== 'gone' && !belongs(line.from)));
    }
  }

  /** The value of the data attribute `name` on `target` or the nearest element it stands in that has one. */
  function dataAt(target: EventTarget | null, name: 'node' | 'asks'): string | undefined {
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
    const activeNode = nodeAt(document.activeElement);
    drawing = true;
    canvas = posted;
    clocks = [];
    nodes = new Map(posted.nodes.map((node) => [node.id, { node, drawn: drawNode(node) }]));
    drawHead(posted);
    surface.replaceChildren(drawLines(posted.lines), ...[...nodes.values()].map(({ drawn }) => drawn));
    frame.replaceChildren(surface, ...(posted.nodes.length === 0 ? [element('p', EMPTY_LINE, 'queue-empty')] : []));
    if (!framed && posted.nodes.length > 0) {
      const least = (of: (place: Place) => number): number => Math.min(...posted.nodes.map(({ place }) => of(place)));
      pan = { x: MARGIN - least(({ x }) => x) * zoom, y: MARGIN - least(({ y }) => y) * zoom };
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
      const named = (focus: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-focus="${focus.replace(/["\\]/g, '\\$&')}"]`);
      (named(active) ?? named(`node-${activeNode}`) ?? named('clear-done'))?.focus({ preventScroll: true });
    }
    drawing = false;
  }

  frame.addEventListener('pointerdown', (event) => {
    // A second finger set down beside the one dragging changes nothing.
    if (event.button !== 0 || (press !== undefined && press.pointer !== event.pointerId)) {
      return;
    }
    press = { pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    const id = nodeAt(event.target);
    const place = nodes.get(id ?? '')?.node.place;
    if (id !== undefined && place !== undefined) {
      const { x, y } = onSurface(event.clientX, event.clientY);
      press.node = { id, at: { x: x - place.x, y: y - place.y }, asks: dataAt(event.target, 'asks') };
      // The focus tells nothing of a press on a node that has it already.
      select(id);
    }
    frame.setPointerCapture(event.pointerId);
  });
  frame.addEventListener('pointermove', (event) => {
    if (press === undefined || event.pointerId !== press.pointer) {
      return;
    }
    const by = { x: event.clientX - press.x, y: event.clientY - press.y };
    if (!press.moved && Math.hypot(by.x, by.y) <= STILL) {
      return;
    }
    press = { ...press, x: event.clientX, y: event.clientY, moved: true };
    if (press.node === undefined) {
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
    const { moved, node } = press;
    press = undefined;
    frame.classList.toggle('panning', false);
    frame.classList.toggle('dragging', false);
    const dropped = event.type === 'pointerup';
    if (node === undefined) {
      if (!moved && dropped) {
        select(undefined);
      }
      return;
    }
    if (!moved && dropped && node.asks !== undefined) {
      vscode.postMessage({ type: node.asks, id: node.id });
      return;
    }
    const place = nodes.get(node.id)?.node.place;
    if (!moved || place === undefined) {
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
    const [id, asks] = [nodeAt(event.target), dataAt(event.target, 'asks')];
    if (event.detail === 0 && id !== undefined && asks !== undefined) {
      vscode.postMessage({ type: asks, id });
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

  const point = (id: string | undefined): void => {
    if (id !== pointed) {
      pointed = id;
      showBroughtOut();
    }
  };
  frame.addEventListener('pointerover', (event) => point(nodeAt(event.target)));
  frame.addEventListener('pointerleave', () => point(undefined));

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
      select(undefined);
    }
  });

  root.replaceChildren(element('p', READING_LINE, 'queue-reading'));

  window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data;
    if (message?.type === 'queue' && typeof message.queue === 'object' && message.queue !== null) {
      if (canvas === undefined) {
        const page = element('div', undefined, 'queue');
        page.append(head, frame);
        root.replaceChildren(page);
      }
      draw(message.queue as Canvas, typeof message.show === 'string' ? message.show : undefined);
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
