// Records the listing's demo GIF, `media/demo.gif`, and its four screenshots, `media/sidebar-view.png`,
// `media/mission-page.png`, `media/settings-window.png`, and `media/queue-window.png`, from one real
// VS Code session, never by hand. Run it from the repository root under Node 22 through nvm, after `npm ci` in
// `gurita-vscode/`:
//
//   (source "$HOME/.nvm/nvm.sh" && nvm use 22 && node gurita-vscode/scripts/capture_demo.js)
//
// It needs macOS with VS Code installed under /Applications, `ffmpeg` on `PATH`, and `python3` 3.9
// or later and `git` in /usr/bin. In order, it:
//
// 1. builds the package with `npm run package` and installs the VSIX into a throwaway extensions
//    directory through VS Code's own CLI, so the session runs the extension exactly as packaged;
// 2. seeds a sample project, a fresh git repository holding a copy of the host suite's fixture
//    project, `tests/fixtures/host_project/`, its `fixture.mission_<slug>/` directory renamed to
//    `mission_<slug>/`, as the host suite seeds it, and the sample idea, `scripts/demo_idea.md`, as
//    the `idea.md` of IDEA, committed under the `Idea-review:` subject a review pass uses, so the
//    view holds a mission and a reviewed idea before the journey adds its own;
// 3. writes a stand-in for the harness CLI, a `claude` that runs `scripts/demo_claude.py`, into a
//    directory placed first on the session's `PATH`, which otherwise holds only the system
//    directories, so every run is deterministic and starts no model session, and the harness
//    check reads Claude Code's Gurita copy as installed and up to date;
// 4. launches VS Code on the project with a throwaway profile (its own user data directory and
//    home directory, so neither the person's settings nor their `~/.gurita` files are read), its
//    viewport fixed at 1440 by 900 through the DevTools protocol, which the script also drives
//    the session through, its side bar dragged out to SIDEBAR_WIDTH, and its terminal panel on the
//    left by the profile's `workbench.panel.defaultLocation`, so from left to right stand the
//    activity bar, the Gurita side bar, the terminal, and the idea's or the mission's window. The
//    panel keeps its place between two runs, empty, and first opens with the first run;
// 5. drives the whole journey in that one session on that one project, a drawn pointer moving to
//    each control before it is clicked, in six stops: **New idea**, its text typed in the input
//    panel; **Promote to mission** in the new idea's window; **Review requirements** on the new
//    mission's page; **Answer with this alternative** on the first question's card, with an
//    alternative that is not the recommended one; **Derive and complete tasks**; and **Finish
//    mission**, ending on the finished mission's summary, opened from its row;
// 6. captures a frame of the window throughout, but holds the recording between the stretches it
//    shows (`Session.cut`), a held stretch leaving no frame and taking no time in the GIF: while the
//    new idea's conversation is ended by a line entered in its terminal, through most of the review
//    and the middle of the task run, while a finished run's terminal closes by itself, as
//    `gurita.autoCloseFinishedRuns` closes it, and its notification is closed, and while a still is
//    taken;
// 7. assembles the frames, each held as long as it stood on screen, into one looping GIF with
//    `ffmpeg`, its palette the full 256 colours weighed over whole frames so the small coloured
//    icons keep their colours, refusing a recording longer than MAX_SECONDS or a file over MAX_BYTES;
// 8. saves four full-resolution stills of the window in the same session, the drawn pointer
//    hidden: the side-bar view before the journey starts, once the mission row and the idea's row
//    show; the mission's page once the review has filled `derive tasks` with the questions'
//    alternatives and picks drawn; after the recording, the Settings window, opened from the
//    view's title bar once its harness check has finished; and last the queue's window, opened from
//    there too and its canvas filled as a person fills it (`fillQueue`): the seeded mission's steps up to
//    Finish mission, behind them by a line those of the reviewed idea from its promotion on, saved as a
//    flow so the palette holds one, and beneath them QUEUED_IDEA, `scripts/demo_queued_idea.md`,
//    committed only once every other capture is taken, its review followed by a condition and its
//    promotion. Only then are the two flows started: the queue runs the first action of the mission and
//    that of QUEUED_IDEA at once, against the same stand-in, and the still is taken while both go. The
//    empty terminal panel is hidden for the last three, so each shows its window at the width it has
//    while no run goes; a run the queue starts leaves it hidden.
//
// The GIF and the stills are written only together and only when every step succeeded, and the
// throwaway directory is then removed;
// on a failure the script prints one `Error:` line and leaves that directory in place for
// inspection. A capture is not reproducible byte for byte, so nothing compares the committed GIF
// with a fresh one: re-run the script when the flow it shows changes.
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const EXTENSION_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(EXTENSION_ROOT, '..');
const FIXTURE = path.join(REPO_ROOT, 'tests', 'fixtures', 'host_project');
const FIXTURE_PREFIX = 'fixture.';
const STAND_IN = path.join(__dirname, 'demo_claude.py');
const SAMPLE_IDEA = path.join(__dirname, 'demo_idea.md');
/** The sample idea's path in the seeded project, as the idea skills name one. */
const IDEA = 'ideas/monthly-budgets/';
const SAMPLE_QUEUED_IDEA = path.join(__dirname, 'demo_queued_idea.md');
/** The path of the idea added to the project for the queue's still alone. */
const QUEUED_IDEA = 'ideas/recurring-expenses/';
const VSIX = path.join(EXTENSION_ROOT, 'dist', 'gurita-vscode.vsix');
const OUTPUT = path.join(EXTENSION_ROOT, 'media', 'demo.gif');

/** The four stills, by the moment each is taken, and the file each is written to. */
const STILLS = {
  sidebar: path.join(EXTENSION_ROOT, 'media', 'sidebar-view.png'),
  mission: path.join(EXTENSION_ROOT, 'media', 'mission-page.png'),
  settings: path.join(EXTENSION_ROOT, 'media', 'settings-window.png'),
  queue: path.join(EXTENSION_ROOT, 'media', 'queue-window.png'),
};

/** The largest GIF the script writes, in bytes. */
const MAX_BYTES = 5 * 1024 * 1024;

const VSCODE_APP = '/Applications/Visual Studio Code.app';
const VSCODE_BINARY = path.join(VSCODE_APP, 'Contents', 'MacOS', 'Code');
const VSCODE_CLI = path.join(VSCODE_APP, 'Contents', 'Resources', 'app', 'bin', 'code');
const SYSTEM_PATH = ['/usr/bin', '/bin', '/usr/sbin', '/sbin'];

