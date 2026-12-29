// Checks who the gateway lets in, on this computer only. Usage: node execution/gateway_test/run.js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const BASE = 'http://localhost:8931';
const SITE = { Origin: 'https://studio.rynell.org' };
const ADMIN = { Authorization: 'Bearer only-for-the-local-test-0123456789' };
const ok = (text) => console.log('ok', text);

// Stands in for the site's /api/license.
let asked = 0;
const license = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    asked += 1;
    const { key } = JSON.parse(body);
    res.writeHead(key === 'down' ? 502 : 200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(key.startsWith('good') ? { valid: true } : { valid: false, reason: key === 'down' ? 'unavailable' : 'invalid' }));
  });
}).listen(8932);

const store = await fs.mkdtemp(path.join(os.tmpdir(), 'gateway-test-'));
const worker = spawn('npx', ['--yes', 'wrangler@4.177.0', 'dev', '--config', path.join(import.meta.dirname, 'wrangler.toml'), '--port', '8931', '--ip', 'localhost', '--persist-to', store], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
for (const s of [worker.stdout, worker.stderr]) s.on('data', (d) => { log += d; });

const send = (route, headers, body, method = 'POST') => fetch(BASE + route, { method, headers, body });
const status = async (...args) => { const r = await send(...args); await r.arrayBuffer(); return r.status; };
const process_ = (headers = SITE) => send('/api/process', headers, JSON.stringify({ modelType: 'art', imageBase64: 'data:image/png;base64,AAAA', prompt: 'x' }));
const fill = (key, extra = {}, route = '/api/fill') => {
  const form = new FormData();
  const fields = { width: '512', height: '512', seed: '1', key, instanceId: 'device', ...extra };
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('image', new Blob(['x'], { type: 'image/png' }), 'a.png');
  return send(route, SITE, form);
};
const credits = async (key) => { const r = await fill(key, {}, '/api/credits'); return [r.status, await r.json()]; };
let messages = 0;
/** A message from Polar, signed like theirs. */
const polar = async (type, order, { key = Buffer.from('b25seS1mb3ItdGhlLWxvY2FsLXRlc3Q=', 'base64'), age = 0, change = '' } = {}) => {
  const body = JSON.stringify({ type, timestamp: new Date().toISOString(), data: { status: 'paid', paid: true, product_id: 'the-pack', ...order } });
  const id = `msg_${messages++}`;
  const time = String(Math.floor(Date.now() / 1000) - age);
  const mark = createHmac('sha256', key).update(`${id}.${time}.${body}`).digest('base64');
  const r = await send('/api/polar', { 'webhook-id': id, 'webhook-timestamp': time, 'webhook-signature': `v1,AAAA v1,${mark}` }, body + change);
  return [r.status, await r.text()];
};
const style = (key, extra = {}) => fill(key, { style: 'manga', ...extra }, '/api/style');

try {
  for (let i = 0; !log.includes('Ready on'); i++) {
    assert(i < 120 && worker.exitCode === null, `the worker did not start:\n${log}`);
    await new Promise((r) => { setTimeout(r, 250); });
  }

  const page = JSON.stringify({ content: { hero: { title: 'test' } } });
  assert.equal(await status('/api/cms/content', SITE, page), 401);
  assert.equal(await status('/api/cms/content', { ...SITE, Authorization: 'Bearer wrong' }, page), 401);
  assert.equal(await status('/api/cms/upload', SITE, '{}'), 401);
  assert.equal(await status('/api/cms/history', SITE, undefined, 'GET'), 401);
  ok('strangers cannot change content, upload or list versions');
  assert.equal((await (await send('/api/cms/content', SITE, undefined, 'GET')).json()).content, null);
  assert.equal(await status('/api/cms/content', ADMIN, page), 200);
  assert.equal((await (await send('/api/cms/content', SITE, undefined, 'GET')).json()).content.hero.title, 'test');
  ok('the admin token can, and everyone can still read the content');

  assert.equal((await process_({})).status, 403);
  assert.equal((await process_({ Origin: 'https://example.com' })).status, 403);
  ok('AI requests from elsewhere are refused');
  assert.equal((await process_({ ...SITE, 'X-Test-Studio': '' })).status, 404);
  ok('the AI Studio route is closed unless it is switched on');
  const first = await process_();
  assert.equal(first.status, 200);
  assert.match((await first.json()).outputUrl, /^data:image\/png/);
  const rest = await Promise.all(Array.from({ length: 34 }, () => process_().then((r) => r.status)));
  assert.deepEqual([rest.filter((s) => s === 200).length, rest.filter((s) => s === 429).length], [29, 5]);
  ok('one visitor gets exactly 30 a day, even when asking all at once');

  assert.equal((await fill('')).status, 401);
  assert.equal((await fill('bad')).status, 401);
  assert.equal((await fill('down')).status, 503);
  assert.equal((await fill('good', { width: '5000' })).status, 400);
  ok('AI fill needs a working Pro key and a sensible picture');
  asked = 0;
  const first3 = await fill('good');
  assert.equal(first3.status, 200);
  const { images, left } = await first3.json();
  assert.deepEqual([images.length, left], [3, 29]);
  assert.match(images[0], /^iVBOR/);
  assert.equal((await (await fill('good')).json()).left, 28);
  assert.equal(asked, 1);
  ok('a Pro key gets three versions for one fill, hears how many are left, and is only checked once an hour');
  assert.equal((await fill('good', { width: '256' })).status, 502);
  assert.equal((await (await fill('good', { width: '272' })).json()).images.length, 2);
  assert.equal((await (await fill('good')).json()).left, 26);
  ok('a fill that gives nothing is not counted, and one failed version is no problem');
  assert.equal((await style('bad')).status, 401);
  assert.equal((await style('good', { style: 'a castle' })).status, 400);
  assert.equal((await style('good', { style: 'toString' })).status, 400);
  assert.equal((await style('good', { width: '256' })).status, 502);
  ok('AI styles need a Pro key and one of our own styles');
  const styled = await (await style('good')).json();
  assert.deepEqual([styled.images.length, styled.left], [1, 25]);
  assert.deepEqual((await credits('good')).map((v) => v.left ?? v), [200, 25]);
  assert.deepEqual((await credits('good')).map((v) => v.each ?? v), [200, 30]);
  assert.match((await credits('good'))[1].renews, /^1 [A-Z]/);
  assert.equal((await credits('bad'))[0], 401);
  assert.equal((await credits('down'))[0], 503);
  assert.equal((await credits('good9'))[1].left, 30);
  ok('fills and styles come out of the same credits, and asking how many are left uses none');
  const many = await Promise.all(Array.from({ length: 30 }, (_, i) => (i % 2 ? fill : style)('good').then((r) => r.status)));
  assert.deepEqual([many.filter((s) => s === 200).length, many.filter((s) => s === 429).length], [25, 5]);
  for (const ask of [fill, style]) assert.match((await (await ask('good')).json()).error, /used all your AI credits.*30 new ones on 1 [A-Z]/);
  assert.equal((await credits('good'))[1].left, 0);
  assert.equal((await (await fill('good2')).json()).left, 29);
  ok('one key gets exactly 30 credits a month, even when asking all at once, and does not use up another key’s');

  // Far more than the 75 pictures a day that all customers used to share.
  const keys = ['good3', 'good4', 'good5', 'good6'];
  for (const key of keys) {
    const all = await Promise.all(Array.from({ length: 30 }, () => fill(key).then((r) => r.status)));
    assert.equal(all.filter((s) => s === 200).length, 30, key);
  }
  ok('four customers can use all their credits on the same day');
  // The safety stop: 500 pictures a day. Those four took 360.
  const last = await Promise.all(['good7', 'good8'].flatMap((key) => Array.from({ length: 30 }, () => fill(key).then((r) => r.status))));
  const got = last.filter((s) => s === 200).length;
  assert.ok(got > 0 && got < 60, `${got}`);
  assert.match((await (await fill('good9')).json()).error, /paused until midnight UTC\. No credit was used/);
  assert.equal((await credits('good9'))[1].left, 30);
  ok('the safety stop works, and takes no credits');

  // Bought credits. good9 has all its monthly ones, but the safety stop is on. good has none left.
  const ref = async (key) => (await credits(key))[1].ref;
  const forGood = { metadata: { reference_id: await ref('good') } };
  const extra = async (key) => (await credits(key))[1].extra;
  assert.match(forGood.metadata.reference_id, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(await credits('good')).includes('"good"'));
  assert.deepEqual([(await polar('order.paid', { id: 'o1', ...forGood }, { key: 'wrong' }))[0], (await polar('order.paid', { id: 'o1', ...forGood }, { age: 600 }))[0], (await polar('order.paid', { id: 'o1', ...forGood }, { change: ' ' }))[0], await status('/api/polar', {}, '{}')], [403, 403, 403, 403]);
  assert.deepEqual(await polar('order.paid', { id: 'o1', ...forGood, product_id: 'pro' }), [202, 'Not ours']);
  assert.deepEqual(await polar('order.paid', { id: 'o1', ...forGood, paid: false, status: 'pending' }), [202, 'Nothing to do']);
  assert.deepEqual(await polar('order.paid', { id: 'o0', metadata: {} }), [202, 'No key']);
  assert.equal(await extra('good'), 0);
  ok('only a signed, recent, paid order for the pack counts');
  const twice = await Promise.all([1, 2, 3].map(() => polar('order.paid', { id: 'o1', ...forGood })));
  assert.deepEqual(twice.map(([, t]) => t).sort(), ['Added', 'Done before', 'Done before']);
  assert.equal(await extra('good'), 150);
  assert.equal((await polar('order.paid', { id: 'o2', ...forGood }, { key: 'whsec_b25seS1mb3ItdGhlLWxvY2FsLXRlc3Q=' }))[1], 'Added'); // Polar's older kind of secret
  assert.equal(await extra('good'), 300);
  ok('an order gives 150 credits, once, and packs add up');
  const bought = await (await fill('good')).json();
  assert.deepEqual([bought.images.length, bought.left, bought.extra], [3, 0, 299]);
  assert.equal((await fill('good', { width: '256' })).status, 502);
  assert.equal(await extra('good'), 299);
  ok('bought credits work when the monthly ones are gone and in spite of the safety stop, and a failure is given back');
  assert.equal(await status('/api/credits/order?id=o1', SITE, undefined, 'GET'), 401);
  const order = await (await send('/api/credits/order?id=o1', ADMIN, undefined, 'GET')).json();
  assert.deepEqual([order.n, order.refunded, order.extraLeft], [150, false, 299]);
  assert.equal(await status('/api/credits/order?id=nope', ADMIN, undefined, 'GET'), 404);
  ok('the admin can look up an order');
  const back = { ...forGood, status: 'refunded' };
  assert.equal((await polar('order.refunded', { id: 'o1', ...forGood, status: 'partially_refunded' }))[1], 'Nothing to do');
  assert.deepEqual([(await polar('order.refunded', { id: 'o1', ...back }))[1], (await polar('order.refunded', { id: 'o1', ...back }))[1]], ['Taken back', 'Done before']);
  assert.equal(await extra('good'), 149);
  await polar('order.refunded', { id: 'o2', ...back });
  assert.equal(await extra('good'), 0);
  assert.equal((await fill('good')).status, 429);
  await polar('order.refunded', { id: 'o3', ...back });
  assert.equal((await polar('order.paid', { id: 'o3', ...forGood }))[1], 'Done before');
  assert.equal(await extra('good'), 0);
  ok('a refund takes them back, never below zero, also when it comes first');
  await polar('order.paid', { id: 'o4', metadata: { reference_id: await ref('good10') } });
  const mixed = await (await fill('good10')).json(); // the safety stop: the monthly ones wait
  assert.deepEqual([mixed.left, mixed.extra], [30, 149]);
  ok('while the safety stop is on, bought credits go first');
} catch (err) {
  await new Promise((r) => { setTimeout(r, 1000); }); // the worker's log lags a little
  console.log(log);
  throw err;
} finally {
  if (worker.exitCode === null) process.kill(-worker.pid);
  license.close();
  await fs.rm(store, { recursive: true, force: true });
}
