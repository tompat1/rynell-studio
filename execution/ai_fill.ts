/// <reference types="@cloudflare/workers-types" />

/**
 * POST /api/fill: AI fill for the Photo Editor (Pro).
 * Form fields: image (PNG where the hole is a smooth blur), width, height, seed, key, instanceId.
 * Answers with { images: [three versions, base64], left: fills left this month }, or { error }.
 * The picture is not stored. A fill that gives nothing is not counted.
 */

import { CLOSED, countUse, isProKey, USED_UP, type GuardEnv } from './gateway_guard';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BYTES = 6 * 1024 * 1024;
const VERSIONS = 3; // the model is hit and miss, and cheap: the editor keeps the best one
// The free Workers plan stops at 10,000 neurons a day, which is about 26 fills for everyone together.
// It never costs anything, so the promise has to be small. The site names the monthly number:
// proFeatures.js, toolPages.js, LegalPages.jsx and TODO-THOMAS.md (Polar). On the paid plan a fill costs about $0.004.
const PER_MONTH = 10;
const TOTAL_PER_DAY = 25;
const PROMPT =
  'The picture has a blurry, smudged, unfinished area. Repair it: continue the surrounding background naturally through that area, ' +
  'sharp and clean, as if nothing was ever there. Do not add any objects, text or logos. Keep everything else exactly the same.';

interface Picture { image: File; width: string; height: string; seed: number }
type AiEnv = { AI?: any };

const side = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 256 && n <= 1024 && n % 16 === 0 ? String(n) : null;
};

/** The picture in a request, or null when it isn't one the editor would send. */
export function readPicture(input: FormData | null): Picture | null {
  const image = input?.get('image') as unknown;
  const width = side(input?.get('width'));
  const height = side(input?.get('height'));
  if (!input || !(image instanceof File) || image.type !== 'image/png' || image.size > MAX_BYTES || !width || !height) return null;
  return { image, width, height, seed: Number(input.get('seed')) >>> 0 };
}

/** Asks the model for a few versions at once. Returns the ones that worked, or throws if none did. */
export async function makeVersions(env: AiEnv, { image, width, height, seed }: Picture): Promise<string[]> {
  const answers = await Promise.allSettled(Array.from({ length: VERSIONS }, async (_, i) => {
    const form = new FormData();
    form.append('prompt', PROMPT);
    form.append('width', width);
    form.append('height', height);
    form.append('seed', String((seed + i) >>> 0));
    form.append('input_image_0', image, 'photo.png');
    const body = new Response(form);
    const result = await env.AI.run(MODEL, { multipart: { body: body.body, contentType: body.headers.get('content-type') } });
    if (!result?.image) throw new Error('The AI returned no picture.');
    return result.image as string;
  }));
  const images = answers.flatMap((a) => (a.status === 'fulfilled' ? [a.value] : []));
  if (!images.length) throw (answers[0] as PromiseRejectedResult).reason;
  return images;
}

const nextMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
};

export async function handleFill(request: Request, env: GuardEnv & AiEnv, headers: HeadersInit): Promise<Response> {
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (Number(request.headers.get('content-length')) > MAX_BYTES + 10_000) return fail(413, 'That picture is too big.');
  const input = await request.formData().catch(() => null);
  const picture = readPicture(input);
  if (!input || !picture) return fail(400, 'That picture could not be read.');

  const key = String(input.get('key') ?? '').trim();
  const pro = await isProKey(env, key, String(input.get('instanceId') ?? '').trim());
  if (pro === 'no') return fail(401, 'Your Pro key does not work here any more. Unlock Pro again to use AI fill.');
  if (pro === 'unknown') return fail(503, 'Your Pro key could not be checked right now. Try again in a minute.');
  if (!env.AI) return fail(503, CLOSED);
  const use = await countUse(env, 'fill', key, { each: PER_MONTH, per: 'month', total: TOTAL_PER_DAY });
  if (use.reason === 'closed') return fail(503, CLOSED);
  if (use.reason === 'visitor') return fail(429, `You have used all ${PER_MONTH} AI fills for this month. You get ${PER_MONTH} new ones on ${nextMonth()}.`);
  if (use.reason === 'total') return fail(429, USED_UP);

  try {
    const images = await makeVersions(env, picture);
    return Response.json({ images, left: use.left }, { headers: { ...(headers as Record<string, string>), 'Cache-Control': 'no-store' } });
  } catch (err) {
    await use.undo();
    console.error('AI fill failed:', err);
    // The free Workers plan stops at a daily number of "neurons".
    if (/neuron|4006/i.test(String(err))) return fail(429, USED_UP);
    return fail(502, 'The AI service did not answer. Try again in a moment.');
  }
}
