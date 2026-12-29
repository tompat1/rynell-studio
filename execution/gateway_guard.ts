/// <reference types="@cloudflare/workers-types" />

/**
 * Who may use the gateway, and how much.
 * - UsageCounter: limits on the routes that cost money, per visitor or Pro key and for everyone together.
 * - isAdmin: the ADMIN_TOKEN secret, for routes that change or list the site's content.
 * - isProKey: asks the site's own license check (functions/api/license.js) about a Pro key.
 * Everything here says no when something is missing or broken, so a mistake never opens a route.
 */

import { DurableObject } from 'cloudflare:workers';

export interface GuardEnv {
  USAGE?: DurableObjectNamespace<UsageCounter>;
  CMS_KV?: KVNamespace;
  ADMIN_TOKEN?: string; // secret: wrangler secret put ADMIN_TOKEN (24 characters or more)
  LICENSE_URL?: string;
}

const ADMIN_TOKEN_MIN_LENGTH = 24;
const EVERYONE = '*';

/** `cost`: how much one use takes of `total`. `counter`: routes with the same one share their `total`. `packs`: bought uses count too. */
type Limits = { each: number; per: 'day' | 'month'; total: number; cost?: number; counter?: string; packs?: boolean };
type Taken = { reason: null | 'visitor' | 'total'; left: number; extra: number };

/**
 * Counts uses (UTC): for one visitor per day or per month, and for everyone together per day.
 * A Durable Object, because KV is too slow to agree on a count to be a limit.
 */
export class UsageCounter extends DurableObject {
  constructor(ctx: DurableObjectState, env: GuardEnv) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS uses (day TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, who))');
    // Bought uses: what each key has left, and every order, so that none counts twice.
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS extra (who TEXT PRIMARY KEY, n INTEGER)');
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS packs (id TEXT PRIMARY KEY, who TEXT, n INTEGER, at TEXT, refunded INTEGER)');
  }

  private used(when: string, who: string) {
    return Number(this.ctx.storage.sql.exec('SELECT n FROM uses WHERE day = ? AND who = ?', when, who).toArray()[0]?.n ?? 0);
  }

  private packsOf(who: string) {
    return Number(this.ctx.storage.sql.exec('SELECT n FROM extra WHERE who = ?', who).toArray()[0]?.n ?? 0);
  }

  private setPacks(who: string, n: number) {
    this.ctx.storage.sql.exec('INSERT INTO extra VALUES (?, ?) ON CONFLICT (who) DO UPDATE SET n = excluded.n', who, Math.max(0, n));
  }

  /**
   * Counts one use, unless that would pass a limit. Says which limit was reached, and how many uses the
   * visitor has left. With `packs`, a bought use goes instead (`bought`) when a limit is reached.
   */
  take(who: string, { each, per, total, cost = 1, packs = false }: Limits): Taken & { when: string; day: string; bought: boolean } {
    const sql = this.ctx.storage.sql;
    const day = new Date().toISOString().slice(0, 10);
    const when = per === 'month' ? day.slice(0, 7) : day; // the `day` column holds a month for those
    const left = Math.max(0, each - this.used(when, who));
    const extra = packs ? this.packsOf(who) : 0;
    const full = this.used(day, EVERYONE) + cost > total;
    if ((!left || full) && extra) {
      this.setPacks(who, extra - 1);
      return { reason: null, left, extra: extra - 1, when, day, bought: true };
    }
    if (!left || full) return { reason: left ? 'total' : 'visitor', left, extra, when, day, bought: false };
    sql.exec('DELETE FROM uses WHERE day <> ? AND day <> ?', day, day.slice(0, 7));
    for (const [time, name, n] of [[when, who, 1], [day, EVERYONE, cost]] as const) {
      sql.exec('INSERT INTO uses VALUES (?, ?, ?) ON CONFLICT (day, who) DO UPDATE SET n = n + excluded.n', time, name, n);
    }
    return { reason: null, left: left - 1, extra, when, day, bought: false };
  }

  /** How many uses the visitor has left: this day or month, and bought. Counts nothing. */
  balance(who: string, { each, per }: Pick<Limits, 'each' | 'per'>) {
    const when = new Date().toISOString().slice(0, per === 'month' ? 7 : 10);
    return { left: Math.max(0, each - this.used(when, who)), extra: this.packsOf(who) };
  }

  /** Takes one use back, because it gave nothing. */
  giveBack(who: string, when: string, day: string, cost = 1, bought = false) {
    if (bought) { this.setPacks(who, this.packsOf(who) + 1); return; }
    for (const [time, name, n] of [[when, who, 1], [day, EVERYONE, cost]] as const) {
      this.ctx.storage.sql.exec('UPDATE uses SET n = MAX(0, n - ?) WHERE day = ? AND who = ?', n, time, name);
    }
  }

  /** Adds a bought pack, once for each order. False when the order was here before, also as a refund. */
  addPack(id: string, who: string, n: number): boolean {
    if (this.pack(id)) return false;
    this.ctx.storage.sql.exec('INSERT INTO packs VALUES (?, ?, ?, ?, 0)', id, who, n, new Date().toISOString());
    this.setPacks(who, this.packsOf(who) + n);
    return true;
  }

  /** Takes a refunded pack back: what is left of it, never more than there is. */
  removePack(id: string): boolean {
    const pack = this.pack(id);
    if (pack?.refunded) return false;
    if (pack) this.setPacks(pack.who, this.packsOf(pack.who) - pack.n);
    this.ctx.storage.sql.exec('INSERT INTO packs VALUES (?, ?, ?, ?, 1) ON CONFLICT (id) DO UPDATE SET refunded = 1', id, '', 0, new Date().toISOString());
    return true;
  }

  /** One order: how many it had, and how many bought ones its key has left, from all its packs together. */
  pack(id: string) {
    const row = this.ctx.storage.sql.exec('SELECT * FROM packs WHERE id = ?', id).toArray()[0];
    if (!row) return null;
    const who = String(row.who);
    return { who, n: Number(row.n), bought: String(row.at), refunded: Boolean(row.refunded), extraLeft: this.packsOf(who) };
  }
}

