// What each agent has made: the list on its page, and the small display stand beside its desk.
import { h, icon, ago, toast, copy } from './dom.js';

const KINDS = {
  image: ['Picture', 'Pictures', 'image'],
  page: ['Page', 'Pages', 'screen'],
  link: ['Published page', 'Published', 'link'],
  doc: ['Document', 'Documents', 'file'],
  media: ['Recording', 'Video and sound', 'play'],
  code: ['Script', 'Scripts', 'code'],
  data: ['Data file', 'Data', 'reports'],
  folder: ['Folder', 'Folders', 'folder'],
  file: ['File', 'Other files', 'file']
};
const INK = {
  image: '#d9508c',
  page: '#2f6fe0',
  link: '#1b9cc9',
  doc: '#c98a10',
  media: '#8a55d6',
  code: '#1c9a80',
  data: '#5a6d94',
  folder: '#b8683a',
  file: '#7a8296'
};
const size = (n) => (
  n > 1048576 ? `${(n / 1048576).toFixed(n > 10485760 ? 0 : 1)} MB` : n > 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`
);
export const CELL = [320, 208], GRID = [5, 4];

export class Shelf {
  constructor(app, demo, redraw) {
    Object.assign(this, { app, demo, redraw, lists: new Map(), covers: new Map(), queue: [], busy: false, painted: '' });
  }
  // ---- the list on the agent's page. Fetched only while that page is open.
  items(a) {
    const m = a.made, mark = `${m.n}.${m.last}`, was = this.lists.get(a.id);
    if (this.demo) return demoItems(a);
    if (was?.mark !== mark) {
      this.lists.set(a.id, { mark, items: was?.items || null });
      fetch(`/api/assets?agent=${encodeURIComponent(a.id)}`).then((r) => (r.ok ? r.json() : Promise.reject())).then(
        (j) => {
          this.lists.set(a.id, { mark, items: j.items });
          if (this.lists.size > 12) this.lists.delete(this.lists.keys().next().value);
          this.app.redraw();
        }
      ).catch(() => { this.lists.delete(a.id); });
    }
    return this.lists.get(a.id)?.items || null;
  }
  view(a) {
    if (a.parent || !a.made?.n) return null;
    const app = this.app,
      items = this.items(a),
      k = app.keep.shelf?.id === a.id
      ? app.keep.shelf
      : (app.keep.shelf = { id: a.id, kind: '', more: 0 }),
      pickKind = (kind) => { Object.assign(k, { kind, more: 0 }); app.redraw(); };
    const top = h('h3', {}, 'Files made', h('b', {}, a.made.n));
    if (!items) return h('section.block.shelf', {}, top, h('p.note', {}, 'Looking'));
    const kinds = Object.keys(KINDS).filter((x) => items.some((i) => i.kind === x)),
      of = items.filter((i) => !k.kind || i.kind === k.kind),
      pics = of.filter((i) => i.kind === 'image' && i.open && i.size < 12 << 20),
      few = k.kind === 'image'
      ? 12
      : 4,
      thumbs = pics.slice(0, few + k.more),
      rest = of.filter((i) => !thumbs.includes(i)),
      rows = k.kind === 'image'
      && pics.length > thumbs.length
      ? []
      : rest.slice(0, 8 + k.more),
      left = of.length - thumbs.length - rows.length;
    return h(
      'section.block.shelf',
      {},
      top,
      kinds.length > 1
        ? h(
          'div.kinds',
          { role: 'group', 'aria-label': 'Kind of file' },
          h(
            `button${k.kind ? '' : '.on'}`,
            { type: 'button', 'aria-pressed': String(!k.kind), onclick: () => pickKind('') },
            'All'
          ),
          kinds.map((x) => h(
            `button${k.kind === x ? '.on' : ''}`,
            { type: 'button', 'aria-pressed': String(k.kind === x), onclick: () => pickKind(x) },
            KINDS[x][1]
          ))
        )
        : null,
      thumbs.length
        ? h('div.thumbs', {}, thumbs.map((i) => h(
          'a',
          { ...this.link(i), title: `${i.name}, ${ago(i.at)}` },
          h('img', { src: i.src || `/api/asset?id=${i.id}`, alt: i.name, loading: 'lazy', decoding: 'async' })
        )))
        : null,
      rows.length
        ? h('ul.made', {}, rows.map((i) => {
          const [one, , ico] = KINDS[i.kind]
            || KINDS.file,
            about = i.gone
            ? 'No longer there'
            : [
              i.where === 'Scratchpad'
                && i.dir
                ? `Scratchpad, ${i.dir}`
                : i.where,
              i.count
                ? `${i.count} files`
                : i.size
                ? size(i.size)
                : one,
              ago(i.at)
            ].filter(Boolean).join(' · ');
          return h(
            `li${i.gone ? '.gone' : ''}`,
            {},
            icon(ico, 16),
            i.open
              ? h('a', this.link(i), h('strong', {}, i.name), h('small', {}, about))
              : h('span.what', {}, h('strong', {}, i.name), h('small', {}, about)),
            i.path
              && !i.gone
              ? h(
                'button.iconbtn',
                {
                  type: 'button',
                  title: 'Copy where it is',
                  'aria-label': `Copy where ${i.name} is`,
                  onclick: () => copy(i.path, 'Copied where it is')
                },
                icon('copy', 15)
              )
              : null
          );
        }))
        : null,
      left > 0
        ? h(
          'button.btn.small',
          { type: 'button', onclick: () => { k.more += 24; app.redraw(); } },
          `Show more (${left})`
        )
        : null,
      a.made.n > 300
        && !left
        ? h('p.note', {}, 'The newest 300 are listed. The rest are in its folders.')
        : null
    );
  }
  link(i) {
    return this.demo
      ? { href: '#', onclick: (e) => { e.preventDefault(); toast('A made-up file, for the demo'); } }
      : {
        href: i.url
          && /^https:\/\/claude\.ai\//.test(i.url)
          ? i.url
          : `/api/asset?id=${encodeURIComponent(i.id)}`,
        target: '_blank',
        rel: 'noopener noreferrer'
      };
  }

  // ---- the stands. One small picture holds everybody's, so twenty stands cost no more than one.
  paint(cv, stands, theme) {
    for (const s of stands) if (s.made.cover) this.want(s.made.cover, s);
    const key = JSON.stringify([theme, stands.map((s) => [
      s.place,
      s.color,
      s.made.kinds,
      s.made.cover,
      !!this.covers.get(s.made.cover)
    ])]);
    if (key === this.painted) return false;
    this.painted = key;
    const [W, H] = CELL, c = cv.getContext('2d');
    cv.width = W * GRID[0];
    cv.height = H * GRID[1];
    const font = (w, s) => { c.font = `${w} ${s}px ui-sans-serif, -apple-system, "SF Pro Display", "Segoe UI", sans-serif`; };
    for (const s of stands) {
      const x = (s.place % GRID[0]) * W, y = Math.floor(s.place / GRID[0]) * H, pic = this.covers.get(s.made.cover);
      c.save();
      c.beginPath();
      c.rect(x, y, W, H);
      c.clip();
      c.fillStyle = '#fbfaf6';
      c.fillRect(x, y, W, H);
      if (pic) {
        const w = W - 20, t = H - 20, k = Math.max(w / pic.width, t / pic.height), sw = w / k, sh = t / k;
        c.drawImage(pic, (pic.width - sw) / 2, 0, sw, sh, x + 10, y + 10, w, t);
      } else {
        const top = Object.entries(s.made.kinds).sort((a, b) => b[1] - a[1]).slice(0, 3), w = (W - 28) / top.length;
        top.forEach(([k, n], i) => {
          const a = x + 14 + i * w;
          c.fillStyle = INK[k] || INK.file;
          c.beginPath();
          c.roundRect(a + 5, y + 18, w - 10, H - 36, 14);
          c.fill();
          c.fillStyle = '#fff';
          c.textAlign = 'center';
          font(750, top.length > 2 ? 56 : 76);
          c.fillText(n > 999 ? '999' : n, a + w / 2, y + H * 0.56);
          font(600, top.length > 2 ? 19 : 24);
          c.fillText(
            {
              image: 'pictures',
              page: 'pages',
              link: 'live',
              doc: 'docs',
              media: 'videos',
              code: 'scripts',
              data: 'data',
              folder: 'folders',
              file: 'files'
            }[k],
            a + w / 2,
            y + H * 0.76
          );
        });
      }
      c.restore();
    }
    return true;
  }
  want(id, s) {
    if (this.covers.has(id) || this.queue.some((q) => q.id === id)) return;
    if (this.demo) { this.covers.set(id, mock(Number(id.slice(5)), s.color)); return; }
    this.queue.push({ id });
    this.next();
  }
  async next() {
    if (this.busy) return;
    const q = this.queue[0];
    if (!q) return;
    this.busy = true;
    let pic = null;
    try {
      const r = await fetch(`/api/asset?id=${encodeURIComponent(q.id)}`);
      if (r.ok) {
        const b = await r.blob(), full = await createImageBitmap(b), w = Math.min(640, full.width);
        pic = await createImageBitmap(full, {
          resizeWidth: w,
          resizeHeight: Math.max(1, Math.round(full.height * w / full.width)),
          resizeQuality: 'medium'
        });
        full.close();
      }
    } catch {}
    this.covers.set(q.id, pic);
    if (this.covers.size > 80) {
      const [k, old] = this.covers.entries().next().value;
      old?.close?.();
      this.covers.delete(k);
    }
    this.queue.shift();
    this.busy = false;
    this.redraw();
    this.next();
  }
}

// ---- pretend files for the demo team
function mock(n, color) {
  const cv = document.createElement('canvas'),
    c = cv.getContext('2d'),
    W = cv.width = 320,
    H = cv.height = 208,
    box = (x, y, w, t, f, r = 5) => {
      c.fillStyle = f;
      c.beginPath();
      c.roundRect(x, y, w, t, r);
      c.fill();
    },
    soft = '#e7e8ea';
  box(0, 0, W, H, '#ffffff', 0);
  if (n % 4 === 0) {
    box(0, 0, W, 26, color, 0);
    box(12, 9, 50, 8, '#ffffffcc');
    box(14, 42, 140, 16, '#23272e');
    box(14, 66, 120, 7, soft);
    box(14, 80, 128, 7, soft);
    box(14, 100, 74, 22, color, 11);
    box(176, 40, 130, 96, `${color}55`, 10);
    for (let i = 0; i < 3; i++) box(14 + i * 100, 150, 90, 44, soft, 7);
  } else if (n % 4 === 1) {
    box(14, 14, 110, 12, '#23272e');
    [70, 104, 58, 128, 92, 146].forEach((v, i) => box(22 + i * 48, H - 16 - v, 32, v, i === 5 ? color : `${color}77`, 5));
  } else if (n % 4 === 2) {
    box(0, 0, W, H, `${color}22`, 0);
    for (let i = 0; i < 8; i++) {
      const x = 46 + (i % 4) * 76, y = 58 + Math.floor(i / 4) * 92;
      c.fillStyle = i % 3 ? color : '#23272e';
      c.beginPath();
      if (i % 2) c.arc(x, y, 26, 0, 7); else c.roundRect(x - 25, y - 25, 50, 50, 13);
      c.fill();
      box(x - 9, y - 9, 18, 18, '#ffffffdd', i % 2 ? 4 : 9);
    }
  } else {
    box(16, 14, 130, 12, '#23272e');
    c.strokeStyle = color;
    c.lineWidth = 6;
    c.lineJoin = 'round';
    c.beginPath();
    [150, 120, 132, 88, 98, 52, 40].forEach((y, i) => c.lineTo(22 + i * 46, y));
    c.stroke();
    for (let i = 0; i < 4; i++) box(16, 60 + i * 38, W - 32, 1.5, soft, 0);
  }
  return cv;
}
const DEMO = [
  ['checkout-one-page.png', 'image'],
  ['address-form.png', 'image'],
  ['phone-check.png', 'image'],
  ['error-states.png', 'image'],
  ['checkout-preview.html', 'page'],
  ['Checkout plan', 'link'],
  ['what-changed.md', 'doc'],
  ['payment-steps.csv', 'doc'],
  ['walkthrough.mp4', 'media'],
  ['measure-speed.mjs', 'code'],
  ['fill-test-basket.py', 'code'],
  ['timings.json', 'data'],
  ['first-draft.html', 'page']
];
export function demoMade(agents) {
  agents.filter((a) => !a.parent).forEach((a, i) => {
    const p = i * 5 % 7;
    if (p === 6 || a.state === 'asleep') { a.made = { n: 0, kinds: {}, cover: '', last: 0 }; return; }
    const kinds = p === 1
      ? { code: 6, data: 3 }
      : p === 4
      ? { doc: 4, page: 1, link: 1 }
      : { image: 4, page: 1, link: 1, doc: 2, media: 1, code: 2, data: 1 };
    a.made = { n: Object.values(kinds).reduce((x, y) => x + y, 0), kinds, cover: kinds.image ? `demo:${i}` : '', last: a.last };
  });
}
const pictures = new Map();
function demoItems(a) {
  const left = { ...a.made.kinds }, out = [];
  DEMO.forEach(([name, kind], i) => {
    const gone = i === DEMO.length - 1;
    if (!gone && !(left[kind]-- > 0)) return;
    if (gone && !a.made.kinds.page) return;
    const src = kind === 'image'
      ? pictures.get(`${a.color}${i}`)
      || pictures.set(`${a.color}${i}`, mock(i, a.color).toDataURL('image/png')).get(`${a.color}${i}`)
      : '';
    out.push({
      id: `${a.id}${i}`,
      name,
      kind,
      where: kind === 'link'
        ? 'claude.ai'
        : 'Scratchpad',
      dir: '',
      size: kind === 'link'
        ? 0
        : 3000 + i * 41234,
      at: a.last - i * 7 * 60000,
      open: !gone,
      gone,
      src,
      path: ''
    });
  });
  return out;
}
