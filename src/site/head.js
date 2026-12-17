// <head> tags for one route, written into the pre-rendered HTML at build time.
import { SITE_URL } from '../config/site';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const canonicalUrl = (route) => (route.path === '/' ? `${SITE_URL}/` : `${SITE_URL}${route.path}`);

export function buildHead(route) {
  const tags = [
    `<title>${esc(route.title)}</title>`,
    `<meta name="description" content="${esc(route.description)}" />`
  ];
  if (route.noindex) tags.push('<meta name="robots" content="noindex" />');
  else tags.push(`<link rel="canonical" href="${esc(canonicalUrl(route))}" />`);
  return tags.join('\n    ');
}
