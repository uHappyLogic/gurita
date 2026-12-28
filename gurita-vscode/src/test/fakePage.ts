import * as assert from 'node:assert';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vm from 'node:vm';

// A small stand-in for the DOM a webview page script runs against: just the elements, attributes,
// and events the pane's, the Settings window's, and the input panel's scripts use, so a drawn page
// can be walked, and the loader running a compiled page script into a fresh page. This module holds
// no test of its own.

export class FakeText {
  constructor(public textContent: string) {}
}

/** The stand-in layout of an element: its width alone, its height then 0, or its width and height. */
export type Measure = (element: FakeElement) => number | { width: number; height: number };

export class FakeElement {
  textContent = '';
  className = '';
  type = '';
  title = '';
  value = '';
  selected = false;
  disabled = false;
  hidden = false;
  scrollLeft = 0;
  checked = false;
  name = '';
  id = '';
  href = '';
  readonly dataset: Record<string, string> = {};
  readonly style: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  children: (FakeElement | FakeText)[] = [];
  /** The element this one was last appended to, as the browser's `parentElement`, while it stands there. */
  parentElement: FakeElement | null = null;
  private readonly listeners = new Map<string, ((event: unknown) => void)[]>();

  /**
   * `measure` gives the element's laid-out size, as the test's stand-in for the browser's layout: a
   * number as its width, its height then 0, or its width and height.
   */
  constructor(
    readonly tagName: string,
    private readonly measure: Measure = () => 0,
  ) {}

  /** The class list, kept in `className` as the page script's `element` sets it. */
  get classList(): { remove(name: string): void; toggle(name: string, force: boolean): void } {
    const names = () => this.className.split(' ').filter((name) => name !== '');
    return {
      remove: (name) => {
        this.className = names().filter((each) => each !== name).join(' ');
      },
      toggle: (name, force) => {
        const kept = names().filter((each) => each !== name);
        this.className = (force ? [...kept, name] : kept).join(' ');
      },
    };
  }

  /** The element's size, its top left corner always standing at the window's. */
  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    const size = this.measure(this);
    return { left: 0, top: 0, ...(typeof size === 'number' ? { width: size, height: 0 } : size) };
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    // An SVG element is given its classes by the attribute alone.
    if (name === 'class') {
      this.className = value;
    }
  }

  getAttribute(name: string): string | undefined {
    return this.attributes.get(name);
  }

  append(...nodes: (FakeElement | FakeText)[]): void {
    this.children.push(...nodes);
    this.adopt(nodes);
  }

  replaceChildren(...nodes: (FakeElement | FakeText)[]): void {
    this.children = [...nodes];
    this.adopt(nodes);
  }

  /** Takes the element out of its parent, as the browser's `remove` does. */
  remove(): void {
    const parent = this.parentElement;
    if (parent !== null) {
      parent.children = parent.children.filter((child) => child !== this);
      this.parentElement = null;
    }
  }

  /** Puts `node` in the element's place in its parent, as the browser's `replaceWith` does with one node. */
  replaceWith(node: FakeElement): void {
    const parent = this.parentElement;
    if (parent !== null) {
      parent.children = parent.children.map((child) => (child === this ? node : child));
      node.parentElement = parent;
      this.parentElement = null;
    }
  }

  private adopt(nodes: (FakeElement | FakeText)[]): void {
    for (const node of nodes) {
      if (node instanceof FakeElement) {
        node.parentElement = this;
      }
    }
  }

  get childElementCount(): number {
    return this.children.filter((child) => child instanceof FakeElement).length;
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  /** Clicks the element, its listeners given an event whose default can be prevented, as a link's is. */
  click(): void {
    for (const listener of this.listeners.get('click') ?? []) {
      listener({ preventDefault: () => undefined });
    }
  }

  /**
   * Fires the event `type` on the element and then on each one it stands in, as the browser has an event
   * bubble, given what `init` says of it, and tells whether its default was prevented. A press is one of
   * the primary button by pointer 1.
   */
  fire(type: string, init: Record<string, unknown> = {}): boolean {
    let prevented = false;
    const event = { type, target: this, button: 0, pointerId: 1, clientX: 0, clientY: 0, deltaX: 0, deltaY: 0, ctrlKey: false, metaKey: false, preventDefault: () => (prevented = true), ...init };
    for (let at: FakeElement | null = this; at !== null; at = at.parentElement) {
      at.listeners.get(type)?.forEach((listener) => listener(event));
    }
    return prevented;
  }

  /** The pointers whose further events the page script had the element take. */
  readonly captured: number[] = [];

  setPointerCapture(pointer: number): void {
    this.captured.push(pointer);
  }

  /** Whether the element shows the focus, as the browser has one reached by keyboard do and not one pressed. */
  focusVisible = false;

  matches(selector: string): boolean {
    return selector === ':focus-visible' && this.focusVisible;
  }

  /** Whether `scrollIntoView` was called on the element. */
  scrolledTo = false;

  /** Picks the option of `value` in a select, firing its change event as the browser does. */
  change(value: string): void {
    this.value = value;
    for (const listener of this.listeners.get('change') ?? []) {
      listener({});
    }
  }

  /** Types `value` into a textarea, firing its input event as the browser does. */
  input(value: string): void {
    this.value = value;
    for (const listener of this.listeners.get('input') ?? []) {
      listener({});
    }
  }

  scrollIntoView(): void {
    this.scrolledTo = true;
  }

  /** Whether the page script gave the element the focus. */
  focused = false;

  focus(): void {
    this.focused = true;
  }

  querySelector(selector: string): FakeElement | null {
    const focus = /^\[data-focus="(.*)"\]$/.exec(selector);
    const id = /^#([\w-]+)$/.exec(selector);
    return this.all().find((each) => (focus !== null && each.dataset.focus === focus[1]) || (id !== null && each.id === id[1])) ?? null;
  }

  /** This element and every element beneath it, in document order. */
  all(): FakeElement[] {
    return [this, ...this.children.flatMap((child) => (child instanceof FakeElement ? child.all() : []))];
  }

  /** Whether the element's class list holds `name`. */
  has(name: string): boolean {
    return this.className.split(' ').includes(name);
  }
}