const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** One visitor: an IPv4 address, or an IPv6 /64, since one connection can use any address in it. */
export function visitorOf(request: Request): string {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const start = head ? head.split(':') : [];
  const end = tail ? tail.split(':') : [];
  const gap = tail === undefined ? [] : Array(Math.max(0, 8 - start.length - end.length)).fill('0');
  return [...start, ...gap, ...end].slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '')).join(':');
}

/** What is stored in place of an address or a key. */
export const nameOf = async (route: string, who: string) => hex(await sha256(`${route}:${who}`));

export const counterOf = (env: GuardEnv, name: string) => env.USAGE?.get(env.USAGE.idFromName(name));

/** Counts one use of a route. `reason` is null when it is allowed; `undo` takes the use back. */
export async function countUse(env: GuardEnv, route: string, who: string, limits: Limits): Promise<{ reason: Taken['reason'] | 'closed'; left: number; extra: number; undo: () => Promise<void> }> {
  const closed = { reason: 'closed' as const, left: 0, extra: 0, undo: async () => {} };
  const counter = counterOf(env, limits.counter ?? route);
  if (!counter) return closed;
  try {
    // Only a hash is stored, never the address or the key itself.
    const name = await nameOf(route, who);
    const { reason, left, extra, when, day, bought } = await counter.take(name, limits);
    return { reason, left, extra, undo: async () => { await Promise.resolve(counter.giveBack(name, when, day, limits.cost, bought)).catch((err) => console.error('Usage counter failed:', err)); } };
  } catch (err) {
    console.error('Usage counter failed:', err);
    return closed;
  }
}

export const CLOSED = 'AI is not available right now. Try again later.';
export const USED_UP = 'AI images are used up for today. They are back at midnight UTC.';

/** Counts one use of a route with a daily limit. Returns null when it is allowed, or the status and message to answer with. */
export async function overLimit(env: GuardEnv, route: string, who: string, perVisitor: number, total: number) {
  const { reason } = await countUse(env, route, who, { each: perVisitor, per: 'day', total });
  if (reason === 'closed') return { status: 503, error: CLOSED };
  if (reason === 'visitor') return { status: 429, error: 'You have reached today’s limit for AI images. It starts over at midnight UTC.' };
  if (reason === 'total') return { status: 429, error: USED_UP };
  return null;
}

/** True when the request carries the admin token. Compares hashes, so timing gives nothing away. */
export async function isAdmin(request: Request, env: GuardEnv): Promise<boolean> {
  const token = (env.ADMIN_TOKEN || '').trim();
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
  if (token.length < ADMIN_TOKEN_MIN_LENGTH || !given) return false;
  const [a, b] = await Promise.all([sha256(token), sha256(given)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

/** 'yes', 'no', or 'unknown' when the license server can't be reached. A yes is remembered for an hour. */
export async function isProKey(env: GuardEnv, key: string, instanceId: string): Promise<'yes' | 'no' | 'unknown'> {
  if (!key || !instanceId || key.length > 200 || instanceId.length > 200) return 'no';
  const memory = `pro-ok:${hex(await sha256(`${key}:${instanceId}`))}`;
  try {
    if (await env.CMS_KV?.get(memory)) return 'yes';
    const resp = await fetch(env.LICENSE_URL || 'https://studio.rynell.org/api/license', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'validate', key, instanceId })
    });
    const data = (await resp.json().catch(() => null)) as { valid?: boolean; reason?: string } | null;
    if (resp.ok && data?.valid === true) {
      await env.CMS_KV?.put(memory, '1', { expirationTtl: 3600 }).catch(() => {});
      return 'yes';
    }
    return resp.ok && data?.reason === 'invalid' ? 'no' : 'unknown';
  } catch (err) {
    console.error('License check failed:', err);
    return 'unknown';
  }
}