const VIEWPORT = { width: 1440, height: 900, deviceScaleFactor: 2 };
const GIF_WIDTH = 1024;
const TERMINAL = '.terminal-wrapper .xterm';
const SETTINGS_ACTION = 'Settings';
const QUEUE_ACTION = 'Queue';
/** The side bar's width in CSS pixels, wide enough for every row's description. */
const SIDEBAR_WIDTH = 350;

/** What is typed for the new idea, the words the stand-in's idea is written for. */
const IDEA_TEXT = 'Show how long a savings goal takes at a fixed amount a month, with one short command that stores nothing.';
/** The title the idea, and the mission promoted from it, carries. */
const JOURNEY_TITLE = 'Savings Goals';
/** The question answered by hand on its card, and the alternative it is answered with, not the recommended one. */
const ANSWERED = { question: 'Answer form', alternative: 'Month count' };
/** The name the flow of the normal steps is saved under for the queue's still. */
const FLOW_NAME = 'Idea to finish';
/** The name a condition carries on the queue's canvas. */
const CONDITION = 'Open questions left?';
/** How large the queue's canvas is drawn for its still, the largest at which its four nodes in a row and the line looping round them show whole, and where in it its first node stands, in CSS pixels. */
const CANVAS_ZOOM = 0.75;
const CANVAS_MARGIN = { x: 54, y: 40 };
/** How far beneath one another the canvas's three flows are laid out, room for a line between them, and how far the last is moved in, in the canvas's own pixels. */
const CANVAS_ROW = 220;
const CANVAS_INDENT = 130;
/** The longest the GIF runs, in seconds. */
const MAX_SECONDS = 45;

/**
 * The throwaway profile's settings: no chat, no welcome page, no update or telemetry, a terminal drawn
 * into the DOM, so its text can be read, and the terminal's panel on the left, kept standing between
 * two runs so the page beside it does not change its width at every run's start and end.
 */
const SETTINGS = {
  'chat.disableAIFeatures': true,
  'extensions.autoCheckUpdates': false,
  'extensions.autoUpdate': false,
  'git.autoRepositoryDetection': false,
  'security.workspace.trust.enabled': false,
  'telemetry.telemetryLevel': 'off',
  'terminal.integrated.enablePersistentSessions': false,
  'terminal.integrated.gpuAcceleration': 'off',
  'terminal.integrated.hideOnLastClosed': false,
  'update.mode': 'none',
  'window.restoreWindows': 'none',
  'workbench.colorTheme': 'Default Dark Modern',
  'workbench.enableExperiments': false,
  'workbench.panel.defaultLocation': 'left',
  'workbench.secondarySideBar.defaultVisibility': 'hidden',
  'workbench.startupEditor': 'none',
  'workbench.tips.enabled': false,
};

class Failure extends Error {}

function fail(message) {
  throw new Failure(message);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs `command` to completion with its output shown, failing on a non-zero exit. */
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.error) {
    fail(`${path.basename(command)} could not be started: ${result.error.message}`);
  }
  if (result.status !== 0) {
    fail(`${path.basename(command)} ${args.join(' ')} exited with status ${result.status}`);
  }
}

function checkPrerequisites() {
  if (process.platform !== 'darwin') {
    fail('the capture runs on macOS only');
  }
  for (const file of [VSCODE_BINARY, VSCODE_CLI]) {
    if (!fs.existsSync(file)) {
      fail(`VS Code is not installed where the script looks for it: ${file}`);
    }
  }
  if (!fs.existsSync(path.join(EXTENSION_ROOT, 'node_modules'))) {
    fail('gurita-vscode/node_modules is missing: run npm ci in gurita-vscode/ first');
  }
  const ffmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  if (ffmpeg.error || ffmpeg.status !== 0) {
    fail('ffmpeg is not on PATH');
  }
  const python = spawnSync('/usr/bin/python3', ['-c', 'import sys; sys.exit(sys.version_info < (3, 9))']);
  if (python.error || python.status !== 0) {
    fail('/usr/bin/python3 is missing or older than 3.9');
  }
}

/** Builds the VSIX and installs it into the throwaway extensions directory. */
function buildAndInstall(dirs) {
  const npm = path.join(path.dirname(process.execPath), 'npm');
  const nodePath = `${path.dirname(process.execPath)}:${process.env.PATH ?? ''}`;
  run(npm, ['run', 'package'], { cwd: EXTENSION_ROOT, env: { ...process.env, PATH: nodePath } });
  run(
    VSCODE_CLI,
    [`--user-data-dir=${dirs.profile}`, `--extensions-dir=${dirs.extensions}`, '--install-extension', VSIX],
    { env: { HOME: dirs.home, PATH: SYSTEM_PATH.join(':'), TMPDIR: os.tmpdir() } },
  );
}

/** Runs git with `args` in the sample project. */
function git(dirs, ...args) {
  run('/usr/bin/git', args, { cwd: dirs.project, env: { HOME: dirs.home, PATH: SYSTEM_PATH.join(':') } });
}

/** Writes the document `sample` as the `idea.md` of `idea` in the sample project and commits it under `subject`. */
function commitIdea(dirs, sample, idea, subject) {
  const document = path.join(dirs.project, idea, 'idea.md');
  fs.mkdirSync(path.dirname(document), { recursive: true });
  fs.copyFileSync(sample, document);
  git(dirs, 'add', '--', idea);
  git(dirs, 'commit', '-q', '--no-verify', '-m', `${subject}: ${idea}`);
}

/**
 * Copies the fixture project into a fresh repository, commits it, then commits the sample idea as a
 * review pass does, and returns the mission's path.
 */
function seedProject(dirs) {
  fs.cpSync(FIXTURE, dirs.project, { recursive: true });
  const fixtures = fs.readdirSync(dirs.project).filter((name) => name.startsWith(`${FIXTURE_PREFIX}mission_`));
  if (fixtures.length !== 1) {
    fail(`${FIXTURE} holds ${fixtures.length} fixture missions, not one`);
  }
  const mission = fixtures[0].slice(FIXTURE_PREFIX.length);
  fs.renameSync(path.join(dirs.project, fixtures[0]), path.join(dirs.project, mission));
  git(dirs, 'init', '-q');
  git(dirs, 'config', 'user.name', 'Pocket Ledger');
  git(dirs, 'config', 'user.email', 'demo@example.invalid');
  git(dirs, 'config', 'commit.gpgsign', 'false');
  git(dirs, 'add', '-A');
  git(dirs, 'commit', '-q', '--no-verify', '-m', 'Seed the sample project');
  commitIdea(dirs, SAMPLE_IDEA, IDEA, 'Idea-review');
  return `${mission}/`;
}

function writeStandIn(dirs) {
  const quoted = `'${STAND_IN.replace(/'/g, `'\\''`)}'`;
  const file = path.join(dirs.bin, 'claude');
  fs.writeFileSync(file, `#!/bin/sh\nexec python3 ${quoted} "$@"\n`, { mode: 0o755 });
}

