// Pictures of the opening page at a few window sizes. Usage: node scripts/check-start.mjs <out folder>
import { chromium } from 'playwright';
import path from 'node:path';

const out = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, width, height] of [['wide', 1440, 820], ['big', 2200, 1200], ['phone', 390, 844], ['low', 1100, 560]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => { console.log('error', e.message); process.exitCode = 1; });
  await page.goto('http://localhost:5199/');
  await page.waitForFunction(() => document.querySelectorAll('#samples img').length === 4 && [...document.querySelectorAll('#samples img')].every((i) => i.complete));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, `start-${name}.png`) });
  await page.close();
}
await browser.close();
