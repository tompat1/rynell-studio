import { lazy } from 'react';

// Each tool is its own chunk, loaded only on pages that show it. `load` lets the home page
// fetch a chunk while idle before the tool mounts (ToolSlot `prefetch`).
const tool = (id, name, load) => ({ id, name, load, Component: lazy(load) });

export const TOOLS = {
  profile: tool('profile-pic', 'Profile Pic', () => import('../components/LinkedInProfileMaker')),
  convert: tool('convert', 'Convert', () => import('../components/ConvertAnything')),
  vector: tool('vector', 'Vector', () => import('../components/VectorTool')),
  gif: tool('gif', 'GIF Maker', () => import('../components/AnimatedGifMaker'))
};