function writeSettings(dirs) {
  const user = path.join(dirs.profile, 'User');
  fs.mkdirSync(user, { recursive: true });
  fs.writeFileSync(path.join(user, 'settings.json'), `${JSON.stringify(SETTINGS, null, 2)}\n`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** One DevTools protocol connection to the browser, its page and frame sessions flattened onto it. */
class Protocol {
  constructor(socket) {
    this.socket = socket;
    this.next = 0;
    this.pending = new Map();
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      const waiter = message.id !== undefined ? this.pending.get(message.id) : undefined;
      if (waiter) {
        this.pending.delete(message.id);
        if (message.error) {
          waiter.reject(new Failure(`${waiter.method}: ${message.error.message}`));
        } else {
          waiter.resolve(message.result);
        }
      }
    });
    socket.addEventListener('close', () => {
      for (const waiter of this.pending.values()) {
        waiter.reject(new Failure('the DevTools connection closed'));
      }
      this.pending.clear();
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', () => reject(new Failure(`cannot connect to ${url}`)), { once: true });
    });
    return new Protocol(socket);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = ++this.next;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  async evaluate(expression, sessionId) {
    const { result, exceptionDetails } = await this.send(
      'Runtime.evaluate',
      { expression, returnByValue: true, awaitPromise: true },
      sessionId,
    );
    if (exceptionDetails) {
      fail(`evaluation failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    }
    return result.value;
  }

  close() {
    this.socket.close();
  }
}

/** Polls `probe` every `pause` ms until it returns a value other than null or undefined, failing after `timeout` ms. */
async function until(what, probe, timeout = 30000, pause = 250) {
  const deadline = Date.now() + timeout;
  for (;;) {
    let value;
    try {
      value = await probe();
    } catch (error) {
      if (!(error instanceof Failure)) {
        throw error;
      }
    }
    if (value !== null && value !== undefined) {
      return value;
    }
    if (Date.now() > deadline) {
      fail(`timed out waiting for ${what}`);
    }
    await sleep(pause);
  }
}

/** The pointer drawn over the workbench, since a screenshot shows no system cursor. */
const CURSOR_SCRIPT = `(() => {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '24');
  svg.setAttribute('height', '24');
  svg.setAttribute('viewBox', '0 0 24 24');
  const arrow = document.createElementNS(ns, 'path');
  arrow.setAttribute('d', 'M3 2 L3 19 L7.5 14.6 L10.6 21.4 L13.8 20 L10.8 13.3 L17 13.3 Z');
  arrow.setAttribute('fill', '#ffffff');
  arrow.setAttribute('stroke', '#000000');
  arrow.setAttribute('stroke-width', '1.4');
  arrow.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(arrow);
  const pointer = document.createElement('div');
  pointer.id = 'gurita-demo-pointer';
  Object.assign(pointer.style, {
    position: 'fixed', left: '-3px', top: '-2px', zIndex: '2147483647', pointerEvents: 'none',
    transform: 'translate(${VIEWPORT.width / 2}px, ${VIEWPORT.height / 2}px)',
    transition: 'transform 550ms ease-in-out',
  });
  pointer.appendChild(svg);
  document.body.appendChild(pointer);
  return true;
})()`;

/** The driven VS Code session: its workbench page, the frames recorded from it, its stills, and the pointer. */
class Session {
  constructor(protocol, pageSession, dirs) {
    this.protocol = protocol;
    this.page = pageSession;
    this.framesDir = dirs.frames;
    this.stillsDir = dirs.stills;
    this.frames = [];
    this.stills = {};
    this.recording = false;
    this.recorder = undefined;
    this.held = false;
    this.heldFor = 0;
    this.inFlight = undefined;
  }

  /** The recording's clock in milliseconds, standing still while the recording is held. */
  now() {
    return Date.now() - this.heldFor;
  }

  evaluate(expression) {
    return this.protocol.evaluate(expression, this.page);
  }

  async screenshot() {
    const { data } = await this.protocol.send('Page.captureScreenshot', { format: 'png' }, this.page);
    return Buffer.from(data, 'base64');
  }

  startRecording() {
    this.recording = true;
    this.recorder = (async () => {
      while (this.recording) {
        if (this.held) {
          await sleep(50);
          continue;
        }
        this.inFlight = this.screenshot();
        const data = await this.inFlight;
        const file = path.join(this.framesDir, `frame-${String(this.frames.length).padStart(5, '0')}.png`);
        fs.writeFileSync(file, data);
        this.frames.push({ file, at: this.now() });
      }
    })();
    // A recording cut off by a failed step rejects once the session closes: stopRecording reports
    // that rejection, and it never ends the script before the step's own `Error:` line is printed.
    this.recorder.catch(() => undefined);
  }

  /**
   * Carries out `work` with the recording held, so nothing of it is a frame and none of its time counts
   * in the GIF: the cut between two recorded stretches. Work held within held work is one cut.
   */
  async cut(work) {
    if (this.held) {
      return work();
    }
    this.held = true;
    await this.inFlight;
    const since = Date.now();
    try {
      return await work();
    } finally {
      this.heldFor += Date.now() - since;
      this.held = false;
    }
  }

  /**
   * Saves one full-resolution still of the window as `name`, the drawn pointer hidden for it, the
   * recording held meanwhile so no frame of the GIF shows the window without its pointer.
   */
  async still(name) {
    await this.cut(async () => {
      await this.evaluate(`document.getElementById('gurita-demo-pointer').style.visibility = 'hidden'`);
      await sleep(150);
      const file = path.join(this.stillsDir, `${name}.png`);
      fs.writeFileSync(file, await this.screenshot());
      this.stills[name] = file;
      await this.evaluate(`document.getElementById('gurita-demo-pointer').style.visibility = 'visible'`);
      await sleep(150);
    });
  }

  async stopRecording() {
    this.recording = false;
    await this.recorder;
    this.frames.push({ file: undefined, at: this.now() });
  }

  async pointTo({ x, y }) {
    await this.evaluate(
      `document.getElementById('gurita-demo-pointer').style.transform = 'translate(${x}px, ${y}px)'`,
    );
    await this.protocol.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, this.page);
    await sleep(700);
  }

  async click(point) {
    await this.pointTo(point);
    const { x, y } = point;
    await this.protocol.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, this.page);
    await this.protocol.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, this.page);
  }

  /** The centre of the first workbench element `selector` matches whose text or label `test` accepts. */
  async centreOf(selector, test) {
    return this.evaluate(`(() => {
      const test = ${test};
      const node = [...document.querySelectorAll(${JSON.stringify(selector)})].find(test);
      if (!node) return null;
      const box = node.getBoundingClientRect();
      if (box.width === 0) return null;
      return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    })()`);
  }
}

/**
 * The first value other than null that `probe`, an expression over `page`, the document of a
 * webview's content frame, and `frame`, that frame's element, gives in any of the extension's
 * webview frames, with the frame's target, or null.
 */
async function probeWebviews(protocol, probe) {
  const { targetInfos } = await protocol.send('Target.getTargets');
  for (const target of targetInfos.filter((each) => each.type === 'iframe' && each.url.includes('extensionId=BusyMinds.gurita-vscode'))) {
    const { sessionId } = await protocol.send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    const value = await protocol.evaluate(`(() => {
      const frame = document.getElementById('active-frame');
      const page = frame?.contentDocument;
      if (!page) return null;
      return ${probe};
    })()`, sessionId);
    await protocol.send('Target.detachFromTarget', { sessionId });
    if (value !== null && value !== undefined) {
      return { value, target };
    }
  }
  return null;
}

/** What `probeWebviews` gives for `probe`, its value alone, or null. */
async function inWebview(protocol, probe) {
  return (await probeWebviews(protocol, probe))?.value ?? null;
}

/**
 * The centre, in workbench coordinates, of the element `find`, an expression over `page`, gives in one
 * of the extension's windows, once it stands still in sight: one outside the window's sight is first
 * scrolled to its middle, as a reader scrolls to it. Fails when no such element shows in time.
 */
async function webviewPoint(protocol, session, what, find, timeout = 30000) {
  let last;
  return until(what, async () => {
    const found = await probeWebviews(protocol, `(() => {
      const node = ${find};
      if (!node) return null;
      const box = node.getBoundingClientRect();
      if (box.width === 0) return null;
      const outer = frame.getBoundingClientRect();
      const seen = box.top >= (page.scrollingElement.scrollTop > 0 ? 60 : 0) && box.bottom <= page.defaultView.innerHeight - 20;
      if (!seen && !page.guritaDemoScrolled) {
        page.guritaDemoScrolled = true;
        setTimeout(() => { page.guritaDemoScrolled = false; }, 1500);
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return { x: outer.x + box.x + box.width / 2, y: outer.y + box.y + box.height / 2, seen };
    })()`);
    if (!found || !found.value.seen) {
      return null;
    }
    const id = new URL(found.target.url).searchParams.get('id');
    const outer = await session.evaluate(`(() => {
      const frame = [...document.querySelectorAll('iframe.webview')].find(
        (node) => new URL(node.src).searchParams.get('id') === ${JSON.stringify(id)});
      if (!frame || getComputedStyle(frame).visibility === 'hidden') return null;
      const box = frame.getBoundingClientRect();
      return box.width === 0 ? null : { x: box.x, y: box.y };
    })()`);
    if (!outer) {
      return null;
    }
    const point = { x: Math.round(outer.x + found.value.x), y: Math.round(outer.y + found.value.y) };
    const still = last !== undefined && last.x === point.x && last.y === point.y;
    last = point;
    return still ? point : null;
  }, timeout, 100);
}

/** An expression over `page` giving its enabled button named `name`, the action's name it shows, or null. */
const actionButton = (name) =>
  `([...page.querySelectorAll('button')].find((node) => !node.disabled && node.querySelector('.recipe-name')?.textContent === ${JSON.stringify(name)}) ?? null)`;

/** The text of the mission page's filled workflow block, read inside its webview frame, or null while a run goes. */
function filledStep(protocol) {
  return inWebview(protocol, `(() => {
    const step = page.querySelector('.workflow .block.next:not(.running)');
    return step ? step.textContent.trim() : null;
  })()`);
}

/** Waits until the mission's page fills the workflow block `step` with no run going. */
function untilFilled(protocol, step, timeout) {
  return until(`the mission's page to fill ${step}`, async () => ((await filledStep(protocol)) === step ? step : null), timeout, 100);
}

/** How many questions on the mission's page show both their alternatives and their pick, the recommended alternative marked, or null when none shows. */
function annotatedQuestions(protocol) {
  return inWebview(protocol, `(() => {
    const cards = [...page.querySelectorAll('article.card')].filter((card) => card.querySelector('.alternative.recommended'));
    return cards.length > 0 ? cards.length : null;
  })()`);
}

/** Types `text` into the input panel's textarea, a few letters at a time, as its page hears a person's typing. */
async function typeIdea(protocol, text) {
  const typed = await inWebview(protocol, `(() => {
    const area = page.querySelector('textarea.input-value');
    if (!area) return null;
    const text = ${JSON.stringify(text)};
    let length = 0;
    const timer = setInterval(() => {
      length = Math.min(length + 2, text.length);
      area.value = text.slice(0, length);
      area.dispatchEvent(new page.defaultView.Event('input'));
      if (length === text.length) clearInterval(timer);
    }, 40);
    return true;
  })()`);
  if (typed === null) {
    fail('the input panel holds no textarea');
  }
  await until('the idea to be typed', () =>
    inWebview(protocol, `(page.querySelector('textarea.input-value')?.value === ${JSON.stringify(text)} ? true : null)`), 30000, 100);
}

/** Waits until the run's terminal shows `text`. */
function untilPrinted(session, text, timeout = 60000) {
  return until(`the terminal to print "${text}"`, () => session.evaluate(`(() => {
    const rows = [...document.querySelectorAll('.terminal-wrapper .xterm-rows > div')].map((row) => row.textContent.replace(/\u00a0/g, ' ').trimEnd());
    return rows.join('').includes(${JSON.stringify(text)}) ? true : null;
  })()`), timeout, 100);
}

/** Waits until no run's terminal stands any longer. */
function untilClosed(session, timeout = 60000) {
  return until('the run to finish and its terminal to close by itself', async () =>
    ((await session.centreOf(TERMINAL, '() => true')) === null ? true : null), timeout, 100);
}

/** Whether the Settings window has drawn its harness check's finished result, or null while it has not. */
function settingsChecked(protocol) {
  return inWebview(protocol, `(() => {
    const harnesses = page.querySelector('.settings .harnesses');
    if (!harnesses || harnesses.querySelector('.checking')) return null;
    return harnesses.querySelectorAll('.harness-status').length > 0 ? true : null;
  })()`);
}

/**
 * Drags the side bar out to SIDEBAR_WIDTH before the recording starts, so the side-bar view's rows
 * show their descriptions whole rather than cut off at the default width. The drag takes hold of the
 * resize handle standing nearest the side bar's right edge, which need not lie on the edge itself,
 * and is made again until the side bar measures that width, failing when it never does.
 */
async function widenSideBar(protocol, session) {
  const mouse = (type, x, y, buttons) =>
    protocol.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 }, session.page);
  await until(`the side bar to be ${SIDEBAR_WIDTH} pixels wide`, async () => {
    const edge = await session.evaluate(`(() => {
      const bar = document.querySelector('.part.sidebar')?.getBoundingClientRect();
      if (!bar || bar.width === 0) return null;
      const middle = bar.y + bar.height / 2;
      const handles = [...document.querySelectorAll('.monaco-sash.vertical:not(.disabled)')]
        .map((node) => node.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.top <= middle && box.bottom >= middle)
        .map((box) => box.x + box.width / 2)
        .sort((one, other) => Math.abs(one - bar.right) - Math.abs(other - bar.right));
      if (handles.length === 0) return null;
      return { x: Math.round(handles[0]), y: Math.round(middle), width: Math.round(bar.width) };
    })()`);
    if (!edge) {
      return null;
    }
    if (Math.abs(edge.width - SIDEBAR_WIDTH) <= 2) {
      return edge.width;
    }
    const to = edge.x + SIDEBAR_WIDTH - edge.width;
    await mouse('mouseMoved', edge.x, edge.y, 0);
    await sleep(400);
    await mouse('mousePressed', edge.x, edge.y, 1);
    for (let step = 1; step <= 10; step += 1) {
      await mouse('mouseMoved', Math.round(edge.x + ((to - edge.x) * step) / 10), edge.y, 1);
      await sleep(30);
    }
    await mouse('mouseReleased', to, edge.y, 0);
    await sleep(500);
    return null;
  });
}

/**
 * Closes every notification standing over the bottom right of the window, held out of the recording,
 * so neither the GIF nor a still shows the page covered.
 */
async function dismissToasts(session) {
  await session.evaluate(`(() => {
    document.querySelectorAll('.notifications-toasts .notification-toast .codicon-notifications-clear').forEach((node) => node.click());
    return true;
  })()`);
  await sleep(300);
}

/** Clicks, without the drawn pointer, the workbench action whose label opens with `label`. */
function clickAction(session, label) {
  return until(`the ${label} action`, () => session.evaluate(`(() => {
    const node = [...document.querySelectorAll('.action-label')].find((each) => (each.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(label)}));
    if (!node) return null;
    node.click();
    return true;
  })()`));
}

/** Waits until the terminal's panel is shown, or hidden, as `shown` says. */
function untilPanel(session, shown) {
  return until(`the panel to be ${shown ? 'shown' : 'hidden'}`, async () =>
    (((await session.centreOf('.part.panel', '() => true')) !== null) === shown ? true : null), 10000, 100);
}

/** Hides the empty panel, held out of the recording, so a still shows its window at the width it has while no run goes. */
async function hidePanel(session) {
  await clickAction(session, 'Toggle Panel');
  await untilPanel(session, false);
}

/** Shows the panel again, held out of the recording, and closes the shell VS Code opens in a panel shown empty. */
async function showEmptyPanel(session) {
  await clickAction(session, 'Toggle Panel');
  await untilPanel(session, true);
  await until('the shell of the panel shown again', () => session.centreOf(TERMINAL, '() => true'));
  await sleep(500);
  await clickAction(session, 'Kill Terminal');
  await untilClosed(session);
  await sleep(500);
}

/** Launches VS Code on the project and returns the child process and its DevTools port. */
async function launch(dirs) {
  const port = await freePort();
  const log = fs.openSync(path.join(dirs.root, 'vscode.log'), 'w');
  const child = spawn(
    VSCODE_BINARY,
    [
      `--user-data-dir=${dirs.profile}`,
      `--extensions-dir=${dirs.extensions}`,
      `--remote-debugging-port=${port}`,
      // The throwaway home holds no login keychain, so a keychain write would wait on a password
      // prompt nobody answers: secrets are kept in memory and the keychain is a mock one instead.
      // Both stand ahead of a known flag, since an unknown one would take the project as its value.
      '--use-inmemory-secretstorage',
      '--use-mock-keychain',
      '--new-window',
      '--skip-welcome',
      '--skip-release-notes',
      '--disable-workspace-trust',
      dirs.project,
    ],
    {
      cwd: dirs.project,
      stdio: ['ignore', log, log],
      env: {
        HOME: dirs.home,
        PATH: [dirs.bin, ...SYSTEM_PATH].join(':'),
        SHELL: '/bin/sh',
        TMPDIR: os.tmpdir(),
        USER: os.userInfo().username,
        LANG: 'en_US.UTF-8',
        // A run still going as the session closes would write its bytecode into the home already removed.
        PYTHONDONTWRITEBYTECODE: '1',
        VSCODE_CLI: '1',
      },
    },
  );
  return { child, port };
}

/**
 * Drives the journey's six stops in the one session, the recording held between the stretches it
 * shows: from **New idea** to the finished mission's summary.
 */
async function recordJourney(protocol, session, rowTitled) {
  const press = async (name) => session.click(await webviewPoint(protocol, session, `the ${name} button`, actionButton(name)));
  const control = (text) => `([...page.querySelectorAll('button')].find((node) => node.textContent === ${JSON.stringify(text)}) ?? null)`;

  // New idea: the idea typed in the input panel, the session opening it, and its window opening beside it.
  await sleep(500);
  await session.click(await rowTitled('New idea'));
  await webviewPoint(protocol, session, 'the input panel', `page.querySelector('textarea.input-value')`);
  await typeIdea(protocol, IDEA_TEXT);
  await session.click(await webviewPoint(protocol, session, "the input panel's Run button", control('Run')));
  await untilPrinted(session, 'Opened at');
  await webviewPoint(protocol, session, "the idea's window", actionButton('Promote to mission'));
  await sleep(1000);
  await session.cut(async () => {
    // The person ends the conversation, which nothing of the journey shows.
    const terminal = await session.centreOf(TERMINAL, '() => true');
    await session.click(terminal);
    for (const type of ['keyDown', 'keyUp']) {
      await protocol.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }, session.page);
    }
    await untilClosed(session);
    await dismissToasts(session);
  });

  // Promote to mission: the mission's window opens by itself.
  await press('Promote to mission');
  await webviewPoint(protocol, session, "the new mission's window", `page.querySelector('.workflow')`);
  await session.cut(async () => {
    await untilClosed(session);
    await dismissToasts(session);
  });
  await sleep(1200);

  // Review requirements: the run's opening, its last line starting, and the questions it leaves.
  await press('Review requirements');
  await untilPrinted(session, 'Exploring the scope');
  await sleep(700);
  await session.cut(() => untilPrinted(session, 'Weighing'));
  await sleep(600);
  await session.cut(async () => {
    await untilClosed(session);
    await until("the questions' alternatives and picks on the mission's page", () => annotatedQuestions(protocol));
    // The run's last commit clears the notice of an uncommitted change with the re-read it brings.
    await until("the page's notices to clear", () => inWebview(protocol, `(page.querySelector('article.card') && !page.body.textContent.includes('holds an uncommitted change') ? true : null)`));
    await dismissToasts(session);
    await hidePanel(session);
    await sleep(500);
    await session.still('mission');
    await showEmptyPanel(session);
  });
  await sleep(1000);

  // Answer with this alternative, on one question's card.
  await session.click(await webviewPoint(protocol, session, `the alternative ${ANSWERED.alternative} of ${ANSWERED.question}`, `([...page.querySelectorAll('article.card')]
    .filter((card) => card.getAttribute('aria-label') === ${JSON.stringify(ANSWERED.question)})
    .flatMap((card) => [...card.querySelectorAll('.alternative')])
    .find((node) => node.querySelector('h6')?.textContent === ${JSON.stringify(ANSWERED.alternative)})
    ?.querySelector('button:not(:disabled)') ?? null)`));
  await untilPrinted(session, 'Answer recorded.');
  await until('the answered question to leave the page', () =>
    inWebview(protocol, `(page.querySelector('article.card') && !page.querySelector('article.card[aria-label=${JSON.stringify(ANSWERED.question)}]') ? true : null)`), 30000, 100);
  await sleep(700);
  await session.cut(async () => {
    await untilClosed(session);
    await dismissToasts(session);
  });

  // Derive and complete tasks: the picks recorded and the tasks derived, then the last task completed.
  await press('Derive and complete tasks');
  await untilPrinted(session, 'Tasks derived.');
  await sleep(500);
  await session.cut(() => untilPrinted(session, 'Document The Savings Command', 120000));
  await untilFilled(protocol, 'finish', 60000);
  await session.cut(async () => {
    await untilClosed(session);
    await dismissToasts(session);
  });
  await sleep(700);

  // Finish mission, then its summary, read from the Finished missions row.
  await press('Finish mission');
  await untilPrinted(session, 'Mission finished.');
  await session.cut(async () => {
    await untilClosed(session);
    await dismissToasts(session);
  });
  await sleep(500);
  await session.click(await rowTitled('Finished missions'));
  await session.click(await rowTitled(JOURNEY_TITLE));
  await until("the finished mission's summary", () => inWebview(protocol, `(page.body.textContent.includes('Summary') ? true : null)`), 30000, 100);
  await session.cut(() => dismissToasts(session));
  await sleep(2500);
}

