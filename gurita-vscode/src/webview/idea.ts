// An idea's window's page script. On every load it posts a ready message, draws one line saying the
// idea is being read, and then draws what the extension answers: the window's one idea; or, in place
// of the whole page, the failure line with the cause beneath it while the ideas cannot be read; or
// one fixed notice while no idea stands at the window's path. A later answer carrying the idea draws
// it again.
//
// The page opens on the idea's title with two controls beside it, Show goal and Open idea.md, and
// beneath them its path and its status in words, the status's detail as its hover text. Show goal
// shows the whole goal beneath them, drawn by the text renderer, and turns into Hide goal, which
// hides it again. The goal is hidden on every load: whether it is shown is held in this script's
// memory only, through the redraws while the page stays shown. Open idea.md posts the idea's path, so
// the extension opens the document in a native editor, which is where its free-prose sections are
// read, none of them being on the page. Once the idea was handed over, a notice beneath says so and
// names the mission by its path, with an Open mission control while the extension posts that mission
// as live, whose click has its window opened; everything else is drawn as before.
//
// Below stand two panes behind one row of two headers, Open questions and Decisions to be made during
// delivery, each carrying its count, or its bare name while its part did not read, with only the
// selected pane's content beneath them. The page opens on Open questions. That pane draws one card at
// a time, the question's Short Title, its text, and its samples, beneath a position counter and its
// First, Previous, and Next controls; the left and right arrow keys step it too while the pane is
// shown, except while typing or choosing. The decisions pane lists every entry, its identifier and
// its text, each behind a radio button, so that exactly one is selected, the first until another is
// picked. Through a redraw the question shown and the decision selected stay by their names, and where
// the name is gone the place in the list is kept, clamped to the last.
//
// A part the extension posts as failed, the goal, the open questions, or the decisions, is replaced
// where it is drawn by a notice naming the file and the departure, the other two drawn as usual. Every
// value is drawn as text, never as markup, since it comes from the workspace.

