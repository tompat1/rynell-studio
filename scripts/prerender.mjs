// Writes real HTML for every route into dist/, after `vite build` (client) and
// `vite build --ssr src/entry-server.jsx --outDir dist-ssr` (renderer).
// Cloudflare Pages serves /pro from dist/pro.html, and dist/404.html (with a real 404 status)
// for anything else.
// React's production build (no dev warnings, same markup as the browser bundle).
process.env.NODE_ENV = 'production';

import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeOgImages, writeRobots, writeSitemap } from './seo-assets.mjs';
import { writeIndexNowKey } from './indexnow.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'dist');
const ssrDir = path.join(root, 'dist-ssr');

const { render, buildHead, ROUTES, NOT_FOUND_ROUTE, SITE_URL } = await import(
  pathToFileURL(path.join(ssrDir, 'entry-server.js')).href
);

const template = await fs.readFile(path.join(dist, 'index.html'), 'utf8');
if (!template.includes('<!--app-head-->') || !template.includes('<div id="root"></div>')) {
  throw new Error('index.html is missing the <!--app-head--> marker or the empty #root');
}

const fileFor = (route) => {
  if (route.kind === 'not-found') return '404.html';
  if (route.path === '/') return 'index.html';
  return `${route.path.slice(1)}.html`;
};

const written = [];
for (const route of [...ROUTES, NOT_FOUND_ROUTE]) {
  const appHtml = render(route.path);
  const page = template
    .replace(/<title>[\s\S]*?<\/title>\s*/, '')
    .replace('<!--app-head-->', buildHead(route))
    .replace('<div id="root"></div>', `<div id="root" data-route="${route.path}">${appHtml}</div>`);
  const file = path.join(dist, fileFor(route));
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, page);
  written.push(`${fileFor(route)} (${(Buffer.byteLength(page) / 1024).toFixed(1)} KB)`);
}

await writeOgImages(ROUTES, dist);
const sitemapCount = await writeSitemap(ROUTES, dist, SITE_URL);
await writeRobots(dist, SITE_URL);
const wroteIndexNow = await writeIndexNowKey(dist);

await fs.rm(ssrDir, { recursive: true, force: true });
console.log(`prerender: ${written.length} pages, ${ROUTES.length} share images, ${sitemapCount} sitemap URLs${wroteIndexNow ? ', IndexNow key file' : ''}`);