/** Picks the entry labelled `label` in the QuickPick asking `asked`, its list narrowed to that label first. */
async function pickEntry(protocol, session, asked, label) {
  await until(`the QuickPick asking "${asked}"`, () => session.evaluate(`(() => {
    const input = document.querySelector('.quick-input-widget:not([style*="display: none"]) .quick-input-box input');
    if (!input || input.placeholder !== ${JSON.stringify(asked)}) return null;
    input.focus();
    return true;
  })()`), 30000, 100);
  await protocol.send('Input.insertText', { text: label }, session.page);
  await sleep(200);
  await session.click(await until(`the entry ${label} of the QuickPick asking "${asked}"`, () =>
    session.centreOf('.quick-input-widget .monaco-list-row', `(node) => (node.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(label)})`), 30000, 100));
}

/** An expression over `page` giving the canvas's node of the action `name` of the mission or the idea titled `title`, or undefined. */
const canvasNode = (title, name) => `[...page.querySelectorAll('.canvas-node')].find((node) =>
  node.querySelector('.canvas-node-title').textContent === ${JSON.stringify(title)} && node.querySelector('.canvas-node-name').textContent === ${JSON.stringify(name)})`;

/** Drags with the left button from the point `from` to the point `to`, the drawn pointer going along. */
async function drag(protocol, session, from, to) {
  const mouse = (type, { x, y }) =>
    protocol.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 }, session.page);
  await session.pointTo(from);
  await mouse('mousePressed', from);
  for (let step = 1; step <= 10; step += 1) {
    await mouse('mouseMoved', { x: Math.round(from.x + ((to.x - from.x) * step) / 10), y: Math.round(from.y + ((to.y - from.y) * step) / 10) });
    await sleep(30);
  }
  await mouse('mouseReleased', to);
  await session.pointTo(to);
}

