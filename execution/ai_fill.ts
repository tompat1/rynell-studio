/// <reference types="@cloudflare/workers-types" />

/** POST /api/fill: AI fill for the Photo Editor (Pro). What has to go is tinted pink. See ai_picture.ts. */

import { askModel, handlePicture, type AiEnv, type Picture } from './ai_picture';
import type { GuardEnv } from './gateway_guard';

const VERSIONS = 3; // the model is hit and miss, and cheap: the editor keeps the best one
const PROMPT =
  'Remove the object that is tinted bright pink, together with its shadow and reflections. Show only the plain background that is behind it: ' +
  'continue the surfaces, lines and edges that surround it, naturally and sharply, in the same style and light. ' +
  'Do not add any new objects, plants, text or logos. Keep everything else in the photo exactly the same.';
// Editors that were opened before 2026-12-29 send a blur in the place of the object. This can go after a month.
const BLUR =
  'The picture has a blurry, smudged, unfinished area. Repair it: continue the surrounding background naturally through that area, ' +
  'sharp and clean, as if nothing was ever there. Do not add any objects, text or logos. Keep everything else exactly the same.';
// Now and then one answer takes a minute or more. With two of them, the last one gets this much longer.
const PATIENCE = 6000;
const LONGEST = 30_000; // and after this, one is enough: the editor stops waiting after 60 seconds

/** Asks the model for a few versions at once. Returns the ones that worked, or throws if none did. */
export async function makeVersions(env: AiEnv, picture: Picture, prompt = PROMPT): Promise<string[]> {
  const images: string[] = [];
  let failed: unknown;
  let enough = () => {};
  const two = new Promise<void>((done) => { enough = done; });
  let late = false;
  const all = Array.from({ length: VERSIONS }, async (_, i) => {
    try {
      images.push(await askModel(env, prompt, { ...picture, seed: picture.seed + i }));
      if (late) enough();
      else if (images.length === VERSIONS - 1) setTimeout(enough, PATIENCE);
    } catch (err) {
      failed ??= err;
    }
  });
  const timer = setTimeout(() => { late = true; if (images.length) enough(); }, LONGEST);
  await Promise.race([Promise.all(all), two]);
  clearTimeout(timer);
  if (!images.length) throw failed;
  return [...images];
}

// The site names the 10 a month too: proFeatures.js, toolPages.js, LegalPages.jsx and TODO-THOMAS.md (Polar).
const JOB = { id: 'fill', name: 'AI fill', names: 'AI fills', perMonth: 10, pictures: VERSIONS, run: (env: AiEnv, picture: Picture) => makeVersions(env, picture) };

const OLD_JOB = { ...JOB, run: (env: AiEnv, picture: Picture) => makeVersions(env, picture, BLUR) };

export const handleFill = (request: Request, env: GuardEnv & AiEnv, headers: HeadersInit) =>
  handlePicture(request, env, headers, (input) => (input.get('mark') === 'tint' ? JOB : OLD_JOB));
