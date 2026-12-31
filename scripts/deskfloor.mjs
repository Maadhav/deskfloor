#!/usr/bin/env node
// Deskfloor command line. Reads Claude Code's own logs on this computer; makes no network requests except to its own local page.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadConfig, saveConfig, KEYS, CONFIG_FILE } from '../lib/config.js';
import { Office } from '../lib/office.js';
import { Desk } from '../lib/desk.js';
import { serve, officeKey, STATE_FILE } from '../lib/server.js';
import * as text from '../lib/text.js';

const HELP = `Deskfloor
  start [--days N] [--theme loft|mission|garden|orbit] [--light auto|day|evening|night]   open the office, print its address
  stop | status
  brief | standup | usage | check [--days N]    the same information as text
  find <words> [--days N]                       which session did something, and how to reopen it
  config [key [value]]                          show or change settings
  duty [--done ids] [--failed id --why text] [--reply text --re id]   record results, then wait for messages typed in the office
  mail <id> sent|failed [note]                  report what happened to a message
  say <text> [--re <id>] [--to <session|#channel>]   post in the office chat as the team lead
  tasks | task <id> todo|doing|waiting|done [note] | task add <title>`;
const raw = process.argv.slice(2), opts = {}, args = [];
for (let i = 0; i < raw.length; i++) {
  if (/^--[a-z]+$/.test(raw[i])) opts[raw[i].slice(2)] = raw[++i] ?? ''; else args.push(raw[i]);
}
const [command = 'start', ...rest] = args,
  days = Number(opts.days) > 0
  ? Math.min(90, Number(opts.days))
  : 0,
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  fail = (m) => { console.error(m); process.exit(1); };
const state = () => { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; } };
async function running() {
  const s = state();
  if (!s?.port) return null;
  try {
    const j = await (await fetch(`http://127.0.0.1:${s.port}/api/ping`, { signal: AbortSignal.timeout(1500) })).json();
    return j.app === 'deskfloor' && j.pid === s.pid ? s : null;
  } catch { return null; }
}
async function post(url, data) {
  const up = await running();
  if (!up) fail('The office is not open. Run "start" first.');
  const r = await fetch(`http://127.0.0.1:${up.port}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Deskfloor': '1', 'X-Deskfloor-Key': officeKey() },
    body: JSON.stringify(data)
  }),
    j = await r.json();
  if (!r.ok) fail(j.error || 'That did not work');
  return j;
}
async function read() {
  const c = loadConfig();
  if (days) c.days = days;
  const o = new Office(c, new Desk());
  await o.refresh();
  return o;
}

if (command === 'serve') serve({ port: Number(opts.port) || loadConfig().port, days }); else if (
  command === 'start'
) {
  const set = {};
  if (opts.theme) set.theme = opts.theme;
  if (opts.light) set.light = opts.light;
  let up = await running();
  if (Object.keys(set).length) {
    const bad = up ? (await post('/api/config', set)).bad : saveConfig(set);
    if (bad.length) console.error(`Not a valid value: ${bad.join(', ')}`);
  }
  if (up && days) { await post('/api/stop', {}); await wait(400); up = null; }
  if (!up) {
    const child = spawn(
      process.execPath,
      [fileURLToPath(import.meta.url), 'serve', ...(days ? ['--days', String(days)] : []), ...(
        opts.port ? ['--port', String(Number(opts.port) || '')] : []
      )],
      { detached: true, stdio: 'ignore' }
    );
    child.unref();
    for (let i = 0; i < 60 && !up; i++) {
      await wait(100);
      up = await running();
      if (up && up.pid !== child.pid) up = null;
    }
    if (!up) fail('The office did not start. Run "serve" to see why.');
  }
  console.log(`http://127.0.0.1:${up.port}/?k=${(await post('/api/pass', {})).pass}`);
  if (!('quiet' in opts)) console.log(
    `\n${await (await fetch(`http://127.0.0.1:${up.port}/api/text?kind=short`, { headers: { 'X-Deskfloor-Key': officeKey() } })).text()}`
  );
} else if (command === 'stop') {
  if (await running()) { await post('/api/stop', {}); console.log('Closed'); } else console.log('Not open');
} else if (command === 'status') {
  const up = await running();
  console.log(up ? `Open on port ${up.port}` : 'Not open');
} else if (['brief', 'standup', 'usage', 'check'].includes(command)) console.log(text[command]((await read()).view())); else if (
  command === 'find'
) {
  const q = rest.join(' ');
  if (!q) fail('Say what to look for, for example: find checkout.ts');
  console.log(text.find((await read()).find(q), q));
} else if (command === 'config') {
  const [k, ...v] = rest, c = loadConfig();
  if (!k) {
    console.log(`Settings file: ${CONFIG_FILE}\n`);
    for (const [n, [, , what]] of Object.entries(KEYS)) console.log(`${n} = ${JSON.stringify(c[n])}\n    ${what}`);
  } else if (!Object.hasOwn(KEYS, k)) fail(
    `Unknown setting: ${k}. Known: ${Object.keys(KEYS).join(', ')}`
  ); else if (!v.length) console.log(JSON.stringify(c[k])); else {
    const s = v.join(' ');
    let x;
    try { x = JSON.parse(s); } catch { x = s; }
    if (typeof KEYS[k][0] === 'string') x = s;
    const up = await running(), bad = up ? (await post('/api/config', { [k]: x })).bad : saveConfig({ [k]: x });
    if (bad.length) fail(`"${s}" is not a valid value for ${k}. ${KEYS[k][2]}`);
    console.log(`${k} = ${JSON.stringify(loadConfig()[k])}`);
  }
} else if (command === 'duty') {
  const session = process.env.CLAUDE_CODE_SESSION_ID || opts.session || '', name = opts.name || '';
  if (!(await running())) fail('The office is not open.');
  for (const id of (opts.done || '').split(',').filter(Boolean)) await post('/api/mark', { id, status: 'sent' });
  if (opts.failed) await post('/api/mark', { id: opts.failed, status: 'failed', note: opts.why || '' });
  if (opts.reply) {
    await post('/api/lead', { text: opts.reply, re: opts.re });
    if (opts.re) await post('/api/mark', { id: opts.re, status: 'sent' });
  }
  for (;;) {
    if (!(await running())) { console.log('{"closed":true}'); break; }
    let r;
    try { r = await post('/api/duty', { session, name }); } catch { await wait(3000); continue; }
    if (r.messages.length) { console.log(JSON.stringify(r.messages)); break; }
  }
} else if (command === 'mail') {
  await post('/api/mark', { id: rest[0], status: rest[1], note: rest.slice(2).join(' ') });
  console.log('Noted');
} else if (command === 'say') {
  await post('/api/lead', { text: rest.join(' '), re: opts.re, to: opts.to });
  console.log('Posted');
} else if (command === 'tasks') {
  const t = new Desk().tasks;
  console.log(
    t.length
      ? t.map(
        (x) => `[${x.status}] ${x.id}: ${x.title}${x.assigneeName ? ` (with ${x.assigneeName})` : ''}${x.note ? `. ${x.note}` : ''}`
      ).join('\n')
      : 'The task board is empty.'
  );
} else if (command === 'task') {
  const [id, status, ...note] = rest;
  if (id === 'add') {
    const title = [status, ...note].join(' '),
      t = (await running()) ? await post('/api/task', { op: 'add', title })
      : new Desk().addTask({ title });
    console.log(t ? `Added ${t.id}` : 'A task needs a title');
  } else {
    await post('/api/task', { id, status, note: note.length ? note.join(' ') : undefined });
    console.log('Updated');
  }
} else { console.log(HELP); process.exit(command === 'help' ? 0 : 1); }
