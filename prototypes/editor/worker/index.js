// AI fill: takes a picture where the hole is a smooth blur, and returns it with the hole filled in.
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BYTES = 6 * 1024 * 1024;
const PROMPT =
  'The picture has a blurry, smudged, unfinished area. Repair it: continue the surrounding background naturally through that area, ' +
  'sharp and clean, as if nothing was ever there. Do not add any objects, text or logos. Keep everything else exactly the same.';

const fail = (status, error) => Response.json({ error }, { status });
const side = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 256 && n <= 1024 && n % 16 === 0 ? String(n) : null;
};

export default {
  async fetch(request, env) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/fill') return fail(404, 'Not found');
    if (Number(request.headers.get('content-length')) > MAX_BYTES) return fail(413, 'That picture is too big.');
    const input = await request.formData().catch(() => null);
    const image = input?.get('image');
    const width = side(input?.get('width'));
    const height = side(input?.get('height'));
    if (!(image instanceof File) || image.type !== 'image/png' || image.size > MAX_BYTES || !width || !height) return fail(400, 'Bad request');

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
      return new Response(Uint8Array.from(atob(result.image), (c) => c.charCodeAt(0)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
    } catch (err) {
      console.error(err);
      return fail(502, 'The AI service did not answer. Try again in a moment.');
    }
  }
};
