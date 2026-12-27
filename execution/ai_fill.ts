/// <reference types="@cloudflare/workers-types" />

/**
 * POST /api/fill: AI fill for the Editor (Pro).
 * Form fields: image (PNG where the hole is a smooth blur), width, height, seed, key, instanceId.
 * Answers with a PNG, or { error } as JSON. The picture is not stored.
 */

import { isProKey, overLimit, type GuardEnv } from './gateway_guard';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BYTES = 6 * 1024 * 1024;
// Pictures per day. One press of AI fill makes three.
const PER_KEY = 150;
const TOTAL = 900;
const PROMPT =
  'The picture has a blurry, smudged, unfinished area. Repair it: continue the surrounding background naturally through that area, ' +
  'sharp and clean, as if nothing was ever there. Do not add any objects, text or logos. Keep everything else exactly the same.';

const side = (value: unknown) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 256 && n <= 1024 && n % 16 === 0 ? String(n) : null;
};

export async function handleFill(request: Request, env: GuardEnv & { AI?: any }, headers: HeadersInit): Promise<Response> {
  const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return fail(413, 'That picture is too big.');
  const input = await request.formData().catch(() => null);
  const image = input?.get('image') as unknown;
  const width = side(input?.get('width'));
  const height = side(input?.get('height'));
  if (!input || !(image instanceof File) || image.type !== 'image/png' || image.size > MAX_BYTES || !width || !height) {
    return fail(400, 'That picture could not be read.');
  }

  const key = String(input.get('key') ?? '').trim();
  const pro = await isProKey(env, key, String(input.get('instanceId') ?? '').trim());
  if (pro === 'no') return fail(401, 'AI fill needs Rynell Studio Pro.');
  if (pro === 'unknown') return fail(503, 'Your Pro key could not be checked right now. Try again in a minute.');
  if (!env.AI) return fail(503, 'AI is not available right now. Try again later.');
  const stop = await overLimit(env, 'fill', key, PER_KEY, TOTAL);
  if (stop) return fail(stop.status, stop.error);

  const form = new FormData();
  form.append('prompt', PROMPT);
  form.append('width', width);
  form.append('height', height);
  form.append('seed', String(Number(input.get('seed')) >>> 0));
  form.append('input_image_0', image, 'photo.png');
  const body = new Response(form);
  try {
    const result = await env.AI.run(MODEL, { multipart: { body: body.body, contentType: body.headers.get('content-type') } });
    if (!result?.image) return fail(502, 'The AI returned no picture.');
    return new Response(Uint8Array.from(atob(result.image), (c) => c.charCodeAt(0)), {
      headers: { ...(headers as Record<string, string>), 'Content-Type': 'image/png', 'Cache-Control': 'no-store' }
    });
  } catch (err) {
    console.error('AI fill failed:', err);
    return fail(502, 'The AI service did not answer. Try again in a moment.');
  }
}
