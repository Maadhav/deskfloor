import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { home, session, says, uses, result, replies } from './pretend.mjs';

const h = home(), pad = path.join(h.root, 'claude-1', 'scratchpad');
fs.mkdirSync(path.join(pad, 'copied'), { recursive: true });
const put = (name, text = 'x') => { fs.writeFileSync(path.join(pad, name), text); return path.join(pad, name); };
put('report.html', '<h1>Hi</h1>'); put('notes.md'); put('shot.png', 'x'.repeat(3000)); put('.env'); put('server.key'); put('api-token.txt'); put('my_secrets.json');
for (let i = 0; i < 40; i++) put(path.join('copied', `f${i}.js`));
const outside = path.join(h.root, 'outside.txt'), wrote = path.join(h.root, 'made.py');
fs.writeFileSync(outside, 'private'); fs.writeFileSync(wrote, 'print(1)');
let links = true; try { fs.symlinkSync(outside, path.join(pad, 'link.txt')); } catch { links = false; }
session(h, 's1', [says('Make things'), uses('Bash', { command: `python3 ${pad}/x.py` }, 4, 't1'), result('t1'), uses('Write', { file_path: wrote }, 4, 't2'), result('t2', { toolUseResult: { type: 'create', filePath: wrote } }),
  uses('Write', { file_path: path.join(h.root, 'lost.md') }, 4, 't3'), result('t3', { toolUseResult: { type: 'create', filePath: path.join(h.root, 'lost.md') } }), replies('Made.')]);
const { Office } = await import('../lib/office.js'), { Desk } = await import('../lib/desk.js'), { loadConfig } = await import('../lib/config.js');
const office = new Office(loadConfig(), new Desk());
await office.refresh();
const list = office.assets.list('s1'), named = (n) => list.find((x) => x.name === n);
test.after(h.clean);

test('lists what an agent wrote and what is in its scratchpad', () => {
  for (const n of ['report.html', 'notes.md', 'shot.png', 'made.py']) assert.ok(named(n), n);
  assert.equal(named('copied').kind, 'folder');
  assert.equal(named('copied').count, 40);
});
test('leaves out anything that sounds like a secret', () => { for (const n of ['.env', 'server.key', 'api-token.txt', 'my_secrets.json']) assert.equal(named(n), undefined, n); });
test('marks files that have gone', () => { assert.equal(named('lost.md').gone, true); assert.equal(named('lost.md').open, false); });
test('opens only files on a list, and pages are cut off', async () => {
  assert.equal(await office.assets.open('made-up'), null);
  assert.equal(await office.assets.open('../../outside.txt'), null);
  const page = await office.assets.open(named('report.html').id);
  assert.match(page.policy, /^sandbox allow-scripts; default-src 'none'/);
  assert.doesNotMatch(page.policy, /allow-same-origin|connect-src/);
});
test('does not follow links out of the scratchpad', { skip: !links }, () => assert.equal(named('link.txt'), undefined));
test('a file swapped for a link after listing is refused', { skip: !links }, async () => {
  const id = named('notes.md').id;
  fs.rmSync(path.join(pad, 'notes.md'));
  fs.symlinkSync(outside, path.join(pad, 'notes.md'));
  assert.equal(await office.assets.open(id), null);
});
