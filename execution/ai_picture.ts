/// <reference types="@cloudflare/workers-types" />

/**
 * What the Photo Editor's AI extras (Pro) share: reading the picture, checking the key, counting, and
 * asking the model. AI fill is in ai_fill.ts, AI styles in ai_styles.ts.
 * Form fields: image (PNG), width, height, seed, key, instanceId.
 * Answers with { images: [base64], left: uses left this month }, or { error }.
 * The picture is not stored. A use that gives nothing is not counted.
 */

import { CLOSED, countUse, isProKey, USED_UP, type GuardEnv } from './gateway_guard';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BYTES = 6 * 1024 * 1024;
// The free Workers plan stops at 10,000 neurons a day. A picture of 1024 × 1024 takes about 126, so this
// is what everyone gets together, for all AI extras. It never costs anything, so the promise has to be
// small. On the paid plan a picture costs about $0.0014.
const PICTURES_PER_DAY = 75;

export interface Picture { image: File; width: string; height: string; seed: number }
export type AiEnv = { AI?: any };
interface Job {
  id: string;
  /** What one use is called: "AI fill", "AI fills". The site names the numbers too: see the comment at each job. */
  name: string;
  names: string;
  perMonth: number;
  /** How many pictures one use makes. */
  pictures: number;
  run: (env: AiEnv, picture: Picture) => Promise<string[]>;
}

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

/** Asks the model for one picture (base64). */
export async function askModel(env: AiEnv, prompt: string, { image, width, height, seed }: Picture): Promise<string> {
  const form = new FormData();
  form.append('prompt', prompt);
  form.append('width', width);
  form.append('height', height);
  form.append('seed', String(seed >>> 0));
  form.append('input_image_0', image, 'photo.png');
  const body = new Response(form);
  const result = await env.AI.run(MODEL, { multipart: { body: body.body, contentType: body.headers.get('content-type') } });
  if (!result?.image) throw new Error('The AI returned no picture.');
  return result.image as string;
}

const nextMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
};

/** Answers a request for an AI extra. `jobFor` picks the job from the form, or null when it asks for nothing we have. */
export async function handlePicture(request: Request, env: GuardEnv & AiEnv, headers: HeadersInit, jobFor: (input: FormData) => Job | null): Promise<Response> {
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (Number(request.headers.get('content-length')) > MAX_BYTES + 10_000) return fail(413, 'That picture is too big.');
  const input = await request.formData().catch(() => null);
  const picture = readPicture(input);
  const job = input && jobFor(input);
  if (!input || !picture || !job) return fail(400, 'That picture could not be read.');

  const key = String(input.get('key') ?? '').trim();
  const pro = await isProKey(env, key, String(input.get('instanceId') ?? '').trim());
  if (pro === 'no') return fail(401, `Your Pro key does not work here any more. Unlock Pro again to use ${job.names}.`);
  if (pro === 'unknown') return fail(503, 'Your Pro key could not be checked right now. Try again in a minute.');
  if (!env.AI) return fail(503, CLOSED);
  // One counter for all AI extras. It is called 'fill' because AI fill came first: a new name would forget this month's fills.
  const use = await countUse(env, job.id, key, { each: job.perMonth, per: 'month', total: PICTURES_PER_DAY, cost: job.pictures, counter: 'fill' });
  if (use.reason === 'closed') return fail(503, CLOSED);
  if (use.reason === 'visitor') return fail(429, `You have used all ${job.perMonth} ${job.names} for this month. You get ${job.perMonth} new ones on ${nextMonth()}.`);
  if (use.reason === 'total') return fail(429, `${USED_UP} This try was not counted.`);

  try {
    const images = await job.run(env, picture);
    return Response.json({ images, left: use.left }, { headers: { ...(headers as Record<string, string>), 'Cache-Control': 'no-store' } });
  } catch (err) {
    await use.undo();
    console.error(`${job.name} failed:`, err);
    // The free Workers plan stops at a daily number of "neurons".
    if (/neuron|4006/i.test(String(err))) return fail(429, `${USED_UP} This try was not counted.`);
    if (/flagged|nsfw|moderat/i.test(String(err))) return fail(422, 'The AI service does not accept this photo.');
    return fail(502, 'The AI service did not answer. Try again in a moment.');
  }
}
