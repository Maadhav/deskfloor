// Small helpers for building the interface. All text goes in as text, never as HTML, because it comes from session logs.
export const h = (tag, props = {}, ...kids) => {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'vars') for (
      const [a, b] of Object.entries(v)
    ) el.style.setProperty(a, b); else if (
      k in el && !['list', 'type', 'role'].includes(k) && typeof v !== 'string'
    ) el[k] = v; else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(
    ...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false && x !== '').map((x) => (
      x instanceof Node ? x : document.createTextNode(String(x))
    ))
  );
  return el;
};
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter(Boolean));
  return el;
};
const PATHS = {
  office: 'M3 21V9l9-6 9 6v12M9 21v-7h6v7M3 21h18',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Z',
  tasks: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z',
  team: 'M12 4a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM5 15a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM19 15a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM12 9v3M5 15v-3h14v3',
  reports: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14ZM20 20l-4-4',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 5l-7 7 7 7',
  send: 'M4 12l16-8-6 16-3-6.5L4 12Z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  hash: 'M9 4 7 20M17 4l-2 16M4 9h16M3.500 15h16',
  plus: 'M12 5v14M5 12h14',
  warn: 'M12 4 2.500 20h19L12 4ZM12 10v4M12 17v.5',
  branch: 'M6 4v16M6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9c0 5-6 4-12 7',
  screen: 'M3 5h18v11H3zM9 20h6M12 16v4',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  chev: 'M9 6l6 6-6 6',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15 9.500v.1',
  folder: 'M3 6h6l2 2h10v11H3z',
  link: 'M10 14l4-4M9 8l2-2a4 4 0 0 1 6 6l-2 2M15 16l-2 2a4 4 0 0 1-6-6l2-2',
  play: 'M4 5h16v14H4zM10 9v6l5-3z',
  code: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.500 6l-3 12',
  people: 'M9 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM3 20c0-4 3-6 6-6s6 2 6 6M16 5.500a3 3 0 0 1 0 5.500M17 14.500c2.500.6 4 2.500 4 5.500',
};
export const icon = (name, size = 18) => svg(
  'svg',
  { viewBox: '0 0 24 24', width: size, height: size, class: 'icon', 'aria-hidden': 'true' },
  svg('path', { d: PATHS[name] })
);
const EYES = {
  working: '#7fe6ff',
  waiting: '#ffb23d',
  stopped: '#ff6a5a',
  done: '#8ff0c0',
  asleep: '#7f93b8',
  lead: '#ffd27a',
  you: '#ffffff'
};
// the same robot face as in the 3D office
export function avatar(a, size = 32) {
  const s = a.state
    || 'asleep',
    c = a.color
    || '#7a8296',
    eye = EYES[s]
    || EYES.asleep,
    shut = s === 'asleep',
    happy = s === 'done';
  if (a.id === 'you') return h(
    'span.avatar.you',
    { vars: { '--s': `${size}px` }, 'aria-hidden': 'true' },
    icon('people', size * 0.6)
  );
  return svg(
    'svg',
    { viewBox: '0 0 40 40', width: size, height: size, class: 'avatar', 'aria-hidden': 'true' },
    svg('rect', { width: 40, height: 40, rx: 10, fill: c }),
    svg('path', { d: 'M9 40c0-7 5-10 11-10s11 3 11 10Z', fill: '#00000033' }),
    svg('rect', { x: 6.5, y: 8, width: 27, height: 22, rx: 9.5, fill: s === 'lead' ? '#fbf3e2' : '#f4f6f8' }),
    svg('rect', { x: 9.5, y: 12, width: 21, height: 14.5, rx: 6.5, fill: '#0b0e16' }),
    ...[15.5, 24.5].map((x) => (
      shut
        || happy
        ? svg('path', {
          d: happy
            ? `M${x - 2.4} 20.500q2.400-4 4.800 0`
            : `M${x - 2.4} 18.500q2.400 3 4.800 0`,
          fill: 'none',
          stroke: eye,
          'stroke-width': 1.7,
          'stroke-linecap': 'round'
        })
        : svg('rect', { x: x - 1.6, y: 15.8, width: 3.2, height: 6.4, rx: 1.6, fill: eye })
    ))
  );
}
export const STATE = { waiting: 'Needs you', working: 'Working', stopped: 'Stopped', done: 'Finished', asleep: 'No recent work' };
export const badge = (state, text) => h(`span.badge.${state}`, {}, h('i'), text || STATE[state] || state);
export const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1
    ? 'just now'
    : m < 60
    ? `${m} min ago`
    : m < 2880
    ? `${Math.round(m / 60)} h ago`
    : `${Math.round(m / 1440)} days ago`;
};
export const dayName = (t) => {
  const d = new Date(t),
    n = new Date(),
    k = Math.round(
      (new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000
    );
  return k === 0
    ? 'Today'
    : k === 1
    ? 'Yesterday'
    : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
};
export const short = (n) => (
  n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n)
);
export const model = (m) => (m || '').replace(/^claude-/, '').replace(/-(\d+)-(\d+).*$/, ' $1.$2').replace(
  /^\w/,
  (c) => c.toUpperCase()
);
export const resume = (a) => `${a.cwd ? `cd '${a.cwd.replace(/'/g, `'\\''`)}' && ` : ''}claude --resume ${a.id}`;
let toastTimer;
export function toast(text) {
  let t = document.querySelector('#toast');
  if (!t) document.body.append(t = h('div', { id: 'toast', role: 'status' }));
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}
export async function copy(text, said = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(said); } catch {
    const x = h('textarea', {});
    x.value = text;
    document.body.append(x);
    x.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    x.remove();
    toast(ok ? said : 'Your browser blocked copying');
  }
}
