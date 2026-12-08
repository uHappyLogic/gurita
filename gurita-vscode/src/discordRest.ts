// The Discord bridge's request layer: every read, post, edit, pin, and removal the bridge makes
// over Discord's HTTP API goes out through one `DiscordRest`, under the bot's token, with no
// library. A 429 is waited out for the `retry_after` Discord gives and the same request sent
// again, while any other reply that is not a success, a 403 or a 404 among them, comes back to the
// caller as a refusal naming what was refused, neither retried nor dropped, so the caller decides
// what a missing message or a withdrawn permission means. The request function is a parameter, the
// global `fetch` by default, so the tests hand it a fake that returns scripted replies and open no
// network connection; the wait is a plain `setTimeout`, so `node:test`'s mock timers drive
// `retry_after`. The module imports nothing from `vscode`.
//
// A request layer may be handed a watch, which sees every reply its requests meet, each refusal
// among them whatever the caller then does with it, so the bridge can tell from the refusals it
// meets which fault stands behind them (`discordFaults.ts`). A repair, a request remaking what a refusal showed gone,
// goes out through the layer's repair view (`forRepair`), the same layer under the same token and
// watch whose refusals say they were met by a repair (`DiscordRefusal.repair`).
//
// Every message the bridge posts into a channel or a thread is posted silently, with Discord's
// `SUPPRESS_NOTIFICATIONS` flag, so it shows in the timeline but sends no push or desktop
// notification, unless its `allowed_mentions` names users: a message mentioning the users on the
// list of who may act, the ones that say something waits on them, notifies them as a mention does.
// The flag is set here, on the post itself (`silentBody`), so no caller can post a message that
// notifies by leaving it out. An edit, which notifies no one, carries none, and neither does an
// interaction's answer, seen only by whoever clicked.

/** Where every request goes: API version 10. */
export const API_BASE = 'https://discord.com/api/v10';
/** The user agent Discord asks a bot to send: `DiscordBot (url, version)`. */
export const USER_AGENT = 'DiscordBot (https://github.com/uHappyLogic/gurita, 1)';
/** The wait before sending again when a 429 names no `retry_after` and no `Retry-After` header. */
export const DEFAULT_RETRY_MS = 1000;

/** Discord's message flag that posts a message without a push or desktop notification, `@silent`. */
export const SUPPRESS_NOTIFICATIONS = 1 << 12;

/** The route a message is posted to in a channel or a thread. */
const MESSAGE_ROUTE = /^\/channels\/[^/]+\/messages$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether the message `body` mentions users: its `allowed_mentions` names at least one. */
export function mentionsUsers(body: Record<string, unknown>): boolean {
  const allowed = body.allowed_mentions;
  return isRecord(allowed) && Array.isArray(allowed.users) && allowed.users.length > 0;
}

/**
 * The body a post to `route` is sent with: a message posted into a channel or a thread mentioning no
 * user carries `SUPPRESS_NOTIFICATIONS` beside any flag it holds; every other body is sent as given.
 */
