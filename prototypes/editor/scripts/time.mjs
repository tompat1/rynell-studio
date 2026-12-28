// How long the steps take with a big photo, and whether everything stays exact.
// Usage: EDITOR_URL=… [BROWSER=webkit|firefox] node scripts/time.mjs <out folder with the models> <photo>
import * as playwright from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';

const [out, photo] = process.argv.slice(2);
const name = path.parse(photo).name;
const { BROWSER = 'chromium' } = process.env;
const ctx = await playwright[BROWSER].launchPersistentContext(path.join(out, '.profile'), { headless: true, viewport: { width: 1400, height: 900 }, ...(BROWSER === 'chromium' ? { channel: 'chrome', args: ['--enable-unsafe-webgpu'] } : {}) });
await ctx.route(/\/api\/send/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); // tests aren't counted
const page = await ctx.newPage();
page.setDefaultTimeout(150000); // without the graphics chip, finding everything can take minutes
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('ERROR', m.text().slice(0, 300)); });
page.on('dialog', (d) => d.accept());
page.on('crash', () => { console.log('CRASHED'); process.exit(1); });
await page.addInitScript(() => { delete window.showSaveFilePicker; });
const cdp = BROWSER === 'chromium' ? await ctx.browser()?.newBrowserCDPSession().catch(() => null) : null;
const memory = async () => {
  if (!cdp) return '';
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  const { execSync } = await import('node:child_process');
  return processInfo.filter((p) => ['renderer', 'GPU'].includes(p.type)).map((p) => `${p.type} ${Math.round(execSync(`ps -o rss= -p ${p.id}`) / 1024)} MB`).join(', ');
};
const step = async (label, fn) => { const t = Date.now(); const r = await fn(); console.log(label.padEnd(28), `${((Date.now() - t) / 1000).toFixed(1)} s`, r ?? ''); };
const shot = (n) => page.screenshot({ path: path.join(out, `time-${name}-${n}.png`) });
// The longest the page didn't react during something.
const smooth = async (fn) => {
  await page.evaluate(() => { let last = performance.now(); window.worst = 0; window.frames = 0; const f = () => { const n = performance.now(); window.worst = Math.max(window.worst, n - last); window.frames++; last = n; window.loop = requestAnimationFrame(f); }; f(); });
  await fn();
  return page.evaluate(() => { cancelAnimationFrame(window.loop); return `longest stop ${Math.round(window.worst)} ms`; });
};
try {
  await page.goto(process.env.EDITOR_URL);
  await page.waitForFunction(() => window.editor?.state().ready, null, { timeout: 40000 });
  await page.evaluate(() => { // the looks need Pro
    const v = JSON.stringify({ key: 'test', instanceId: 'test', activatedAt: Date.now(), checkedAt: Date.now() });
    localStorage.setItem('rynell_pro_v1', v);
    dispatchEvent(new StorageEvent('storage', { key: 'rynell_pro_v1', newValue: v }));
  });
  await step('open', async () => { await page.setInputFiles('#file', photo); await page.waitForFunction(() => window.editor.state().doc); return page.evaluate(() => { const { doc } = window.editor.state(); return `${doc.w} × ${doc.h}`; }); });
  await page.waitForTimeout(500);
  await step('find all', async () => { const s = await smooth(async () => { await page.click('#get-yes'); await page.waitForFunction(() => window.editor.state().summary?.total); }); return `${s}; ${await page.evaluate(() => window.editor.state().layers.map((l) => `${l.label} ${l.bitmap.width}×${l.bitmap.height}`).join(', '))}`; });
  await step('same as the photo?', () => page.evaluate(() => {
    const { photo: p, doc } = window.editor.state();
    const a = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); a.drawImage(p, 0, 0);
    const b = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); window.editor.paint(b);
    const x = a.getImageData(0, 0, doc.w, doc.h).data; const y = b.getImageData(0, 0, doc.w, doc.h).data;
    let n = 0; for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 2) n++;
    return n ? `NO: ${n} values differ` : 'yes';
  }));
  await shot('found');
  const v = await page.locator('#view').boundingBox();
  const mid = await page.evaluate(() => { const { doc, layers } = window.editor.state(); const l = layers.reduce((a, b) => (b.bitmap.width * b.bitmap.height > a.bitmap.width * a.bitmap.height ? b : a)); window.big = l.id; return [(l.x + l.bitmap.width / 2) / doc.w, (l.y + l.bitmap.height / 2) / doc.h]; });
  const p = [v.x + v.width * mid[0], v.y + v.height * mid[1]];
  await step('drag', () => smooth(async () => { await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 120, p[1] - 40, { steps: 20 }); await page.mouse.up(); }));
  await shot('moved');
  await page.evaluate(() => { // the big layer over plain grey, at full size
    const l = window.editor.state().layers.find((o) => o.id === window.big); const s = 700;
    const c = new OffscreenCanvas(s * 2, s); const g = c.getContext('2d'); g.fillStyle = '#b8b'; g.fillRect(0, 0, s * 2, s);
    const { width: w, height: h } = l.bitmap; g.save(); g.beginPath(); g.rect(0, 0, s - 4, s); g.clip(); g.drawImage(l.bitmap, -w * 0.45, 0); g.restore(); g.beginPath(); g.rect(s, 0, s, s); g.clip(); g.drawImage(l.bitmap, s - w * 0.35, s - h);
    return c.convertToBlob().then((b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }));
  }).then((u) => fs.writeFile(path.join(out, `time-${name}-edge.png`), Buffer.from(u.split(',')[1], 'base64')));
  await page.keyboard.press('Meta+z');
  await page.click('[data-key=bg-row]');
  await page.evaluate(() => { document.getElementById('style').open = true; });
  await step('look on the background', () => smooth(async () => { await page.selectOption('#s-look', 'warm'); await page.waitForTimeout(100); }));
  await step('its slider, 10 steps', () => smooth(async () => { for (let i = 0; i < 10; i++) await page.evaluate((n) => { const el = document.getElementById('s-strength'); el.value = n; el.dispatchEvent(new Event('input', { bubbles: true })); return new Promise(requestAnimationFrame); }, 90 - i * 5); }));
  await page.evaluate(() => document.getElementById('s-strength').dispatchEvent(new Event('change', { bubbles: true })));
  await shot('look');
  await page.keyboard.press('Meta+z'); await page.keyboard.press('Meta+z');
  await page.evaluate(() => window.editor.setSelected([window.big]));
  await step('sticker around a layer', () => smooth(async () => { await page.selectOption('#s-fx', 'sticker'); await page.waitForTimeout(100); }));
  await shot('sticker');
  await page.keyboard.press('Meta+z');
  await step('erase on a layer', () => smooth(async () => { await page.evaluate(() => window.editor.setSelected([window.big])); await page.keyboard.press('e'); await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 80, p[1] + 20, { steps: 15 }); await page.mouse.up(); }));
  await step('restore on a layer', () => smooth(async () => { await page.click('#restore'); await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(p[0] + 80, p[1] + 20, { steps: 15 }); await page.mouse.up(); }));
  await step('erase the background', () => smooth(async () => { await page.click('[data-key=bg-row]'); await page.click('#erase'); await page.mouse.move(v.x + v.width * 0.06, v.y + v.height * 0.1); await page.mouse.down(); await page.mouse.move(v.x + v.width * 0.12, v.y + v.height * 0.1, { steps: 15 }); await page.mouse.up(); await page.waitForFunction(() => !document.getElementById('undo').disabled); }));
  await page.click('#move');
  console.log('memory'.padEnd(28), await memory());
  await step('make the JPG', () => smooth(async () => { await page.click('#save'); await page.waitForFunction(() => !document.getElementById('pic-save').disabled); console.log('   ', await page.textContent('#pic-info')); }));
  await page.click('#save-close');
  let file;
  await step('save the project', () => smooth(async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Meta+s')]); file = path.join(out, `time-${name}.rynell`); await fs.copyFile(await d.path(), file); console.log('   ', `${((await fs.stat(file)).size / 1e6).toFixed(1)} MB`); }));
  await step('open the project', () => smooth(async () => { await page.setInputFiles('#file', file); await page.waitForFunction(() => window.editor.state().summary?.reopened); }));
  await step('merge all', () => smooth(async () => { await page.click('#merge-all'); await page.waitForFunction(() => !window.editor.state().layers.length); }));
  await page.keyboard.press('Meta+z');
  await step('merge every layer into one', () => smooth(async () => { await page.evaluate(() => window.editor.setSelected(window.editor.state().layers.map((l) => l.id))); if (await page.isEnabled('#merge')) await page.click('#merge'); }));
  console.log('memory'.padEnd(28), await memory());
} catch (err) {
  console.log('FAILED', err.message.slice(0, 400));
  await shot('failed');
}
await ctx.close();
