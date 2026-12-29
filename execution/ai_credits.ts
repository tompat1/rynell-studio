/// <reference types="@cloudflare/workers-types" />

/**
 * AI credits for the Photo Editor's AI extras (Pro). Every Pro key has its own: some that come back every
 * month, and packs bought in Polar, which stay until they are used. ai_picture.ts uses them up.
 * - POST /api/credits (key, instanceId): { left, extra, each, renews, ref }, for the site to show.
 * - POST /api/polar: Polar tells us that an order was paid or refunded. The checkout got `ref` as its
 *   reference_id, and Polar copies it to the order, so the key itself never goes along.
 * - GET /api/credits/order?id=…: for the admin, to see if a pack has been used before giving a refund.
 */

import { CLOSED, countUse, counterOf, isAdmin, isProKey, nameOf, type GuardEnv } from './gateway_guard';

// AI credits a month for each key. The site names the number too: AI_CREDITS in src/pro/proFeatures.js, and
// TODO-THOMAS.md (Polar). They are used for every Pro key ever sold, so a month of them has to stay cheap: a
// picture of 1024 × 1024 takes about 126 neurons ($0.0014), so 30 AI fills of three pictures cost $0.13.
const CREDITS = 30;
// In one pack: AI_PACK in src/pro/proFeatures.js. All of them as AI fills cost $0.63.
const PACK = 150;
// Not a limit anyone should meet, but the most a bug or a leaked key can cost: 500 pictures a day is about
// $18 a month over the 10,000 neurons a day that are free. Raise it when there are more customers. Bought
// credits are paid for, so they don't count here and are never stopped.
// It needs the paid Workers plan: the free one stops at about 75 pictures a day, for everyone together.
const PICTURES_PER_DAY = 500;
const ROUTE = 'credits';
const MONTHLY = { each: CREDITS, per: 'month', counter: 'fill' } as const; // 'fill': the counter's first name

export interface CreditsEnv extends GuardEnv {
  POLAR_WEBHOOK_SECRET?: string; // secret: wrangler secret put POLAR_WEBHOOK_SECRET
  CREDITS_PRODUCT_ID?: string;
}

const nextMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
};
export const PAUSED = 'AI is very busy today and is paused until midnight UTC. No credit was used.';

/** The Pro key in a request, or what to answer when it can't be used. */
export async function keyOf(input: FormData, env: GuardEnv, what: string): Promise<{ key: string } | { status: number; error: string }> {
  const key = String(input.get('key') ?? '').trim();
  const pro = await isProKey(env, key, String(input.get('instanceId') ?? '').trim());
  if (pro === 'no') return { status: 401, error: `Your Pro key does not work here any more. Unlock Pro again to use ${what}.` };
  if (pro === 'unknown') return { status: 503, error: 'Your Pro key could not be checked right now. Try again in a minute.' };
  return { key };
}

/** Uses one credit: { left, extra, undo }, or what to answer when there is none. */
export async function useCredit(env: GuardEnv, key: string, pictures: number) {
  const use = await countUse(env, ROUTE, key, { ...MONTHLY, total: PICTURES_PER_DAY, cost: pictures, packs: true });
  if (use.reason === 'closed') return { status: 503, error: CLOSED };
  if (use.reason === 'visitor') return { status: 429, error: `You have used all your AI credits. You get ${CREDITS} new ones on ${nextMonth()}.` };
  if (use.reason === 'total') {
    console.error(`AI is paused: ${PICTURES_PER_DAY} pictures today.`);
    return { status: 429, error: PAUSED };
  }
  return use;
}

export async function handleCredits(request: Request, env: GuardEnv, headers: HeadersInit): Promise<Response> {
  const answer = (status: number, body: object) => Response.json(body, { status, headers: { ...(headers as Record<string, string>), 'Cache-Control': 'no-store' } });
  if (Number(request.headers.get('content-length')) > 10_000) return answer(413, { error: 'That is too big.' });
  const input = await request.formData().catch(() => null);
  if (!input) return answer(400, { error: 'That could not be read.' });
  const who = await keyOf(input, env, 'AI');
  if ('error' in who) return answer(who.status, { error: who.error });
  try {
    const ref = await nameOf(ROUTE, who.key);
    const has = await counterOf(env, MONTHLY.counter)!.balance(ref, MONTHLY);
    return answer(200, { ...has, each: CREDITS, renews: nextMonth(), ref });
  } catch (err) {
    console.error('Credits failed:', err);
    return answer(503, { error: CLOSED });
  }
}

