/// <reference types="@cloudflare/workers-types" />

/**
 * Who may use the gateway, and how much.
 * - UsageCounter: daily limits on the routes that cost money, per visitor and for everyone together.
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

/** Counts uses per day (UTC). A Durable Object, because KV is too slow to agree on a count to be a limit. */
export class UsageCounter extends DurableObject {
  constructor(ctx: DurableObjectState, env: GuardEnv) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS uses (day TEXT, who TEXT, n INTEGER, PRIMARY KEY (day, who))');
  }

  /** Counts one use, unless that would pass a limit. Says which limit was reached, or 'ok'. */
  take(who: string, perVisitor: number, total: number): 'ok' | 'visitor' | 'total' {
    const sql = this.ctx.storage.sql;
    const day = new Date().toISOString().slice(0, 10);
    const used = (name: string) => Number(sql.exec('SELECT n FROM uses WHERE day = ? AND who = ?', day, name).toArray()[0]?.n ?? 0);
    if (used(who) >= perVisitor) return 'visitor';
    if (used(EVERYONE) >= total) return 'total';
    sql.exec('DELETE FROM uses WHERE day <> ?', day);
    for (const name of [who, EVERYONE]) {
      sql.exec('INSERT INTO uses VALUES (?, ?, 1) ON CONFLICT (day, who) DO UPDATE SET n = n + 1', day, name);
    }
    return 'ok';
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

/** Counts one use of a route. Returns null when it is allowed, or the status and message to answer with. */
export async function overLimit(env: GuardEnv, route: string, who: string, perVisitor: number, total: number) {
  const closed = { status: 503, error: 'AI is not available right now. Try again later.' };
  if (!env.USAGE) return closed;
  try {
    // Only a hash is stored, never the address or the key itself.
    const name = hex(await sha256(`${route}:${who}`));
    const answer = await env.USAGE.get(env.USAGE.idFromName(route)).take(name, perVisitor, total);
    if (answer === 'visitor') return { status: 429, error: 'You have reached today’s limit for AI images. It starts over at midnight UTC.' };
    if (answer === 'total') return { status: 429, error: 'AI images are used up for today. They are back at midnight UTC.' };
    return null;
  } catch (err) {
    console.error('Usage counter failed:', err);
    return closed;
  }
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
