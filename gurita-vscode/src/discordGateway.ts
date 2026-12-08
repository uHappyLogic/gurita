// The Discord bridge's Gateway client: the one WebSocket a connected project's bot holds open to
// Discord, written against the editor's built-in `WebSocket` with no library. The client writes
// the Gateway's hello, identify, heartbeat, resume, and reconnect itself, identifies with the
// bot's presence set online, so the bot shows online for exactly as long as the connection
// stands, and tells its listeners each change among three states: `up` (the session is ready or
// resumed), `reconnecting` (the network is gone or the Gateway closed or asked for a new
// connection, and the client is retrying by itself), and `refused` (Discord rejected the token or
// the bot's access, which needs the person, so the client stops retrying). The socket factory is a
// parameter, the global `WebSocket` by default, so the tests hand it a fake socket and open no
// network connection; every wait is a plain `setTimeout` or `setInterval`, so `node:test`'s mock
// timers drive the heartbeat and the reconnect delays. The module imports nothing from `vscode`.

/** Where a new Gateway session is opened: API version 10, JSON frames. */
export const GATEWAY_URL = 'wss://gateway.discord.gg/?v=10&encoding=json';
/** The query a resume URL Discord hands out in READY is opened with. */
export const GATEWAY_QUERY = '?v=10&encoding=json';
/** The intents identified with when none is given: `GUILDS` alone, no privileged intent. */
export const DEFAULT_INTENTS = 1;

/** The Gateway's opcodes the client sends or reads. */
export const OP = {
  dispatch: 0,
  heartbeat: 1,
  identify: 2,
  resume: 6,
  reconnect: 7,
  invalidSession: 9,
  hello: 10,
  heartbeatAck: 11,
} as const;

/**
 * The close codes after which Discord asks for no reconnect: 4004 a token it rejected, 4014 an
 * intent the bot is not allowed, and the shard, version, and intent codes no retry can change.
 */
export const REFUSING_CLOSE_CODES: ReadonlySet<number> = new Set([4004, 4010, 4011, 4012, 4013, 4014]);
/** The close codes after which the session cannot be resumed and a fresh identify is sent. */
export const NEW_SESSION_CLOSE_CODES: ReadonlySet<number> = new Set([4007, 4009]);
/** The code the client closes with when it means to resume: anything but 1000 and 1001 keeps the session. */
export const RESUMING_CLOSE_CODE = 4000;
/** The code the client closes with when it is told to stop: the session ends and the bot goes offline. */
export const ENDING_CLOSE_CODE = 1000;
/** The first wait before reconnecting after the socket closed, doubled on each further failure. */
export const FIRST_RETRY_MS = 1000;
/** The longest wait between two attempts to reconnect. */
export const LONGEST_RETRY_MS = 60_000;

export type GatewayState = 'up' | 'reconnecting' | 'refused';

/** The part of the browser-compatible `WebSocket` the client uses. */
export interface GatewaySocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number; reason?: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export type SocketFactory = (url: string) => GatewaySocket;

export interface GatewayOptions {
  /** The bot's token, sent in identify and resume. */
  token: string;
  /** The Gateway intents identified with, `DEFAULT_INTENTS` when not given. */
  intents?: number;
  /** Opens a socket to a URL, the global `WebSocket` when not given. */
  socketFactory?: SocketFactory;
  /** Where a new session is opened, `GATEWAY_URL` when not given. */
  url?: string;
  /** A number in [0, 1), `Math.random` when not given: the heartbeat's first jitter and the invalid-session wait. */
  random?: () => number;
}

export interface Disposable {
  dispose(): void;
}

interface GatewayPayload {
  op: number;
  d?: unknown;
  s?: number | null;
  t?: string | null;
}

/** The global `WebSocket` of the editor's own Node, opened on the given URL. */
export function defaultSocketFactory(url: string): GatewaySocket {
  return new WebSocket(url) as unknown as GatewaySocket;
}

/** The wait before the attempt that follows `failures` failed ones: 1 s, 2 s, 4 s, ... up to a minute. */
export function retryDelay(failures: number): number {
  return Math.min(FIRST_RETRY_MS * 2 ** Math.max(0, failures), LONGEST_RETRY_MS);
}

function decode(data: unknown): string | undefined {
  if (typeof data === 'string') {
    return data;
  }
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    return new TextDecoder().decode(data as ArrayBuffer);
  }
  return undefined;
}