const bytes = (text: string) => new TextEncoder().encode(text);
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** True when Polar signed this message, less than five minutes ago (Standard Webhooks). */
async function signed(request: Request, body: string, secret: string): Promise<boolean> {
  const id = request.headers.get('webhook-id') ?? '';
  const time = request.headers.get('webhook-timestamp') ?? '';
  const given = (request.headers.get('webhook-signature') ?? '').split(' ').filter((s) => s.startsWith('v1,')).slice(0, 5);
  if (!id || !/^\d+$/.test(time) || Math.abs(Date.now() / 1000 - Number(time)) > 300) return false;
  // Polar's secrets from before 2026-09-08 are used as they are written, later ones are base64 after "whsec_".
  const keys = [bytes(secret)];
  try { keys.push(fromBase64(secret.replace(/^whsec_/, ''))); } catch { /* an older one */ }
  for (const raw of keys) {
    if (!raw.length) continue;
    const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    for (const s of given) {
      try {
        if (await crypto.subtle.verify('HMAC', key, fromBase64(s.slice(3)), bytes(`${id}.${time}.${body}`))) return true;
      } catch { /* not base64 */ }
    }
  }
  return false;
}

/** `tell` reaches the owner, for a paid order nobody can be given credits for. */
export async function handlePolar(request: Request, env: CreditsEnv, tell: (text: string) => Promise<unknown>): Promise<Response> {
  const secret = (env.POLAR_WEBHOOK_SECRET ?? '').trim();
  const product = (env.CREDITS_PRODUCT_ID ?? '').trim();
  const counter = counterOf(env, MONTHLY.counter);
  if (secret.length < 16 || !product || !counter) return new Response('Not set up', { status: 503 });
  if (Number(request.headers.get('content-length')) > 1_000_000) return new Response('Too big', { status: 413 });
  const body = await request.text();
  if (!(await signed(request, body, secret))) return new Response('Bad signature', { status: 403 });

  const { type, data: order } = JSON.parse(body) as { type?: string; data?: { id?: string; status?: string; paid?: boolean; product_id?: string; metadata?: Record<string, unknown> } };
  const done = (what: string) => new Response(what, { status: 202 });
  if (!order?.id || order.product_id !== product || (type !== 'order.paid' && type !== 'order.refunded')) return done('Not ours');
  // An error from here on gives a 500, and Polar tries again. Each order counts once, in any order they come.
  if (order.status === 'refunded') return done((await counter.removePack(order.id)) ? 'Taken back' : 'Done before');
  if (type !== 'order.paid' || !order.paid) return done('Nothing to do'); // part of the money back: the credits stay
  const ref = String(order.metadata?.reference_id ?? '');
  if (!/^[0-9a-f]{64}$/.test(ref)) {
    console.error(`Credits were paid for without a Pro key: order ${order.id}`);
    await tell(`Someone paid for AI credits, but the order doesn't say for which Pro key, so nobody got them.\n\nOrder in Polar: ${order.id}\n\nRefund it there, and ask the buyer to use the button in the Photo Editor.`);
    return done('No key');
  }
  return done((await counter.addPack(order.id, ref, PACK)) ? 'Added' : 'Done before');
}

export async function handleOrder(request: Request, env: GuardEnv, headers: HeadersInit): Promise<Response> {
  if (!(await isAdmin(request, env))) return Response.json({ error: 'Not allowed.' }, { status: 401, headers });
  const pack = await counterOf(env, MONTHLY.counter)?.pack(new URL(request.url).searchParams.get('id') ?? '');
  return Response.json(pack ?? { error: 'No such order.' }, { status: pack ? 200 : 404, headers });
}
