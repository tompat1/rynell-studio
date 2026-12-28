// Build-time SEO files: share images (1200 × 630 PNG per page), sitemap.xml and robots.txt.
import fs from 'node:fs/promises';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Resvg } from '@resvg/resvg-js';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(here, '..');
const FONT = path.join(here, 'assets', 'BebasNeue-Regular.ttf');

export const ogImagePath = (route) => `/og/${route.path === '/' ? 'home' : route.path.slice(1)}.png`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Splits a label into at most two lines of roughly `max` characters. */
function wrap(label, max = 13) {
  const words = label.split(/\s+/);
  const lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + ' ' + w).length > max && lines.length < 2) lines.push(w);
    else lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
  }
  return lines;
}

function ogSvg({ label, kicker, footer, stickerDataUri }) {
  const lines = wrap(label.toUpperCase());
  const longest = Math.max(...lines.map((l) => l.length));
  // Bebas caps are about 0.42 em wide: keep the longest line inside the 600 px text column.
  const size = Math.min(lines.length === 1 ? 150 : 116, Math.floor(600 / (longest * 0.42)));
  const lineH = size * 0.95;
  const startY = 330 - ((lines.length - 1) * lineH) / 2 + size * 0.35;
  const text = (fill, dx, dy) =>
    lines
      .map((l, i) => `<text x="${520 + dx}" y="${startY + i * lineH + dy}" font-family="Bebas Neue" font-size="${size}" fill="${fill}">${esc(l)}</text>`)
      .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.6" fill="#11223F"/></pattern>
  </defs>
  <rect width="1200" height="630" fill="#020813"/>
  <rect width="1200" height="630" fill="url(#dots)"/>
  <rect x="62" y="62" width="1086" height="516" fill="#FF6A00"/>
  <rect x="48" y="48" width="1086" height="516" fill="#000" stroke="#fff" stroke-width="6"/>
  <image x="120" y="120" width="320" height="392" href="${stickerDataUri}" xlink:href="${stickerDataUri}"/>
  <text x="520" y="150" font-family="Bebas Neue" font-size="46" letter-spacing="4" fill="#FF6A00">${esc(kicker)}</text>
  ${text('#FF6A00', 6, 6)}
  ${text('#FFFFFF', 0, 0)}
  <text x="520" y="512" font-family="Bebas Neue" font-size="34" letter-spacing="2" fill="#9AA4B2">${esc(footer)}</text>
</svg>`;
}

export async function writeOgImages(routes, dist) {
  const sticker = await fs.readFile(path.join(root, 'src/assets/brand/rynell-studio-sticker.svg'));
  const stickerDataUri = `data:image/svg+xml;base64,${sticker.toString('base64')}`;
  await fs.mkdir(path.join(dist, 'og'), { recursive: true });
  for (const route of routes) {
    const isHome = route.path === '/';
    const svg = ogSvg({
      label: isHome ? 'Free creative tools' : route.ogLabel || route.crumb || route.h1,
      kicker: isHome ? 'studio.rynell.org' : route.kind === 'guide' ? 'Rynell Studio · Guide' : route.appName ? `Rynell Studio · ${route.appName}` : 'Rynell Studio',
      footer: route.kind === 'tool' || isHome ? 'Free · Runs in your browser · No sign-up' : route.kind === 'guide' ? 'By Thomas Rynell · studio.rynell.org' : 'studio.rynell.org',
      stickerDataUri
    });
    const png = new Resvg(svg, {
      fitTo: { mode: 'width', value: 1200 },
      font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: 'Bebas Neue' }
    }).render().asPng();
    const out = path.join(dist, ogImagePath(route));
    await fs.mkdir(path.dirname(out), { recursive: true }); // guides live in /og/guides/
    await fs.writeFile(out, png);
  }
}

// Which source files a page's content comes from, for <lastmod>.
const SOURCES = {
  home: ['src/components/Hero.jsx', 'src/components/HomeEditorStrip.jsx', 'src/site/routes.js', 'src/App.jsx'],
  profile: ['src/site/toolPages.js', 'src/components/LinkedInProfileMaker.jsx'],
  convert: ['src/site/toolPages.js', 'src/components/ConvertAnything.jsx'],
  vector: ['src/site/toolPages.js', 'src/components/VectorTool.jsx'],
  gif: ['src/site/toolPages.js', 'src/components/AnimatedGifMaker.jsx'],
  editor: ['src/site/toolPages.js', 'src/components/PhotoEditor.jsx', 'src/editor'],
  products: ['src/site/toolPages.js', 'src/components/ProductPhotos.jsx', 'src/products'],
  enhance: ['src/site/toolPages.js', 'src/components/EnhancePhotos.jsx', 'src/enhance', 'src/editor/enhance.js'],
  pro: ['src/pages/ProPage.jsx', 'src/pro/proFeatures.js'],
  terms: ['src/pages/LegalPages.jsx'],
  privacy: ['src/pages/LegalPages.jsx'],
  refunds: ['src/pages/LegalPages.jsx'],
  about: ['src/pages/AboutPage.jsx'],
  guides: ['src/pages/GuidesPage.jsx', 'src/site/guides.js'],
  guide: ['src/pages/GuidePage.jsx', 'src/site/guides.js']
};

const git = (args, options = {}) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...options }).trim();

// Hosts often build from a shallow clone. There, git credits every older file to the oldest commit
// it has, so the date would be wrong. Get the rest of the history first (commits and folder lists
// only), and remember the cut-off commits in case that fails.
let cutOffCommits = null;
function loadHistory() {
  if (cutOffCommits) return;
  cutOffCommits = new Set();
  if (git(['rev-parse', '--is-shallow-repository']) !== 'true') return;
  try {
    git(['fetch', '--quiet', '--unshallow', '--filter=blob:none', 'origin'], { timeout: 60000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  } catch {
    console.warn('sitemap: could not fetch the full git history; pages with an unknown date get no <lastmod>');
    const shallowFile = path.resolve(root, git(['rev-parse', '--git-path', 'shallow']));
    cutOffCommits = new Set(readFileSync(shallowFile, 'utf8').split('\n').filter(Boolean));
  }
}

/** The date a page's own source files last changed, or null when it isn't known. */
function lastmod(route) {
  const key = route.path === '/' ? 'home' : route.tool || route.page;
  const files = SOURCES[key] || ['src'];
  try {
    loadHistory();
    const [hash, date] = git(['log', '-1', '--format=%H %cI', '--', ...files]).split(' ');
    return date && !cutOffCommits.has(hash) ? date.slice(0, 10) : null;
  } catch {
    return null; // No git here: no date is better than a wrong one.
  }
}

export async function writeSitemap(routes, dist, siteUrl) {
  const urls = routes
    .filter((r) => !r.noindex)
    .map((r) => {
      const loc = r.path === '/' ? `${siteUrl}/` : `${siteUrl}${r.path}`;
      const date = lastmod(r);
      return `  <url>\n    <loc>${loc}</loc>\n${date ? `    <lastmod>${date}</lastmod>\n` : ''}    <priority>${(r.priority ?? 0.5).toFixed(1)}</priority>\n  </url>`;
    });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  await fs.writeFile(path.join(dist, 'sitemap.xml'), xml);
  return urls.length;
}

export async function writeRobots(dist, siteUrl) {
  await fs.writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
}
