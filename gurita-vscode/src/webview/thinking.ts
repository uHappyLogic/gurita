// A Show thinking window's page script. On every load it posts a ready message and draws what the
// extension answers for the window's one session, again from every later answer, each posted
// whenever the session's transcript changes: the page's heading, the task's title or, for the session
// of a chain's step, an Auto-assign run, or a run on an idea, the run's recipe, the step's place among
// its lines, and the skill the line invokes, where it invokes one, beneath it the
// harness the session ran on, its session id, and its transcript's path, for an Antigravity session,
// whose transcript is the headless print the task run kept, the line saying that an interactive
// resume of the task is not teed and so does not appear, and then the whole session
// in order, one entry beneath the other, each under a label of its own: the prompt the session was
// given, and each of the model's messages, drawn by the text renderer, so their paragraphs and `- `
// lists show as such and a stretch between backticks as code; the model's thinking, drawn the same
// way and muted, a thinking block whose text the transcript does not keep in the clear drawn as the
// line saying so; context the harness added on its own, each tool call under its tool's name, and
// each tool's result, a result the tool marked as an error labelled so, drawn as preformatted text,
// shortened by the extension, the line saying how many characters were left out beneath a shortened
// one. A session holding nothing yet draws the line saying so, and a transcript that could not be
// read its failure line with the cause beneath it. Before the first answer the page draws one line
// saying the session is being read. The first answer opens the page at the session's end, and while
// the page stands scrolled to its end a redraw keeps it at the end, so a live session's newest
// entries come into view by themselves; scrolled elsewhere, it stays where it is. The page offers no control and posts nothing but its ready message. Every value
// is drawn as text, never as markup, since it comes from the session.

interface VsCodeApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

