import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { home, session, lines, says, replies, uses, result } from './pretend.mjs';

const h = home(), { Office } = await import('../lib/office.js'), { Desk } = await import('../lib/desk.js'), { loadConfig } = await import('../lib/config.js'), { Log } = await import('../lib/logs.js');
test.after(h.clean);
const view = async () => { const o = new Office(loadConfig(), new Desk()); await o.refresh(); return o.view(); };
const byId = (v, id) => v.agents.find((a) => a.id === id);

test('each session gets the right state', async () => {
  session(h, 'finished', [says('Tidy the readme'), replies('All tidy.')]);
  session(h, 'asking', [says('Ship it'), replies('Should I ship today or tomorrow?')]);
  session(h, 'working', [says('Run the tests', 1), uses('Bash', { command: 'npm test', description: 'Run the tests' }, 0.2)]);
  session(h, 'halted', [says('Do a long job', 60), uses('Bash', { command: 'x' }, 59, 'tx'), result('tx', {}, 58)]);
  const v = await view();
  assert.equal(byId(v, 'finished').state, 'done');
  assert.equal(byId(v, 'asking').state, 'waiting');
  assert.match(byId(v, 'asking').line, /today or tomorrow/);
  assert.equal(byId(v, 'working').state, 'working');
  assert.equal(byId(v, 'working').line, 'Run the tests');
  assert.equal(byId(v, 'halted').state, 'stopped');
  assert.equal(v.lead.waiting, 1);
});

test('a log that grows is read on from where it stopped, even mid-line', async () => {
  const file = session(h, 'growing', [says('Hello')]), log = new Log(file);
  await log.update();
  const more = lines([replies('Hi there.')]), cut = Math.floor(more.length / 2);
  fs.appendFileSync(file, more.slice(0, cut));
  await log.update();
  assert.equal(log.endedAt, 0);
  fs.appendFileSync(file, more.slice(cut));
  await log.update();
  assert.ok(log.endedAt > 0);
  assert.equal(log.tokens, 100);
});

test('one reply spread over several lines is counted once', async () => {
  const a = replies('One', 3, { id: 'same', usage: { output_tokens: 40 } }), b = replies('Two', 3, { id: 'same', usage: { output_tokens: 90 } });
  const log = new Log(session(h, 'spread', [says('Go'), a, b]));
  await log.update();
  assert.equal(log.tokens, 90);
});

test('broken lines and unknown entries are skipped, not fatal', async () => {
  const file = session(h, 'odd', [says('Go'), { type: 'something-new', data: [1, 2] }, { type: 'user', message: null }, { type: 'assistant', message: { content: [null, 7, { type: 'tool_use' }] } }]);
  fs.appendFileSync(file, '{"type":"user", broken\n\nnull\n[]\n"text"\n');
  fs.appendFileSync(file, lines([replies('Fine.')]));
  const log = new Log(file);
  await log.update();
  assert.equal(log.text.text, 'Fine.');
});

test('two sessions changing one file are flagged', async () => {
  for (const id of ['left', 'right']) session(h, id, [says('Edit'), uses('Edit', { file_path: '/work/shop/cart.ts' }), replies('Edited.')]);
  const v = await view(), c = v.conflicts.find((x) => x.file === '/work/shop/cart.ts');
  assert.deepEqual([...c.agents].sort(), ['left', 'right']);
});

test('reading never changes a log', async () => {
  const file = session(h, 'untouched', [says('Go'), replies('Done.')]), before = fs.readFileSync(file, 'utf8'), when = fs.statSync(file).mtimeMs;
  await view();
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(fs.statSync(file).mtimeMs, when);
});
