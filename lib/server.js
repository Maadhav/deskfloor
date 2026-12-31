// The office web server. It answers only on this computer, only to its own page, and only with the office key.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { HOME, loadConfig, saveConfig } from './config.js';
import { Office } from './office.js';
import { Desk } from './desk.js';
import * as text from './text.js';

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app'),
  TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const KEY_FILE = path.join(HOME, 'key');
export const STATE_FILE = path.join(HOME, 'running.json');
export function officeKey() {
  try {
    const k = fs.readFileSync(KEY_FILE, 'utf8').trim();
    if (/^[\w-]{30,}$/.test(k)) return k;
  } catch {}
  fs.mkdirSync(HOME, { recursive: true, mode: 0o700 });
  const k = crypto.randomBytes(24).toString('base64url');
  fs.writeFileSync(KEY_FILE, k, { mode: 0o600 });
  return k;
}
const same = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function serve({ port, days }) {
  const config = loadConfig();
  if (days) config.days = days;
  const key = officeKey(), desk = new Desk(), office = new Office(config, desk);
  let seen = Date.now(), refreshed = 0;
  const passes = new Map();
  const body = (req) => new Promise((ok, no) => {
    let n = 0;
    const parts = [];
    req.on('data', (d) => { n += d.length; if (n > 100_000) { no(new Error('too large')); req.destroy(); } else parts.push(d); });
    req.on('end', () => {
      try {
        const j = JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
        ok(j && typeof j === 'object' ? j : {});
      } catch (e) { no(e); }
    });
    req.on('error', no);
  });
  const POST = {
    '/api/config': (b) => {
      const bad = saveConfig(b);
      Object.assign(config, loadConfig());
      if (days && !('days' in b)) config.days = days;
      return { config, bad };
    },
    '/api/message': (b) => desk.send(b),
    '/api/lead': (b) => desk.lead(b),
    '/api/mark': (b) => desk.mark(b.id, b.status, b.note),
    '/api/task': (b) => (
      b.op === 'add' ? desk.addTask(b) : b.op === 'remove' ? { removed: desk.removeTask(b.id) } : desk.setTask(b.id, b)
    ),
    '/api/duty': (b) => {
      const m = desk.collect(b.session, b.name), byId = new Map(office.view().agents.map((a) => [a.id, a]));
      return {
        messages: m.map((x) => {
          const a = byId.get(x.to);
          return {
            id: x.id,
            to: x.to,
            text: x.text,
            ...(x.task ? { task: x.task } : {}),
            ...(a ? { agent: a.job, called: a.name, open: a.open } : {}),
            ...(
              x.to.startsWith('#')
                ? {
                  channelMembers: [...byId.values()].filter(
                    (v) => !v.parent
                      && v.open
                      && v.id !== b.session
                      && (x.to === '#company' || v.project === x.to.slice(1))
                  ).map((v) => v.job)
                }
                : {}
            )
          };
        })
      };
    },
    '/api/pass': () => {
      for (const [k, t] of passes) if (t < Date.now()) passes.delete(k);
      const pass = crypto.randomBytes(18).toString('base64url');
      passes.set(pass, Date.now() + 10 * 60_000);
      return { pass };
    }, // the address printed for you works for ten minutes, then the browser remembers
    '/api/stop': () => { setTimeout(bye, 50); return { stopping: true }; },
  };
  const server = http.createServer(async (req, res) => {
    const p = server.address().port,
      head = {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'X-Frame-Options': 'DENY',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
      };
    const send = (code, type, data, extra) => {
      res.writeHead(code, { ...head, 'Content-Type': type.startsWith('image/j') ? type : `${type}; charset=utf-8`, ...extra });
      res.end(data);
    },
      json = (code, o) => send(code, 'application/json', JSON.stringify(o));
    if (![`127.0.0.1:${p}`, `localhost:${p}`].includes(req.headers.host)) return send(403, 'text/plain', 'Forbidden'); // stops other websites reaching in through your browser
    if (!['GET', 'POST'].includes(req.method)) return send(405, 'text/plain', 'Not allowed');
    let url;
    try { url = new URL(req.url, `http://127.0.0.1:${p}`); } catch {
      return send(400, 'text/plain', 'Bad request');
    }
    try {
      if (url.pathname === '/api/ping') return json(200, { app: 'deskfloor', version: 2, pid: process.pid });
      if (url.pathname === '/' && url.searchParams.has('k')) {
        const ok = (passes.get(url.searchParams.get('k')) || 0) > Date.now();
        url.searchParams.delete('k');
        return send(302, 'text/plain', '', {
          Location: `/${url.search}`,
          ...(ok ? { 'Set-Cookie': `deskfloor=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000` } : {})
        });
      }
      if (url.pathname.startsWith('/api/')) {
        const cookie = /(?:^|;\s*)deskfloor=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
        if (!same(cookie, key) && !same(req.headers['x-deskfloor-key'], key)) return json(401, {
          error: 'Open the office from Claude Code with /deskfloor:open'
        });
        if (req.method === 'POST') {
          const from = req.headers.origin;
          if (
            (from && ![`http://127.0.0.1:${p}`, `http://localhost:${p}`].includes(from)) || req.headers[
              'x-deskfloor'
            ] !== '1'
              || !/^application\/json/.test(req.headers['content-type'] || '')
          ) return json(403, { error: 'Forbidden' });
          const run = Object.hasOwn(POST, url.pathname) ? POST[url.pathname] : null;
          if (!run) return json(404, { error: 'Not found' });
          let b;
          try { b = await body(req); } catch { return json(400, { error: 'Bad request' }); }
          if (url.pathname === '/api/duty') {
            let gone = false;
            res.on('close', () => { gone = true; });
            const until = Date.now() + 50_000;
            desk.present(b.session, b.name);
            while (!gone && Date.now() < until && !desk.mail.some((m) => m.status === 'queued')) await new Promise(
              (r) => {
                const t = setTimeout(r, 5000);
                desk.ring = () => { clearTimeout(t); setTimeout(r, 2500); };
              }
            );
            desk.ring = null;
            if (gone) return;
          } // waits here, costing nothing, and gathers messages sent close together
          const out = run(b);
          return out ? json(200, out) : json(400, { error: 'Nothing was changed' });
        }
        if (url.pathname === '/api/office') {
          seen = Date.now();
          if (seen - refreshed > 1200) {
            refreshed = seen;
            const work = office.refresh().catch((e) => console.error(e));
            if (office.ready) await work;
          }
          desk.tick();
          const view = { ...office.view(), config, configProblem: config.problem || '' },
            had = new Set((url.searchParams.get('have') || '').split('.')),
            have = [],
            parts = {};
          for (const k of ['agents', 'messages', 'standup', 'usage', 'conflicts', 'tasks', 'config']) {
            const data = view[k];
            delete view[k];
            const tag = `${k}~${crypto.createHash('sha1').update(JSON.stringify(data)).digest('base64url').slice(0, 10)}`;
            have.push(tag);
            if (!had.has(tag)) parts[k] = data;
          }
          return json(200, { ...view, have: have.join('.'), parts });
        }
        if (url.pathname === '/api/assets') return json(200, { items: office.assets.list(url.searchParams.get('agent') || '') });
        if (url.pathname === '/api/asset') {
          const a = await office.assets.open(url.searchParams.get('id') || '');
          if (!a) return send(404, 'text/plain', 'That file is not there any more');
          res.writeHead(200, {
            ...head,
            'Content-Type': a.type,
            'Content-Length': a.data.length,
            'Content-Security-Policy': a.policy
          });
          return res.end(a.data);
        }
        if (url.pathname === '/api/find') return json(200, office.find(url.searchParams.get('q') || '').map(
          (r) => ({ ...r, resume: text.resume(r) })
        ));
        if (url.pathname === '/api/text') {
          if (!office.ready) await office.refresh();
          const f = {
            short: text.short,
            brief: text.brief,
            standup: text.standup,
            usage: text.usage,
            check: text.check
          }[url.searchParams.get('kind')];
          if (f) return send(200, 'text/plain', f(office.view()));
        }
        return json(404, { error: 'Not found' });
      }
      if (req.method !== 'GET') return send(405, 'text/plain', 'Not allowed');
      const file = path.resolve(
        APP,
        `.${url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)}`
      ),
        type = TYPES[path.extname(file)];
      if (!file.startsWith(APP + path.sep) || !type) return send(404, 'text/plain', 'Not found');
      let data;
      try { data = await fsp.readFile(file); } catch { return send(404, 'text/plain', 'Not found'); }
      return send(200, type, data);
    } catch (e) {
      console.error(e);
      return send(500, 'text/plain', 'Something went wrong');
    }
  });
  let tries = 0;
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && tries++ < 20) return server.listen(port + tries, '127.0.0.1');
    console.error(e.message);
    process.exit(1);
  });
  server.on('listening', () => {
    fs.writeFileSync(STATE_FILE, JSON.stringify({ pid: process.pid, port: server.address().port }), { mode: 0o600 });
    console.log(`Office open on port ${server.address().port}`);
    office.refresh().catch((e) => console.error(e));
  });
  server.listen(port, '127.0.0.1');
  function bye() {
    try { if (JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')).pid === process.pid) fs.unlinkSync(STATE_FILE); } catch {}
    process.exit(0);
  }
  setInterval(() => { if (Date.now() - seen > config.idleExitHours * 3_600_000) bye(); }, 60_000).unref();
  process.on('SIGTERM', bye);
  process.on('SIGINT', bye);
}
