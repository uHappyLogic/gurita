// The window's Discord bridge connection: the one Gateway client a connected project's window holds
// open, under the project's bot's token, so the bot shows online exactly while the bridge is up.
// **Set up Discord** opens it as its last step but one and waits for it to come up or be refused;
// **Disconnect** closes it, the bot going offline; the extension's own disposal closes it with the
// window. Opening it again under the same token while it stands keeps the client as it is, so a
// repeated setup opens no second session, while a token changed since closes the old client and
// opens a new one. The client is the module's alone, read by `bridgeClient`, and its socket comes
// from the client's own default, the editor's global `WebSocket`, so the tests stand a fake in for
// that global and open no network connection. The module imports nothing from `vscode`.
//
// The bridge's state is the state its client last told, `up`, `reconnecting`, or `refused`, and
// none while no client stands or the one standing has told nothing yet; `onBridgeState` tells its
// listeners each change of it, whichever client brings it, at the moment the client's events show
// it, and none when the bridge is closed, so the mission pages (`pane.ts`) draw the connection mark
// from the events and never wait for a re-read.
//
// Each dispatch the standing client receives is relayed to the listeners `onBridgeDispatch` holds,
// whichever client brings it, so the intake of interactions (`discordInteractions.ts`) hears every
// click from the moment the bridge opens, and nothing once it is closed or while none stands.

import { Disposable, GatewayClient, GatewayState } from './discordGateway';

/** How long the setup waits for the connection to come up or be refused before naming the step failed. */
export const CONNECTION_WAIT_MS = 30_000;

/** The Gateway client the bridge holds, and the token it was opened under, while it stands. */
let held: { client: GatewayClient; token: string; watching: Disposable; relaying: Disposable } | undefined;

/** The listeners told each change of the bridge's state. */
const stateListeners = new Set<(state: GatewayState | undefined) => void>();

/** The listeners told each dispatch the standing client receives. */
const dispatchListeners = new Set<(type: string, data: unknown) => void>();

/** The bridge's state as its listeners were last told it. */
let told: GatewayState | undefined;

/** The state the bridge's client last told, or undefined while none stands or it has told nothing yet. */
export function bridgeState(): GatewayState | undefined {
  return held?.client.state;
}

/**
 * Calls the listener with each change of the bridge's state, never twice with the same state in a
 * row: each state its client tells, and undefined once the bridge is closed or replaced.
 */
export function onBridgeState(listener: (state: GatewayState | undefined) => void): Disposable {
  stateListeners.add(listener);
  return { dispose: () => stateListeners.delete(listener) };
}

/** Calls the listener with each dispatch's event name and data the standing client receives, an interaction's among them. */
export function onBridgeDispatch(listener: (type: string, data: unknown) => void): Disposable {
  dispatchListeners.add(listener);
  return { dispose: () => dispatchListeners.delete(listener) };
}

/** Relays one dispatch of the standing client to every listener. */
function relayDispatch(type: string, data: unknown): void {
  for (const listener of [...dispatchListeners]) {
    listener(type, data);
  }
}

/** Tells the listeners the bridge's state as it stands now, when it changed since they were last told. */
function tellState(): void {
  const now = bridgeState();
  if (now === told) {
    return;
  }
  told = now;
  for (const listener of [...stateListeners]) {
    listener(now);
  }
}

/** The Gateway client the bridge holds open, or undefined while none is. */
export function bridgeClient(): GatewayClient | undefined {
  return held?.client;
}

/**
 * Opens the bridge's Gateway connection under `token`: a client already standing under the same
 * token is kept as it is, retrying by itself while it is down, and any other is closed first.
 */
export function openBridge(token: string): GatewayClient {
  if (held !== undefined && held.token === token && held.client.state !== 'refused') {
    held.client.start();
    return held.client;
  }
  closeBridge();
  const client = new GatewayClient({ token });
  held = { client, token, watching: client.onState(tellState), relaying: client.onDispatch(relayDispatch) };
  client.start();
  return client;
}

/** Closes the bridge's Gateway connection, the bot going offline; nothing is done while none stands. */
export function closeBridge(): void {
  const closing = held;
  held = undefined;
  closing?.watching.dispose();
  closing?.relaying.dispose();
  closing?.client.close();
  tellState();
}

/**
 * Waits for `client` to come up or be refused, answering with that state, or with `timeout` when
 * neither is told within `ms`; a client already up or refused answers at once.
 */
export function settled(client: GatewayClient, ms = CONNECTION_WAIT_MS): Promise<Extract<GatewayState, 'up' | 'refused'> | 'timeout'> {
  const now = client.state;
  if (now === 'up' || now === 'refused') {
    return Promise.resolve(now);
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      listening.dispose();
      resolve('timeout');
    }, ms);
    const listening = client.onState((state) => {
      if (state === 'up' || state === 'refused') {
        clearTimeout(timer);
        listening.dispose();
        resolve(state);
      }
    });
  });
}
