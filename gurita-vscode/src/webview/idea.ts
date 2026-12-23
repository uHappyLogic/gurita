// An idea's window's page script. On every load it posts a ready message, draws one line saying the
// idea is being read, and then draws what the extension answers: the window's one idea; or, in place
// of the whole page, the failure line with the cause beneath it while the ideas cannot be read; or
// one fixed notice while no idea stands at the window's path. A later answer carrying the idea draws
// it again.
//
// The page opens on the idea's title with two controls beside it, Show goal and Open idea.md, and
// beneath them its path and its status in words, the status's detail as its hover text. Show goal
// shows the whole goal beneath them, drawn by the text renderer, and turns into Hide goal, which
// hides it again. The goal is hidden in a window opened afresh, and whether it is shown is saved with
// `setState` on every click of the control, so it holds through every redraw, the failure line, the
// notice of an idea no longer found, and a re-creation of the page. Open idea.md posts the idea's path, so
// the extension opens the document in a native editor, which is where its free-prose sections are
// read, none of them being on the page. Once the idea was handed over, a notice beneath says so and
// names the mission by its path, with an Open mission control while the extension posts that mission
// as live, whose click has its window opened.
//
// Beneath them stands the status area, drawn as a mission's page draws its own: while a run of the
// idea goes its headline says Running with the action, the variant, the time since the action started,
// ticking each second, Show terminal, which posts the idea so the extension brings the run's
// terminal forward, and beside it Show thinking, enabled once the extension posts that the transcript
// of the running step stands, whose click posts the idea so the extension opens the session running
// then in its Show thinking window, and until then disabled, its hover text the cause the extension
// posts; both leave with the run. Once none goes it says how the last run ended, Finished or Stopped,
// the latter with the recipe line it stopped on and that line's skill; and with neither its space is
// kept empty. While actions on the idea wait in the queue, one line beneath the headline tells of them
// as the extension posts it, cut where the window is narrower and whole in its hover text.
//
// While the idea was not handed over, an Actions list follows, the same at every moment: Review idea,
// Ask in idea context, and Promote to mission, each a button of one fixed-name recipe with the arrow-only
// dropdown of its variants beside it, the default's entry marked `(default)`, and a note at its right, the promotion's carrying, while open
// questions stand, the line the extension posts saying how many there are and that a promotion leaves
// them unanswered. A question's card carries one more such button, Give input, and beneath each of its
// samples the same button again, Give input from this sample, whose click also posts that sample, so
// that what is typed starts from its text. Every decision's card carries one of its own, Give input too.
// The dropdowns of a button drawn more than once all stand on the one variant the extension posts for
// it, so a pick on any sample moves Give input and every other sample with it. A click posts the
// button, the variant it stands on, and the Short Title or the identifier it was made on, and the
// extension asks for what is typed. A button whose recipe cannot be run shows its name alone, its click
// telling why, and one whose every variant is left out for a disabled harness is drawn disabled. Each
// carries a settings jump as a mission page's buttons do, a gear alone directly after its dropdown, or
// after the button where it has none: a control of its own, never disabled, whose click posts the
// button, so the extension opens the Settings window on that button's recipe. While
// a run of the idea goes, whichever button started it, a click is posted as ever and queued by the
// extension directly behind that run, and only a button posted as a conversation, its selected variant
// holding an interactive line, is drawn disabled, as a mission's page draws its own, while its dropdown
// and every other control of the page stay usable. A handed-over idea's page draws none of these buttons.
//
// Below stand two panes behind one row of two headers, Open questions and Decisions to be made during
// delivery, each carrying its count, or its bare name while its part did not read, with only the
// selected pane's content beneath them. The page opens on Open questions. That pane draws one card at
// a time, the question's Short Title, its text, and its samples, beneath a position counter and its
// First, Previous, and Next controls; the left and right arrow keys step it too while the pane is
// shown, except while typing or choosing. Through a redraw the question shown stays by its name, and
// where the name is gone the place in the list is kept, clamped to the last. The decisions pane lists
// every entry as a card, its identifier and its text. The entry whose Give input was clicked last is
// the place kept in that list, noted at the click and marked on no card: a page re-created brings that
// card, or the one at its index, clamped, where the name is gone, into view once, as it first draws the
// list, while every other redraw keeps the scroll position. Before any click no place is kept, and the
// list opens at its top.
//
// The page saves its idea's path, which the page shell carries on its root element, with `setState`,
// beside whether the goal is shown, the pane shown, and the places in both lists, once on every load
// before anything is posted, again with every redraw, and as a decision's Give input is clicked, and
// reads all but the path back with `getState`. So a page re-created, its tab hidden and shown again or
// its window restored after a restart or a window reload, opens as it was left, and a restored window
// hands the extension its idea's path. A saved value that cannot be read counts as none. The state goes
// with the window when it is closed, so one opened again starts from the defaults.
//
// A part the extension posts as failed, the goal, the open questions, or the decisions, is replaced
// where it is drawn by a notice naming the file and the departure, the other two drawn as usual. Every
// value is drawn as text, never as markup, since it comes from the workspace.

