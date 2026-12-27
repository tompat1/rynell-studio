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
const fill = (key, extra = {}) => {
  const form = new FormData();
  const fields = { width: '512', height: '512', seed: '1', key, instanceId: 'device', ...extra };
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  form.append('image', new Blob(['x'], { type: 'image/png' }), 'a.png');
  return send('/api/fill', SITE, form);
};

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
  const picture = await fill('good');
  assert.deepEqual([picture.status, picture.headers.get('content-type')], [200, 'image/png']);
  assert.equal((await fill('good')).status, 200);
  assert.equal(asked, 1);
  ok('a Pro key gets a picture, and is only checked once an hour');
  const many = [];
  for (let i = 0; i < 6; i++) many.push(...await Promise.all(Array.from({ length: 25 }, () => fill('good').then((r) => r.status))));
  assert.deepEqual([many.filter((s) => s === 200).length, many.filter((s) => s === 429).length], [148, 2]);
  assert.equal((await fill('good2')).status, 200);
  ok('one key gets 150 pictures a day, and does not use up another key’s');
} catch (err) {
  await new Promise((r) => { setTimeout(r, 1000); }); // the worker's log lags a little
  console.log(log);
  throw err;
} finally {
  if (worker.exitCode === null) process.kill(-worker.pid);
  license.close();
  await fs.rm(store, { recursive: true, force: true });
}
