// What each agent has made: files it wrote, files it sent you, pages it published, and what is in its scratchpad. Looks at names, sizes and dates; contents are only read when you open one.
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const KINDS = {
  image: 'png jpg jpeg gif webp avif svg',
  page: 'html htm',
  doc: 'md pdf docx doc pptx ppt xlsx xls csv txt rtf',
  media: 'mp4 mov webm mp3 wav m4a',
  code: 'js mjs cjs ts tsx jsx py sh rb go rs java kt swift c h cpp css glsl sql ipynb',
  data: 'json jsonl yaml yml xml toml'
};
const KIND = new Map(Object.entries(KINDS).flatMap(([k, v]) => v.split(' ').map((e) => [e, k])));
const MIME = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  m4a: 'audio/mp4'
};
const SKIP_DIR = /^(\.|node_modules$|__pycache__$|venv$|site-packages$)/,
  SKIP_FILE = /^\.|\.(log|tmp|pid|lock|pyc|map|key|pem|p12|pfx|keychain|kdbx)$|(^|[._-])(secrets?|tokens?|credentials?|passwords?|cookies?|id_(rsa|ed25519))([._-]|$)/i; // working leftovers, and anything that sounds like a secret, are never listed
const MANY = 30, WALK = 1500, MAX = 48 << 20, MIN = 60_000;

const ext = (f) => path.extname(f).slice(1).toLowerCase(),
  kindOf = (f) => KIND.get(ext(f))
  || 'file',
  idOf = (p) => crypto.createHash('sha1').update(p).digest('base64url').slice(0, 14);
const canOpen = (f) => !!MIME[ext(f)] || ['code', 'data'].includes(kindOf(f)) || ['md', 'csv', 'txt'].includes(ext(f));

export class Assets {
  constructor() { this.by = new Map(); this.paths = new Map(); }
  // sessions: Map of id to { logs, last }. Each scratchpad belongs to the session that uses it most.
  async refresh(sessions, now = Date.now()) {
    for (const id of this.by.keys()) if (!sessions.has(id)) this.by.delete(id);
    const owner = new Map();
    for (const [id, s] of sessions) for (const L of s.logs) for (const [root, n] of L.pads) {
      const o = owner.get(root) || { id: '', n: 0, use: new Map() };
      o.use.set(id, (o.use.get(id) || 0) + n);
      if (o.use.get(id) > o.n) { o.n = o.use.get(id); o.id = id; }
      owner.set(root, o);
    }
    for (const [id, s] of sessions) {
      const was = this.by.get(id), mark = s.logs.reduce((n, L) => n + L.toolCount, 0), age = now - (was?.at || 0);
      if (was && (was.mark === mark ? age < (now - s.last > 24 * 60 * MIN ? 60 * MIN : 2 * MIN) : age < 8000)) continue;
      const items = new Map(),
        add = (p, o) => {
          const x = items.get(p);
          if (!x || o.at > x.at) items.set(p, { ...x, ...o, path: p });
        };
      for (const [root, o] of owner) if (o.id === id) for (const x of await walk(root)) add(x.path, x);
      for (const L of s.logs) for (const [p, m] of L.made) {
        if (m.url) {
          add(p, { name: m.title || 'Published page', kind: 'link', where: 'claude.ai', at: m.at, url: p });
          continue;
        }
        if (items.has(p) || SKIP_FILE.test(path.basename(p))) continue;
        let st = null;
        try { st = await fsp.lstat(p); } catch {}
        add(p, {
          name: path.basename(p),
          dir: '',
          where: /[\\/]scratchpad[\\/]/.test(p)
            ? 'Scratchpad'
            : L.cwd
            && p.startsWith(L.cwd + path.sep)
            ? path.dirname(p.slice(L.cwd.length + 1)).replace(/^\.$/, 'Project folder')
            : path.basename(path.dirname(p)),
          kind: kindOf(p),
          size: st?.size
            || 0,
          at: st?.mtimeMs
            || m.at,
          gone: !st?.isFile()
        });
      }
      for (const x of was?.items || []) if (!items.has(x.path) && !x.url && x.kind !== 'folder') items.set(
        x.path,
        { ...x, gone: true }
      ); // seen earlier, cleared since
      const list = [...items.values()].map((x) => ({
        ...x,
        id: idOf(x.path),
        open: !x.gone && (!!x.url || (x.kind !== 'folder' && canOpen(x.path) && x.size <= MAX))
      })).sort((a, b) => !!a.gone - !!b.gone || b.at - a.at),
        here = list.filter((x) => !x.gone);
      for (const x of here) if (x.open && !x.url) this.paths.set(x.id, x.path);
      const cover = here.find(
        (x) => x.kind === 'image' && x.open && ext(x.path) !== 'svg' && x.size > 2000 && x.size < 12 << 20
      ),
        kinds = {};
      for (const x of here) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
      this.by.set(id, {
        at: now,
        mark,
        items: [...here.slice(0, 300), ...list.filter((x) => x.gone).slice(0, 40)],
        made: { n: here.length, kinds, cover: cover ? cover.id : '', last: here[0]?.at ? Math.round(here[0].at) : 0 }
      });
    }
  }
  made(id) { return this.by.get(id)?.made || { n: 0, kinds: {}, cover: '', last: 0 }; }
  list(id) {
    return (this.by.get(id)?.items || []).map(
      ({ id: k, name, dir, where, kind, size, at, gone, open, url, count, path: p }) => ({
        id: k,
        name,
        dir,
        where,
        kind,
        size,
        at: Math.round(at),
        gone: !!gone,
        open,
        url,
        count,
        path: url
          ? ''
          : p
      })
    );
  }
  // Only files already on somebody's list can be opened. Pages open cut off from the office: they cannot reach it, or the internet.
  async open(id) {
    const p = this.paths.get(id);
    if (!p) return null;
    let st;
    try { st = await fsp.lstat(p); } catch { return null; }
    if (!st.isFile() || st.size > MAX) return null;
    const e = ext(p), type = MIME[e] || 'text/plain; charset=utf-8';
    const policy = e === 'pdf'
      ? "default-src 'none'; object-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:"
      : e === 'html'
      || e === 'htm'
      ? "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:"
      : "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; media-src 'self'";
    return { data: await fsp.readFile(p), type, policy };
  }
}

// Everything in a scratchpad worth showing. A folder with a lot in it, such as a copied project, counts as one thing.
async function walk(root) {
  let left = WALK;
  const read = async (dir, depth) => {
    const out = [];
    let list;
    try { list = await fsp.readdir(dir, { withFileTypes: true }); } catch { return out; }
    for (const f of list) {
      if (left-- <= 0) break;
      const p = path.join(dir, f.name);
      if (f.isDirectory()) {
        if (SKIP_DIR.test(f.name) || depth > 3) continue;
        const inner = await read(p, depth + 1), n = inner.reduce((k, x) => k + (x.count || 1), 0);
        if (n > MANY) out.push({
          path: p,
          name: f.name,
          kind: 'folder',
          count: n,
          size: inner.reduce((k, x) => k + x.size, 0),
          at: Math.max(...inner.map((x) => x.at))
        }); else out.push(...inner);
      } else if (f.isFile() && !SKIP_FILE.test(f.name)) {
        let st;
        try { st = await fsp.lstat(p); } catch { continue; }
        if (st.size) out.push({ path: p, name: f.name, kind: kindOf(p), size: st.size, at: st.mtimeMs });
      }
    }
    return out;
  };
  return (await read(root, 0)).map((x) => ({ ...x, where: 'Scratchpad', dir: path.relative(root, path.dirname(x.path)) }));
}