/** Types `text` into the input box titled `title` and confirms it with Enter. */
async function typeEntry(protocol, session, title, text) {
  await until(`the input box titled "${title}"`, () => session.evaluate(`(() => {
    const widget = document.querySelector('.quick-input-widget:not([style*="display: none"])');
    const input = widget?.querySelector('.quick-input-box input');
    if (!input || widget.querySelector('.quick-input-title')?.textContent !== ${JSON.stringify(title)}) return null;
    input.focus();
    return true;
  })()`), 30000, 100);
  await protocol.send('Input.insertText', { text }, session.page);
  await sleep(300);
  for (const type of ['keyDown', 'keyUp']) {
    await protocol.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }, session.page);
  }
}

/**
 * Zooms the canvas, holding the one `node` at its origin, out to CANVAS_ZOOM and pans it until that node
 * stands at CANVAS_MARGIN of the canvas, so that every node laid out after it stands in sight.
 */
async function fitCanvas(protocol, session, node) {
  const wheel = (at, deltaX, deltaY, modifiers = 0) =>
    protocol.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...at, deltaX, deltaY, modifiers }, session.page);
  await until('the canvas to be zoomed out and panned', async () => {
    const at = await webviewPoint(protocol, session, 'the first node of the canvas', node);
    const now = await inWebview(protocol, `(() => {
      const box = (${node}).getBoundingClientRect();
      const frame = page.querySelector('.canvas').getBoundingClientRect();
      return { zoom: box.width / (${node}).offsetWidth, x: box.x - frame.x, y: box.y - frame.y };
    })()`);
    if (!now) {
      return null;
    }
    if (Math.abs(now.zoom - CANVAS_ZOOM) > 0.005) {
      // With Ctrl held the page zooms by a two-hundredth of the turn, of which it takes 50 at most.
      await wheel(at, 0, Math.max(-50, Math.min(50, -200 * Math.log(CANVAS_ZOOM / now.zoom))), 2);
    } else if (Math.abs(now.x - CANVAS_MARGIN.x) > 1.5 || Math.abs(now.y - CANVAS_MARGIN.y) > 1.5) {
      await wheel(at, now.x - CANVAS_MARGIN.x, now.y - CANVAS_MARGIN.y);
    } else {
      return true;
    }
    await sleep(300);
    return null;
  }, 30000, 100);
}

