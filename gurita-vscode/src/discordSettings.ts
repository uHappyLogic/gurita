// What the Settings window's Discord section reads from Discord and composes for it, importing
// nothing from `vscode`: the application the bot's token belongs to, read with that token, the
// servers the bot was added to, the authorization link that adds the bot to a server, and the
// category name a project stands on until its owner changes it.
//
// The link is composed from the application's id with exactly the permissions the bridge uses:
// View Channels, Send Messages, Send Messages in Threads, Embed Links, and Manage Channels. Send
// Messages starts a post in a forum, and Send Messages in Threads is what reopening an archived post
// requires. Manage Roles is never among them, since the bridge sets a channel's overwrites only in
// the request that creates it and edits none afterwards, nor is Manage Threads, since the state tags
// are ordinary ones. The permissions are Discord's bit flags, summed as a `bigint`, Send Messages in
// Threads standing past the 32 bits a `number` holds exactly as a flag.
//
// Every read goes out through the bridge's request layer (`DiscordRest`), so a test hands it a
// fake request function returning scripted replies and opens no network connection.

import * as path from 'node:path';
import { DiscordRefusal, DiscordRest, RequestFunction } from './discordRest';
import { CATEGORY_NAME_LIMIT } from './discordStore';

/** Each permission the bot is asked for, by Discord's name, with its bit. */
export const BOT_PERMISSIONS: readonly (readonly [string, bigint])[] = [
  ['View Channels', 1n << 10n],
  ['Send Messages', 1n << 11n],
  ['Send Messages in Threads', 1n << 38n],
  ['Embed Links', 1n << 14n],
  ['Manage Channels', 1n << 4n],
];

/** Manage Roles' bit, which the link never asks for. */
export const MANAGE_ROLES = 1n << 28n;

/** Where Discord's authorization link opens. */
export const AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';

/** The sum of the permissions the bot is asked for, as the link writes it: decimal digits. */
export function botPermissions(): string {
  return BOT_PERMISSIONS.reduce((sum, [, bit]) => sum | bit, 0n).toString();
}

/** The authorization link that adds the application `applicationId`'s bot to a server, asking for exactly the bridge's permissions. */
export function authorizationLink(applicationId: string): string {
  const query = new URLSearchParams({ client_id: applicationId, scope: 'bot', permissions: botPermissions() });
  return `${AUTHORIZE_URL}?${query.toString()}`;
}

/** The application a bot's token belongs to: its id and its name. */
export interface DiscordApplication {
  id: string;
  name: string;
}

/** A server the bot was added to: its id and its name. */
export interface DiscordServer {
  id: string;
  name: string;
}

/** What a read gave: its value, or the refusal naming what was refused. */
export type DiscordRead<T> = { ok: true; value: T } | { ok: false; refusal: DiscordRefusal };

/** The request layer under the bot's token `token`, its request function `request`, the global `fetch` when not given. */
export function restFor(token: string, request?: RequestFunction): DiscordRest {
  return new DiscordRest(request === undefined ? { token } : { token, request });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The refusal of a reply that came back in no form the read takes. */
function unreadable(route: string, what: string): DiscordRefusal {
  return new DiscordRefusal(200, 'GET', route, what, undefined, 'the reply is not in the form Discord gives');
}

const APPLICATION_ROUTE = '/applications/@me';
const SERVERS_ROUTE = '/users/@me/guilds';

/** Reads the application the token `rest` sends belongs to: GET `/applications/@me`. */
export async function readApplication(rest: DiscordRest): Promise<DiscordRead<DiscordApplication>> {
  const what = 'read the application the token belongs to';
  const reply = await rest.read(APPLICATION_ROUTE, what);
  if (!reply.ok) {
    return reply;
  }
  const data = reply.data;
  if (!isRecord(data) || typeof data.id !== 'string' || typeof data.name !== 'string') {
    return { ok: false, refusal: unreadable(APPLICATION_ROUTE, what) };
  }
  return { ok: true, value: { id: data.id, name: data.name } };
}

/** Reads the servers the bot was added to, in the order Discord lists them: GET `/users/@me/guilds`. */
export async function readServers(rest: DiscordRest): Promise<DiscordRead<DiscordServer[]>> {
  const what = 'list the servers the bot was added to';
  const reply = await rest.read(SERVERS_ROUTE, what);
  if (!reply.ok) {
    return reply;
  }
  if (!Array.isArray(reply.data)) {
    return { ok: false, refusal: unreadable(SERVERS_ROUTE, what) };
  }
  const servers: DiscordServer[] = [];
  for (const each of reply.data) {
    if (isRecord(each) && typeof each.id === 'string' && typeof each.name === 'string') {
      servers.push({ id: each.id, name: each.name });
    }
  }
  return { ok: true, value: servers };
}

/**
 * The category name a project stands on until its owner changes it: the name of the project's
 * folder `root`, cut to the 100 characters Discord takes, or undefined when there is no folder.
 */
export function folderCategoryName(root: string | undefined): string | undefined {
  if (root === undefined) {
    return undefined;
  }
  const name = path.basename(root);
  return name.trim() === '' ? undefined : [...name].slice(0, CATEGORY_NAME_LIMIT).join('');
}