interface VsCodeApi {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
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

  interface VariantChoice {
    name: string;
    isDefault?: true;
  }

  type ButtonEntry =
    | { state: 'offered'; lines: string[]; variants: VariantChoice[]; selected: number; conversation?: true }
    | { state: 'disabled'; cause: string };

  type IdeaAction = 'reviewIdea' | 'askIdea' | 'promoteIdea' | 'inputIdeaQuestion' | 'inputIdeaDecision';

  interface Idea {
    path: string;
    title: string;
    file: string;
    status: { text: string; detail?: string };
    goal: Part<string>;
    questions: Part<Question[]>;
    decisions: Part<Decision[]>;
    handover?: { mission?: string; live: boolean };
    buttons?: Partial<Record<IdeaAction, ButtonEntry>>;
    promotionNotice?: string;
    run?: { recipe: string; variant?: string; started: number };
    lastRun?: { outcome: 'finished' | 'stopped'; line?: number; total?: number; skill?: string };
    runThinking?: RunThinking;
    queued?: string;
  }

  /** What the Show thinking button does while a run of the idea goes: opens the running session, or stands disabled for `cause`. */
  type RunThinking = { state: 'ready' } | { state: 'none'; cause: string };

  type IdeaMessage = { type: 'idea'; idea: Idea } | { type: 'ideasFailure'; cause: string } | { type: 'ideaNotFound'; path: string };

  type Pane = 'questions' | 'decisions';

  /** The place in a list: the name of the question shown or the decision last acted on there, and its index, kept where the name is gone. */
  interface Place {
    name: string;
    index: number;
  }

