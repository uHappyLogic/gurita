// The inbox of a connected project's Discord category, the `needs-you` channel, importing nothing
// from `vscode`: one message per open wait, mentioning every user on the list of who may act, so the
// channel is empty exactly when nothing waits. It is the one place the bridge notifies anybody.
//
// **What waits** (`inboxWait`) follows the one state a mission shows (`discordStatus.ts`), so the
// inbox and the mission's post never disagree, and a mission has one wait at most:
//
// - **Recommendations standing to be approved**: how many open questions carry a pick, and that they
//   are settled at the machine, with no list of them and no button.
// - **A run that stopped**, while its terminal is open: what stopped and where, as the last-run line
//   says it (`RunFacts.stopped`), that it is settled at the machine, and on one further line the
//   text the runner reports it ended on (`ended_on`). That line is given whole, cut only where the
//   message would pass Discord's 2,000 characters, and left out where the runner reports none. A run
//   the bridge was never told of, one started before the project was connected, is named as the
//   mission's last run.
// - **A task handed to a person**, while its run goes: the task and the way into its session, with
//   the text its headless session ended on, on a further line as a stopped run's is. Reopened on
//   Claude Code it names the session and the session list's link, and the direct link once the
//   remote session's id is known, and it carries **End session**, the one button here, whether or not
//   that id ever comes: its key is the one a click is resolved by (`endSessionKey`,
//   `endSessionButtons`). It is held back while the id is awaited (`HandedTask.awaitsId` in
//   `discordRunFacts.ts`), so one settled meanwhile is never posted, and an id that comes after it
//   was posted is added by an edit. Reopened on Antigravity or Codex it is posted at once, saying
//   that its session waits at the machine, with no button.
//
// No interactive session of a chain is a wait: a mission whose run goes with such a session open has
// nothing here, the way in standing on its post.
//
// **An idea waits in one case alone** (`ideaWait`): a run started on it stopped, none is going, and
// that run's terminal is still open, the state its side-bar row shows a bell in. Its message is the one
// a mission's stopped run gets, naming the idea. Open questions standing in it open no wait.
//
// **A keeping** (`keepInbox`) is handed every wait open now and leaves exactly their messages:
//
// - A wait is posted once and its message remembered by id in the store (`InboxMessage` in
//   `discordStore.ts`), so a window opened again posts none twice. A wait is known by its mission or
//   its idea and its key: the recommendations of a mission, each stopped run by the moment it started, so a
//   second run stopping the same way is a wait of its own and mentions anew, and each task handed
//   over by its run's start and its title.
// - A message whose wait is no longer open is removed, never edited down. One Discord answers is gone
//   already is forgotten, and one whose removal is refused is kept and removed by the next keeping.
// - While its wait is open a message is edited only where what it says changed, such as the count of
//   questions, which notifies no one. A keeping made for **Set up Discord** edits each afresh, which
//   is what finds a message somebody deleted.
// - **What is found gone is made again** through the request layer's repair view: an open wait's
//   message, posted anew, and the channel (`remakeStanding` in `discordStanding.ts`), a post into it
//   answered 404. A message is kept with the channel it stands in, so the keeping that made the
//   channel again goes over the waits once more and posts each in the new one.
//
// The message mentions its users in its text and in `allowed_mentions`, so nothing else in it, an
// `@everyone` in a run's last line included, notifies anyone. While the list names no one the wait is
// posted all the same, silently. Every other refusal is answered for its mission or its idea and
// nothing is remembered as done, so the next keeping sends it again. Its caller runs one keeping at a time
// (`discordLayout.ts`), so no two post one wait twice.

import type { WorkspaceStorage } from './assignmentStores';
import { CUT_MARK } from './discordGoal';
import type { IdeaRefusal, IdeaRun } from './discordIdeaPosts';
import { type DrawnButton, buttonKey } from './discordInteractions';
import { escapeMarkdown } from './discordMarkdown';
import { type PostRefusal, postName } from './discordPosts';
import type { DiscordReply, DiscordRest } from './discordRest';
import type { RunFacts, StoppedRun } from './discordRunFacts';
import { NEEDS_YOU_CHANNEL, remakeStanding } from './discordStanding';
import { type StatusInput, missionWait, pickedWords, stateFacts } from './discordStatus';
import { type InboxMessage, type WaitOwner, forgetInboxMessage, rememberInboxMessage, storedBridgeState } from './discordStore';
import type { ReportedRun, ReportedSession } from './runs';

/** The most characters Discord takes in one message's content. */
export const MESSAGE_LIMIT = 2000;

/** The words opening the line a stopped run ended on, as the runner's report prints it. */
export const ENDED_ON_WORDS = 'Run ended on:';

