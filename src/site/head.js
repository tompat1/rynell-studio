// <head> tags for one route, written into the pre-rendered HTML at build time.
import { SITE_URL, SITE_CONFIG, ANALYTICS_PROVIDER } from '../config/site';
import { jsonLdTags } from './structuredData';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const canonicalUrl = (route) => (route.path === '/' ? `${SITE_URL}/` : `${SITE_URL}${route.path}`);

// Same naming as scripts/seo-assets.mjs, which draws the images.
export const ogImageUrl = (route) =>
  `${SITE_URL}/og/${route.path === '/' || route.kind === 'not-found' ? 'home' : route.path.slice(1)}.png`;

// `isolated`: the editor's page only takes scripts from other sites that are asked for with CORS (public/_headers).
function analyticsTag(isolated) {
  const cors = isolated ? ' crossorigin="anonymous"' : '';
  const provider = ANALYTICS_PROVIDER;
  const id = SITE_CONFIG.ANALYTICS_ID;
  const src = SITE_CONFIG.ANALYTICS_SCRIPT_URL;
  if (provider === 'plausible') {
    return [
      `<script defer data-domain="${esc(id)}" src="${esc(src || 'https://plausible.io/js/script.js')}"></script>`,
      // Queues events until the script loads. Automatic link, download and form events stay off:
      // only the events in utils/analytics.js are sent.
      '<script>window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)},plausible.init=plausible.init||function(i){plausible.o=i||{}};plausible.init({fileDownloads:false,outboundLinks:false,formSubmissions:false})</script>'
    ];
  }
  if (provider === 'umami') {
    return [`<script defer${cors} src="${esc(src || 'https://cloud.umami.is/script.js')}" data-website-id="${esc(id)}"></script>`];
  }
  if (provider === 'cloudflare') {
    return [`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon="${esc(JSON.stringify({ token: id }))}"></script>`];
  }
  return [];
}

function verificationTags() {
  const out = [];
  if (SITE_CONFIG.GOOGLE_SITE_VERIFICATION) {
    out.push(`<meta name="google-site-verification" content="${esc(SITE_CONFIG.GOOGLE_SITE_VERIFICATION)}" />`);
  }
  if (SITE_CONFIG.BING_SITE_VERIFICATION) {
    out.push(`<meta name="msvalidate.01" content="${esc(SITE_CONFIG.BING_SITE_VERIFICATION)}" />`);
  }
  return out;
}

export function buildHead(route, extra = []) {
  const url = canonicalUrl(route);
  const image = ogImageUrl(route);
  const imageAlt = route.kind === 'tool' ? `${route.h1} · Rynell Studio` : 'Rynell Studio';
  const tags = [
    `<title>${esc(route.title)}</title>`,
    `<meta name="description" content="${esc(route.description)}" />`,
    ...verificationTags()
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
    ...analyticsTag(['editor', 'products'].includes(route.tool)),
    ...extra
  );
  return tags.join('\n    ');
}
