/// <reference types="@cloudflare/workers-types" />

/**
 * What the Photo Editor's AI extras (Pro) share: reading the picture, checking the key, counting, and
 * asking the model. AI fill is in ai_fill.ts, AI styles in ai_styles.ts.
 * Every Pro key has its own AI credits, for all AI extras together: one use is one credit (ai_credits.ts).
 * Form fields: image (PNG), width, height, seed, key, instanceId.
 * Answers with { images: [base64], left, extra: credits left }, or { error }.
 * The picture is not stored. A use that gives nothing is not counted.
 */

import { keyOf, PAUSED, useCredit } from './ai_credits';
import { CLOSED, type GuardEnv } from './gateway_guard';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BYTES = 6 * 1024 * 1024;

export interface Picture { image: File; width: string; height: string; seed: number }
export type AiEnv = { AI?: any };
interface Job {
  /** What it is called: "AI fill", "AI styles". */
  name: string;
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

/** Answers a request for an AI extra. `jobFor` picks the job from the form, or null when it asks for nothing we have. */
export async function handlePicture(request: Request, env: GuardEnv & AiEnv, headers: HeadersInit, jobFor: (input: FormData) => Job | null): Promise<Response> {
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (Number(request.headers.get('content-length')) > MAX_BYTES + 10_000) return fail(413, 'That picture is too big.');
  const input = await request.formData().catch(() => null);
  const picture = readPicture(input);
  const job = input && jobFor(input);
  if (!input || !picture || !job) return fail(400, 'That picture could not be read.');

  const who = await keyOf(input, env, job.name);
  if ('error' in who) return fail(who.status, who.error);
  if (!env.AI) return fail(503, CLOSED);
  const use = await useCredit(env, who.key, job.pictures);
  if ('error' in use) return fail(use.status, use.error);

  try {
    const images = await job.run(env, picture);
    return Response.json({ images, left: use.left, extra: use.extra }, { headers: { ...(headers as Record<string, string>), 'Cache-Control': 'no-store' } });
  } catch (err) {
    await use.undo();
    console.error(`${job.name} failed:`, err);
    // The free Workers plan stops at a daily number of "neurons".
    if (/neuron|4006/i.test(String(err))) return fail(429, PAUSED);
    if (/flagged|nsfw|moderat/i.test(String(err))) return fail(422, 'The AI service does not accept this photo.');
    return fail(502, 'The AI service did not answer. Try again in a moment.');
  }
}
