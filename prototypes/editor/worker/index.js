// AI fill for the workbench: the gateway's own code (execution/ai_fill.ts), without the Pro key and the limit.
import { makeVersions, readPicture } from '../../../execution/ai_fill.ts';

export default {
  async fetch(request, env) {
    const picture = readPicture(await request.formData().catch(() => null));
    if (!picture) return Response.json({ error: 'That picture could not be read.' }, { status: 400 });
    try {
      return Response.json({ images: await makeVersions(env, picture) });
    } catch (err) {
      console.error(err);
      return Response.json({ error: 'The AI service did not answer. Try again in a moment.' }, { status: 502 });
    }
  }
};