function parse(data: unknown): GatewayPayload | undefined {
  const text = decode(data);
  if (text === undefined) {
    return undefined;
  }
  try {
    const payload = JSON.parse(text) as unknown;
    if (payload && typeof payload === 'object' && typeof (payload as GatewayPayload).op === 'number') {
      return payload as GatewayPayload;
    }
  } catch {
    // A frame that is not JSON is not a Gateway payload, and the client reads past it.
  }
  return undefined;
}

export class GatewayClient {
  private readonly token: string;
  private readonly intents: number;
  private readonly socketFactory: SocketFactory;
  private readonly url: string;
  private readonly random: () => number;

  private socket: GatewaySocket | undefined;
  private running = false;
  private current: GatewayState | undefined;
  private sessionId: string | undefined;
  private resumeUrl: string | undefined;
  private sequence: number | null = null;
  private acked = true;
  private failures = 0;
  private heartbeatFirst: ReturnType<typeof setTimeout> | undefined;
  private heartbeatEvery: ReturnType<typeof setInterval> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private readonly stateListeners = new Set<(state: GatewayState) => void>();
  private readonly dispatchListeners = new Set<(type: string, data: unknown) => void>();

  constructor(options: GatewayOptions) {
    this.token = options.token;
    this.intents = options.intents ?? DEFAULT_INTENTS;
    this.socketFactory = options.socketFactory ?? defaultSocketFactory;
    this.url = options.url ?? GATEWAY_URL;
    this.random = options.random ?? Math.random;
  }

  /** The state the listeners were last told, `undefined` before the first and after `close`. */
  get state(): GatewayState | undefined {
    return this.current;
  }

  /** Whether the client holds a ready or resumed session, the bot showing online. */
  get connected(): boolean {
    return this.current === 'up';
  }

  /** Calls the listener with each change of state, never twice with the same state in a row. */
  onState(listener: (state: GatewayState) => void): Disposable {
    this.stateListeners.add(listener);
    return { dispose: () => this.stateListeners.delete(listener) };
  }

  /** Calls the listener with each dispatch's event name and data, READY and RESUMED among them. */
  onDispatch(listener: (type: string, data: unknown) => void): Disposable {
    this.dispatchListeners.add(listener);
    return { dispose: () => this.dispatchListeners.delete(listener) };
  }