export interface Page {
  root: FakeElement;
  posted: unknown[];
  /** Every state the page saved with `setState`, in order. */
  saved: unknown[];
  send(message: unknown): void;
  /** Fires the window's resize event, as a change of the pane's width does. */
  resize(): void;
  /** Fires the document's keydown event for `key`, pressed with no modifier outside any input. */
  key(key: string): void;
  /** Scrolls the window to `top`, as the user does. */
  scroll(top: number): void;
  /** Every position the page script scrolled the window to with `window.scrollTo`, in order. */
  scrolled: number[];
  /** Makes `element` the document's active one, as the user's click or tab does. */
  activate(element: FakeElement): void;
  /** Fires once every interval the page script stands through `window.setInterval`, as a tick of its delay does. */
  tick(): void;
  /** How many intervals the page script stands now, set through `window.setInterval` and not yet cleared. */
  intervals(): number;
}

/** What a page is loaded with beyond its script: the data attributes the page shell sets on its root element, the state `getState` gives back, and the clock `Date.now()` reads in the page, in milliseconds, the real one when absent. */
export interface PageLoad {
  dataset?: Record<string, string>;
  state?: unknown;
  now?: () => number;
}

/** The scripts the page shell loads ahead of the page script `script`: the text renderer ahead of a mission window's, a finished mission's window's, an idea's window's, a Show thinking window's, and the queue's window's, nothing ahead of the Settings window's or the input panel's. */
function loadedBefore(script: string): string[] {
  return ['page.js', 'finished.js', 'idea.js', 'thinking.js', 'queue.js'].includes(script) ? ['text.js'] : [];
}

/**
 * Loads the compiled page script `script`, by its file name under `out/webview`, into a fresh page,
 * after the scripts the page shell loads ahead of it,
 * as the pane or the Settings window does each time it is shown, its elements laid out to the
 * sizes `measure` gives, its root element carrying the data attributes and `getState` giving the
 * state `loaded` names.
 */