/** The words opening the line the session of a task handed to a person ended on. */
export const SESSION_ENDED_ON_WORDS = 'Its session ended on:';

/** The name each harness a task runs under is shown by, as the page's assignment line shows it. */
export const HARNESS_NAMES: Readonly<Record<string, string>> = { claude: 'Claude Code', antigravity: 'Antigravity', codex: 'Codex' };

/** Discord's component types a message's button uses, the row and the button in it, and the button's secondary style. */
const COMPONENT = { row: 1, button: 2 } as const;
const SECONDARY_STYLE = 2;

/** The label of the button ending a reopened task's session from Discord. */
export const END_SESSION_LABEL = 'End session';

/** What a click on **End session** is answered with once its request file was written. */
export const END_SESSION_MADE = 'Ending the session: the run goes on as when the session is left at the machine.';

/**
 * The key **End session** carries for the session `session` of `run`, or undefined where the session
 * is no reopened task's, nothing then ending it from outside its terminal: made from the run's
 * mission, the moment it started, and the task's title, so a click resolves against the button only
 * while that session stays open (`endableSessions` in `runs.ts`).
 */
export function endSessionKey(run: Pick<ReportedRun, 'mission' | 'started'>, session: Pick<ReportedSession, 'task'>): string | undefined {
  if (session.task === undefined) {
    return undefined;
  }
  return buttonKey({ mission: run.mission, started: run.started, task: session.task });
}

/**
 * **End session** of each of `sessions`, the reopened tasks' sessions open now as `endableSessions`
 * in `runs.ts` lists them, with the key its message carries (`endSessionKey`), a click calling
 * `request` with the run's mission, its start, and the task's title, which writes that task run's
 * end-session request file (`requestEndSession` in `runs.ts`).
 */
export function endSessionButtons(
  sessions: readonly { run: Pick<ReportedRun, 'mission' | 'started'>; session: Pick<ReportedSession, 'task'> }[],
  request: (mission: string, started: number, task: string) => string | undefined,
): DrawnButton[] {
  return sessions.flatMap(({ run, session }) => {
    const key = endSessionKey(run, session);
    const task = session.task;
    return key === undefined || task === undefined ? [] : [{ key, label: END_SESSION_LABEL, made: END_SESSION_MADE, request: () => request(run.mission, run.started, task) }];
  });
}

/** One wait open now, as its message says it, with the path of the mission or the idea that waits. */
export type InboxWait = WaitOwner & {
  /** What tells this wait from every other of its mission or its idea, the one before it of its kind included. */
  key: string;
  /** What waits and where it is settled, Discord's Markdown in it. */
  text: string;
  /** The line the run ended on, as the runner reports it, with the words opening it; left out where it reports none. */
  endedOn?: { words: string; line: string };
  /** The key of **End session**, the one button its message carries, on a task reopened on Claude Code alone. */
  endSession?: string;
};

/** The wait of the task the going run of `mission`, named `named`, handed to a person, undefined while its message is held back for its session's id. */
function handedWait(mission: string, named: string, { handed, sessions }: RunFacts): InboxWait | undefined {
  if (handed === undefined || handed.awaitsId === true) {
    return undefined;
  }
  const open = sessions.find((each) => each.session.task === handed.title);
  const key = open === undefined ? undefined : endSessionKey({ mission, started: handed.started }, open.session);
  const way = open?.text ?? `Its session on ${HARNESS_NAMES[handed.harness] ?? escapeMarkdown(handed.harness)} waits at the machine, where it is both entered and left.`;
  return {
    mission,
    key: `task ${handed.started} ${handed.title}`,
    text: `${named}: the task **${escapeMarkdown(handed.title)}** was handed to you. ${way}`,
    ...(handed.endedOn === undefined ? {} : { endedOn: { words: SESSION_ENDED_ON_WORDS, line: handed.endedOn } }),
    ...(key === undefined ? {} : { endSession: key }),
  };
}

/** The wait of the last run of `owner`, named `named`, that stopped as `stopped` says, undefined where the bridge was never told of that run. */
function stoppedWait(owner: WaitOwner, named: string, stopped: StoppedRun | undefined): InboxWait {
  return {
    ...owner,
    key: stopped === undefined ? 'stopped' : `stopped ${stopped.started}`,
    text: `${named}: ${stopped?.what ?? 'its last run stopped'}. It is settled at the machine.`,
    ...(stopped?.endedOn === undefined ? {} : { endedOn: { words: ENDED_ON_WORDS, line: stopped.endedOn } }),
  };
}