  /** Opens a new session. A client already running, or refused and not yet closed, is left as it is. */
  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.failures = 0;
    this.forgetSession();
    this.open();
  }

  /** Ends the session and stops retrying: the bot goes offline and no listener is told anything. */
  close(): void {
    this.running = false;
    this.clearRetry();
    this.drop(ENDING_CLOSE_CODE);
    this.forgetSession();
    this.current = undefined;
  }

  private open(): void {
    this.clearRetry();
    const resuming = this.sessionId !== undefined && this.resumeUrl !== undefined;
    const url = resuming ? `${this.resumeUrl}${GATEWAY_QUERY}` : this.url;
    let socket: GatewaySocket;
    try {
      socket = this.socketFactory(url);
    } catch {
      this.lost();
      return;
    }
    this.socket = socket;
    this.acked = true;
    socket.onmessage = (event) => {
      if (this.socket === socket) {
        this.receive(event.data);
      }
    };
    socket.onclose = (event) => {
      if (this.socket === socket) {
        this.closed(event.code);
      }
    };
    socket.onerror = () => {
      // The close that follows an error carries what the client acts on.
    };
    socket.onopen = () => {
      // The Gateway speaks first, with Hello.
    };
  }

  private receive(data: unknown): void {
    const payload = parse(data);
    if (!payload) {
      return;
    }
    if (typeof payload.s === 'number') {
      this.sequence = payload.s;
    }
    switch (payload.op) {
      case OP.hello:
        this.hello(payload.d);
        break;
      case OP.heartbeatAck:
        this.acked = true;
        break;
      case OP.heartbeat:
        this.beat();
        break;
      case OP.reconnect:
        this.reconnect();
        break;
      case OP.invalidSession:
        this.invalidSession(payload.d === true);
        break;
      case OP.dispatch:
        this.dispatch(payload.t, payload.d);
        break;
      default:
        break;
    }
  }

  private hello(data: unknown): void {
    const interval = (data as { heartbeat_interval?: unknown } | undefined)?.heartbeat_interval;
    if (typeof interval === 'number' && interval > 0) {
      this.stopHeartbeat();
      this.heartbeatFirst = setTimeout(() => {
        this.heartbeatFirst = undefined;
        this.beat();
        this.heartbeatEvery = setInterval(() => this.pulse(), interval);
      }, Math.floor(interval * this.random()));
    }
    if (this.sessionId !== undefined && this.resumeUrl !== undefined) {
      this.send({ op: OP.resume, d: { token: this.token, session_id: this.sessionId, seq: this.sequence } });
    } else {
      this.send({
        op: OP.identify,
        d: {
          token: this.token,
          intents: this.intents,
          properties: { os: process.platform, browser: 'gurita-vscode', device: 'gurita-vscode' },
          presence: { status: 'online', since: null, activities: [], afk: false },
        },
      });
    }
  }

  /** A beat on the interval: a beat whose ACK never came means the connection is a zombie. */
  private pulse(): void {
    if (!this.acked) {
      this.reconnect();
      return;
    }
    this.beat();
  }

  private beat(): void {
    this.acked = false;
    this.send({ op: OP.heartbeat, d: this.sequence });
  }

  private dispatch(type: string | null | undefined, data: unknown): void {
    if (typeof type !== 'string') {
      return;
    }
    if (type === 'READY') {
      const ready = data as { session_id?: unknown; resume_gateway_url?: unknown } | undefined;
      this.sessionId = typeof ready?.session_id === 'string' ? ready.session_id : undefined;
      this.resumeUrl = typeof ready?.resume_gateway_url === 'string' ? ready.resume_gateway_url : undefined;
      this.failures = 0;
      this.tell('up');
    } else if (type === 'RESUMED') {
      this.failures = 0;
      this.tell('up');
    }
    for (const listener of [...this.dispatchListeners]) {
      listener(type, data);
    }
  }

  /** Reconnect asked for by the Gateway, or a zombie connection: resume at once on a new socket. */
  private reconnect(): void {
    this.drop(RESUMING_CLOSE_CODE);
    this.tell('reconnecting');
    this.open();
  }

  /** Invalid Session: resume where Discord says the session may be resumed, else identify afresh, after 1 to 5 s. */
  private invalidSession(resumable: boolean): void {
    this.drop(resumable ? RESUMING_CLOSE_CODE : ENDING_CLOSE_CODE);
    if (!resumable) {
      this.forgetSession();
    }
    this.tell('reconnecting');
    this.schedule(1000 + Math.floor(this.random() * 4000));
  }

  private closed(code: number): void {
    this.detach();
    if (REFUSING_CLOSE_CODES.has(code)) {
      this.running = false;
      this.forgetSession();
      this.tell('refused');
      return;
    }
    if (NEW_SESSION_CLOSE_CODES.has(code)) {
      this.forgetSession();
    }
    this.lost();
  }

  /** The socket is gone without a word from the Gateway: retry after a wait that grows with each failure. */
  private lost(): void {
    this.socket = undefined;
    this.tell('reconnecting');
    this.schedule(retryDelay(this.failures));
    this.failures += 1;
  }

  private schedule(delay: number): void {
    this.clearRetry();
    this.retry = setTimeout(() => {
      this.retry = undefined;
      if (this.running) {
        this.open();
      }
    }, delay);
  }

  private send(payload: GatewayPayload): void {
    try {
      this.socket?.send(JSON.stringify(payload));
    } catch {
      // A send on a socket that is closing is lost with it, and its close brings the retry.
    }
  }

  private tell(state: GatewayState): void {
    if (this.current === state) {
      return;
    }
    this.current = state;
    for (const listener of [...this.stateListeners]) {
      listener(state);
    }
  }

  /** Detaches the current socket so nothing it fires later is read, and closes it with the code. */
  private drop(code: number): void {
    const socket = this.socket;
    this.detach();
    if (!socket) {
      return;
    }
    try {
      socket.close(code);
    } catch {
      // A socket that is already closed has nothing more to close.
    }
  }

  private detach(): void {
    this.stopHeartbeat();
    const socket = this.socket;
    this.socket = undefined;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
    }
  }

  private forgetSession(): void {
    this.sessionId = undefined;
    this.resumeUrl = undefined;
    this.sequence = null;
  }

  private stopHeartbeat(): void {
    if (this.heartbeatFirst !== undefined) {
      clearTimeout(this.heartbeatFirst);
      this.heartbeatFirst = undefined;
    }
    if (this.heartbeatEvery !== undefined) {
      clearInterval(this.heartbeatEvery);
      this.heartbeatEvery = undefined;
    }
  }

  private clearRetry(): void {
    if (this.retry !== undefined) {
      clearTimeout(this.retry);
      this.retry = undefined;
    }
  }
}
