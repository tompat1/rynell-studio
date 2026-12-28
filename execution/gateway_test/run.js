// Checks who the gateway lets in, on this computer only. Usage: node execution/gateway_test/run.js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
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
  assert.deepEqual([images.length, left], [3, 9]);
  assert.match(images[0], /^iVBOR/);
  assert.equal((await (await fill('good')).json()).left, 8);
  assert.equal(asked, 1);
  ok('a Pro key gets three versions for one fill, hears how many are left, and is only checked once an hour');
  assert.equal((await fill('good', { width: '256' })).status, 502);
  assert.equal((await (await fill('good', { width: '272' })).json()).images.length, 2);
  assert.equal((await (await fill('good')).json()).left, 6);
  ok('a fill that gives nothing is not counted, and one failed version is no problem');
  const many = await Promise.all(Array.from({ length: 10 }, () => fill('good').then((r) => r.status)));
  assert.deepEqual([many.filter((s) => s === 200).length, many.filter((s) => s === 429).length], [6, 4]);
  assert.match((await (await fill('good')).json()).error, /all 10 AI fills for this month.*on 1 [A-Z]/);
  assert.equal((await (await fill('good2')).json()).left, 9);
  ok('one key gets exactly 10 a month, and does not use up another key’s');

  assert.equal((await style('bad')).status, 401);
  assert.equal((await style('good', { style: 'a castle' })).status, 400);
  assert.equal((await style('good', { style: 'toString' })).status, 400);
  assert.equal((await style('good', { width: '256' })).status, 502);
  ok('AI styles need a Pro key and one of our own styles');
  const styled = await (await style('good')).json(); // this key has no fills left
  assert.deepEqual([styled.images.length, styled.left], [1, 19]);
  const styles = await Promise.all(Array.from({ length: 22 }, () => style('good').then((r) => r.status)));
  assert.deepEqual([styles.filter((s) => s === 200).length, styles.filter((s) => s === 429).length], [19, 3]);
  assert.match((await (await style('good')).json()).error, /all 20 AI styles for this month.*on 1 [A-Z]/);
  ok('one key gets exactly 20 AI styles a month, next to its fills');

  // 75 pictures a day: 11 fills (33) and 20 styles so far. 7 more fills (21) leave room for one style.
  const all = await Promise.all(['good2', 'good3'].flatMap((key) => Array.from({ length: 9 }, () => fill(key).then((r) => r.status))));
  assert.deepEqual([all.filter((s) => s === 200).length, all.filter((s) => s === 429).length], [7, 11]);
  assert.match((await (await fill('good4')).json()).error, /used up for today/);
  assert.equal((await style('good4')).status, 200);
  assert.match((await (await style('good5')).json()).error, /used up for today/);
  ok('everyone together gets 75 pictures a day, fills and styles added up');
} catch (err) {
  await new Promise((r) => { setTimeout(r, 1000); }); // the worker's log lags a little
  console.log(log);
  throw err;
} finally {
  if (worker.exitCode === null) process.kill(-worker.pid);
  license.close();
  await fs.rm(store, { recursive: true, force: true });
}
