// The faults behind the refusals the Discord bridge meets, importing nothing from `vscode`. When a
// post or an edit is refused between clicks, the bridge recreates by itself what the refusal shows
// gone, a mission's post, a message of `needs-you`, or a standing channel, but never the category
// (the repairs live where each is kept: `discordPosts.ts`, `discordInbox.ts`,
// `discordFinishedPosts.ts`, and, for the channels, `remakeStanding` in `discordStanding.ts`). What it
// cannot repair is a fault, of four kinds, each told in one VS Code
// notification opening the Settings window's Discord section (`discordMissions.ts`):
//
// - **The bot removed from the server**: a 403, or a 404 on a route of the server itself, met while
//   the server cannot be read either (`GET /guilds/<server>` refused with 403 or 404).
// - **A withdrawn permission**: a 403, or a 404 on a route of the server, while the server reads.
// - **A deleted category**: the category's own read, `GET /channels/<category>`, answered 404, which
//   only a channel's making again sends; the bridge never makes the category again by itself, Set up
//   Discord being the way to.
// - **A repair that is itself refused**: a request sent as a repair (`forRepair` in
//   `discordRest.ts`) refused with anything but a 403 or a 404, a 404 being what makes a repair
//   reach further, from a message to its channel.
//
// `FaultWatch` is the watch every request layer of the bridge's keepings is handed: it
// collects what they meet until it is drained, and `faultsOf` sorts what one drain holds into its
// faults, each with the first refusal met of it. `FaultTeller` says which to tell: a fault not told
// since a drain that met a success and none of it, every fault again at **Set up Discord**, so a
// fault standing across re-reads is told once rather than on every one. The refusals sorted into a
// fault are told by it alone, never again as a refusal met for a mission or an idea. `RefusalTeller` says which
// of those others to tell: one the keeping before did not meet too, every one again at a setup.

import type { IdeaRefusal } from './discordIdeaPosts';
import type { PostRefusal } from './discordPosts';
import type { DiscordRefusal, DiscordRest, RestWatch } from './discordRest';

/** The four faults, in the order they are told. */
export const FAULT_KINDS = ['removed', 'permission', 'category', 'repair'] as const;
export type FaultKind = (typeof FAULT_KINDS)[number];

/** What each fault's notification says it is. */
export const FAULT_WORDS: Record<FaultKind, string> = {
  removed: 'The bot was removed from the Discord server, so Gurita can neither post there nor repair what is gone.',
  permission: 'Discord refused the bot a permission it needs, withdrawn from it or never held, so Gurita cannot post or repair everything there.',
  category: "The project's Discord category was deleted, and Gurita never makes it again by itself, so no channel can be made in it.",
  repair: 'Discord refused a repair, so what a refused request showed gone could not be made again.',
};

/** What each fault's notification ends on: where the check and Set up Discord stand. */
export const FAULT_HELP = "The Discord section of Gurita's Settings holds the check and Set up Discord.";

/** The action each fault's notification carries, opening the Settings window's Discord section. */
export const OPEN_DISCORD_SETTINGS = 'Open Discord settings';

/** One fault, with the first refusal met of it. */
export interface Fault {
  kind: FaultKind;
  refusal: DiscordRefusal;
}

/** The notification telling the fault `fault`: what it is, the first refusal met of it, and where to go. */
export function faultMessage(fault: Fault): string {
  return `${FAULT_WORDS[fault.kind]} ${fault.refusal.text} ${FAULT_HELP}`;
}

/** What one drain of a `FaultWatch` held: the refusals met, in order, and whether any request landed. */
export interface Drained {
  refused: DiscordRefusal[];
  landed: boolean;
}

/** The watch every request layer of the bridge's keepings is handed, collecting what they meet until drained. */
export class FaultWatch implements RestWatch {
  private refused: DiscordRefusal[] = [];
  private landed = false;

  answered(refusal?: DiscordRefusal): void {
    if (refusal === undefined) {
      this.landed = true;
    } else {
      this.refused.push(refusal);
    }
  }

  /** What was met since the last drain, forgotten here. */
  drain(): Drained {
    const drained = { refused: this.refused, landed: this.landed };
    this.refused = [];
    this.landed = false;
    return drained;
  }
}

