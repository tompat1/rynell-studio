// The AI extras for the workbench: the gateway's own code (execution/), without the Pro key and the limit.
import { readPicture } from '../../../execution/ai_picture.ts';
import { makeVersions } from '../../../execution/ai_fill.ts';
import { hasStyle, makeStyle } from '../../../execution/ai_styles.ts';

export default {
  async fetch(request, env) {
    const input = await request.formData().catch(() => null);
    const picture = readPicture(input);
    const style = new URL(request.url).pathname === '/api/style';
    if (!picture || (style && !hasStyle(input.get('style')))) return Response.json({ error: 'That picture could not be read.' }, { status: 400 });
    try {
      return Response.json({ images: await (style ? makeStyle(env, input.get('style'), picture) : makeVersions(env, picture)) });
    } catch (err) {
      console.error(err);
      return Response.json({ error: 'The AI service did not answer. Try again in a moment.' }, { status: 502 });
    }
  }
};
