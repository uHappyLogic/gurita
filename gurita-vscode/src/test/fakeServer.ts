// One Discord server as the bridge's tests script it: its category, its forums with their posts, and
// its text channels with their messages, answering each route the bridge sends and 404 for what is
// gone. Every request is recorded with its body, and `assertNoOldLayout` pins that none of them is
// one of the layout the forums replaced. No network connection is opened.

import * as assert from 'node:assert';
import type { DiscordRequestInit, DiscordResponse } from '../discordRest';

const API = 'https://discord.com/api/v10';
export const SERVER_ID = '1300000000000000004';
export const BOT_ID = '1100000000000000001';
const BOT_ROLE_ID = '1300000000000000099';
const CATEGORY = 4;
const FORUM = 15;

export interface Sent {
  method: string;
  route: string;
  body?: any;
}

/** A post of a forum, its first message the one the bridge writes to. */
export interface FakePost {
  id: string;
  forum: string;
  name: string;
  tags: string[];
  message: any;
}

type Reply = { status: number; body: unknown };

const UNKNOWN_CHANNEL: Reply = { status: 404, body: { message: 'Unknown Channel', code: 10003 } };
const UNKNOWN_MESSAGE: Reply = { status: 404, body: { message: 'Unknown Message', code: 10008 } };

export class FakeServer {
  readonly sent: Sent[] = [];
  readonly channels = new Map<string, any>();
  readonly posts = new Map<string, FakePost>();
  /** The messages of each text channel, by the channel's id and then their own. */
  readonly messages = new Map<string, Map<string, any>>();
  botInServer = true;
  /** The reply a test scripts for a request, the model's own where it gives none. */
  script: (sent: Sent) => Reply | undefined = () => undefined;
  // Ids carry the moment they were made, as Discord's do, so a post's day is today.
  private next = BigInt(Date.now() - 1_420_070_400_000) << 22n;

  /** The category and its four standing channels made as Set up Discord makes them, with the ids it remembers. */
  setUp(): { categoryId: string; activeMissionsChannelId: string; needsYouChannelId: string; finishedMissionsChannelId: string; developmentIdeasChannelId: string; stateTags: Record<string, string>; ideaTags: Record<string, string> } {
    const make = (name: string, type: number, parent: string | null, tags: string[] = []): string =>
      this.make({ name, type, parent_id: parent, permission_overwrites: [], available_tags: tags.map((tag) => ({ name: tag })) }).id;
    const categoryId = make('Gurita', CATEGORY, null);
    const states = ['waiting', 'running', 'stopped', 'idle', 'absent'];
    const activeMissionsChannelId = make('active-missions', FORUM, categoryId, states);
    const needsYouChannelId = make('needs-you', 0, categoryId);
    const finishedMissionsChannelId = make('finished-missions', FORUM, categoryId);
    const developmentIdeasChannelId = make('development-ideas', FORUM, categoryId, ['open-questions', 'no-open-question', 'handed-over']);
    const tagsOf = (forum: string): Record<string, string> =>
      Object.fromEntries((this.channels.get(forum).available_tags as { id: string; name: string }[]).map((tag) => [tag.name, tag.id]));
    return {
      categoryId,
      activeMissionsChannelId,
      needsYouChannelId,
      finishedMissionsChannelId,
      developmentIdeasChannelId,
      stateTags: tagsOf(activeMissionsChannelId),
      ideaTags: tagsOf(developmentIdeasChannelId),
    };
  }

  /** The requests sent since the last take. */
  take(): Sent[] {
    return this.sent.splice(0);
  }

  /** The channel named `name`, the first made of them. */
  named(name: string): any {
    const found = [...this.channels.values()].find((each) => each.name === name);
    assert.ok(found !== undefined, `the channel ${name} stands`);
    return found;
  }

  /** The posts standing in the forum named `name`. */
  postsIn(name: string): FakePost[] {
    const forum = this.named(name).id;
    return [...this.posts.values()].filter((each) => each.forum === forum);
  }

  /** The messages standing in `needs-you`, oldest first. */
  inbox(): any[] {
    return [...(this.messages.get(this.named('needs-you').id)?.values() ?? [])];
  }

  /** Asserts no request recorded is one of the old layout's: a mission's channel, a pin, a message's thread, or a card. */
  assertNoOldLayout(requests: readonly Sent[] = this.sent): void {
    for (const { method, route, body } of requests) {
      const told = `${method} ${route}`;
      assert.doesNotMatch(route, /\/pins(?:\/|$)/, `no message is pinned: ${told}`);
      assert.doesNotMatch(route, /\/messages\/[0-9]+\/threads$/, `no thread is started from a message: ${told}`);
      if (method === 'POST' && route === `/guilds/${SERVER_ID}/channels` && body.type !== CATEGORY) {
        assert.ok(['active-missions', 'needs-you', 'finished-missions', 'development-ideas'].includes(body.name), `no channel is made for a mission: ${body.name}`);
      }
      const posted = /^\/channels\/([0-9]+)\/messages$/.exec(route)?.[1];
      if (method === 'POST' && posted !== undefined) {
        assert.strictEqual(this.channels.get(posted)?.name ?? 'needs-you', 'needs-you', `no message, a card among them, is posted outside needs-you: ${told}`);
      }
      const message = body?.message ?? (/\/messages(?:\/|$)/.test(route) ? body : undefined);
      const buttons = ((message?.components ?? []) as { components?: { label?: string }[] }[]).flatMap((row) => row.components ?? []);
      assert.deepStrictEqual(buttons.filter((each) => each.label !== 'End session'), [], `no button but End session is drawn: ${told}`);
    }
  }

