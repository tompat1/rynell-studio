// Says yes to the download once, so the other checks start with the models in place.
// Usage: node scripts/get-models.mjs <out folder>   (EDITOR_URL for another address than the workbench)
import { chromium } from 'playwright';
import path from 'node:path';

const ctx = await chromium.launchPersistentContext(path.join(process.argv[2], '.profile'), { channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
await page.goto(process.env.EDITOR_URL || 'http://localhost:5199/');
await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
await page.click('#samples button:nth-child(1)');
await page.waitForTimeout(300);
if (await page.isVisible('#get-yes')) await page.click('#get-yes');
await page.waitForFunction(() => window.editor.state().summary?.total, null, { timeout: 60000 });
console.log('the models are in place');
await ctx.close();
