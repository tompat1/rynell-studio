/// <reference types="@cloudflare/workers-types" />

/**
 * POST /api/style: AI styles for the Photo Editor (Pro): the whole picture redrawn in a style, with a new
 * background. One more form field: style. See ai_picture.ts.
 * The prompts stay here, so a key can only ask for these styles.
 */

import { askModel, handlePicture, type AiEnv, type Picture } from './ai_picture';
import type { GuardEnv } from './gateway_guard';

// The same names as in src/editor/styles.js.
const STYLES: Record<string, string> = {
  game: 'a hand-painted video game cover illustration: bold ink outlines, smooth cel shading, warm saturated colours. New background: an orange and pink sunset sky with palm trees and a pastel seaside town.',
  manga: 'a black and white manga drawing: crisp ink lines, screentone dots, strong blacks, no colour at all. New background: dramatic speed lines and screentone clouds.',
  anime: 'a frame from a hand-drawn anime film: clean thin outlines, flat cel shading, bright colours, natural skin colours with the skin of every person exactly as dark or light as in the photo. New background: a sunny seaside street under a blue sky with big white clouds.',
  cyber: 'a cyberpunk comic book illustration: ink outlines, cel shading, dry matte skin, a magenta rim light from one side and a cyan rim light from the other. New background: dark rain at night with only large, round, blurred magenta and cyan lights and wet reflections.',
  eighties: 'a 1980s synthwave poster illustration: airbrushed look, purple, pink and teal light. New background: a huge round yellow and pink sun with horizontal stripes right behind the subject, dark mountains, and a glowing grid floor.',
  sixties: 'a 1960s psychedelic illustration that fills the whole picture to its edges: flowing ink outlines, flat areas of orange, mustard, olive and pink. New background: wavy rainbow bands with big daisies and sunflowers.',
  soul: 'a 1970s soul record sleeve painting: visible brush strokes, warm brown, gold and burgundy, soft film grain, stage light. New background: a dim music club with a vintage microphone and drums.',
  comic: 'a pop art comic print: thick black outlines, flat red, yellow and blue, halftone dots in the shadows. New background: a red and yellow comic burst.'
};
const KEEP =
  ' Keep every person, animal and object that is in front exactly where it is, at the same size and in the same pose, and do not add or remove any. ' +
  'Everyone must stay recognisable as the same man, woman or child: copy the face, age, expression, hair and hands from the photo, with the same skin tone, never lighter or darker, and exactly the same clothes. Add nothing to a face that is not there in the photo. ' +
  'No text, no letters, no signs, no logos, no watermark, no frame around the picture.';

export const hasStyle = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(STYLES, id);
export const makeStyle = async (env: AiEnv, id: string, picture: Picture) => [await askModel(env, `Redraw this photo as ${STYLES[id]}${KEEP}`, picture)];

// The site names the 20 a month too: proFeatures.js, toolPages.js, LegalPages.jsx and TODO-THOMAS.md (Polar).
const JOB = { id: 'style', name: 'AI style', names: 'AI styles', perMonth: 20, pictures: 1 };

export const handleStyle = (request: Request, env: GuardEnv & AiEnv, headers: HeadersInit) => handlePicture(request, env, headers, (input) => {
  const id = input.get('style');
  return hasStyle(id) ? { ...JOB, run: (e: AiEnv, picture: Picture) => makeStyle(e, id, picture) } : null;
});
