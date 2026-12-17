import { lazy } from 'react';

// Each tool is its own chunk, loaded only on pages that show it.
export const TOOLS = {
  profile: { id: 'profile-pic', name: 'Profile Pic', Component: lazy(() => import('../components/LinkedInProfileMaker')) },
  convert: { id: 'convert', name: 'Convert', Component: lazy(() => import('../components/ConvertAnything')) },
  vector: { id: 'vector', name: 'Vector', Component: lazy(() => import('../components/VectorTool')) },
  gif: { id: 'gif', name: 'GIF Maker', Component: lazy(() => import('../components/AnimatedGifMaker')) }
};
