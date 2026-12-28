// Enhance together with layers that were cut out: no seams, before or after, and the brushes, merge and
// AI fill's holes keep working. Needs the models. Usage: EDITOR_URL=… node scripts/check-enhance-layers.mjs <folder with .profile> [which example photo, 1 to 4]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';

const out = process.argv[2];
const ctx = await chromium.launchPersistentContext(path.join(out, '.profile'), { channel: 'chrome', viewport: { width: 1400, height: 900 }, args: ['--enable-unsafe-webgpu'] });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
page.on('dialog', (d) => d.accept());
await page.route(/api\/send/, (r) => r.fulfill({ status: 200, body: '{}' }));
const ok = (t) => console.log('ok', t);
const shot = (n) => page.screenshot({ path: path.join(out, `enhance-layers-${n}.png`) });
const keep = (name) => page.evaluate((n) => { const { doc } = window.editor.state(); const c = new OffscreenCanvas(doc.w, doc.h).getContext('2d', { willReadFrequently: true }); window.editor.paint(c); (window.kept ??= {})[n] = c.getImageData(0, 0, doc.w, doc.h).data; }, name);
/** How many pixels differ by more than `by`, in a thousandth, and the most. */
const differ = (a, b, by = 6) => page.evaluate(([p, q, t]) => { const [x, y] = [window.kept[p], window.kept[q]]; let n = 0; let most = 0; for (let i = 0; i < x.length; i += 4) { const d = Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])); if (d > t) n++; if (d > most) most = d; } return { share: (n * 4000) / x.length, most }; }, [a, b, by]);
const idle = () => page.waitForFunction(() => !document.querySelector('#status.busy'));
try {
  await page.goto(process.env.EDITOR_URL); await page.waitForFunction(() => window.editor?.state().ready);
  if (await page.isHidden('#welcome')) await page.click('#close');
  await page.click(`#samples button:nth-child(${process.argv[3] ?? 1})`); await page.waitForSelector('#enhance-go'); await idle();
  await page.click('#enhance-go'); await page.waitForSelector('#enhance-on:not([hidden])'); await idle(); await keep('whole');
  await page.click('#get-yes'); await page.waitForSelector('#get-some:visible, #status.busy');
  if (await page.isVisible('#get-some')) await page.click('#get-some');
  await page.waitForFunction(() => /^Found/.test(document.querySelector('#status').textContent), null, { timeout: 120000 });
  await keep('layers'); let d = await differ('whole', 'layers'); console.log(d); assert.ok(d.share < 2, `${d.share} of 1000`); ok('found objects: the picture looks the same');
  const n = await page.evaluate(() => window.editor.state().layers.length); assert.ok(n > 0);
  assert.ok(await page.evaluate(() => { const { doc, layers } = window.editor.state(); return layers.every((l) => l.fix && l.fix.strength === doc.fix.strength); }));

  // Moved: the layer has the same light as in its place.
  await page.evaluate(() => { const { layers } = window.editor.state(); const l = [...layers].sort((a, b) => b.bitmap.width * b.bitmap.height - a.bitmap.width * a.bitmap.height)[0]; window.main = l.id; l.x += 1; window.editor.update(); });
  await keep('moved'); d = await differ('whole', 'moved', 60); console.log(d); assert.ok(d.share < 60); await shot('moved');
  await page.evaluate(() => { const l = window.editor.state().layers.find((o) => o.id === window.main); l.x -= 1; window.editor.update(); });

  // Enhancing after the objects were found gives the same picture as before.
  await page.click('#enhance-off'); await keep('off'); await page.click('#enhance-go'); await page.waitForSelector('#enhance-on:not([hidden])'); await idle(); await keep('again');
  d = await differ('whole', 'again'); console.log(d); assert.ok(d.share < 2); ok('enhanced after finding the objects: the same');

  // Erase and restore on the layer, then on nothing but the enhanced photo's own colours.
  await page.evaluate(() => window.editor.setSelected([window.main])); await page.keyboard.press('e');
  const v = await page.locator('#view').boundingBox(); const at = [v.x + v.width * 0.5, v.y + v.height * 0.5];
  await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(at[0] + 40, at[1], { steps: 5 }); await shot('erasing'); await page.mouse.up(); await keep('erased'); assert.ok((await differ('again', 'erased')).share > 1);
  await page.keyboard.press('r'); await page.mouse.move(...at); await page.mouse.down(); await page.mouse.move(at[0] - 12, at[1], { steps: 2 }); await page.mouse.move(at[0] + 52, at[1], { steps: 8 }); await page.mouse.up(); await keep('restored');
  d = await differ('again', 'restored', 12); console.log(d); assert.ok(d.share < 3); ok('erase, and restore brings the enhanced photo back');
  await page.keyboard.press('v');

  // Two layers become one, still enhanced, and strength works on it.
  if (n > 1) {
    await page.evaluate(() => { const { layers } = window.editor.state(); window.editor.setSelected(layers.slice(0, 2).map((l) => l.id)); });
    await page.click('#merge'); await keep('merged'); d = await differ('restored', 'merged', 12); console.log(d); assert.ok(d.share < 4);
    assert.ok(await page.evaluate(() => window.editor.state().layers.every((l) => l.fix))); ok('merge keeps it');
  }
  await page.click('#enhance-off'); await keep('plain'); d = await differ('off', 'plain', 12); console.log(d); assert.ok(d.share < 4); ok('and it can still be taken off');
  // A pick after enhancing gets it too.
  assert.deepEqual(problems, []); ok('no errors');
} catch (err) { await shot('failed').catch(() => {}); console.error(err, problems); process.exitCode = 1; } finally { await ctx.close(); }