  readonly request = async (url: string, init: DiscordRequestInit): Promise<DiscordResponse> => {
    assert.ok(url.startsWith(API), `only Discord's API is reached, not ${url}`);
    const body = init.body === undefined ? undefined : JSON.parse(init.body);
    const reply = this.handle(init.method, url.slice(API.length), body);
    return { status: reply.status, headers: { get: () => null }, text: () => Promise.resolve(reply.body === undefined ? '' : JSON.stringify(reply.body)) };
  };

  /** Records one request and answers it. */
  handle(method: string, route: string, body?: any): Reply {
    const sent: Sent = { method, route, ...(body === undefined ? {} : { body }) };
    this.sent.push(sent);
    return this.script(sent) ?? this.answer(sent);
  }

  /** Makes a channel as `body` says, in no category unless it names one, answering with it. */
  make(body: any): any {
    const made = { guild_id: SERVER_ID, parent_id: null, ...body, id: this.id() };
    made.available_tags = (body.available_tags ?? []).map((tag: any) => ({ ...tag, id: this.id() }));
    this.channels.set(made.id, made);
    if (made.type === 0) {
      this.messages.set(made.id, new Map());
    }
    return made;
  }

  private id(): string {
    return (this.next++).toString();
  }

  private answer({ method, route, body }: Sent): Reply {
    if (method === 'POST' && route.startsWith('/interactions/')) {
      return { status: 204, body: undefined };
    }
    if (method === 'GET' && route === '/applications/@me') {
      return { status: 200, body: { id: BOT_ID, name: 'Gurita bridge', bot_public: false, bot: { id: BOT_ID } } };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}/members/${BOT_ID}`) {
      return this.botInServer ? { status: 200, body: { roles: [BOT_ROLE_ID] } } : { status: 404, body: { message: 'Unknown Guild', code: 10004 } };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}/roles`) {
      return { status: 200, body: [{ id: SERVER_ID, permissions: '0' }, { id: BOT_ROLE_ID, permissions: '274877926416' }] };
    }
    if (method === 'GET' && route === `/guilds/${SERVER_ID}`) {
      return { status: 200, body: { id: SERVER_ID, name: 'Server' } };
    }
    if (route === `/guilds/${SERVER_ID}/channels`) {
      return method === 'GET' ? { status: 200, body: [...this.channels.values()] } : { status: 201, body: this.make(body) };
    }
    const named = /^\/channels\/([0-9]+)(?:\/(threads|messages)(?:\/([0-9]+))?)?$/.exec(route);
    assert.ok(named !== null, `a request the bridge never sends: ${method} ${route}`);
    const [, id, what, message] = named;
    if (method === 'GET' && what === undefined) {
      return this.channels.has(id) ? { status: 200, body: this.channels.get(id) } : UNKNOWN_CHANNEL;
    }
    if (method === 'DELETE' && what === undefined && this.channels.has(id)) {
      // A channel goes with every post and message standing in it.
      const gone = this.channels.get(id);
      this.channels.delete(id);
      this.messages.delete(id);
      for (const post of [...this.posts.values()].filter((each) => each.forum === id)) {
        this.posts.delete(post.id);
      }
      return { status: 200, body: gone };
    }
    if (method === 'POST' && what === 'threads') {
      if (this.channels.get(id)?.type !== FORUM) {
        return UNKNOWN_CHANNEL;
      }
      const post: FakePost = { id: this.id(), forum: id, name: body.name, tags: body.applied_tags ?? [], message: body.message };
      this.posts.set(post.id, post);
      return { status: 201, body: { id: post.id } };
    }
    const post = this.posts.get(id);
    if (post !== undefined && this.channels.has(post.forum)) {
      if (method === 'DELETE' && what === undefined) {
        this.posts.delete(id);
        return { status: 200, body: { id } };
      }
      assert.strictEqual(method, 'PATCH', `a post is only tagged, edited, and removed: ${method} ${route}`);
      if (what === undefined) {
        post.tags = body.applied_tags ?? post.tags;
        return { status: 200, body: { id } };
      }
      assert.strictEqual(message, id, "only a post's first message is written to");
      post.message = { ...post.message, ...body };
      return { status: 200, body: { id } };
    }
    const messages = this.channels.has(id) ? this.messages.get(id) : undefined;
    if (messages === undefined) {
      return UNKNOWN_CHANNEL;
    }
    if (method === 'POST' && what === 'messages' && message === undefined) {
      const made = this.id();
      messages.set(made, body);
      return { status: 200, body: { id: made } };
    }
    assert.ok(what === 'messages' && message !== undefined && (method === 'PATCH' || method === 'DELETE'), `a request the bridge never sends: ${method} ${route}`);
    if (!messages.has(message)) {
      return UNKNOWN_MESSAGE;
    }
    if (method === 'DELETE') {
      messages.delete(message);
      return { status: 204, body: undefined };
    }
    messages.set(message, { ...messages.get(message), ...body });
    return { status: 200, body: { id: message } };
  }
}