/**
 * Fills the open queue's canvas for its still, as a person fills it, and starts what it holds. Three flows
 * are laid out by **Add an action** and the `+` of each node: that of `mission`, by its title, from Review
 * requirements on; that of `idea`, from its promotion to the finish of its mission, saved under FLOW_NAME for
 * the palette and joined behind the first by a line; and that of `alone`, whose promotion follows its review
 * only where a condition finds no open question left. Nothing runs while they are laid out: both are started
 * last, so that the runs still go as the still is taken. Returns once the first action of `mission` and
 * that of `alone` run, every other one waits, and no node is selected or pointed at.
 */
async function fillQueue(protocol, session, { mission, idea, alone }) {
  const press = async (what, find) => session.click(await webviewPoint(protocol, session, what, `(${find} ?? null)`));
  const head = (what, className) => press(`the ${what} button`, `page.querySelector('button.${className}:not([aria-disabled])')`);
  const control = (title, name, what, selector) => press(`${what} of ${name} of ${title}`, `${canvasNode(title, name)}?.querySelector(${JSON.stringify(selector)})`);
  const stands = (title, name) => webviewPoint(protocol, session, `the node ${name} of ${title}`, `(${canvasNode(title, name)} ?? null)`);
  const begin = async (title, name) => {
    await head('Add an action', 'queue-add');
    await pickEntry(protocol, session, 'The mission or the idea to add an action for', title);
    await pickEntry(protocol, session, 'The action to add', name);
    await stands(title, name);
  };
  const follow = async (title, behind, name, exit = '') => {
    await control(title, behind, 'the +', `[data-asks="addBehind"]${exit}`);
    await pickEntry(protocol, session, 'The action to add', name);
    await stands(title, name);
  };
  /** Drags the node to `place` on the canvas, counted from the first node, which stands at its origin. */
  const move = async (title, name, place) => {
    const from = await stands(title, name);
    const now = await inWebview(protocol, `(() => {
      const [, x, y] = /translate\\((.+)px, (.+)px\\)/.exec((${canvasNode(title, name)}).style.transform);
      return { x: Number(x), y: Number(y) };
    })()`);
    await drag(protocol, session, from, { x: Math.round(from.x + (place.x - now.x) * CANVAS_ZOOM), y: Math.round(from.y + (place.y - now.y) * CANVAS_ZOOM) });
  };

  await begin(mission, 'Review requirements');
  await fitCanvas(protocol, session, canvasNode(mission, 'Review requirements'));
  await follow(mission, 'Review requirements', 'Derive and complete tasks');
  await follow(mission, 'Derive and complete tasks', 'Finish mission');

  await begin(idea, 'Promote to mission');
  await move(idea, 'Promote to mission', { x: 0, y: CANVAS_ROW });
  await follow(idea, 'Promote to mission', 'Review requirements');
  await follow(idea, 'Review requirements', 'Derive and complete tasks');
  await follow(idea, 'Derive and complete tasks', 'Finish mission');
  await control(idea, 'Finish mission', 'the box', '[data-asks="markNode"]');
  await head('Mark all', 'queue-mark-all');
  await head('Save as flow', 'queue-save-flow');
  await typeEntry(protocol, session, 'Save as a Flow', FLOW_NAME);
  await webviewPoint(protocol, session, `the saved flow ${FLOW_NAME} in the palette`, `page.querySelector('.canvas-flow')`);
  await head('Unmark all', 'queue-unmark-all');
  await drag(protocol, session,
    await webviewPoint(protocol, session, `the exit of Finish mission of ${mission}`, `(${canvasNode(mission, 'Finish mission')}?.querySelector('.canvas-exit') ?? null)`),
    await stands(idea, 'Promote to mission'));

  await begin(alone, 'Review idea');
  await move(alone, 'Review idea', { x: CANVAS_INDENT, y: 2 * CANVAS_ROW });
  await follow(alone, 'Review idea', CONDITION);
  await follow(alone, CONDITION, 'Promote to mission', '[data-outcome="no"]');

  await dismissToasts(session);
  await control(mission, 'Review requirements', 'Start flow', '[data-asks="startFlow"]');
  await control(alone, 'Review idea', 'Start flow', '[data-asks="startFlow"]');
  // A click on the empty canvas leaves no node selected and none pointed at, so none is dimmed.
  const { x, y } = await stands(alone, 'Review idea');
  await session.click({ x, y: Math.round(y + CANVAS_ROW * CANVAS_ZOOM) });
  const wanted = [
    [mission, 'Review requirements', 'Running'], [mission, 'Derive and complete tasks', 'Waiting'], [mission, 'Finish mission', 'Waiting'],
    [idea, 'Promote to mission', 'Waiting'], [idea, 'Review requirements', 'Waiting'], [idea, 'Derive and complete tasks', 'Waiting'], [idea, 'Finish mission', 'Waiting'],
    [alone, 'Review idea', 'Running'], [alone, CONDITION, 'Waiting'], [alone, 'Promote to mission', 'Waiting'],
  ].map((each) => each.join(' | ')).sort().join('\n');
  await until("the queue's canvas to show two runs going, all else waiting, and eight lines", () => inWebview(protocol, `(() => {
    const nodes = [...page.querySelectorAll('.canvas-node')].map((node) =>
      ['title', 'name', 'state'].map((line) => node.querySelector('.canvas-node-' + line).textContent).join(' | '));
    return nodes.sort().join('\\n') === ${JSON.stringify(wanted)} && page.querySelectorAll('.canvas-line').length === 8
      && !page.querySelector('.canvas .dimmed, .canvas-node.selected, .canvas-node.marked') ? true : null;
  })()`), 10000, 100);
}

