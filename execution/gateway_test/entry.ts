// The real gateway with a stand-in for the AI, so the test costs nothing.
import gateway from '../cloudflare_worker';

export { UsageCounter } from '../cloudflare_worker';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
let calls = 0;
// A width of 256 always fails, and with a width of 272 one of the three versions does.
const AI = {
  run: async (_model: string, input: any) => {
    const width = (await new Response(input.multipart.body, { headers: { 'Content-Type': input.multipart.contentType } }).formData()).get('width');
    calls += 1;
    if (width === '256' || (width === '272' && calls % 3 === 0)) throw new Error('The stand-in failed.');
    return { image: PNG };
  }
};

export default { fetch: (request: Request, env: any, ctx: ExecutionContext) => gateway.fetch(request, { ...env, AI, AI_STUDIO: request.headers.get('X-Test-Studio') ?? 'on' }, ctx) };
