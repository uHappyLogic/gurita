// The window's Discord bridge connection: the one Gateway client a connected project's window holds
// open, under the project's bot's token, so the bot shows online exactly while the bridge is up.
// **Set up Discord** opens it as its last step but one and waits for it to come up or be refused;
// **Disconnect** closes it, the bot going offline; the extension's own disposal closes it with the
// window. Opening it again under the same token while it stands keeps the client as it is, so a
// repeated setup opens no second session, while a token changed since closes the old client and
// opens a new one. The client is the module's alone, read by `bridgeClient`, and its socket comes
// from the client's own default, the editor's global `WebSocket`, so the tests stand a fake in for
// that global and open no network connection. The module imports nothing from `vscode`.

import { GatewayClient, GatewayState } from './discordGateway';

/** How long the setup waits for the connection to come up or be refused before naming the step failed. */
export const CONNECTION_WAIT_MS = 30_000;

/** The Gateway client the bridge holds, and the token it was opened under, while it stands. */
let held: { client: GatewayClient; token: string } | undefined;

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
  held = { client, token };
  client.start();
  return client;
}

/** Closes the bridge's Gateway connection, the bot going offline; nothing is done while none stands. */
export function closeBridge(): void {
  const closing = held;
  held = undefined;
  closing?.client.close();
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