(() => {
  type SessionEntry =
    | { kind: 'prompt'; text: string }
    | { kind: 'context'; text: string; omitted: number }
    | { kind: 'thinking'; text: string }
    | { kind: 'message'; text: string }
    | { kind: 'toolCall'; name: string; text: string; omitted: number }
    | { kind: 'toolResult'; text: string; omitted: number; error: boolean };

  type SessionRead = { state: 'read'; entries: SessionEntry[] } | { state: 'failed'; cause: string };

  interface ThinkingStep {
    recipe: string;
    line: number;
    total: number;
    skill?: string;
  }

  interface ThinkingSession {
    title: string;
    step?: ThinkingStep;
    harness: string;
    sessionId: string;
    file: string;
  }

  /** The line the page draws until the extension's first answer. */
  const READING_LINE = 'Reading the session…';
  const EMPTY_LINE = 'The session holds nothing yet.';
  const FAILURE_LINE = "The session's transcript could not be read.";
  /** The line a thinking block whose text the transcript does not keep draws. */
  const HIDDEN_THINKING_LINE = 'Its text is not kept in the transcript.';
  /** The harnesses' names, by the key the extension posts. */
  const HARNESS_NAMES: Record<string, string> = { claude: 'Claude Code', antigravity: 'Antigravity', codex: 'Codex' };
  /** Each entry's label, by its kind. */
  const LABELS: Record<SessionEntry['kind'], string> = {
    prompt: 'Prompt',
    context: 'Context',
    thinking: 'Thinking',
    message: 'Message',
    toolCall: 'Tool call',
    toolResult: 'Result',
  };
  const ERROR_LABEL = 'Error';
  /** The line beneath an Antigravity session's facts: its transcript is the headless print the task run kept, which an interactive resume never reaches. */
  const UNTEED_RESUME_LINE = 'This is the headless print the task run kept. An interactive resume of the task is not teed, so it does not appear here.';
  /** How near the page's end, in pixels, a scroll position counts as at the end. */
  const END_SLACK = 24;

  const vscode = acquireVsCodeApi();
  const root = document.getElementById('root') as HTMLElement;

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

  /** The line saying how many characters a shortened text left out. */
  function omittedLine(omitted: number): HTMLElement {
    return element('p', `… ${omitted.toLocaleString('en-US')} more ${omitted === 1 ? 'character' : 'characters'} not shown`, 'entry-omitted');
  }

  /** `text` drawn by the text renderer into a block of `className`, or the line `none` when it draws nothing. */
  function rendered(text: string, className: string, none?: string): HTMLElement {
    const body = element('div', undefined, className);
    const blocks = renderText(text);
    if (blocks.length > 0) {
      body.append(...blocks);
    } else if (none !== undefined) {
      body.append(element('p', none, 'entry-none'));
    }
    return body;
  }

  /** `text` drawn as preformatted text, with the line saying what it left out beneath it when `omitted` counts any. */
  function preformatted(text: string, omitted: number): HTMLElement[] {
    const nodes: HTMLElement[] = [element('pre', text, 'entry-text')];
    if (omitted > 0) {
      nodes.push(omittedLine(omitted));
    }
    return nodes;
  }

  /** One entry of the session under its label. */
  function drawEntry(entry: SessionEntry): HTMLElement {
    const item = element('li', undefined, `entry entry-${entry.kind}`);
    const head = element('p', undefined, 'entry-label');
    if (entry.kind === 'toolCall') {
      head.append(element('span', LABELS.toolCall), document.createTextNode(' '), element('code', entry.name, 'entry-tool'));
    } else if (entry.kind === 'toolResult' && entry.error) {
      head.textContent = ERROR_LABEL;
      item.className = `${item.className} entry-error`;
    } else {
      head.textContent = LABELS[entry.kind] ?? entry.kind;
    }
    item.append(head);
    if (entry.kind === 'prompt' || entry.kind === 'message') {
      item.append(rendered(entry.text, 'entry-body'));
    } else if (entry.kind === 'thinking') {
      item.append(rendered(entry.text, 'entry-body', HIDDEN_THINKING_LINE));
    } else {
      item.append(...preformatted(entry.text, entry.omitted));
    }
    return item;
  }

  /** What the page's heading says: the task's title, or a step's recipe, its place among the run's lines, and its skill, where its line invokes one. */
  function headingOf(session: ThinkingSession): string {
    const step = session.step;
    return step === undefined ? session.title : [step.recipe, `line ${step.line} of ${step.total}`, ...(step.skill === undefined ? [] : [step.skill])].join(' · ');
  }

  /** The page's heading (`headingOf`), beneath it the session's harness, its id, and its transcript's path, and for an Antigravity session the line saying an interactive resume does not appear. */
  function drawHead(session: ThinkingSession): HTMLElement {
    const head = element('section', undefined, 'thinking-head');
    head.append(element('h2', headingOf(session)));
    const facts = element('p', undefined, 'thinking-facts');
    facts.append(
      document.createTextNode(`${HARNESS_NAMES[session.harness] ?? session.harness} · session `),
      element('code', session.sessionId),
      document.createTextNode(' · '),
      element('code', session.file),
    );
    head.append(facts);
    if (session.harness === 'antigravity') {
      head.append(element('p', UNTEED_RESUME_LINE, 'thinking-note'));
    }
    return head;
  }

  /** Whether the page stands scrolled to its end; false where its scroll position cannot be read. */
  function atEnd(): boolean {
    const scroller = document.scrollingElement;
    return scroller !== null && scroller !== undefined && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - END_SLACK;
  }

  function draw(session: ThinkingSession, read: SessionRead): void {
    const following = atEnd();
    const page = element('div', undefined, 'thinking');
    page.setAttribute('aria-label', headingOf(session));
    page.append(drawHead(session));
    if (read.state === 'failed') {
      const box = element('div', undefined, 'notice');
      box.append(element('p', FAILURE_LINE), element('pre', read.cause));
      page.append(box);
    } else if (read.entries.length === 0) {
      page.append(element('p', EMPTY_LINE, 'thinking-empty'));
    } else {
      const list = element('ol', undefined, 'entries');
      for (const entry of read.entries) {
        list.append(drawEntry(entry));
      }
      page.append(list);
    }
    root.replaceChildren(page);
    const scroller = document.scrollingElement;
    if (following && scroller !== null && scroller !== undefined) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  root.replaceChildren(element('p', READING_LINE, 'thinking-reading'));

  window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data;
    if (message?.type === 'thinking' && typeof message.session === 'object' && message.session !== null && typeof message.read === 'object' && message.read !== null) {
      draw(message.session as ThinkingSession, message.read as SessionRead);
    }
  });

  vscode.postMessage({ type: 'ready' });
})();
