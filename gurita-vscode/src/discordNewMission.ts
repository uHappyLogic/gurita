// The `new-mission` channel of a connected project, importing nothing from `vscode`: the standing
// channel holding what belongs to no mission, made by **Set up Discord** (`discordSetup.ts`).
//
// - **The standing message.** The channel holds one message of the bridge's, kept while the project
//   is connected, at **Set up Discord** and after every re-read, as the mission channels are
//   (`discordMissions.ts`): a line saying what the channel is for and, while the project is not
//   bootstrapped (`bootstrapOffered` in `bootstrapOffer.ts`), a line saying so and why, as the
//   side-bar view's bootstrap offer row's hover text does. Beneath them stand the controls the
//   side-bar view draws above the mission rows, as buttons, in its order: **Bootstrap the workflow**
//   while its offer stands, then **New mission** and **Define mission**, each named in parentheses
//   with the variant the project remembers for it where its recipe offers more than one. New
//   mission's and Define mission's clicks open the goal's modal (`discordModals.ts`), Define
//   mission's asking for the scope beneath the goal, as the side-bar row's click asks for them; the
//   bootstrap offer asks for nothing. A click runs the side-bar row's own start (`startPageAction`
//   with a `startingRow` action in `pane.ts`), on the variant remembered once per project, so it is
//   refused wherever that row's click would be, in the same words. Each button's key is drawn for
//   the channel's message and the variant selected, so a selection changed since, or a bootstrap
//   offer gone, makes it stale. The message is posted and pinned where none is kept for the channel
//   standing now, its id kept beside that channel's (`rememberNewMissionMessage` in
//   `discordStore.ts`), and otherwise edited in place only where its text or buttons changed since
//   this window last drew it, every kept message edited and pinned afresh at **Set up Discord** and
//   posted anew there where Discord answers it is gone (`keepMessage` in `discordMessages.ts`).
// - **A run's end.** A run of no mission started on a connected project, from this channel or from
//   the machine alike, is handed an end file (`startAction` in `runs.ts`), and the moment it stands
//   the bridge posts one message into this channel naming the control the run was started as and its
//   variant, and saying that it finished or that it stopped, for a chain that stopped with the line it
//   stopped on of all its lines and that line's skill, as the run-end notification says it.
// - **The channel gone.** Where Discord answers the standing message is gone (404), it is posted and
//   pinned anew at any keeping (`keepMessage`), and where a post into the channel is answered 404, the
//   channel is gone: it is made again in the category (`remakeStandingChannel` in
//   `discordSetup.ts`), its new id kept, and the standing message, or the run's end, posted into it.
//
// Every post and edit allows no mention. `NewMissionKeeper` runs one keeping at a time, a call made
// while one runs waiting for it and then running once with the latest values, and tells a refusal
// at **Set up Discord** and otherwise only one not told since the last keeping that met none.

import type { WorkspaceStorage } from './assignmentStores';
import { BOOTSTRAP_REASON } from './bootstrapOffer';
import { buttonRows, fitLabel, variantLabel } from './discordButtons';
import { type ActionButton, buttonKey } from './discordInteractions';
import { escapeMarkdown, keepMessage } from './discordMessages';
import type { DiscordRest } from './discordRest';
import { NEW_MISSION_CHANNEL, remakeStandingChannel } from './discordSetup';
import { rememberNewMissionMessage, storedBridgeState } from './discordStore';
import type { PageAction } from './pane';
import { BUTTON_RECIPES } from './recipes';
import type { NoMissionRun } from './runs';
import { BOOTSTRAP_ROW, STARTING_ROWS, type StartingButton, type StartingOffer } from './startingRows';
import { MISSION_BUTTONS } from './typedValues';

/** The line the standing message opens with, saying what the channel is for. */
export const NEW_MISSION_TEXT =
  '**Start a mission.** New mission discusses your goal with you and then defines the mission; Define mission defines it at once from the goal and the scope you type.';

/** The line the standing message carries while the project is not bootstrapped, saying why. */
export const NOT_BOOTSTRAPPED_TEXT = `This project is not bootstrapped: ${escapeMarkdown(BOOTSTRAP_REASON)} Bootstrap the workflow writes it.`;

