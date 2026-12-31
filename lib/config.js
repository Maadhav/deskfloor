// Settings live in ~/.claude/deskfloor/config.json. A repository may add .claude/deskfloor.json with a name, colour and department.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
export const HOME = process.env.DESKFLOOR_HOME || path.join(CLAUDE, 'deskfloor');
const text = (max) => (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : undefined);
const oneOf = (...a) => (v) => (a.includes(v) ? v : undefined),
  flag = (v) => (typeof v === 'boolean' ? v : undefined),
  num = (lo, hi) => (v) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
export const colour = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined);
const map = (each, max = 200) => (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const o = {};
  for (const [k, x] of Object.entries(v).slice(0, max)) {
    const y = each(x);
    if (y !== undefined && !['__proto__', 'constructor', 'prototype'].includes(k)) o[k.slice(0, 120)] = y;
  }
  return o;
};
export const project = (v) => {
  if (!v || typeof v !== 'object') return undefined;
  const o = {}, n = text(40)(v.name), c = colour(v.color), d = text(40)(v.department);
  if (n) o.name = n;
  if (c) o.color = c;
  if (d) o.department = d;
  return o;
};

// key: [default, check, what it does]
export const KEYS = {
  company: ['', text(40), 'Name shown at the top of the office'],
  leadName: ['Team lead', text(30), 'What to call the team lead'],
  theme: [
    'loft',
    oneOf('loft', 'mission', 'garden', 'orbit'),
    'Office design: loft, mission, garden or orbit'
  ],
  light: [
    'auto',
    oneOf('auto', 'day', 'evening', 'night'),
    'Time of day in the office. auto follows your clock'
  ],
  quality: ['full', oneOf('full', 'light'), 'full, or light for older computers'],
  labels: ['auto', oneOf('auto', 'always', 'off'), 'Name tags above agents'],
  days: [7, num(1, 90), 'How many days back to include'],
  privacy: [false, flag, 'Hide names and text, for screen sharing'],
  notifications: [false, flag, 'Browser alert when an agent needs you or stops'],
  sound: [false, flag, 'A soft chime with each alert'],
  hide: [
    [],
    (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 100) : undefined),
    'Project folder names to leave out'
  ],
  names: [{}, map(text(60)), 'Your own names for sessions, by session id'],
  projects: [{}, map(project), 'Per project folder name: name, color, department'],
  doneHours: [24, num(1, 336), 'How long finished agents stay in the lounge'],
  askDays: [2, num(1, 30), 'How long an unanswered question counts as waiting'],
  helperMinutes: [20, num(1, 720), 'How long finished helpers stay visible'],
  idleExitHours: [3, num(0.25, 48), 'Close the office after this long with nobody watching'],
  port: [4527, num(1024, 65000), 'Local port'],
};
const FILE = path.join(HOME, 'config.json');
export function loadConfig() {
  let raw = {};
  let problem = '';
  try { raw = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {
    if (e.code !== 'ENOENT') problem = 'config.json could not be read, so the defaults are in use';
  }
  const c = {};
  for (const [k, [d, check]] of Object.entries(KEYS)) c[k] = check(raw?.[k]) ?? structuredClone(d);
  return Object.defineProperty(c, 'problem', { value: problem });
}
export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(tmp, file);
}
// Only known keys with valid values are saved. An unreadable file is kept as a copy, never silently replaced.
export function saveConfig(patch) {
  let raw = {};
  try { raw = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (e) {
    if (e.code !== 'ENOENT') fs.copyFileSync(FILE, `${FILE}.unreadable`);
  }
  const bad = [];
  for (const [k, v] of Object.entries(patch || {})) {
    const ok = Object.hasOwn(KEYS, k) ? KEYS[k][1](v) : undefined;
    if (ok === undefined) bad.push(k); else raw[k] = ok;
  }
  writeJson(FILE, raw);
  return bad;
}
export const CONFIG_FILE = FILE;

const teams = new Map();
export async function teamFile(cwd) {
  // shared by whoever has the repository, so treat it as untrusted: three plain values only
  if (!cwd) return {};
  const was = teams.get(cwd);
  if (was && Date.now() - was.at < 60_000) return was.v;
  let v = {};
  try {
    const f = path.join(cwd, '.claude', 'deskfloor.json'), st = await fsp.stat(f);
    if (st.isFile() && st.size < 20_000) v = project(JSON.parse(await fsp.readFile(f, 'utf8'))) || {};
  } catch {}
  teams.set(cwd, { at: Date.now(), v });
  return v;
}
