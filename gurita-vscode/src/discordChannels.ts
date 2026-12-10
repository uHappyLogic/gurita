// The channel each live mission keeps in a connected project's Discord category, importing nothing
// from `vscode`. While the project is connected, at **Set up Discord** and on every re-read of the
// session's live read, the bridge makes a text channel in the category for each live mission that
// has none, in the order the read lists them:
//
// - Its name is the mission's slug, the name of its directory after `mission_`, and where another
//   live mission of the same read shares that slug, the slug followed by `—` and the mission's
//   scope, as the mission windows' tabs add the scope to a title two live missions share, in the
//   form Discord gives a text channel's name: lowercased, a space or a slash written as `-`, and cut
//   to Discord's 100 characters. The name is given once, when the channel is made, and never again.
// - Its topic is the mission's title and its path, cut to Discord's 1,024 characters.
// - Its id is kept beside the mission's path in the bridge's store (`discordStore.ts`), so the
//   channel is known by its id alone and never by its name: one renamed or moved in Discord is the
//   mission's still, and a mission holding an id is never given a second channel.
//
// Every request creating a channel passes the category's permission overwrites verbatim as they
// stand at that moment, read afresh from the category by its kept id just before, nothing assumed
// about what Discord would start the channel with. A refused request, one over an overwrite outside
// the bot's permissions among them, is answered as a refusal the owner is told of, the overwrites
// never masked or the request retried to get past it, and no id is kept for the mission, so the
// next re-read tries again. A mission that leaves the live read without a finish keeps its channel
// and its id: nothing is removed or forgotten here. A mission that leaves it by its finish has its
// channel removed by the keeping itself (`discordFinished.ts`), handed the finished missions' read,
// before any channel is made or message kept, so no message is drawn into a channel being removed.
//
// `MissionChannelKeeper` runs one keeping at a time: a call made while one runs waits for it and
// then runs once with the latest values, however many calls came meanwhile, so no two runs make a
// channel or post a message for one mission. Handed the live missions' faces, each keeping goes on,
// once the channels are kept, to the goal and status messages pinned in them
// (`discordMessages.ts`), the keeper holding what this window last drew of them. It tells each
// refusal at **Set up Discord** and, on a re-read, only a refusal it has not told for that mission
// since that mission's last keeping met none or the last setup, so a fault standing across re-reads
// is told once rather than on every one. `forget` drops what it last drew of a mission's messages,
// so the next keeping edits them afresh, which is how a message a stale button stood on is redrawn;
// what it knows of whether each mission's recommendations stand, which decides the mention posted
// when they come to stand (`keepPicksMention` in `discordCards.ts`), it holds apart and never forgets.
//
// A live mission's channel the message keeping finds gone, a post into it answered 404, is
// forgotten there and made again by the same keeping, through the request layer's repair view: the
// category read afresh for its overwrites, the channel made with the mission's name and topic, and
// its messages kept into it anew. The category is never made: a category Discord answers is gone
// is a refusal the keeping answers, sorted by the bridge into the deleted category's fault
// (`discordFaults.ts`), and so is any other refusal of the repair.

import type { WorkspaceStorage } from './assignmentStores';
import type { DiscordRest } from './discordRest';
import { TEXT_CHANNEL } from './discordStanding';
import type { PicksMention } from './discordCards';
import { type FinishesInput, keepFinishedMissions } from './discordFinished';
import { DrawnMessages, MissionFace, keepMissionMessages } from './discordMessages';
import { rememberIds, storedBridgeState } from './discordStore';
import type { LiveMission } from './live';

/** What a mission's directory name opens with, the slug following it. */
export const MISSION_PREFIX = 'mission_';
/** What stands between the slug and the scope in a channel's name where two live missions share a slug. */
export const CHANNEL_SCOPE_SEPARATOR = '—';
/** The longest name Discord takes for a channel. */
export const CHANNEL_NAME_LIMIT = 100;
/** The longest topic Discord takes for a text channel. */
export const CHANNEL_TOPIC_LIMIT = 1024;

/** The slug of the mission at `path`: its directory's name after `mission_`, or the whole name where it does not open so. */
export function missionSlug(path: string): string {
  const name = path.replace(/\/+$/, '').split('/').pop() ?? '';
  return name.startsWith(MISSION_PREFIX) ? name.slice(MISSION_PREFIX.length) : name;
}

/** The scope of the mission at `path`, the directory holding its own, `.` for one standing at the root, as the tabs give it. */
export function missionScope(path: string): string {
  const parts = path.replace(/\/+$/, '').split('/');
  return parts.length > 1 ? parts.slice(0, -1).join('/') : '.';
}