/** The controls the standing message draws, in the side-bar view's order: the bootstrap offer, while it stands, then the two that start a mission. */
function drawnRows(bootstrap: boolean): readonly { button: StartingButton; label: string }[] {
  return bootstrap ? [BOOTSTRAP_ROW, ...STARTING_ROWS] : STARTING_ROWS;
}

/**
 * The buttons the standing message draws from `offers`, what each control runs on the variant the
 * project remembers (`readStartingOffers` in `pane.ts`), the bootstrap offer's while `bootstrap`
 * holds: each starting the control's run with no value typed, its modal asking for the values its
 * click asks for, where it asks any, and labelled with the control's name and, where its recipe
 * offers more than one variant, the variant selected.
 */
export function newMissionButtons(offers: Readonly<Record<StartingButton, StartingOffer>>, bootstrap: boolean): ActionButton[] {
  return drawnRows(bootstrap).map((row) => {
    const offer = offers[row.button];
    const variant = offer.state === 'offered' ? offer.variants[offer.selected].name : undefined;
    const action: PageAction = { kind: 'startingRow', button: row.button, values: {} };
    const asks = MISSION_BUTTONS[row.button].typed;
    return {
      key: buttonKey(action, { message: 'new-mission', variant }),
      label: fitLabel(offer.state === 'offered' ? variantLabel(row.label, variant, offer.variants.length) : row.label),
      action,
      ...(asks.length === 0 ? {} : { asks }),
    };
  });
}

/** The standing message's content: what the channel is for and, while `bootstrap` holds, that the project is not bootstrapped. */
export function newMissionContent(bootstrap: boolean): string {
  return bootstrap ? `${NEW_MISSION_TEXT}\n${NOT_BOOTSTRAPPED_TEXT}` : NEW_MISSION_TEXT;
}

/** The standing message drawn with `buttons`: its content, its buttons in rows of five, and no mention allowed. */
export function newMissionBody(buttons: readonly ActionButton[], bootstrap: boolean): Record<string, unknown> {
  return { content: newMissionContent(bootstrap), components: buttonRows(buttons), allowed_mentions: { parse: [] } };
}

/** What one keeping of the standing message is handed: the request layer, the store, and the message drawn. */
export interface NewMissionInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  body: Record<string, unknown>;
}

/**
 * Keeps the standing message drawn as `input.body` in the `new-mission` channel remembered, nothing
 * while none is, `drawn` holding what this window last drew there and updated by the keeping, as the
 * module's header states. Answers with the refusals met, in order.
 */
export async function keepNewMissionMessage(input: NewMissionInput, drawn: { shown?: string }, atSetup: boolean): Promise<string[]> {
  const state = storedBridgeState(input.workspaceState);
  let channel = state.newMissionChannelId;
  if (channel === undefined) {
    return [];
  }
  const shown = JSON.stringify([input.body.content, input.body.components ?? null]);
  const kept = state.newMissionMessage?.channel === channel ? state.newMissionMessage.message : undefined;
  if (kept !== undefined && !atSetup && drawn.shown === shown) {
    return [];
  }
  const refused: string[] = [];
  const what = 'the message of the new-mission channel';
  let outcome = await keepMessage(input.rest, channel, kept, input.body, atSetup, what, refused);
  if (outcome.gone) {
    const remade = await remakeStandingChannel(input.rest, input.workspaceState, NEW_MISSION_CHANNEL);
    if (!remade.ok) {
      if (remade.text !== undefined) {
        refused.push(remade.text);
      }
      delete drawn.shown;
      return refused;
    }
    channel = remade.id;
    outcome = await keepMessage(input.rest.forRepair(), channel, undefined, input.body, atSetup, what, refused);
  }
  if (outcome.id !== undefined && (outcome.id !== kept || channel !== state.newMissionChannelId)) {
    await rememberNewMissionMessage(input.workspaceState, { channel, message: outcome.id });
  }
  if (outcome.shown) {
    drawn.shown = shown;
  } else {
    delete drawn.shown;
  }
  return refused;
}

