import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { home, session, says, replies } from './pretend.mjs';

const h = home(), CLI = fileURLToPath(new URL('../scripts/deskfloor.mjs', import.meta.url)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
session(h, 's1', [says('Tidy the readme'), replies('The readme is tidy.')]);
const cli = (...a) => spawnSync(process.execPath, [CLI, ...a], { env: process.env, encoding: 'utf8', timeout: 20_000 });
const child = spawn(process.execPath, [CLI, 'serve', '--port', String(20_000 + process.pid % 30_000)], { env: process.env, stdio: 'ignore' });
let port = 0;
for (let i = 0; i < 100 && !port; i++) { await wait(100); try { port = JSON.parse(fs.readFileSync(path.join(h.office, 'running.json'), 'utf8')).port; } catch {} }
const key = fs.readFileSync(path.join(h.office, 'key'), 'utf8').trim(), K = { 'X-Deskfloor-Key': key };
const ask = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const r = http.request({ host: '127.0.0.1', port, path: url, method, headers }, (res) => { let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, text: t })); });
  r.on('error', no); r.end(body);
});
const post = (url, data, headers = {}) => ask(url, { method: 'POST', body: JSON.stringify(data), headers: { ...K, 'X-Deskfloor': '1', 'Content-Type': 'application/json', ...headers } });
test.after(async () => { child.kill(); await wait(200); h.clean(); });

test('nothing is given out without the key', async () => {
  for (const u of ['/api/office', '/api/assets?agent=s1', '/api/asset?id=x', '/api/find?q=readme']) assert.equal((await ask(u)).status, 401, u);
  assert.equal((await ask('/api/office', { headers: { 'X-Deskfloor-Key': 'wrong' } })).status, 401);
  const ok = await ask('/api/office', { headers: K });
  assert.equal(ok.status, 200);
  assert.ok(JSON.parse(ok.text).parts.agents.some((a) => a.id === 's1'));
});
test('other websites cannot reach in', async () => {
  assert.equal((await ask('/', { headers: { Host: 'evil.example' } })).status, 403);
  assert.equal((await post('/api/config', { theme: 'garden' }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/config', { theme: 'garden' }, { 'X-Deskfloor': '' })).status, 403);
  assert.equal((await post('/api/config', { theme: 'garden' }, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal((await ask('/', { method: 'PUT' })).status, 405);
});
test('files outside the page folder stay out of reach', async () => {
  for (const u of ['/../lib/server.js', '/..%2flib%2fserver.js', '/%2e%2e/package.json', '/main.js.map']) assert.notEqual((await ask(u)).status, 200, u);
  assert.equal((await ask('/main.js')).status, 200);
});
test('the page may only load its own files', async () => {
  const p = (await ask('/')).headers['content-security-policy'];
  assert.match(p, /default-src 'none'/);
  assert.doesNotMatch(p, /https?:|unsafe|\*/);
});
test('a pass opens the office in a browser, a made-up one does not', async () => {
  const { pass } = JSON.parse((await post('/api/pass', {})).text);
  assert.match((await ask(`/?k=${pass}`)).headers['set-cookie'][0], /HttpOnly; SameSite=Strict/);
  assert.equal((await ask('/?k=made-up')).headers['set-cookie'], undefined);
});
test('odd requests get a clear answer', async () => {
  assert.equal((await post('/api/nothing', {})).status, 404);
  assert.equal((await post('/api/__proto__', {})).status, 404);
  assert.equal((await ask('/api/config', { method: 'POST', body: '{', headers: { ...K, 'X-Deskfloor': '1', 'Content-Type': 'application/json' } })).status, 400);
});
test('settings changed on the page are saved', async () => {
  assert.equal((await post('/api/config', { theme: 'orbit' })).status, 200);
  assert.match(cli('config', 'theme').stdout, /orbit/);
});
test('the typed commands answer', () => {
  assert.match(cli('find', 'readme').stdout, /claude --resume s1/);
  for (const c of ['brief', 'standup', 'usage', 'check', 'tasks', 'status']) { const r = cli(c); assert.equal(r.status, 0, `${c}: ${r.stderr}`); assert.ok(r.stdout.trim(), c); }
  assert.equal(cli('no-such-command').status, 1);
});