/** `text` cut to `limit` characters, counted as code points. */
function cut(text: string, limit: number): string {
  const points = [...text];
  return points.length <= limit ? text : points.slice(0, limit).join('');
}

/** `name` in the form Discord gives a text channel's name: lowercased, each run of spaces or slashes written as `-`, cut to 100 characters. */
export function channelForm(name: string): string {
  return cut(name.toLowerCase().replace(/[\s/]+/g, '-'), CHANNEL_NAME_LIMIT);
}

/**
 * The channel's name of each live mission in `live`, by its path: its slug, and while another live
 * mission carries the same slug, the slug followed by the separator and the mission's scope.
 */
export function missionChannelNames(live: readonly LiveMission[]): Map<string, string> {
  const counts = new Map<string, number>();
  for (const mission of live) {
    const slug = missionSlug(mission.path);
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return new Map(
    live.map((mission) => {
      const slug = missionSlug(mission.path);
      const shared = (counts.get(slug) ?? 0) > 1;
      return [mission.path, channelForm(shared ? `${slug}${CHANNEL_SCOPE_SEPARATOR}${missionScope(mission.path)}` : slug)];
    }),
  );
}

/** The topic of a mission's channel: its title and its path, the title cut where the whole passes Discord's 1,024 characters. */
export function missionChannelTopic(mission: Pick<LiveMission, 'path' | 'title'>): string {
  const tail = ` — ${mission.path}`;
  return `${cut(mission.title, Math.max(0, CHANNEL_TOPIC_LIMIT - [...tail].length))}${tail}`;
}

/** What one keeping is handed: the request layer, the store the ids are kept in, and the live missions read. */
export interface KeepInput {
  rest: DiscordRest;
  workspaceState: WorkspaceStorage;
  live: readonly LiveMission[];
  /** What each live mission's pinned messages draw, in the read's order; while not given, no message is kept. */
  faces?: readonly MissionFace[];
  /** How the finished missions are read and which missions have a run going; while not given, no finish is kept. */
  finishes?: Pick<FinishesInput, 'read' | 'busy'>;
  /** The missions a channel is made for, by path, every live one where left out; the names are still drawn from the whole read. */
  only?: ReadonlySet<string>;
  /** Told the moment a stage thread's rename Discord's window held no room for can be sent (`StageInput.due` in `discordStages.ts`). */
  renameDue?: (at: number) => void;
}

/** A mission whose channel could not be made, with the refusal's line. */
export interface ChannelRefusal {
  mission: string;
  text: string;
}

/** What one keeping did: the channels it made, by mission path and id, and the missions it could not make one for. */
export interface KeepOutcome {
  made: { mission: string; channelId: string }[];
  refused: ChannelRefusal[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Makes a channel in the project's category for each live mission in `input.live` holding none,
 * keeping each made channel's id beside its mission's path at once; a project whose server or
 * category is not remembered gets nothing made. Each creating request carries the category's
 * permission overwrites read afresh just before it, and a refusal is answered, never retried.
 */
export async function keepMissionChannels(input: KeepInput): Promise<KeepOutcome> {
  const outcome: KeepOutcome = { made: [], refused: [] };
  const state = storedBridgeState(input.workspaceState);
  const { serverId, categoryId } = state;
  if (serverId === undefined || categoryId === undefined) {
    return outcome;
  }
  const names = missionChannelNames(input.live);
  for (const mission of input.live) {
    if (
      (input.only !== undefined && !input.only.has(mission.path)) ||
      Object.prototype.hasOwnProperty.call(storedBridgeState(input.workspaceState).missionChannels, mission.path)
    ) {
      continue;
    }
    const category = await input.rest.read(`/channels/${categoryId}`, "read the category's permission overwrites");
    if (!category.ok) {
      outcome.refused.push({ mission: mission.path, text: category.refusal.text });
      continue;
    }
    const overwrites = isRecord(category.data) && Array.isArray(category.data.permission_overwrites) ? category.data.permission_overwrites : [];
    const created = await input.rest.post(
      `/guilds/${serverId}/channels`,
      {
        name: names.get(mission.path),
        type: TEXT_CHANNEL,
        parent_id: categoryId,
        topic: missionChannelTopic(mission),
        permission_overwrites: overwrites,
      },
      `create the channel of the mission ${mission.path}`,
    );
    if (!created.ok) {
      outcome.refused.push({ mission: mission.path, text: created.refusal.text });
      continue;
    }
    const channelId = isRecord(created.data) && typeof created.data.id === 'string' ? created.data.id : undefined;
    if (channelId === undefined) {
      outcome.refused.push({ mission: mission.path, text: `Discord gave no channel for the mission ${mission.path}.` });
      continue;
    }
    await rememberIds(input.workspaceState, { missionChannels: { [mission.path]: channelId } });
    outcome.made.push({ mission: mission.path, channelId });
  }
  return outcome;
}

/**
 * Runs `keepMissionChannels` one keeping at a time and answers with the refusals to tell: every
 * refusal of a keeping made for **Set up Discord**, and of one made for a re-read only those not
 * told for their mission since its channel was last made or the last setup.
 */
export class MissionChannelKeeper {
  private running: Promise<void> | undefined;
  private next: { input: KeepInput; atSetup: boolean; waiting: Promise<ChannelRefusal[]>; settle: (told: ChannelRefusal[]) => void } | undefined;
  /** The refusals last told for each mission, by its path. */
  private readonly told = new Map<string, Set<string>>();
  /** What this window last drew of each mission's pinned messages, by its path. */
  private readonly drawn = new Map<string, DrawnMessages>();
  /** What this window knows of whether each mission's recommendations stand, by its path, which `forget` leaves as it is. */
  private readonly picks = new Map<string, PicksMention>();

  /** Keeps the channels of `input.live`, once any keeping running has ended, answering with the refusals to tell. */
  keep(input: KeepInput, atSetup = false): Promise<ChannelRefusal[]> {
    if (this.running === undefined) {
      return this.start(input, atSetup);
    }
    if (this.next === undefined) {
      let settle: (told: ChannelRefusal[]) => void = () => undefined;
      const waiting = new Promise<ChannelRefusal[]>((resolve) => {
        settle = resolve;
      });
      this.next = { input, atSetup, waiting, settle };
    } else {
      this.next.input = input;
      this.next.atSetup ||= atSetup;
    }
    return this.next.waiting;
  }

  private start(input: KeepInput, atSetup: boolean): Promise<ChannelRefusal[]> {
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

  /**
   * Forgets what this window last drew of the messages of the mission at `mission`, or of every
   * mission's while none is given, so the next keeping edits each of them afresh from its read: the
   * redraw of a message a stale button stood on.
   */
  forget(mission?: string): void {
    if (mission === undefined) {
      this.drawn.clear();
    } else {
      this.drawn.delete(mission);
    }
  }

  private async run(input: KeepInput, atSetup: boolean): Promise<ChannelRefusal[]> {
    if (atSetup) {
      this.told.clear();
    }
    const refused: ChannelRefusal[] = [];
    if (input.finishes !== undefined) {
      const finished = await keepFinishedMissions({
        rest: input.rest,
        workspaceState: input.workspaceState,
        live: input.live.map((mission) => mission.path),
        ...input.finishes,
      });
      refused.push(...finished.refused);
      for (const mission of finished.removed) {
        this.drawn.delete(mission);
        this.picks.delete(mission);
        this.told.delete(mission);
      }
    }
    const outcome = await keepMissionChannels(input);
    refused.push(...outcome.refused);
    const kept = new Set(input.live.map((mission) => mission.path));
    for (const refusal of refused) {
      kept.add(refusal.mission);
    }
    if (input.faces !== undefined) {
      const gone: string[] = [];
      refused.push(
        ...(await keepMissionMessages({
          rest: input.rest,
          workspaceState: input.workspaceState,
          live: input.faces,
          drawn: this.drawn,
          atSetup,
          picks: this.picks,
          gone,
          ...(input.renameDue === undefined ? {} : { renameDue: input.renameDue }),
        })),
      );
      if (gone.length > 0) {
        const only = new Set(gone);
        const repair = input.rest.forRepair();
        const remade = await keepMissionChannels({ ...input, rest: repair, only });
        refused.push(...remade.refused);
        const again = new Set(remade.made.map((each) => each.mission));
        if (again.size > 0) {
          refused.push(
            ...(await keepMissionMessages({
              rest: repair,
              workspaceState: input.workspaceState,
              live: input.faces,
              drawn: this.drawn,
              atSetup,
              picks: this.picks,
              only: again,
              ...(input.renameDue === undefined ? {} : { renameDue: input.renameDue }),
            })),
          );
        }
      }
      for (const mission of Object.keys(storedBridgeState(input.workspaceState).missionChannels)) {
        kept.add(mission);
      }
    }
    const met = new Map<string, Set<string>>();
    for (const refusal of refused) {
      met.set(refusal.mission, (met.get(refusal.mission) ?? new Set()).add(refusal.text));
    }
    const tell = refused.filter((refusal) => atSetup || !(this.told.get(refusal.mission)?.has(refusal.text) ?? false));
    for (const mission of kept) {
      const texts = met.get(mission);
      if (texts === undefined) {
        this.told.delete(mission);
      } else {
        this.told.set(mission, texts);
      }
    }
    return tell;
  }
}
