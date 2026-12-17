// <head> tags for one route, written into the pre-rendered HTML at build time.
import { SITE_URL } from '../config/site';
import { jsonLdTags } from './structuredData';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const canonicalUrl = (route) => (route.path === '/' ? `${SITE_URL}/` : `${SITE_URL}${route.path}`);

// Same naming as scripts/seo-assets.mjs, which draws the images.
export const ogImageUrl = (route) =>
  `${SITE_URL}/og/${route.path === '/' || route.kind === 'not-found' ? 'home' : route.path.slice(1)}.png`;

export function buildHead(route, extra = []) {
  const url = canonicalUrl(route);
  const image = ogImageUrl(route);
  const imageAlt = route.kind === 'tool' ? `${route.h1} · Rynell Studio` : 'Rynell Studio';
  const tags = [
    `<title>${esc(route.title)}</title>`,
    `<meta name="description" content="${esc(route.description)}" />`
  ];
  if (route.noindex) tags.push('<meta name="robots" content="noindex" />');
  else tags.push(`<link rel="canonical" href="${esc(url)}" />`);
  tags.push(
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Rynell Studio" />',
    '<meta property="og:locale" content="en_US" />',
    `<meta property="og:title" content="${esc(route.title)}" />`,
    `<meta property="og:description" content="${esc(route.description)}" />`,
    ...(route.noindex ? [] : [`<meta property="og:url" content="${esc(url)}" />`]),
    `<meta property="og:image" content="${esc(image)}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${esc(imageAlt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${esc(route.title)}" />`,
    `<meta name="twitter:description" content="${esc(route.description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    ...jsonLdTags(route),
    ...extra
  );
  return tags.join('\n    ');
}