export function silentBody(route: string, body: unknown): unknown {
  if (!MESSAGE_ROUTE.test(route) || !isRecord(body) || mentionsUsers(body)) {
    return body;
  }
  const flags = typeof body.flags === 'number' ? body.flags : 0;
  return { ...body, flags: flags | SUPPRESS_NOTIFICATIONS };
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** What the request function is handed: the part of `fetch`'s `RequestInit` the layer uses. */
export interface DiscordRequestInit {
  method: HttpMethod;
  headers: Record<string, string>;
  body?: string;
}

/** The part of `fetch`'s `Response` the layer reads. */
export interface DiscordResponse {
  status: number;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

export type RequestFunction = (url: string, init: DiscordRequestInit) => Promise<DiscordResponse>;

export interface RestOptions {
  /** The bot's token, sent as `Authorization: Bot <token>` with every request. */
  token: string;
  /** Sends one request, the global `fetch` when not given. */
  request?: RequestFunction;
  /** Where the routes are appended, `API_BASE` when not given. */
  base?: string;
  /** Sees every reply the layer's requests meet, its repair view's included. */
  watch?: RestWatch;
}

/** What sees every reply a request layer meets: `answered` with the refusal for a refusal, with none for a success. */
export interface RestWatch {
  answered(refusal?: DiscordRefusal): void;
}

/** A request Discord did not carry out, or that never reached it, named by what it was to do. */
export class DiscordRefusal {
  constructor(
    /** The HTTP status Discord answered with, 0 when the request never reached it. */
    readonly status: number,
    readonly method: HttpMethod,
    readonly route: string,
    /** What the request was to do, in the caller's words, such as `pin the status message`. */
    readonly what: string,
    /** Discord's JSON error code, such as 10008 for an unknown message, when it gave one. */
    readonly code?: number,
    /** Discord's own message, or the failure's, when there is one. */
    readonly message?: string,
    /** Whether the request was a repair, sent through the layer's repair view (`forRepair`). */
    readonly repair = false,
  ) {}

  /** Whether Discord answered that the bot may not do this: 403. */
  get forbidden(): boolean {
    return this.status === 403;
  }

  /** Whether Discord answered that what the request names does not exist: 404. */
  get missing(): boolean {
    return this.status === 404;
  }

  /** One line naming what was refused and why, such as `Discord refused to pin the status message: 403 Missing Permissions (50013).` */
  get text(): string {
    if (this.status === 0) {
      return `Discord could not be reached to ${this.what}${this.message ? `: ${this.message}` : ''}.`;
    }
    const detail = [this.message, this.code !== undefined ? `(${this.code})` : undefined].filter(Boolean).join(' ');
    return `Discord refused to ${this.what}: ${this.status}${detail ? ` ${detail}` : ''}.`;
  }
}

export type DiscordReply<T = unknown> =
  | { ok: true; status: number; data: T }
  | { ok: false; refusal: DiscordRefusal };

/** The global `fetch` of the editor's own Node. */
export function defaultRequest(url: string, init: DiscordRequestInit): Promise<DiscordResponse> {
  return fetch(url, init) as Promise<DiscordResponse>;
}

function parseJson(text: string): unknown {
  if (text === '') {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** The milliseconds a 429 asks to wait: its body's `retry_after`, else its `Retry-After` header, in seconds. */
export function retryAfterMs(body: unknown, header: string | null): number {
  const fromBody = (body as { retry_after?: unknown } | undefined)?.retry_after;
  const seconds = typeof fromBody === 'number' ? fromBody : header !== null ? Number(header) : NaN;
  return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds * 1000) : DEFAULT_RETRY_MS;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class DiscordRest {
  private readonly token: string;
  private readonly send: RequestFunction;
  private readonly base: string;
  private readonly watch: RestWatch | undefined;
  /** Whether this is a repair view, whose refusals are marked as a repair's. */
  readonly repairing: boolean;

  constructor(options: RestOptions, repairing = false) {
    this.token = options.token;
    this.send = options.request ?? defaultRequest;
    this.base = options.base ?? API_BASE;
    this.watch = options.watch;
    this.repairing = repairing;
  }

  /** The repair view of this layer: the same token, request function, and watch, each refusal it meets marked as a repair's. */
  forRepair(): DiscordRest {
    return this.repairing ? this : new DiscordRest({ token: this.token, request: this.send, base: this.base, watch: this.watch }, true);
  }

  /** Reads what the route names: GET. */
  read<T = unknown>(route: string, what: string): Promise<DiscordReply<T>> {
    return this.request<T>('GET', route, what);
  }

  /** Creates under the route, a message, a channel, a thread, or an interaction's answer: POST, a message mentioning no one posted silently (`silentBody`). */
  post<T = unknown>(route: string, body: unknown, what: string): Promise<DiscordReply<T>> {
    return this.request<T>('POST', route, what, silentBody(route, body));
  }

  /** Edits what the route names in place: PATCH. */
  edit<T = unknown>(route: string, body: unknown, what: string): Promise<DiscordReply<T>> {
    return this.request<T>('PATCH', route, what, body);
  }

  /** Pins a message in its channel: PUT on the channel's pins. */
  pin(channelId: string, messageId: string, what: string): Promise<DiscordReply<undefined>> {
    return this.request<undefined>(
      'PUT',
      `/channels/${encodeURIComponent(channelId)}/messages/pins/${encodeURIComponent(messageId)}`,
      what,
    );
  }

  /** Removes what the route names, a channel with its threads or a message: DELETE. */
  remove<T = unknown>(route: string, what: string): Promise<DiscordReply<T>> {
    return this.request<T>('DELETE', route, what);
  }

  /**
   * Sends one request under the bot's token, waiting out every 429 for its `retry_after` and
   * sending it again, and answers with the reply's data on a success or the refusal otherwise.
   */
  async request<T = unknown>(method: HttpMethod, route: string, what: string, body?: unknown): Promise<DiscordReply<T>> {
    const headers: Record<string, string> = {
      Authorization: `Bot ${this.token}`,
      'User-Agent': USER_AGENT,
    };
    const init: DiscordRequestInit = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const url = `${this.base}${route}`;
    for (;;) {
      let response: DiscordResponse;
      let data: unknown;
      try {
        response = await this.send(url, init);
        data = parseJson(await response.text());
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return this.refused(new DiscordRefusal(0, method, route, what, undefined, message, this.repairing));
      }
      if (response.status === 429) {
        await wait(retryAfterMs(data, response.headers.get('Retry-After')));
        continue;
      }
      if (response.status >= 200 && response.status < 300) {
        this.seen();
        return { ok: true, status: response.status, data: data as T };
      }
      const error = data as { code?: unknown; message?: unknown } | undefined;
      return this.refused(
        new DiscordRefusal(
          response.status,
          method,
          route,
          what,
          typeof error?.code === 'number' ? error.code : undefined,
          typeof error?.message === 'string' ? error.message : undefined,
          this.repairing,
        ),
      );
    }
  }

  /** Answers with the refusal `refusal`, shown to the watch first. */
  private refused(refusal: DiscordRefusal): { ok: false; refusal: DiscordRefusal } {
    this.seen(refusal);
    return { ok: false, refusal };
  }

  /** Shows the watch a reply: the refusal `refusal`, or a success where none is given. */
  private seen(refusal?: DiscordRefusal): void {
    try {
      this.watch?.answered(refusal);
    } catch {
      // A watch that fails changes nothing of the answer.
    }
  }
}