/** The ids a refusal is sorted by: the server's and the category's, as the bridge's store holds them. */
export interface FaultIds {
  serverId?: string;
  categoryId?: string;
}

/** What `faultsOf` found: each fault met, with its first refusal, and the refusals sorted into a fault, by their line. */
export interface SortedFaults {
  faults: Fault[];
  /** The line of every refusal sorted into a fault, with its fault. */
  texts: Map<string, FaultKind>;
}

/** Whether `refusal` speaks of the server's access: a 403, or a 404 on a route of the server itself. */
function accessRefusal(refusal: DiscordRefusal, ids: FaultIds): boolean {
  return refusal.forbidden || (refusal.missing && ids.serverId !== undefined && refusal.route.startsWith(`/guilds/${ids.serverId}`));
}

/** The fault `refusal` belongs to, the server's access taken as `access`, or undefined where it belongs to none. */
function sortRefusal(refusal: DiscordRefusal, ids: FaultIds, access: FaultKind): FaultKind | undefined {
  if (accessRefusal(refusal, ids)) {
    return access;
  }
  if (refusal.missing && ids.categoryId !== undefined && refusal.method === 'GET' && refusal.route === `/channels/${ids.categoryId}`) {
    return 'category';
  }
  if (refusal.repair && !refusal.missing) {
    return 'repair';
  }
  return undefined;
}

/**
 * Sorts the refusals `refused` into their faults, as the module's header states, reading the server
 * through `rest`, a layer no watch sees, once where any speaks of the server's access, to tell a bot
 * removed from a permission withdrawn.
 */
export async function faultsOf(refused: readonly DiscordRefusal[], ids: FaultIds, rest: DiscordRest): Promise<SortedFaults> {
  let access: FaultKind = 'permission';
  if (ids.serverId !== undefined && refused.some((refusal) => accessRefusal(refusal, ids))) {
    const server = await rest.read(`/guilds/${ids.serverId}`, 'read the server');
    if (!server.ok && (server.refusal.forbidden || server.refusal.missing)) {
      access = 'removed';
    }
  }
  const first = new Map<FaultKind, DiscordRefusal>();
  const texts = new Map<string, FaultKind>();
  for (const refusal of refused) {
    const kind = sortRefusal(refusal, ids, access);
    if (kind === undefined) {
      continue;
    }
    texts.set(refusal.text, kind);
    if (!first.has(kind)) {
      first.set(kind, refusal);
    }
  }
  return { faults: FAULT_KINDS.filter((kind) => first.has(kind)).map((kind) => ({ kind, refusal: first.get(kind) as DiscordRefusal })), texts };
}

/** Says which faults to tell: each once, until a drain that met a success meets none of it, and every one again at a setup. */
export class FaultTeller {
  private readonly told = new Set<FaultKind>();

  /**
   * The faults of `faults`, those met by one drain, to tell now: every one where `atSetup`, else
   * those not told since; a drain that `landed` a request forgets each fault told that it met none of.
   */
  take(faults: readonly Fault[], landed: boolean, atSetup = false): Fault[] {
    const met = new Set(faults.map((fault) => fault.kind));
    if (atSetup) {
      this.told.clear();
    } else if (landed) {
      for (const kind of [...this.told]) {
        if (!met.has(kind)) {
          this.told.delete(kind);
        }
      }
    }
    const tell = faults.filter((fault) => !this.told.has(fault.kind));
    for (const fault of tell) {
      this.told.add(fault.kind);
    }
    return tell;
  }
}

/** Says which refusals sorted into no fault to tell: each once, until a keeping meets it no more, and every one again at a setup. */
export class RefusalTeller {
  private told = new Set<string>();

  /** The refusals of `refused`, all those one keeping met, to tell now, one met twice for a mission or an idea told once. */
  take<Refusal extends PostRefusal | IdeaRefusal>(refused: readonly Refusal[], atSetup = false): Refusal[] {
    const before = atSetup ? new Set<string>() : this.told;
    this.told = new Set();
    const tell: Refusal[] = [];
    for (const refusal of refused) {
      const key = JSON.stringify(refusal);
      if (!this.told.has(key) && !before.has(key)) {
        tell.push(refusal);
      }
      this.told.add(key);
    }
    return tell;
  }
}