async function drive(dirs, port, mission) {
  const version = await until('VS Code to accept DevTools connections', async () => {
    try {
      return await (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(5000) })).json();
    } catch {
      return null;
    }
  }, 60000);
  const protocol = await Protocol.connect(version.webSocketDebuggerUrl);
  try {
    const page = await until('the workbench page', async () => {
      const { targetInfos } = await protocol.send('Target.getTargets');
      return targetInfos.find((target) => target.type === 'page' && target.url.includes('workbench.html')) ?? null;
    });
    const { sessionId } = await protocol.send('Target.attachToTarget', { targetId: page.targetId, flatten: true });
    await protocol.send('Emulation.setDeviceMetricsOverride', { ...VIEWPORT, mobile: false }, sessionId);
    const session = new Session(protocol, sessionId, dirs);

    // The window counts as focused whatever stands in front of it, as it is for a person working in it.
    await protocol.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const activity = await until('the Gurita activity-bar entry', () =>
      session.centreOf('.activitybar .action-item', '(node) => node.querySelector("a")?.getAttribute("aria-label") === "Gurita"'),
    );
    await widenSideBar(protocol, session);
    await session.evaluate(CURSOR_SCRIPT);
    await session.click(activity);
    const titleOf = (...file) => fs.readFileSync(path.join(dirs.project, ...file), 'utf8').split('\n')[0].replace(/^# /, '');
    const rowTitled = (title) => until(`the row ${title} in the side-bar view`, () =>
      session.centreOf('.part.sidebar .monaco-list-row', `(node) => (node.getAttribute('aria-label') ?? '').startsWith(${JSON.stringify(title)})`));
    await rowTitled(titleOf(mission, 'requirements.md'));
    await rowTitled(titleOf(IDEA, 'idea.md'));
    await sleep(1500);
    await session.still('sidebar');

    session.startRecording();
    await recordJourney(protocol, session, rowTitled);
    await session.stopRecording();
    if (session.frames.length < 10) {
      fail(`only ${session.frames.length - 1} frames were captured`);
    }

    await hidePanel(session);
    const titleAction = (label) => until(`the ${label} action in the side-bar view's title bar`, () =>
      session.centreOf('.part.sidebar .action-label', `(node) => node.getAttribute('aria-label') === ${JSON.stringify(label)}`),
    );
    await session.click(await titleAction(SETTINGS_ACTION));
    await until("the Settings window's finished harness check", () => settingsChecked(protocol), 60000);
    await sleep(1500);
    await session.still('settings');

    // The idea joins the project only here, so no other capture shows it, and the queue comes last,
    // since what it starts goes on until the session is closed on it.
    commitIdea(dirs, SAMPLE_QUEUED_IDEA, QUEUED_IDEA, 'Idea-opening');
    const alone = titleOf(QUEUED_IDEA, 'idea.md');
    await rowTitled(alone);
    await session.click(await titleAction(QUEUE_ACTION));
    await fillQueue(protocol, session, { mission: titleOf(mission, 'requirements.md'), idea: titleOf(IDEA, 'idea.md'), alone });
    await dismissToasts(session);
    await session.still('queue');
    return { frames: session.frames, stills: session.stills };
  } finally {
    await protocol.send('Browser.close').catch(() => undefined);
    protocol.close();
  }
}