/** The wait open for the idea titled `title` at `path`, whose run stands as `run` says: its stopped run while that run's terminal is open, undefined in every other state. */
export function ideaWait(idea: { path: string; title: string }, run: IdeaRun): InboxWait | undefined {
  return run.stopped ? stoppedWait({ idea: idea.path }, `**${escapeMarkdown(postName(idea.title, idea.path))}**`, run.facts.stopped) : undefined;
}

/** The wait open for the live mission titled `title` at `path`, read from what its status is composed from, undefined while the inbox holds none for it. */
export function inboxWait(mission: { path: string; title: string }, input: Pick<StatusInput, 'documents' | 'workflow' | 'run' | 'facts'>): InboxWait | undefined {
  const named = `**${escapeMarkdown(postName(mission.title, mission.path))}**`;
  const wait = missionWait(stateFacts(input));
  if (wait === 'task') {
    return handedWait(mission.path, named, input.facts);
  }
  if (wait === 'picks') {
    const { count, words } = pickedWords(input.documents);
    return {
      mission: mission.path,
      key: 'picks',
      text: `${named}: ${words} a pick to be approved. ${count === 1 ? 'It is' : 'They are'} settled at the machine.`,
    };
  }
  if (wait === 'stopped') {
    return stoppedWait({ mission: mission.path }, named, input.facts.stopped);
  }
  return undefined;
}

/** **End session**, carrying the key `key`, as the one row of Discord's components a message holds it in. */
function endSessionRow(key: string): Record<string, unknown> {
  return { type: COMPONENT.row, components: [{ type: COMPONENT.button, style: SECONDARY_STYLE, label: END_SESSION_LABEL, custom_id: key }] };
}

function lengthOf(text: string): number {
  return Array.from(text).length;
}

/** The message of the wait `wait` mentioning `users`: the mentions, what waits, and the line it ended on, cut where the message would pass Discord's limit. */
export function inboxText(users: readonly string[], wait: InboxWait): string {
  const head = [...users.map((user) => `<@${user}>`), wait.text].join(' ');
  if (wait.endedOn === undefined) {
    return head;
  }
  const opening = `${head}\n${wait.endedOn.words} `;
  const room = MESSAGE_LIMIT - lengthOf(opening);
  const whole = escapeMarkdown(wait.endedOn.line);
  if (lengthOf(whole) <= room) {
    return `${opening}${whole}`;
  }
  // Cut before it is escaped, so no mark is left parted from its backslash.
  const characters = Array.from(wait.endedOn.line);
  for (let length = Math.min(characters.length, room); length > 0; length -= 1) {
    const cut = `${escapeMarkdown(characters.slice(0, length).join('').trimEnd())} ${CUT_MARK}`;
    if (lengthOf(cut) <= room) {
      return `${opening}${cut}`;
    }
  }
  return head;
}

/** What one keeping is handed. */
export interface InboxInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  /** Every wait open now, in the order their messages are posted: a message kept for any other is removed. */
  waits: readonly InboxWait[];
  /** Whether the keeping is the one **Set up Discord** makes, which edits every standing message afresh. */
  atSetup?: boolean;
}

/** Whether `message` is the one of the wait `wait`. */
function isOf(message: InboxMessage, wait: InboxWait): boolean {
  return message.mission === wait.mission && message.idea === wait.idea && message.wait === wait.key;
}

/** The mission or the idea `owner` is, and nothing else of what carries it. */
function ownerOf(owner: WaitOwner): WaitOwner {
  return owner.idea === undefined ? { mission: owner.mission } : { idea: owner.idea };
}

/** The mission or the idea `owner` is, as a request's line names it. */
function ownerWords(owner: WaitOwner): string {
  return owner.idea === undefined ? `the mission ${owner.mission}` : `the idea ${owner.idea}`;
}

/** One keeping over every wait, with the channel their messages stand in. */
class Pass {
  readonly refusals: (PostRefusal | IdeaRefusal)[] = [];
  /** Whether the channel was found gone and made again. */
  remade = false;

  constructor(
    private readonly input: InboxInput,
    private channel: string,
    private readonly atSetup: boolean,
  ) {}

  /** Removes the message of every wait no longer open, or standing in another channel, then keeps each open wait's. */
  async run(): Promise<void> {
    for (const message of this.kept()) {
      if (message.channel !== this.channel || !this.input.waits.some((wait) => isOf(message, wait))) {
        await this.remove(message);
      }
    }
    for (const wait of this.input.waits) {
      await this.keep(wait);
    }
  }

  private kept(): InboxMessage[] {
    return storedBridgeState(this.input.workspaceState).inboxMessages ?? [];
  }