/** Keeps the standing message one keeping at a time, holding what this window last drew there and the refusals told. */
export class NewMissionKeeper {
  private running: Promise<void> | undefined;
  private next: { input: NewMissionInput; atSetup: boolean; waiting: Promise<string[]>; settle: (told: string[]) => void } | undefined;
  private readonly drawn: { shown?: string } = {};
  private told = new Set<string>();

  /** Keeps the standing message drawn as `input.body`, once any keeping running has ended, answering with the refusals to tell. */
  keep(input: NewMissionInput, atSetup = false): Promise<string[]> {
    if (this.running === undefined) {
      return this.start(input, atSetup);
    }
    if (this.next === undefined) {
      let settle: (told: string[]) => void = () => undefined;
      const waiting = new Promise<string[]>((resolve) => {
        settle = resolve;
      });
      this.next = { input, atSetup, waiting, settle };
    } else {
      this.next.input = input;
      this.next.atSetup ||= atSetup;
    }
    return this.next.waiting;
  }

  /** Forgets what this window last drew of the standing message, so the next keeping edits it afresh: the redraw of a message a stale button stood on. */
  forget(): void {
    delete this.drawn.shown;
  }

  private start(input: NewMissionInput, atSetup: boolean): Promise<string[]> {
    const run = this.run(input, atSetup);
    this.running = run.then(
      () => undefined,
      () => undefined,
    );
    void this.running.then(() => {
      this.running = undefined;
      const queued = this.next;
      this.next = undefined;
      if (queued !== undefined) {
        void this.start(queued.input, queued.atSetup).then(queued.settle, () => queued.settle([]));
      }
    });
    return run;
  }

  private async run(input: NewMissionInput, atSetup: boolean): Promise<string[]> {
    const refused = await keepNewMissionMessage(input, this.drawn, atSetup);
    const tell = atSetup ? refused : refused.filter((text) => !this.told.has(text));
    this.told = new Set(refused);
    return tell;
  }
}

/** The name of the control whose recipe is `recipe`, the side-bar view's, or the recipe's own name for any other. */
export function startingLabel(recipe: string): string {
  return [BOOTSTRAP_ROW, ...STARTING_ROWS].find((row) => BUTTON_RECIPES[row.button] === recipe)?.label ?? recipe;
}

/**
 * The message a run of no mission's end is posted as: the control it was started as, in bold, with
 * its variant in parentheses where known, and that it finished, or that it stopped, for a chain that
 * stopped with the line it stopped on of all its lines and that line's skill.
 */
export function noMissionEndText(run: NoMissionRun): string {
  const name = `**${escapeMarkdown(startingLabel(run.recipe))}**${run.variant === undefined ? '' : ` (${escapeMarkdown(run.variant)})`}`;
  if (run.end.outcome === 'finished') {
    return `${name} finished.`;
  }
  const at =
    run.end.line !== undefined && run.end.total !== undefined
      ? ` at line ${run.end.line} of ${run.end.total}${run.end.skill === undefined ? '' : ` (${escapeMarkdown(run.end.skill)})`}`
      : '';
  return `${name} stopped${at}.`;
}

/**
 * Posts the end of the run of no mission `run` into the `new-mission` channel remembered, no mention
 * allowed, answering with the refusal's line where Discord refused it, and undefined once it was
 * posted or while no channel is remembered.
 */
export async function postNoMissionEnd(rest: DiscordRest, workspaceState: WorkspaceStorage, run: NoMissionRun): Promise<string | undefined> {
  const channel = storedBridgeState(workspaceState).newMissionChannelId;
  if (channel === undefined) {
    return undefined;
  }
  const body = { content: noMissionEndText(run), allowed_mentions: { parse: [] } };
  const what = 'post the end of a run into the new-mission channel';
  const posted = await rest.post(`/channels/${channel}/messages`, body, what);
  if (posted.ok) {
    return undefined;
  }
  if (!posted.refusal.missing) {
    return posted.refusal.text;
  }
  const remade = await remakeStandingChannel(rest, workspaceState, NEW_MISSION_CHANNEL);
  if (!remade.ok) {
    return remade.text;
  }
  const again = await rest.forRepair().post(`/channels/${remade.id}/messages`, body, what);
  return again.ok ? undefined : again.refusal.text;
}
