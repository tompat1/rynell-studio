/// <reference types="@cloudflare/workers-types" />

/** POST /api/fill: AI fill for the Photo Editor (Pro). The hole in the picture is a smooth blur. See ai_picture.ts. */

import { askModel, handlePicture, type AiEnv, type Picture } from './ai_picture';
import type { GuardEnv } from './gateway_guard';

const VERSIONS = 3; // the model is hit and miss, and cheap: the editor keeps the best one
const PROMPT =
  'The picture has a blurry, smudged, unfinished area. Repair it: continue the surrounding background naturally through that area, ' +
  'sharp and clean, as if nothing was ever there. Do not add any objects, text or logos. Keep everything else exactly the same.';

/** Asks the model for a few versions at once. Returns the ones that worked, or throws if none did. */
export async function makeVersions(env: AiEnv, picture: Picture): Promise<string[]> {
  const answers = await Promise.allSettled(Array.from({ length: VERSIONS }, (_, i) => askModel(env, PROMPT, { ...picture, seed: picture.seed + i })));
  const images = answers.flatMap((a) => (a.status === 'fulfilled' ? [a.value] : []));
  if (!images.length) throw (answers[0] as PromiseRejectedResult).reason;
  return images;
}

// The site names the 10 a month too: proFeatures.js, toolPages.js, LegalPages.jsx and TODO-THOMAS.md (Polar).
const JOB = { id: 'fill', name: 'AI fill', names: 'AI fills', perMonth: 10, pictures: VERSIONS, run: makeVersions };

export const handleFill = (request: Request, env: GuardEnv & AiEnv, headers: HeadersInit) => handlePicture(request, env, headers, () => JOB);