  interface PageState {
    /** The path of the window's idea, as the page shell carries it, so a restored window knows its idea. */
    idea?: string;
    /** Whether the introduction shows the goal. */
    goal: boolean;
    pane: Pane;
    places: Partial<Record<Pane, Place>>;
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
  const ACTIONS_HEADING = 'Actions';
  /** The idea-wide actions, in order: each one's button, its label, and the note at its right. */
  const IDEA_ACTIONS: [IdeaAction, string, string][] = [
    ['reviewIdea', 'Review idea', 'Run a review pass that raises what only you can give as open questions, each with samples.'],
    ['askIdea', 'Ask in idea context', 'Type a question about the idea, or something you hold about it, and open an interactive session on it.'],
    ['promoteIdea', 'Promote to mission', "Create a mission from the idea's goal and mark the idea as handed over. The run starts at once."],
  ];
  /** The button in the head of a question's card: its button, its label, and its hover text while its recipe cannot be run. */
  const QUESTION_ACTION: [IdeaAction, string, string] = ['inputIdeaQuestion', 'Give input', "Type your input on this question, recorded in the idea's document"];
  /** The same button beneath each of that question's samples, in the same form, its input starting from the sample's text. */
  const SAMPLE_ACTION: [IdeaAction, string, string] = ['inputIdeaQuestion', 'Give input from this sample', "Edit this sample into your input on this question, recorded in the idea's document"];
  /** The one button on a decision's card, in the same form. */
  const DECISION_ACTION: [IdeaAction, string, string] = ['inputIdeaDecision', 'Give input', 'Type your input on this decision and open an interactive session on it'];
  /** The gear every settings jump shows, the text form of the character asked for so that no emoji is drawn. */
  const SETTINGS_JUMP_MARK = '\u2699\uFE0E';
  const RUNNING_WORD = 'Running';
  const ENDED_WORDS = { finished: 'Finished', stopped: 'Stopped' };
  const SHOW_TERMINAL = 'Show terminal';
  const SHOW_TERMINAL_HOVER = "Bring this run's terminal forward";
  const SHOW_THINKING = 'Show thinking';
  /** The hover text of Show thinking while it opens a session, and while it is drawn disabled with no cause posted. */
  const SHOW_THINKING_HOVER = "Open the session now running in a window of its own: the model's thinking, its messages, and its tool calls, following the session live";
  const NO_THINKING_HOVER = 'No session of this run has been reported.';
  const PANES: [Pane, string][] = [
    ['questions', 'Open questions'],
    ['decisions', 'Decisions to be made during delivery'],
  ];

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;

  /** The idea as the extension last posted it, undefined while the page draws something else. */
  let shown: Idea | undefined;
  const saved = (vscode.getState() ?? {}) as { goal?: unknown; pane?: unknown; places?: Partial<Record<Pane, unknown>> };
  /** Whether the introduction shows the goal, as saved, hidden in a window opened afresh. */
  let goalShown = saved.goal === true;
  let pane: Pane = saved.pane === 'decisions' ? 'decisions' : 'questions';
  /** The question shown and the decision whose Give input was clicked last, undefined until a first one is. */
  const places: Record<Pane, Place | undefined> = { questions: savedPlace(saved.places?.questions), decisions: savedPlace(saved.places?.decisions) };
  /** Whether the card of the decision last acted on before this page was created is still to be brought into view. */
  let returning = places.decisions !== undefined;
  /** That card, while the draw that brings it into view is under way. */
  let returnedTo: HTMLElement | undefined;
  /** The headline's clock while a run goes, set afresh each second by the interval standing as long as it does. */
  let clock: { node: HTMLElement; started: number } | undefined;
  let ticking: number | undefined;

  /** The place `value` of a saved state holds, undefined when it holds none. */
  function savedPlace(value: unknown): Place | undefined {
    const place = value as Partial<Place> | null | undefined;
    return typeof place?.name === 'string' && Number.isInteger(place.index) ? { name: place.name, index: place.index as number } : undefined;
  }

  /** Saves the window's idea, whether its goal is shown, and the place the page stands at. */
  function save(): void {
    const state: PageState = { idea: root.dataset.idea, goal: goalShown, pane, places };
    vscode.setState(state);
  }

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