export function loadScript(script: string, measure?: Measure, loaded: PageLoad = {}): Page {
  const root = new FakeElement('div', measure);
  Object.assign(root.dataset, loaded.dataset ?? {});
  const posted: unknown[] = [];
  const saved: unknown[] = [];
  const windowListeners: ((event: { data: unknown }) => void)[] = [];
  const resizeListeners: (() => void)[] = [];
  const keyListeners: ((event: unknown) => void)[] = [];
  const scrolled: number[] = [];
  const intervals = new Map<number, () => void>();
  let nextInterval = 1;
  const clock = loaded.now;
  const context = {
    ...(clock === undefined
      ? {}
      : {
          Date: class extends Date {
            static now(): number {
              return clock();
            }
          },
        }),
    HTMLElement: FakeElement,
    acquireVsCodeApi: () => ({
      // Cloned, as a posted message is, out of the script's own realm.
      postMessage: (message: unknown) => posted.push(JSON.parse(JSON.stringify(message))),
      getState: () => (loaded.state === undefined ? undefined : JSON.parse(JSON.stringify(loaded.state))),
      setState: (state: unknown) => saved.push(JSON.parse(JSON.stringify(state))),
    }),
    document: {
      activeElement: null as FakeElement | null,
      getElementById: (id: string) => (id === 'root' ? root : null),
      createElement: (tag: string) => new FakeElement(tag, measure),
      createElementNS: (_namespace: string, tag: string) => new FakeElement(tag, measure),
      createTextNode: (text: string) => new FakeText(text),
      addEventListener: (type: string, listener: (event: unknown) => void) => {
        if (type === 'keydown') {
          keyListeners.push(listener);
        }
      },
    },
    window: {
      scrollY: 0,
      scrollTo: (_left: number, top: number) => scrolled.push(top),
      setInterval: (handler: () => void) => {
        const id = nextInterval++;
        intervals.set(id, handler);
        return id;
      },
      clearInterval: (id: number) => {
        intervals.delete(id);
      },
      addEventListener: (type: string, listener: (event: { data: unknown }) => void) => {
        if (type === 'message') {
          windowListeners.push(listener);
        } else if (type === 'resize') {
          resizeListeners.push(listener as () => void);
        }
      },
    },
  };
  vm.createContext(context);
  for (const each of [...loadedBefore(script), script]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'webview', each), 'utf8'), context);
  }
  return {
    root,
    posted,
    saved,
    send: (message) => {
      for (const listener of windowListeners) {
        listener({ data: message });
      }
    },
    resize: () => {
      for (const listener of resizeListeners) {
        listener();
      }
    },
    key: (key) => {
      for (const listener of keyListeners) {
        listener({ key, target: null, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: () => undefined });
      }
    },
    scroll: (top) => {
      context.window.scrollY = top;
    },
    scrolled,
    activate: (element) => {
      context.document.activeElement = element;
    },
    tick: () => {
      for (const handler of [...intervals.values()]) {
        handler();
      }
    },
    intervals: () => intervals.size,
  };
}

/** The stylesheet the pane and the Settings window share, as the page shell in `src/pane.ts` sets it, as its rules: each selector list split at its commas, with its declarations by property. */
export function stylesheetRules(): { selectors: string[]; declarations: Map<string, string> }[] {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'pane.ts'), 'utf8');
  const sheet = /<style nonce="\$\{token\}">([\s\S]*?)<\/style>/.exec(source);
  assert.ok(sheet !== null, 'the page shell holds the stylesheet');
  return [...sheet[1].matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((rule) => ({
    selectors: rule[1].split(',').map((selector) => selector.trim()),
    declarations: new Map(
      rule[2]
        .split(';')
        .map((declaration) => declaration.trim())
        .filter((declaration) => declaration !== '')
        .map((declaration): [string, string] => {
          const colon = declaration.indexOf(':');
          return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()];
        }),
    ),
  }));
}

/** The compiled text renderer (`out/webview/text.js`) loaded into a fresh stand-in DOM, its two functions called from outside it. */
export function loadRenderer(): {
  renderText(text: string): FakeElement[];
  renderInline(text: string): (FakeElement | FakeText)[];
} {
  const context = vm.createContext({
    document: {
      createElement: (tag: string) => new FakeElement(tag),
      createTextNode: (text: string) => new FakeText(text),
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'webview', 'text.js'), 'utf8'), context);
  return {
    // Copied into this realm's arrays, so they compare as arrays built here do.
    renderText: (text) => Array.from(vm.runInContext('renderText', context)(text)),
    renderInline: (text) => Array.from(vm.runInContext('renderInline', context)(text)),
  };
}
