// IndexNow support (trim-3.md B7):
// 1. At build time, writeIndexNowKey(dist) writes dist/<INDEXNOW_KEY>.txt when INDEXNOW_KEY is set.
// 2. On deploy, run `npm run indexnow` (or `node scripts/indexnow.mjs --ping`) to submit all
//    URLs from dist/sitemap.xml to https://api.indexnow.org/indexnow.

import fs from 'node:fs/promises';
import path from 'node:path';

export async function writeIndexNowKey(distDir, key = process.env.INDEXNOW_KEY) {
  const clean = (key || '').trim();
  if (!clean) return false;
  await fs.writeFile(path.join(distDir, `${clean}.txt`), `${clean}\n`, 'utf8');
  return true;
}

async function pingIndexNow() {
  const key = (process.env.INDEXNOW_KEY || '').trim();
  const siteUrl = (process.env.SITE_URL || 'https://studio.rynell.org').replace(/\/+$/, '');
  if (!key) {
    console.log('indexnow: INDEXNOW_KEY not set — skipping ping.');
    return;
  }

  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const sitemapPath = path.join(root, 'dist', 'sitemap.xml');
  const xml = await fs.readFile(sitemapPath, 'utf8');
  const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (!urlList.length) {
    console.log('indexnow: no URLs found in dist/sitemap.xml');
    return;
  }

  const host = new URL(siteUrl).host;
  const payload = {
    host,
    key,
    keyLocation: `${siteUrl}/${key}.txt`,
    urlList
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`IndexNow returned ${res.status}: ${body}`);
  }
  console.log(`indexnow: submitted ${urlList.length} URLs for ${host} (HTTP ${res.status})`);
}

if (process.argv.includes('--ping')) {
  pingIndexNow().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