  /** Moves the question shown to `index` of the Short Titles `names`, an index outside them moving nothing, and redraws. */
  function moveTo(names: string[], index: number): void {
    if (index < 0 || index >= names.length) {
      return;
    }
    places.questions = { name: names[index], index };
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

  /** The time since `started`, whole seconds since the Unix epoch, by the page's clock. */
  function since(started: number): string {
    return shownDuration(Math.floor(Date.now() / 1000) - started);
  }

  /** Stands the interval ticking the clock while the page as drawn holds one, and takes it away while it holds none. */
  function keepTicking(): void {
    if (clock !== undefined && ticking === undefined) {
      ticking = window.setInterval(() => {
        if (clock !== undefined) {
          clock.node.textContent = since(clock.started);
        }
      }, 1000);
    } else if (clock === undefined && ticking !== undefined) {
      window.clearInterval(ticking);
      ticking = undefined;
    }
  }

  /** The status area: the run going, else how the last one ended, else its empty space; beneath it, the line on what waits in the queue while anything does. */
  function drawStatus(idea: Idea): HTMLElement {
    const { run, lastRun: last, runThinking } = idea;
    const area = element('section', undefined, 'status-area');
    area.setAttribute('aria-label', 'Run status');
    const headline = element('div', undefined, run !== undefined ? 'status-headline' : last !== undefined ? `status-headline ended ${last.outcome}` : 'status-headline idle');
    headline.setAttribute('role', 'status');
    headline.setAttribute('aria-hidden', String(run === undefined && last === undefined));
    if (run !== undefined) {
      headline.append(element('span', RUNNING_WORD, 'status-state'), element('span', run.recipe, 'status-recipe'));
      if (run.variant !== undefined) {
        headline.append(element('span', run.variant, 'status-variant'));
      }
      clock = { node: element('span', since(run.started), 'status-clock'), started: run.started };
      clock.node.setAttribute('aria-label', 'Time since the action started');
      const show = button(SHOW_TERMINAL, 'control show-terminal', 'show-terminal', () => vscode.postMessage({ type: 'showTerminal', idea: idea.path }));
      show.title = SHOW_TERMINAL_HOVER;
      const thinking = button(SHOW_THINKING, 'control show-thinking', 'show-thinking', () => vscode.postMessage({ type: 'showThinking', idea: idea.path }));
      thinking.disabled = runThinking?.state !== 'ready';
      thinking.title = runThinking?.state === 'ready' ? SHOW_THINKING_HOVER : runThinking?.cause ?? NO_THINKING_HOVER;
      headline.append(clock.node, show, thinking);
    } else if (last !== undefined) {
      headline.append(element('span', ENDED_WORDS[last.outcome], 'status-state'));
      if (last.outcome === 'stopped' && last.line !== undefined && last.total !== undefined) {
        headline.append(element('span', `line ${last.line} of ${last.total}`, 'status-line'));
        if (last.skill !== undefined) {
          headline.append(element('code', last.skill, 'status-skill'));
        }
      }
    } else {
      headline.append(element('span', RUNNING_WORD, 'status-state'));
    }
    area.append(headline);
    if (idea.queued !== undefined) {
      const queued = element('p', idea.queued, 'status-queued');
      queued.title = idea.queued;
      area.append(queued);
    }
    return area;
  }

  /**
   * The settings jump of the button `key` labelled `label`: a gear alone, a control of its own beside
   * that button, never disabled, so it stays usable while a run or a disabled harness has the button
   * disabled. Its hover text and its screen-reader label name the action's settings, `focus` is its
   * focus key, and a click posts the button alone, so the extension opens the Settings window on its
   * recipe, and starts nothing.
   */
  function settingsJump(idea: Idea, key: IdeaAction, label: string, focus: string): HTMLButtonElement {
    const node = button(SETTINGS_JUMP_MARK, 'settings-jump', focus, () => vscode.postMessage({ type: 'openSettings', idea: idea.path, button: key }));
    node.title = `Open the settings of ${label}`;
    node.setAttribute('aria-label', node.title);
    return node;
  }

  /**
   * The button `key` labelled `label` with the dropdown of its variants and then its settings jump beside it: its name and the
   * selected variant's, whose lines are its hover text, beneath both names in full in the Actions
   * list; `hover`, with the cause where it is drawn disabled for one, while it offers none. While a run of the idea goes the button of a
   * conversation is drawn disabled too, its dropdown staying usable. The default's entry in the dropdown is marked `(default)` after its
   * name, the button showing the bare one. `on` is the Short Title or the identifier it is drawn on.
   * A button drawn on several cards at once is given `repeated`, what its click does before it is
   * posted, and takes `on` into the keys the focus is kept under, so a redraw returns it to its own card.
   * One drawn beneath a sample is given `sample`, that sample's text, posted with its click, and its
   * index, which its focus keys take in; its dropdown and its jump, those of the one button Give input, name that button.
   */
  function actionEntry(idea: Idea, [key, label, hover]: [IdeaAction, string, string], on?: string, repeated?: () => void, sample?: { text: string; index: number }): HTMLElement {
    const entry = idea.buttons?.[key];
    const variant = entry?.state === 'offered' ? entry.variants[entry.selected]?.name : undefined;
    const focus = sample !== undefined ? `${key}-sample-${sample.index}` : repeated === undefined ? key : `${key}-${on}`;
    const settled = sample === undefined ? label : QUESTION_ACTION[1];
    const node = button('', 'action', `run-${focus}`, () => {
      repeated?.();
      vscode.postMessage({ type: 'runButton', idea: idea.path, button: key, variant, on, sample: sample?.text });
    });
    node.disabled = entry?.state === 'disabled' || (idea.run !== undefined && entry?.state === 'offered' && entry.conversation === true);
    node.append(element('span', label, 'recipe-name'));
    const item = element('span', undefined, 'recipe-entry');
    const jump = settingsJump(idea, key, settled, `settings-${focus}`);
    if (entry?.state !== 'offered') {
      node.title = entry?.state === 'disabled' ? `${hover}\n${entry.cause}` : hover;
      item.append(node, jump);
      return item;
    }
    if (variant !== undefined) {
      node.append(element('span', variant, 'recipe-variant-name'));
    }
    // A button of the Actions list, drawn on no card, takes the list's one width, which may cut either name.
    const whole = on === undefined && variant !== undefined ? [label, variant] : [];
    node.title = [...whole, ...entry.lines].join('\n');
    const choice = element('select', undefined, 'recipe-variant');
    choice.title = `The variant of ${settled}`;
    choice.setAttribute('aria-label', choice.title);
    choice.dataset.focus = `variant-${focus}`;
    entry.variants.forEach((each, index) => {
      const option = element('option', each.isDefault ? `${each.name} (default)` : each.name);
      option.value = String(index);
      option.selected = index === entry.selected;
      choice.append(option);
    });
    choice.addEventListener('change', () => {
      const picked = entry.variants[Number(choice.value)];
      if (picked !== undefined) {
        vscode.postMessage({ type: 'selectVariant', idea: idea.path, button: key, variant: picked.name });
      }
    });
    item.append(node, choice, jump);
    return item;
  }

  /** The Actions list: the three idea-wide actions, each with its note, the promotion's with the line on the questions standing open. */
  function drawActions(idea: Idea): HTMLElement {
    const view = element('section', undefined, 'recipes');
    const list = element('div', undefined, 'recipe-list');
    for (const action of IDEA_ACTIONS) {
      const row = element('div', undefined, 'recipe-row idea-action');
      const note = element('span', undefined, 'recipe-description');
      note.append(document.createTextNode(action[2]));
      if (action[0] === 'promoteIdea' && idea.promotionNotice !== undefined) {
        note.append(element('span', idea.promotionNotice, 'promotion-notice'));
      }
      row.append(actionEntry(idea, action), note);
      list.append(row);
    }
    view.append(element('h3', ACTIONS_HEADING), list);
    return view;
  }

  /** One question's card: its Short Title with its button, its text, and its samples where it has any, each with the button giving input from it. */
  function drawCard(idea: Idea, question: Question): HTMLElement {
    const card = element('article', undefined, 'card idea-question');
    card.setAttribute('aria-label', question.title);
    const head = element('div', undefined, 'card-head');
    const title = element('h4', question.title, 'short-title');
    title.title = question.title;
    head.append(title);
    if (idea.handover === undefined) {
      const actions = element('div', undefined, 'card-actions');
      actions.append(actionEntry(idea, QUESTION_ACTION, question.title));
      head.append(actions);
    }
    card.append(head, rendered(question.text, 'idea-text'));
    if (question.samples.length > 0) {
      const slot = element('div', undefined, 'slot');
      const list = element('ul', undefined, 'samples');
      question.samples.forEach((text, index) => {
        const item = element('li', undefined, 'sample');
        item.append(...renderText(text));
        if (idea.handover === undefined) {
          const actions = element('div', undefined, 'sample-actions');
          actions.append(actionEntry(idea, SAMPLE_ACTION, question.title, undefined, { text, index }));
          item.append(actions);
        }
        list.append(item);
      });
      slot.append(element('h5', SAMPLES_HEADING), list);
      card.append(slot);
    }
    return card;
  }

  /** The content of the Open questions pane: the pager above the one card shown. */
  function drawQuestions(idea: Idea, questions: Question[]): HTMLElement[] {
    if (questions.length === 0) {
      return [element('p', NO_QUESTION_LINE)];
    }
    const names = questions.map((question) => question.title);
    const index = placeIn('questions', names);
    places.questions = { name: names[index], index };
    const pager = element('div', undefined, 'pager');
    const step = (label: string, to: number, hover: string): HTMLButtonElement => {
      const node = button(label, 'control', label.toLowerCase(), () => moveTo(names, to));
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
    return [pager, drawCard(idea, questions[index])];
  }

  /** The content of the decisions pane: every entry as a card, its identifier with the button giving input on it, and its text. */
  function drawDecisions(idea: Idea, decisions: Decision[]): HTMLElement[] {
    if (decisions.length === 0) {
      return [element('p', NO_DECISION_LINE)];
    }
    const list = element('ul', undefined, 'decision-list');
    list.setAttribute('aria-label', PANES[1][1]);
    const cards = decisions.map(({ identifier, text }, index) => {
      const card = element('li', undefined, 'card decision');
      const head = element('div', undefined, 'card-head');
      head.append(element('h4', identifier, 'decision-identifier'));
      if (idea.handover === undefined) {
        const actions = element('div', undefined, 'card-actions');
        const keep = (): void => {
          places.decisions = { name: identifier, index };
          save();
        };
        actions.append(actionEntry(idea, DECISION_ACTION, identifier, keep));
        head.append(actions);
      }
      card.append(head, rendered(text, 'decision-text'));
      return card;
    });
    list.append(...cards);
    if (returning) {
      returning = false;
      returnedTo = cards[placeIn('decisions', decisions.map((decision) => decision.identifier))];
    }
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
      view.append(...(pane === 'questions' ? drawQuestions(idea, part.content as Question[]) : drawDecisions(idea, part.content as Decision[])));
    }
    panes.append(headers, view);
    return panes;
  }

  /**
   * Redraws the idea in place, saving the place it stands at and keeping the scroll position and the
   * focus on the control that held it; the draw that first lists the decisions on a page re-created
   * after a click on one brings that one's card into view instead.
   */
  function draw(): void {
    if (shown === undefined) {
      return;
    }
    const scrolled = window.scrollY;
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.focus : undefined;
    const page = element('div', undefined, 'idea');
    page.setAttribute('aria-label', shown.title);
    clock = undefined;
    page.append(drawIntroduction(shown));
    if (shown.handover !== undefined) {
      page.append(drawHandover(shown, shown.handover));
    }
    page.append(drawStatus(shown));
    if (shown.handover === undefined) {
      page.append(drawActions(shown));
    }
    page.append(drawPanes(shown));
    root.replaceChildren(page);
    save();
    keepTicking();
    window.scrollTo(0, scrolled);
    if (focused !== undefined) {
      // A decision's identifier, which the key may hold, can hold a quote or a backslash.
      const again = root.querySelector<HTMLButtonElement | HTMLSelectElement>(`[data-focus="${focused.replace(/["\\]/g, '\\$&')}"]`);
      if (again !== null && !again.disabled) {
        again.focus({ preventScroll: true });
      }
    }
    returnedTo?.scrollIntoView({ block: 'start' });
    returnedTo = undefined;
  }

  /** Draws the box `node` in place of the whole page. */
  function replacePage(node: HTMLElement): void {
    shown = undefined;
    clock = undefined;
    keepTicking();
    root.replaceChildren(node);
  }

  save();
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
    moveTo(names, placeIn('questions', names) + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  vscode.postMessage({ type: 'ready' });
})();
