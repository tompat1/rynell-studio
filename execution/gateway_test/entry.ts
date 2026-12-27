// The real gateway with a stand-in for the AI, so the test costs nothing.
import gateway from '../cloudflare_worker';

export { UsageCounter } from '../cloudflare_worker';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const AI = { run: async () => ({ image: PNG }) };

export default { fetch: (request: Request, env: any, ctx: ExecutionContext) => gateway.fetch(request, { ...env, AI }, ctx) };
