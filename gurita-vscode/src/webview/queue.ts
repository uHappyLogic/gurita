// The queue's window's page script. On every load it posts a ready message and draws the queue the
// extension answers with, and each one posted after it: at the top the control that pauses the
// whole queue or resumes it and the one that adds a row, beside the line saying whether the queue is
// paused, and beneath it one lane per row, naming its mission or idea with its path. A lane holds its actions as boxes from left to
// right in the order they run, with no time scale, on a track of its own that scrolls along its
// length, by keyboard too. Every box has one fixed shape, whatever it holds: the action's name, its
// state in words, its shortened subject, and the line following the state, a running action's a clock
// ticking on the page with the task in flight after it; a part an action has nothing for keeps its
// space, and everything uncut stands in the hover text. Ahead of an action waiting for one of another
// row stands a mark drawn from that wait, with an arrow towards that row; it is no control and takes
// no click. An action is added at any place of a lane by a button of its own there, one ahead of each
// waiting action and one at the lane's end, none standing ahead of an action that has started; the
// buttons post the place alone, and the extension asks for the rest. A redraw keeps the page's and each track's scroll position and the focus. Every value is
// drawn as text, never as markup, since it comes from the workspace.

interface VsCodeApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  type State = 'waiting' | 'running' | 'done' | 'stopped' | 'skipped';

  interface WaitMark {
    text: string;
    direction?: 'above' | 'below';
    over: boolean;
  }

  interface Box {
    id: string;
    name: string;
    state: State;
    subject?: string;
    line?: string;
    started?: number;
    hover: string;
    wait?: WaitMark;
  }

  interface Lane {
    id: string;
    kind: 'mission' | 'idea';
    title: string;
    path: string;
    boxes: Box[];
  }

  interface Queue {
    paused: boolean;
    lanes: Lane[];
  }

  const READING_LINE = 'Reading the queue…';
  const EMPTY_LINE = 'Nothing is queued.';
  const EMPTY_LANE_LINE = 'No action is queued on it.';
  const PAUSE = 'Pause queue';
  const RESUME = 'Resume queue';
  const ADD_ROW = 'Add a mission or an idea';
  const ADD_ACTION = 'Add action';
  const RUNS_LINE = 'The queue is running: each action starts once what it waits for is done.';
  const PAUSED_LINE = 'The queue is paused: runs already going go on to their end, and nothing new starts.';
  const KIND_WORDS: Record<Lane['kind'], string> = { mission: 'Mission', idea: 'Idea' };
  const STATE_WORDS: Record<State, string> = { waiting: 'Waiting', running: 'Running', done: 'Done', stopped: 'Stopped', skipped: 'Skipped' };
  const DIRECTION_ARROWS = { above: '↑', below: '↓' };

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;

  /** The clocks the page as drawn holds, each with the moment it counts from. */
  let clocks: { node: HTMLElement; started: number }[] = [];
  /** The interval ticking the clocks, standing while the page holds one. */
  let ticking: number | undefined;
  /** Each lane's track as drawn last, by its row's id. */
  let tracks = new Map<string, HTMLElement>();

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

  /** A control labelled `label` that posts `message`, `focus` naming it across a redraw. */
  function button(label: string, className: string, focus: string, message: unknown): HTMLButtonElement {
    const node = element('button', label, `control ${className}`);
    node.type = 'button';
    node.dataset.focus = focus;
    node.addEventListener('click', () => vscode.postMessage(message));
    return node;
  }

  /** The control pausing or resuming the whole queue and the one adding a row, beside the line saying whether it is paused. */
  function drawHead(queue: Queue): HTMLElement {
    const head = element('div', undefined, 'queue-head');
    const toggle = button(queue.paused ? RESUME : PAUSE, 'queue-pause', 'pause', { type: 'setPaused', paused: !queue.paused });
    const line = element('span', queue.paused ? PAUSED_LINE : RUNS_LINE, queue.paused ? 'queue-status paused' : 'queue-status');
    line.setAttribute('role', 'status');
    head.append(toggle, button(ADD_ROW, 'queue-add-row', 'add-row', { type: 'addRow' }), line);
    return head;
  }

  /** The mark of a wait for an action of another row, an arrow towards that row ahead of its words. */
  function drawWait(wait: WaitMark): HTMLElement {
    const mark = element('div', undefined, wait.over ? 'queue-wait over' : 'queue-wait');
    if (wait.direction !== undefined) {
      const arrow = element('span', DIRECTION_ARROWS[wait.direction], 'queue-wait-arrow');
      arrow.setAttribute('aria-hidden', 'true');
      mark.append(arrow);
    }
    mark.append(element('span', wait.text, 'queue-wait-text'));
    return mark;
  }

  /** One action's box, its four lines standing whether or not it has something for each. */
  function drawBox(box: Box): HTMLElement {
    const node = element('div', undefined, `queue-box ${box.state}`);
    node.title = box.hover;
    const line = element('div', undefined, 'queue-box-line');
    if (box.started !== undefined) {
      const clock = element('span', since(box.started), 'queue-clock');
      clock.setAttribute('aria-label', 'Time since the action started');
      clocks.push({ node: clock, started: box.started });
      line.append(clock);
    }
    if (box.line !== undefined) {
      line.append(element('span', box.started === undefined ? box.line : ` · ${box.line}`, 'queue-box-detail'));
    }
    node.append(
      element('div', box.name, 'queue-box-name'),
      element('div', STATE_WORDS[box.state], 'queue-box-state'),
      element('div', box.subject ?? '', 'queue-box-subject'),
      line,
    );
    return node;
  }

  /** The button adding an action ahead of the waiting action `box` of `lane`. */
  function drawAddBefore(lane: Lane, box: Box): HTMLElement {
    const add = button('+', 'queue-add', `add-before-${box.id}`, { type: 'addAction', row: lane.id, before: box.id });
    add.title = `Add an action before ${box.name}`;
    add.setAttribute('aria-label', add.title);
    return add;
  }

  /** The button adding an action at the end of `lane`. */
  function drawAddLast(lane: Lane): HTMLElement {
    const add = button(ADD_ACTION, 'queue-add', `add-last-${lane.id}`, { type: 'addAction', row: lane.id });
    add.setAttribute('aria-label', `Add an action at the end of ${lane.title}`);
    return add;
  }

  /** One row's lane: what it stands for, and its track of boxes with the buttons adding to it. */
  function drawLane(lane: Lane): HTMLElement {
    const section = element('section', undefined, 'queue-lane');
    section.setAttribute('aria-label', `${KIND_WORDS[lane.kind]} ${lane.title}`);
    const head = element('div', undefined, 'queue-lane-head');
    head.append(element('span', KIND_WORDS[lane.kind], 'queue-lane-kind'), element('h3', lane.title, 'queue-lane-title'), element('code', lane.path, 'queue-lane-path'));
    section.append(head);
    if (lane.boxes.length === 0) {
      section.append(element('p', EMPTY_LANE_LINE, 'queue-lane-empty'), drawAddLast(lane));
      return section;
    }
    const track = element('ol', undefined, 'queue-track');
    track.setAttribute('aria-label', `Actions of ${lane.title}, in the order they run`);
    // Focusable, so the arrow keys scroll it.
    track.setAttribute('tabindex', '0');
    track.dataset.focus = `track-${lane.id}`;
    for (const box of lane.boxes) {
      const step = element('li', undefined, 'queue-step');
      if (box.state === 'waiting') {
        step.append(drawAddBefore(lane, box));
      }
      if (box.wait !== undefined) {
        step.append(drawWait(box.wait));
      }
      step.append(drawBox(box));
      track.append(step);
    }
    const end = element('li', undefined, 'queue-end');
    end.append(drawAddLast(lane));
    track.append(end);
    tracks.set(lane.id, track);
    section.append(track);
    return section;
  }

  function draw(queue: Queue): void {
    const scrolled = window.scrollY;
    const alongs = new Map([...tracks].map(([id, track]) => [id, track.scrollLeft]));
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focus : undefined;
    clocks = [];
    tracks = new Map();
    const page = element('div', undefined, 'queue');
    page.append(drawHead(queue), ...(queue.lanes.length === 0 ? [element('p', EMPTY_LINE, 'queue-empty')] : queue.lanes.map(drawLane)));
    root.replaceChildren(page);
    keepTicking();
    // A track scrolls only once it is laid out in the page.
    for (const [id, track] of tracks) {
      track.scrollLeft = alongs.get(id) ?? 0;
    }
    window.scrollTo(0, scrolled);
    if (focused !== undefined) {
      root.querySelector<HTMLElement>(`[data-focus="${focused.replace(/["\\]/g, '\\$&')}"]`)?.focus({ preventScroll: true });
    }
  }

  root.replaceChildren(element('p', READING_LINE, 'queue-reading'));

  window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data;
    if (message?.type === 'queue' && typeof message.queue === 'object' && message.queue !== null) {
      draw(message.queue as Queue);
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