interface VsCodeApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  type Part<T> = { state: 'read'; content: T } | { state: 'failed'; message: string };

  interface Question {
    title: string;
    text: string;
    samples: string[];
  }

  interface Decision {
    identifier: string;
    text: string;
  }

  interface Idea {
    path: string;
    title: string;
    file: string;
    status: { text: string; detail?: string };
    goal: Part<string>;
    questions: Part<Question[]>;
    decisions: Part<Decision[]>;
    handover?: { mission?: string; live: boolean };
  }

  type IdeaMessage = { type: 'idea'; idea: Idea } | { type: 'ideasFailure'; cause: string } | { type: 'ideaNotFound'; path: string };

  type Pane = 'questions' | 'decisions';

  /** The place in a list: the name shown or selected there, and its index, kept where the name is gone. */
  interface Place {
    name: string;
    index: number;
  }

  const READING_LINE = 'Reading the idea…';
  const FAILURE_LINE = 'The ideas could not be read.';
  const NOT_FOUND_LINE = 'No idea stands here any longer:';
  const SHOW_GOAL = 'Show goal';
  const HIDE_GOAL = 'Hide goal';
  const OPEN_DOCUMENT = 'Open idea.md';
  const OPEN_DOCUMENT_HOVER = "Open the idea's whole document in an editor tab";
  const OPEN_MISSION = 'Open mission';
  const OPEN_MISSION_HOVER = 'Open the window of the mission this idea was handed over as';
  const SAMPLES_HEADING = 'Samples';
  const NO_QUESTION_LINE = 'No open question.';
  const NO_DECISION_LINE = 'No decision to be made during delivery is listed.';
  const PANES: [Pane, string][] = [
    ['questions', 'Open questions'],
    ['decisions', 'Decisions to be made during delivery'],
  ];

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;

  /** The idea as the extension last posted it, undefined while the page draws something else. */
  let shown: Idea | undefined;
  let goalShown = false;
  let pane: Pane = 'questions';
  /** The question shown and the decision selected, undefined until a first one is. */
  const places: Record<Pane, Place | undefined> = { questions: undefined, decisions: undefined };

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

  /** A button labelled `text` calling `onClick`, keeping the focus through a redraw under the key `focus`. */
  function button(text: string, className: string, focus: string, onClick: () => void): HTMLButtonElement {
    const node = element('button', text, className);
    node.type = 'button';
    node.dataset.focus = focus;
    node.addEventListener('click', onClick);
    return node;
  }

  /** The text `text` drawn by the text renderer into a box of the class `className`. */
  function rendered(text: string, className: string): HTMLElement {
    const box = element('div', undefined, className);
    box.append(...renderText(text));
    return box;
  }

  /** The notice in place of the part `what` of the idea, which did not read for the cause `message`. */
  function partNotice(idea: Idea, what: string, message: string): HTMLElement {
    const box = element('div', undefined, 'notice');
    box.setAttribute('role', 'alert');
    box.append(element('p', `${what} could not be read from ${idea.file}.`), element('pre', message));
    return box;
  }

  /** The index in `names` the pane's place stands on: its name's where that still stands, else its index clamped to the last, and the first with no place yet. */
  function placeIn(which: Pane, names: string[]): number {
    const place = places[which];
    if (place === undefined) {
      return 0;
    }
    const found = names.indexOf(place.name);
    return found !== -1 ? found : Math.max(0, Math.min(place.index, names.length - 1));
  }

  /** Moves the pane's place to `index` of `names`, an index outside them moving nothing, and redraws. */
  function moveTo(which: Pane, names: string[], index: number): void {
    if (index < 0 || index >= names.length) {
      return;
    }
    places[which] = { name: names[index], index };
    draw();
  }

  /** The idea's title, its controls, its path and status, and the goal while it is shown. */
  function drawIntroduction(idea: Idea): HTMLElement {
    const section = element('section', undefined, 'introduction');
    section.setAttribute('aria-label', 'Introduction');
    const head = element('div', undefined, 'introduction-head');
    const toggle = button(goalShown ? HIDE_GOAL : SHOW_GOAL, 'control goal-toggle', 'goal-toggle', () => {
      goalShown = !goalShown;
      draw();
    });
    toggle.setAttribute('aria-expanded', String(goalShown));
    const open = button(OPEN_DOCUMENT, 'control open-document', 'open-document', () => vscode.postMessage({ type: 'openDocument', idea: idea.path }));
    open.title = OPEN_DOCUMENT_HOVER;
    head.append(element('h2', idea.title, 'idea-title'), toggle, open);
    const facts = element('p', undefined, 'idea-facts');
    const status = element('span', idea.status.text, 'idea-status');
    if (idea.status.detail !== undefined) {
      status.title = idea.status.detail;
    }
    facts.append(element('code', idea.path), document.createTextNode(' · '), status);
    section.append(head, facts);
    if (goalShown) {
      section.append(idea.goal.state === 'failed' ? partNotice(idea, 'The goal', idea.goal.message) : rendered(idea.goal.content, 'goal'));
    }
    return section;
  }

  /** The notice that the idea was handed over, naming the mission where its mark does, with the control opening that mission's window while it is live. */
  function drawHandover(idea: Idea, handover: NonNullable<Idea['handover']>): HTMLElement {
    const box = element('div', undefined, 'notice handover');
    box.setAttribute('role', 'status');
    const line = element('p');
    if (handover.mission === undefined) {
      line.append(document.createTextNode('This idea was handed over.'));
    } else {
      line.append(document.createTextNode('This idea was handed over as the mission '), element('code', handover.mission), document.createTextNode('.'));
    }
    box.append(line);
    if (handover.mission !== undefined && handover.live) {
      const open = button(OPEN_MISSION, 'control open-mission', 'open-mission', () => vscode.postMessage({ type: 'openMission', idea: idea.path }));
      open.title = OPEN_MISSION_HOVER;
      box.append(open);
    }
    return box;
  }

  /** One question's card: its Short Title, its text, and its samples where it has any. */
  function drawCard(question: Question): HTMLElement {
    const card = element('article', undefined, 'card idea-question');
    card.setAttribute('aria-label', question.title);
    const head = element('div', undefined, 'card-head');
    const title = element('h4', question.title, 'short-title');
    title.title = question.title;
    head.append(title);
    card.append(head, rendered(question.text, 'idea-text'));
    if (question.samples.length > 0) {
      const slot = element('div', undefined, 'slot');
      const list = element('ul', undefined, 'samples');
      for (const sample of question.samples) {
        const item = element('li', undefined, 'sample');
        item.append(...renderText(sample));
        list.append(item);
      }
      slot.append(element('h5', SAMPLES_HEADING), list);
      card.append(slot);
    }
    return card;
  }

  /** The content of the Open questions pane: the pager above the one card shown. */
  function drawQuestions(questions: Question[]): HTMLElement[] {
    if (questions.length === 0) {
      return [element('p', NO_QUESTION_LINE)];
    }
    const names = questions.map((question) => question.title);
    const index = placeIn('questions', names);
    places.questions = { name: names[index], index };
    const pager = element('div', undefined, 'pager');
    const step = (label: string, to: number, hover: string): HTMLButtonElement => {
      const node = button(label, 'control', label.toLowerCase(), () => moveTo('questions', names, to));
      node.title = hover;
      node.disabled = to < 0 || to >= names.length || to === index;
      return node;
    };
    const counter = element('span', `${index + 1} / ${names.length}`, 'counter');
    counter.setAttribute('aria-live', 'polite');
    pager.append(
      step('First', 0, 'Show the first question'),
      step('Previous', index - 1, 'Show the previous question (Left Arrow)'),
      counter,
      step('Next', index + 1, 'Show the next question (Right Arrow)'),
    );
    return [pager, drawCard(questions[index])];
  }

  /** The content of the decisions pane: every entry behind a radio button, the selected one marked. */
  function drawDecisions(decisions: Decision[]): HTMLElement[] {
    if (decisions.length === 0) {
      return [element('p', NO_DECISION_LINE)];
    }
    const names = decisions.map((decision) => decision.identifier);
    const selected = placeIn('decisions', names);
    places.decisions = { name: names[selected], index: selected };
    const list = element('ul', undefined, 'decision-list');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', PANES[1][1]);
    decisions.forEach((decision, index) => {
      const item = element('li', undefined, index === selected ? 'decision selected' : 'decision');
      const label = element('label', undefined, 'decision-name');
      const choice = element('input');
      choice.type = 'radio';
      choice.name = 'decision';
      choice.value = String(index);
      choice.checked = index === selected;
      choice.dataset.focus = `decision-${index}`;
      choice.addEventListener('change', () => moveTo('decisions', names, index));
      label.append(choice, element('span', decision.identifier, 'decision-identifier'));
      item.append(label, rendered(decision.text, 'decision-text'));
      list.append(item);
    });
    return [list];
  }

  /** The two panes: the row of two headers, each with its part's count, and the selected pane's content, or the notice in its place. */
  function drawPanes(idea: Idea): HTMLElement {
    const panes = element('section', undefined, 'panes');
    const headers = element('div', undefined, 'pane-tabs');
    headers.setAttribute('role', 'tablist');
    headers.setAttribute('aria-label', 'Idea document');
    for (const [each, name] of PANES) {
      const part = idea[each];
      const tab = button(part.state === 'read' ? `${name} (${part.content.length})` : name, 'pane-tab', `pane-${each}`, () => {
        pane = each;
        draw();
      });
      tab.title = name;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(each === pane));
      headers.append(tab);
    }
    const view = element('section', undefined, `pane ${pane}`);
    view.setAttribute('role', 'tabpanel');
    const name = PANES.find(([each]) => each === pane)?.[1] ?? '';
    view.setAttribute('aria-label', name);
    const part = idea[pane];
    if (part.state === 'failed') {
      view.append(partNotice(idea, `The ${name.toLowerCase()}`, part.message));
    } else {
      view.append(...(pane === 'questions' ? drawQuestions(part.content as Question[]) : drawDecisions(part.content as Decision[])));
    }
    panes.append(headers, view);
    return panes;
  }

  /** Redraws the idea in place, keeping the scroll position and the focus on the control that held it. */
  function draw(): void {
    if (shown === undefined) {
      return;
    }
    const scrolled = window.scrollY;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focus : undefined;
    const page = element('div', undefined, 'idea');
    page.setAttribute('aria-label', shown.title);
    page.append(drawIntroduction(shown));
    if (shown.handover !== undefined) {
      page.append(drawHandover(shown, shown.handover));
    }
    page.append(drawPanes(shown));
    root.replaceChildren(page);
    window.scrollTo(0, scrolled);
    if (focused !== undefined) {
      const again = root.querySelector<HTMLButtonElement | HTMLInputElement>(`[data-focus="${focused}"]`);
      if (again !== null && !again.disabled) {
        again.focus();
      }
    }
  }

  /** Draws the box `node` in place of the whole page, the goal hidden again for the idea's next answer. */
  function replacePage(node: HTMLElement): void {
    shown = undefined;
    goalShown = false;
    root.replaceChildren(node);
  }

  root.replaceChildren(element('p', READING_LINE, 'idea-reading'));

  window.addEventListener('message', (event: MessageEvent<IdeaMessage>) => {
    const message = event.data;
    if (message?.type === 'idea') {
      shown = message.idea;
      draw();
    } else if (message?.type === 'ideasFailure') {
      const failure = element('section', undefined, 'failure');
      failure.setAttribute('role', 'alert');
      failure.append(element('p', FAILURE_LINE), element('pre', message.cause));
      replacePage(failure);
    } else if (message?.type === 'ideaNotFound') {
      const notice = element('section', undefined, 'not-found');
      notice.setAttribute('role', 'status');
      const line = element('p');
      line.append(document.createTextNode(`${NOT_FOUND_LINE} `), element('code', message.path));
      notice.append(line);
      replacePage(notice);
    }
  });

  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))) {
      return;
    }
    if (shown === undefined || pane !== 'questions' || shown.questions.state !== 'read' || shown.questions.content.length === 0) {
      return;
    }
    event.preventDefault();
    const names = shown.questions.content.map((question) => question.title);
    moveTo('questions', names, placeIn('questions', names) + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  vscode.postMessage({ type: 'ready' });
})();