/**
 * Assembles the frames into one looping GIF, each frame held until the next was taken. The palette
 * is the full 256 colours, weighed over whole frames (`stats_mode=full`): with 128 colours, or weighed
 * over the changed pixels alone, the few pixels of the mission's and the idea's tinted icons get no
 * colour of their own and come out grey.
 */
function assemble(frames, dirs) {
  const lines = ['ffconcat version 1.0'];
  for (let index = 0; index < frames.length - 1; index += 1) {
    const seconds = Math.max(frames[index + 1].at - frames[index].at, 20) / 1000;
    lines.push(`file '${frames[index].file}'`, `duration ${seconds.toFixed(3)}`);
  }
  lines.push(`file '${frames[frames.length - 2].file}'`);
  const list = path.join(dirs.root, 'frames.ffconcat');
  fs.writeFileSync(list, `${lines.join('\n')}\n`);
  const gif = path.join(dirs.root, 'demo.gif');
  run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'concat', '-safe', '0', '-i', list,
    '-vf', `scale=${GIF_WIDTH}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`,
    '-fps_mode', 'vfr', '-loop', '0',
    gif,
  ]);
  return gif;
}

/** Checks that `file` is a PNG of the viewport's full resolution. */
function checkStill(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.subarray(0, 8).toString('latin1') !== '\x89PNG\r\n\x1a\n') {
    fail(`${file} does not open with a PNG signature`);
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  const expected = [VIEWPORT.width * VIEWPORT.deviceScaleFactor, VIEWPORT.height * VIEWPORT.deviceScaleFactor];
  if (width !== expected[0] || height !== expected[1]) {
    fail(`${file} is ${width} by ${height}, not ${expected[0]} by ${expected[1]}`);
  }
}

/** The length of the recording in seconds, the held stretches left out. */
function lengthOf(frames) {
  return (frames[frames.length - 1].at - frames[0].at) / 1000;
}

function checkGif(file, seconds) {
  if (seconds > MAX_SECONDS) {
    fail(`the GIF runs ${seconds.toFixed(1)} seconds, over the bound of ${MAX_SECONDS}`);
  }
  const bytes = fs.readFileSync(file);
  const signature = bytes.subarray(0, 6).toString('latin1');
  if (signature !== 'GIF89a' && signature !== 'GIF87a') {
    fail(`${file} does not open with a GIF signature`);
  }
  if (bytes.length > MAX_BYTES) {
    fail(`the GIF is ${bytes.length} bytes, over the bound of ${MAX_BYTES}`);
  }
  return bytes.length;
}

async function main() {
  checkPrerequisites();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gurita-demo-'));
  const dirs = {
    root,
    home: path.join(root, 'home'),
    profile: path.join(root, 'profile'),
    extensions: path.join(root, 'extensions'),
    bin: path.join(root, 'bin'),
    project: path.join(root, 'project'),
    frames: path.join(root, 'frames'),
    stills: path.join(root, 'stills'),
  };
  for (const dir of [dirs.home, dirs.profile, dirs.extensions, dirs.bin, dirs.frames, dirs.stills]) {
    fs.mkdirSync(dir, { recursive: true });
  }
  let child;
  try {
    buildAndInstall(dirs);
    const mission = seedProject(dirs);
    writeStandIn(dirs);
    writeSettings(dirs);
    const launched = await launch(dirs);
    child = launched.child;
    const { frames, stills } = await drive(dirs, launched.port, mission);
    await sleep(1000);
    const gif = assemble(frames, dirs);
    const seconds = lengthOf(frames);
    const size = checkGif(gif, seconds);
    for (const name of Object.keys(STILLS)) {
      if (stills[name] === undefined) {
        fail(`the ${name} still was not taken`);
      }
      checkStill(stills[name]);
    }
    fs.copyFileSync(gif, OUTPUT);
    for (const [name, output] of Object.entries(STILLS)) {
      fs.copyFileSync(stills[name], output);
    }
    // The queue's two runs outlive the session by a moment and may still write as this begins.
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
    process.stdout.write(`Wrote ${path.relative(REPO_ROOT, OUTPUT)}: ${frames.length - 1} frames, ${seconds.toFixed(1)} seconds, ${size} bytes.\n`);
    for (const output of Object.values(STILLS)) {
      process.stdout.write(`Wrote ${path.relative(REPO_ROOT, output)}.\n`);
    }
  } catch (error) {
    process.stderr.write(`Error: ${error instanceof Failure ? error.message : error.stack}\n`);
    process.stderr.write(`The throwaway directory is left at ${root}\n`);
    process.exitCode = 1;
  } finally {
    if (child && child.exitCode === null) {
      child.kill();
    }
  }
}

main();
