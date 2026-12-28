import { lazy } from 'react';
import { steadyImport } from '../utils/steady';

// Each tool is its own chunk, loaded only on pages that show it. `load` lets the home page
// fetch a chunk while idle before the tool mounts (ToolSlot `prefetch`).
// `about`: one sentence for the no-JavaScript notice in the page's static HTML.
const tool = (id, name, about, file) => {
  const load = steadyImport(file);
  return { id, name, about, load, Component: lazy(load) };
};

export const TOOLS = {
  profile: tool('profile-pic', 'Profile Pic', 'Profile Pic adds a frame and a badge to your photo and exports it at the right size for 10 apps.', () => import('../components/LinkedInProfileMaker')),
  convert: tool('convert', 'Convert', 'Convert changes images between formats, compresses images and PDFs, and turns JSON into CSV.', () => import('../components/ConvertAnything')),
  vector: tool('vector', 'Vector', 'Vector traces a PNG or JPG into a scalable SVG.', () => import('../components/VectorTool')),
  gif: tool('gif', 'GIF Maker', 'GIF Maker turns a set of images into an animated GIF.', () => import('../components/AnimatedGifMaker')),
  editor: tool('photo-editor', 'Photo Editor', 'Photo Editor splits a photo into layers you can move, hide and combine.', () => import('../components/PhotoEditor')),
  products: tool('product-photos', 'Product Photos', 'Product Photos cuts out your products and puts them on a clean background, at the sizes shops ask for.', () => import('../components/ProductPhotos')),
  enhance: tool('enhance-photos', 'Enhance Photos', 'Enhance Photos gives your photos better light, colour and sharpness, up to 50 at once.', () => import('../components/EnhancePhotos'))
};
