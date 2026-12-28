// Pictures of the opening page at a few window sizes. Usage: node scripts/check-start.mjs <out folder>
import { chromium } from 'playwright';
import path from 'node:path';

const out = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, width, height] of [['wide', 1440, 820], ['big', 2200, 1200], ['phone', 390, 844], ['low', 1100, 560]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
  page.on('pageerror', (e) => { console.log('error', e.message); process.exitCode = 1; });
  await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
  await page.waitForFunction(() => document.querySelectorAll('#samples img').length === 4 && [...document.querySelectorAll('#samples img')].every((i) => i.complete));
  await page.waitForTimeout(400);
  if (await page.evaluate(() => [...document.querySelectorAll('.editor :is(button, label, #welcome)')].some((b) => !(innerWidth < 760 && b.closest('.tools')) && b.offsetWidth && b.getBoundingClientRect().right > innerWidth))) { console.log(`${name}: wider than the window`); process.exitCode = 1; }
  await page.screenshot({ path: path.join(out, `start-${name}.png`) });
  if (name === 'low') {
    await page.hover('label:has(#filler)');
    const fits = await page.evaluate(() => [...document.querySelectorAll('.ed-top [data-tip]')].every((b) => { b.dispatchEvent(new PointerEvent('pointerenter')); const r = b.getBoundingClientRect(); return b.classList.contains('left') ? r.right >= 230 : r.left + 230 <= innerWidth; }));
    if (!fits) { console.log('a tooltip runs off the window'); process.exitCode = 1; }
  }
  await page.close();
}
await browser.close();