  private refuse(owner: WaitOwner, text: string): void {
    this.refusals.push(owner.idea === undefined ? { mission: owner.mission, text } : { idea: owner.idea, text });
  }

  private async remove(message: InboxMessage): Promise<void> {
    const removed = await this.input.rest.remove(`/channels/${message.channel}/messages/${message.id}`, `remove the settled ${NEEDS_YOU_CHANNEL} message of ${ownerWords(message)}`);
    if (removed.ok || removed.refusal.missing) {
      await forgetInboxMessage(this.input.workspaceState, message.id);
    } else {
      this.refuse(message, removed.refusal.text);
    }
  }

  /** The body of the message of `wait` reading `content`: its listed users alone mentioned, and the wait's button, where it has one. */
  private body(wait: InboxWait, content: string, users: readonly string[]): Record<string, unknown> {
    return {
      content,
      allowed_mentions: { parse: [], ...(users.length === 0 ? {} : { users: [...users] }) },
      ...(wait.endSession === undefined ? {} : { components: [endSessionRow(wait.endSession)] }),
    };
  }

  /** Keeps the message of the open wait `wait`, posted where none stands in the channel and posted anew where it is found gone. */
  private async keep(wait: InboxWait): Promise<void> {
    const { rest, workspaceState } = this.input;
    const users = storedBridgeState(workspaceState).actingUsers;
    const content = inboxText(users, wait);
    const message = this.kept().find((each) => each.channel === this.channel && isOf(each, wait));
    if (message === undefined) {
      await this.post(rest, wait, content, users);
      return;
    }
    if (!this.atSetup && message.content === content) {
      return;
    }
    const edited = await rest.edit(`/channels/${message.channel}/messages/${message.id}`, this.body(wait, content, users), `edit the ${NEEDS_YOU_CHANNEL} message of ${ownerWords(wait)}`);
    if (edited.ok) {
      await rememberInboxMessage(workspaceState, { ...message, content });
    } else if (edited.refusal.missing) {
      await forgetInboxMessage(workspaceState, message.id);
      await this.post(rest.forRepair(), wait, content, users);
    } else {
      this.refuse(wait, edited.refusal.text);
      const { content: _, ...undrawn } = message;
      await rememberInboxMessage(workspaceState, undrawn);
    }
  }

  /** Posts the message of `wait` through `rest`, the channel made again first where it is found gone. */
  private async post(rest: DiscordRest, wait: InboxWait, content: string, users: readonly string[]): Promise<void> {
    const { workspaceState } = this.input;
    const send = (layer: DiscordRest): Promise<DiscordReply> =>
      layer.post(`/channels/${this.channel}/messages`, this.body(wait, content, users), `post the ${NEEDS_YOU_CHANNEL} message of ${ownerWords(wait)}`);
    let posted = await send(rest);
    if (!posted.ok && posted.refusal.missing && !this.remade) {
      const channel = await remakeStanding(rest, workspaceState, NEEDS_YOU_CHANNEL);
      if (!channel.ok) {
        this.refuse(wait, channel.text ?? posted.refusal.text);
        return;
      }
      this.channel = channel.id;
      this.remade = true;
      posted = await send(rest.forRepair());
    }
    if (!posted.ok) {
      this.refuse(wait, posted.refusal.text);
      return;
    }
    const id = (posted.data as { id?: unknown } | null | undefined)?.id;
    if (typeof id !== 'string') {
      this.refuse(wait, `Discord gave no ${NEEDS_YOU_CHANNEL} message for ${ownerWords(wait)}.`);
      return;
    }
    await rememberInboxMessage(workspaceState, { ...ownerOf(wait), id, channel: this.channel, wait: wait.key, content });
  }
}

/**
 * Keeps one message per wait of `input` in `needs-you`, as the module's header states, answering
 * with every refusal met that left something undone. A project whose channel is not remembered gets
 * nothing sent.
 */
export async function keepInbox(input: InboxInput): Promise<(PostRefusal | IdeaRefusal)[]> {
  const channel = (): string | undefined => storedBridgeState(input.workspaceState).needsYouChannelId;
  const first = channel();
  if (first === undefined) {
    return [];
  }
  const pass = new Pass(input, first, input.atSetup === true);
  await pass.run();
  const second = channel();
  if (!pass.remade || second === undefined) {
    return pass.refusals;
  }
  // The waits gone over before the channel was found gone have their messages in the old one.
  const again = new Pass(input, second, false);
  await again.run();
  const met = new Set(again.refusals.map((each) => JSON.stringify(each)));
  return [...pass.refusals.filter((each) => !met.has(JSON.stringify(each))), ...again.refusals];
}
