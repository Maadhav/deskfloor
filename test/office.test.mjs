import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { home } from './pretend.mjs';

const h = home(), { Names } = await import('../lib/names.js'), { Desk } = await import('../lib/desk.js'), { loadConfig, saveConfig, CONFIG_FILE } = await import('../lib/config.js'), { Floors, ROOM } = await import('../app/world/floors.js');
test.after(h.clean);

test('names are different for everyone and last', () => {
  const a = new Names(), ids = Array.from({ length: 900 }, (_, i) => `session-${i}`), first = ids.map((i) => a.of(i));
  assert.equal(new Set(first).size, 900);
  a.save();
  const b = new Names();
  assert.deepEqual(ids.map((i) => b.of(i)), first);
});

test('settings refuse bad values and keep an unreadable file', () => {
  assert.deepEqual(saveConfig({ theme: 'garden', days: 9999, nonsense: 1, light: 'purple' }), ['nonsense', 'light']);
  const c = loadConfig();
  assert.equal(c.theme, 'garden');
  assert.equal(c.days, 90);
  fs.writeFileSync(CONFIG_FILE, '{ half a file');
  assert.equal(loadConfig().theme, 'loft');
  assert.ok(loadConfig().problem);
  saveConfig({ theme: 'orbit' });
  assert.equal(fs.readFileSync(`${CONFIG_FILE}.unreadable`, 'utf8'), '{ half a file');
});

test('settings cannot reach object internals', () => {
  saveConfig({ names: JSON.parse('{"__proto__":"x","constructor":"y","ok":"Mika"}') });
  assert.deepEqual({ ...loadConfig().names }, { ok: 'Mika' });
  assert.equal({}.ok, undefined);
});

test('messages wait for the lead and survive a restart', () => {
  const d = new Desk(), m = d.send({ to: 'lead', text: 'Hello' });
  assert.equal(d.send({ to: 'lead', text: '   ' }), null);
  const again = new Desk();
  assert.deepEqual(again.collect('s', 'desk').map((x) => x.id), [m.id]);
  assert.equal(again.collect('s', 'desk').length, 0);
  assert.equal(again.mark(m.id, 'sent').status, 'sent');
  assert.equal(again.mark(m.id, 'made-up'), null);
});

test('a task handed to an agent becomes a message', () => {
  const d = new Desk(), before = d.mail.length, t = d.addTask({ title: 'Fix the cart', assignee: 's1', assigneeName: 'Mika' });
  assert.equal(d.mail.length, before + 1);
  assert.equal(d.setTask(t.id, { status: 'doing' }).status, 'doing');
  assert.equal(d.setTask(t.id, { status: 'made-up' }).status, 'doing');
  assert.equal(d.removeTask(t.id), true);
});

test('files are private to the user', { skip: process.platform === 'win32' }, () => {
  for (const f of fs.readdirSync(h.office)) if (!f.endsWith('.unreadable')) assert.equal(fs.statSync(path.join(h.office, f)).mode & 0o077, 0, f);
});

const crowd = (n) => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, parent: null, state: 'working', department: ['Web', 'Data', 'Ops', 'Docs', 'Art'][i % 7 % 5] }));
test('a small team shares one floor', () => assert.equal(new Floors().sync(crowd(ROOM)).length, 1));
test('a hundred agents all get a place, never too many on a floor, and nobody is moved', () => {
  const f = new Floors(), people = crowd(100), floors = f.sync(people);
  assert.equal(floors.reduce((n, x) => n + x.people, 0), 100);
  assert.ok(floors.every((x) => x.people <= ROOM));
  const was = new Map(f.at);
  f.sync([...people.slice(5), { id: 'new', parent: null, state: 'done', department: 'Web' }]);
  for (const [id, floor] of f.at) if (id !== 'new') assert.equal(floor, was.get(id));
  assert.ok(f.at.has('new'));
});
