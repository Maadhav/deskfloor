import { createRenderer } from './gfx/renderer.js';
import { World, paintBoard, paintNames, paintSign } from './world/office.js';
import { Floors } from './world/floors.js';
import * as pace from './world/pace.js';
import { demoView, crowd } from './world/demo.js';
import { perspective, lookAt, mul4, clamp } from './gfx/math.js';
import { h, icon, avatar, toast, copy, STATE, clock } from './ui/dom.js';
import * as V from './ui/views.js';
import { Shelf, demoMade } from './ui/assets.js';

const $ = (s) => document.querySelector(s),
  params = new URLSearchParams(location.search),
  DEMO = params.has('demo'),
  calm = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = $('#scene'),
  tags = $('#tags'),
  dock = $('#dock'),
  viewEl = $('#view'),
  composer = $('#composer'),
  draft = $('#draft'),
  notice = $('#notice');
const DEFAULTS = {
  company: '',
  leadName: 'Team lead',
  theme: 'loft',
  light: 'auto',
  quality: 'full',
  labels: 'auto',
  days: 7,
  privacy: false,
  notifications: false,
  sound: false,
  hide: [],
  names: {},
  projects: {},
  doneHours: 24,
  askDays: 2,
  helperMinutes: 20
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`office:${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`office:${k}`, JSON.stringify(v)); } catch {} }
};
let gfx = null;
try { gfx = createRenderer(canvas); } catch (e) { console.error(e); }
const world = new World(gfx), boardPic = document.createElement('canvas');
boardPic.width = 2048;
boardPic.height = 719;
const floors = new Floors(), namePic = document.createElement('canvas'), signPic = document.createElement('canvas');

// ------------------------------------------------------------------ the app
const NAV = [
  ['now', 'office', 'Office'],
  ['chat', 'chat', 'Chat'],
  ['tasks', 'tasks', 'Tasks'],
  ['team', 'team', 'Team'],
  ['reports', 'reports', 'Reports']
];
const app = {
  view: null,
  raw: null,
  byId: new Map(),
  config: { ...DEFAULTS },
  page: 'now',
  arg: null,
  keep: {},
  read: store.get('read', {}),
  born: store.get('born', 0)
    || Date.now() - 3600000,
  tip: $('#tip'),
  command: '/deskfloor:open',
  drafts: {},
  closed: false,
  open(page, arg = null, quiet) {
    if (this.page === 'chat' && this.keep.room) this.drafts[this.keep.room] = draft.value;
    if (page === this.page && arg === this.arg && !this.closed && !quiet && page !== 'agent') return;
    this.page = page;
    this.arg = arg;
    this.closed = false;
    this.tip.hidden = true;
    document.body.dataset.page = page;
    if (page === 'agent') focusOn(arg); else if (page === 'chat' && arg && !arg.startsWith('#')) focusOn(
      arg
    ); else if (cam.on) focusOn(null);
    this.render(true);
    if (page === 'chat') {
      draft.value = this.drafts[this.keep.room] || '';
      grow();
      if (innerWidth > 900) draft.focus({ preventScroll: true });
    }
    fitSoon();
  },
  hover(id) { if (hovered !== id) { hovered = id; once(); } },
  wall,
  render,
  async post(url, data, said) {
    if (DEMO) return demoPost(url, data, said);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Deskfloor': '1' },
        body: JSON.stringify(data)
      }),
        j = await r.json();
      if (!r.ok) throw new Error(j.error);
      if (said) toast(said);
      await poll(true);
      return j;
    } catch (e) {
      toast(e.message && e.message !== 'Failed to fetch' ? e.message : 'The office is closed, so that was not saved');
      return null;
    }
  },
  async save(patch) {
    if (DEMO) {
      Object.assign(this.config, patch);
      accept(this.raw);
      toast('Changed for this demo only');
      return;
    }
    const r = await this.post('/api/config', patch);
    if (r?.bad?.length) toast('That value cannot be used');
  },
};

app.redraw = () => render(true);
app.shelf = new Shelf(app, DEMO, () => paintStands());

// ------------------------------------------------------------------ privacy: swap every name and text for a stand-in before anything is drawn
function mask(v) {
  const pro = new Map(),
    nick = new Map(),
    P = (p) => (p ? pro.get(p) || pro.set(p, `Project ${String.fromCharCode(65 + pro.size % 26)}`).get(p) : p);
  let n = 0, k = 0;
  for (const a of v.agents) nick.set(a.id, a.parent ? `Helper ${++k}` : `Agent ${++n}`);
  const line = {
    working: 'Working',
    waiting: 'Has a question for you',
    stopped: 'Stopped partway',
    done: 'Finished',
    asleep: 'No recent work'
  },
    hid = 'Hidden in privacy mode';
  return {
    ...v,
    agents: v.agents.map((a) => ({
      ...a,
      name: nick.get(a.id),
      job: '',
      project: P(a.project),
      department: P(a.department),
      folder: '',
      line: line[a.state],
      prompt: null,
      recap: null,
      branch: '',
      cwd: '',
      files: [],
      log: [],
      made: { n: 0, kinds: {}, cover: '', last: 0 },
      warnings: a.warnings.length
        ? [{ kind: a.warnings[0].kind, text: 'Something to check' }]
        : [],
      plan: a.plan.map((p, i) => ({ ...p, text: `Step ${i + 1}` }))
    })),
    messages: v.messages.map((m) => ({
      ...m,
      text: hid,
      title: '',
      fromName: '',
      toName: nick.get(m.to)
        || '',
      note: '',
      project: P(m.project),
      to: m.to?.startsWith?.('#')
        && m.to !== '#company'
        ? `#${P(m.to.slice(1))}`
        : m.to
    })),
    lead: { ...v.lead, recaps: [], duty: { ...v.lead.duty, name: '' } },
    conflicts: v.conflicts.map((c, i) => ({ ...c, file: `File ${i + 1}` })),
    standup: [],
    tasks: v.tasks.map((t, i) => ({ ...t, title: `Task ${i + 1}`, note: '', assigneeName: nick.get(t.assignee) || '' })),
    usage: { ...v.usage, projects: v.usage.projects.map((p) => ({ ...p, name: P(p.name) })) }
  };
}

// ------------------------------------------------------------------ data
let have = '', timer = 0, known = null, seenMsg = 0, failed = 0, boardKey = '';
function accept(raw) {
  app.raw = raw;
  if (raw.config) app.config = { ...DEFAULTS, ...raw.config };
  for (const k of ['theme', 'light', 'quality']) if (params.get(k)) app.config[k] = params.get(k);
  const v = app.config.privacy ? mask(raw) : raw;
  for (const k of ['messages', 'conflicts', 'standup', 'tasks']) v[k] ||= [];
  app.view = v;
  app.byId = new Map(v.agents.map((a) => [a.id, a]));
  if (!raw.ready || !gfx || notice.dataset.kind) {
    notice.hidden = !!(raw.ready && gfx);
    notice.dataset.kind = raw.ready && gfx ? '' : 'status';
  }
  if (!gfx) {
    notice.hidden = false;
    notice.textContent = 'This browser cannot draw the 3D office. The panel still works.';
  } else if (!raw.ready) {
    notice.hidden = false;
    notice.textContent = 'Reading your session logs';
  }
  document.title = `${v.lead.waiting ? `(${v.lead.waiting}) ` : ''}${app.config.company || 'Deskfloor'}`;
  alerts(v);
  applyLook();
  if (raw.ready) {
    floors.sync(v.agents);
    if (floors.list.length < 2) tower = false; else if (!chosen && !cam.on) tower = true;
    seat();
    flights(v);
  }
  paintWall();
  render();
}
// puts the people of the floor you are on into the room
function seat() {
  const v = app.view;
  if (tower) {
    if (world.building(v, floors.list.map((f) => ({ ...f, mates: v.agents.filter((a) => floors.of(a) === f.id) })), roofSign())) wake(
      0.4
    );
    lift();
    return;
  }
  world.sync({ ...v, agents: v.agents.filter((a) => floors.of(a) === floors.here) }, floors.here);
  if (world.moved) {
    cam.at[0] += world.moved[0];
    cam.at[2] += world.moved[1];
    world.moved = null;
  }
  paintCarpets();
  paintStands();
  lift();
}
// Between the whole building and one floor. The camera keeps its place in space, so it looks like flying in or out.
let tower = null, chosen = false;
function toTower() {
  if (tower || floors.list.length < 2) return;
  tower = true;
  chosen = true;
  cam.on = null;
  seat();
  const f = world.tower.floors.find((x) => x.id === floors.here);
  if (f) cam.at = cam.at.map((v, i) => v + f.move[i]);
  cam.touched = false;
  aim();
}
function toFloor(id, then) {
  const f = tower && world.tower?.floors.find((x) => x.id === id), same = !tower && floors.here === id;
  if (same) return;
  floors.here = id;
  tower = false;
  chosen = true;
  seat();
  if (f) cam.at = cam.at.map((v, i) => v - f.move[i]); else cam.d *= 1.1;
  cam.touched = false;
  if (then) return;
  cam.on = null;
  aim();
}
function lift() {
  const el = $('#lift'), l = floors.list, key = JSON.stringify([tower, floors.here, l]);
  if (lift.key === key) return;
  lift.key = key;
  el.hidden = l.length < 2;
  el.classList.toggle('quiet', !!tower);
  if (el.hidden) return;
  el.replaceChildren(
    ...l.map((f, i) => h(
      `button${!tower && f.id === floors.here ? '.on' : ''}`,
      {
        type: 'button',
        'aria-current': !tower
          && f.id === floors.here
          ? 'true'
          : null,
        title: `${f.name}: ${f.people} ${f.people === 1 ? 'agent' : 'agents'}`,
        onclick: () => toFloor(f.id)
      },
      h('b', {}, i + 1),
      h('span', {}, f.name),
      f.waiting + f.stopped
        ? h(`i.${f.waiting ? 'waiting' : 'stopped'}`, {}, f.waiting + f.stopped)
        : null
    )).reverse(),
    h(`button.whole${tower ? '.on' : ''}`, { type: 'button', onclick: toTower }, icon('office', 15), h(
      'span',
      {},
      'Whole building'
    ))
  );
  el.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function nextFloor(by) {
  const l = floors.list;
  if (l.length < 2) return;
  const i = l.findIndex((f) => f.id === floors.here);
  toFloor(l[tower ? (by > 0 ? 0 : l.length - 1) : (i + by + l.length) % l.length].id);
}
async function poll(now) {
  clearTimeout(timer);
  try {
    if (DEMO) {
      if (!app.raw) accept(demoState()); else {
        const d = demoState();
        app.raw = { ...d, messages: app.raw.messages, tasks: app.raw.tasks };
        accept(app.raw);
      }
    } else {
      const r = await fetch(`/api/office${have ? `?have=${have}` : ''}`);
      if (r.status === 401) {
        notice.hidden = false;
        notice.replaceChildren('Open the office from Claude Code with ', h('code', {}, app.command), '.');
        return;
      }
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(), changed = Object.keys(j.parts || {}).length || !app.raw;
      have = j.have;
      accept({ ...app.raw, ...j, ...j.parts });
      if (changed) once();
    }
    failed = 0;
    if (document.body.classList.contains('offline')) { document.body.classList.remove('offline'); notice.hidden = true; }
  } catch (e) {
    if (e instanceof TypeError || /^\d+$/.test(e.message)) {
      if (++failed >= 2) {
        document.body.classList.add('offline');
        notice.hidden = false;
        notice.replaceChildren('The office has closed. Type ', h('code', {}, app.command), ' in Claude Code to open it again.');
      }
    } else console.error(e);
  }
  if (document.hidden && app.view?.ready && !app.config.notifications && !app.config.sound) return; // nobody is looking and no alert is wanted: ask again when the window comes back
  timer = setTimeout(
    poll,
    failed ? 6000 : !app.view?.ready ? 900 : document.hidden ? 15000 : app.view.lead.working ? 2500 : 5000
  );
}
function alerts(v) {
  const state = new Map(v.agents.filter((a) => !a.parent).map((a) => [a.id, a.state]));
  if (known && v.ready) for (const a of v.agents) {
    const was = known.get(a.id);
    if (a.parent || !was || was === a.state || !['waiting', 'stopped'].includes(a.state)) continue;
    if (app.config.sound) chime(a.state);
    if (app.config.notifications && 'Notification' in window && Notification.permission === 'granted') {
      const n = new Notification(a.state === 'waiting' ? `${a.name} needs you` : `${a.name} stopped`, {
        body: [a.job, a.line].filter(Boolean).join(': '),
        tag: a.id
      });
      n.onclick = () => { focus(); app.open('agent', a.id); };
    }
  }
  if (v.ready) known = state;
}
let audio;
function chime(kind) {
  try {
    audio ||= new AudioContext();
    const t = audio.currentTime;
    (kind === 'waiting' ? [660, 880] : [440, 330]).forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.14);
      g.gain.linearRampToValueAtTime(0.07, t + i * 0.14 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.14 + 0.5);
      o.connect(g).connect(audio.destination);
      o.start(t + i * 0.14);
      o.stop(t + i * 0.14 + 0.55);
    });
  } catch {}
}
function flights(v) {
  const last = v.messages.at(-1)?.at || 0;
  if (seenMsg && !pace.still(pulse())) for (const m of v.messages.filter((m) => m.at > seenMsg).slice(-6)) {
    const a = app.byId.get(m.from) || app.byId.get(m.to);
    world.send(
      m.from === 'you'
        ? 'lead'
        : m.from,
      m.to?.startsWith?.('#')
        || !m.to
        || m.to === 'you'
        ? 'lead'
        : m.to,
      a
        && hexToLinear(a.color)
    );
  }
  seenMsg = Math.max(seenMsg, last);
}
const hexToLinear = (c) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

// ------------------------------------------------------------------ demo
let demoTasks = [
  {
    id: 't1',
    at: Date.now() - 5e6,
    title: 'Compare two payment providers',
    status: 'todo',
    assignee: '',
    note: ''
  },
  {
    id: 't2',
    at: Date.now() - 4e6,
    title: 'Check the new icons on a small phone',
    status: 'todo',
    assignee: 'a6',
    assigneeName: 'Kofi',
    note: ''
  }
];
const demoState = () => {
  const d = crowd(demoView(), +params.get('demo'));
  d.usage.projects.sort((a, b) => b.tokens - a.tokens);
  const dept = {
    'shop-web': 'Storefront',
    mobile: 'Storefront',
    'orders-api': 'Platform',
    search: 'Platform',
    docs: 'Content'
  },
    role = { a1: 'Engineer', a2: 'Reviewer', a3: 'Data analyst', a4: 'Engineer', a5: 'Engineer', a6: 'Researcher' };
  for (const a of d.agents) {
    const p = d.agents.find((x) => x.id === a.parent);
    a.project ||= p?.project;
    a.color ||= p?.color;
    a.department ||= dept[a.project];
    a.role ||= role[a.id];
  }
  demoMade(d.agents);
  for (const m of d.messages) {
    m.project = app.byId.get(m.from)?.project || d.agents.find((x) => x.id === m.from)?.project;
    if (m.id === 'm2') m.thread = 'm1';
    if (m.kind === 'brief') m.thread = m.id;
    if (m.kind === 'you') m.kind = 'prompt';
  }
  d.messages.push(...d.lead.recaps.map((r, i) => ({
    id: `u${i}`,
    at: r.at,
    kind: 'update',
    from: r.id,
    to: '',
    text: r.text,
    project: d.agents.find((x) => x.id === r.id).project
  })));
  d.messages.sort((a, b) => a.at - b.at);
  return {
    ...d,
    tasks: demoTasks,
    conflicts: [{ file: 'src/cart/cart-summary.tsx', agents: ['a1', 'a4'], at: Date.now() }],
    standup: [
      {
        id: 'a1',
        before: ['Agreed the new checkout steps.'],
        today: ['The address form is finished and works on a phone.'],
        next: 'Build the payment step',
        blocked: ''
      },
      {
        id: 'a2',
        before: [],
        today: ['The release notes are written and checked.'],
        next: '',
        blocked: 'Publish the notes now, or wait for the billing fix?'
      },
      {
        id: 'a3',
        before: ['Found the three slowest queries.'],
        today: [],
        next: 'Add the index',
        blocked: ''
      },
      { id: 'a4', before: [], today: [], next: '', blocked: 'Usage limit reached. It can carry on at 6 pm.' }
    ]
  };
};
function demoPost(url, b, said) {
  const m = app.raw.messages;
  if (url === '/api/message') {
    const x = {
      id: `d${Date.now()}`,
      at: Date.now(),
      kind: 'office',
      from: 'you',
      to: b.to,
      toName: b.toName,
      text: b.text,
      status: 'queued',
      project: b.to.startsWith('#')
        ? b.to.slice(1)
        : app.byId.get(b.to)?.project
    };
    m.push(x);
    setTimeout(() => { x.status = 'sent'; x.note = 'demo only'; accept(app.raw); }, 1800);
  }
  if (url === '/api/task') {
    if (b.op === 'add') demoTasks.push({
      id: `t${Date.now()}`,
      at: Date.now(),
      title: b.title,
      status: 'todo',
      assignee: b.assignee,
      assigneeName: b.assigneeName,
      note: ''
    }); else if (b.op === 'remove') demoTasks = demoTasks.filter((t) => t.id !== b.id); else Object.assign(
      demoTasks.find((t) => t.id === b.id) || {},
      { status: b.status }
    );
    app.raw.tasks = demoTasks;
  }
  if (said) toast(said);
  accept(app.raw);
  return {};
}

// ------------------------------------------------------------------ panel. Rebuilt only when what it shows has changed, keeping scroll, focus and anything half typed.
let drawn = '';
function render(force) {
  if (!app.view) return;
  const { page, arg } = app;
  rail();
  topbar();
  if (page === 'chat') {
    const room = arg || app.keep.room || '#company';
    app.read[room] = app.view.messages.filter((m) => V.inRoom(app, m, room)).at(-1)?.at || Date.now();
    store.set('read', app.read);
    store.set('born', app.born);
  }
  dock.hidden = app.closed;
  document.body.dataset.page = app.closed ? 'none' : page;
  if (app.closed) return;
  const minute = Math.floor(Date.now() / 60000),
    key = JSON.stringify([
      page,
      arg,
      minute,
      app.config,
      app.view.ready,
      page === 'reports'
        ? [app.view.usage, app.view.standup, app.view.conflicts, app.view.agents.map((a) => [a.id, a.spans?.length, a.state])]
        : [
          app.view.agents.map(({ spans, tokens, tokensToday, last, tools, ...a }) => a),
          app.view.lead.duty,
          app.view.tasks,
          page === 'chat'
            ? app.view.messages
            : 0
        ]
    ]);
  if (!force && key === drawn) return;
  const active = document.activeElement,
    edit = viewEl.contains(active)
    && active.dataset?.keep
    ? {
      k: active.dataset.keep,
      v: active.value,
      s: active.type === 'number'
        || active.type === 'color'
        ? null
        : active.selectionStart
    }
    : null;
  if (!force && viewEl.contains(active) && active.tagName === 'SELECT') return;
  drawn = key;
  const scroll = new Map(
    [...viewEl.querySelectorAll('[data-scroll]')].map((e) => [e.dataset.scroll, [
      e.scrollTop,
      e.scrollHeight - e.scrollTop - e.clientHeight < 40
    ]])
  ),
    top = viewEl.scrollTop,
    same = viewEl.dataset.for === `${page}:${arg}`,
    open = new Set([...viewEl.querySelectorAll('details.thread[open]')].map((e) => e.textContent.slice(0, 60)));
  const body = page === 'agent'
    ? V.agent(app, arg)
    : page === 'chat'
    ? V.chat(app, arg)
    : page === 'tasks'
    ? V.tasks(app)
    : page === 'team'
    ? V.team(app)
    : page === 'reports'
    ? V.reports(app, arg)
    : page === 'settings'
    ? V.settings(app)
    : V.now(app);
  viewEl.className = `page ${page}`;
  viewEl.replaceChildren(...body.flat().filter(Boolean));
  viewEl.dataset.for = `${page}:${arg}`;
  viewEl.scrollTop = same ? top : 0;
  for (const e of viewEl.querySelectorAll('[data-scroll]')) {
    const was = scroll.get(e.dataset.scroll);
    if (e.dataset.stick && (!was || was[1])) e.scrollTop = e.scrollHeight; else if (was) e.scrollTop = was[0];
  }
  for (const e of viewEl.querySelectorAll('details.thread')) if (open.has(e.textContent.slice(0, 60))) e.open = true;
  if (edit) {
    const e = [...viewEl.querySelectorAll('[data-keep]')].find((x) => x.dataset.keep === edit.k);
    if (e) {
      e.value = edit.v;
      e.focus({ preventScroll: true });
      if (edit.s !== null) try { e.setSelectionRange(edit.s, edit.s); } catch {}
    }
  }
  composer.hidden = page !== 'chat';
  if (page === 'chat') {
    const room = app.keep.room,
      a = app.byId.get(room),
      name = room === 'lead'
      ? app.config.leadName
      : room.startsWith('#')
      ? room
      : a?.name
      || 'this agent',
      note = V.chatNote(app, room);
    draft.placeholder = `Message ${name}`;
    $('#chatnote').replaceChildren(...[note].flat());
    $('#sendbtn').disabled = !!(a && !a.open);
    draft.disabled = !!(a && !a.open);
  }
}
function rail() {
  const n = app.view.messages.filter(
    (m) => m.from !== 'you'
      && ['lead', 'ask', 'reply'].includes(m.kind)
      && m.at > Math.max(app.read[m.from] || 0, app.born)
  ).length,
    badge = { now: app.view.lead.waiting, chat: n, tasks: 0, reports: app.view.conflicts.length },
    at = app.closed
    ? ''
    : app.page === 'agent'
    ? 'now'
    : app.page,
    key = JSON.stringify([badge, at]);
  if (rail.key === key) return;
  rail.key = key;
  const b = ([k, ico, name]) => h(
    `button${k === at ? '.on' : ''}`,
    {
      type: 'button',
      'aria-current': k === at
        ? 'page'
        : null,
      onclick: () => { if (k === at && app.page === k) { app.closed = true; render(); fitSoon(); } else app.open(k); }
    },
    icon(ico, 20),
    h('span', {}, name),
    badge[k]
      ? h('b', {}, badge[k] > 99 ? '99+' : badge[k])
      : null
  );
  $('#rail').replaceChildren(
    h('img', { src: 'icon.svg', alt: '', width: '32', height: '32' }),
    ...NAV.map(b),
    h('span.grow'),
    h('button', { type: 'button', onclick: finder }, icon('search', 20), h('span', {}, 'Search')),
    b(['settings', 'settings', 'Settings'])
  );
}
function topbar() {
  const l = app.view.lead,
    key = JSON.stringify([app.config.company, l.waiting, l.working, l.stopped, l.done, l.helpersWorking, DEMO]);
  if (topbar.key === key) return;
  topbar.key = key;
  $('#top').replaceChildren(
    ...[
      h('strong', {}, app.config.company || 'Deskfloor'),
      ...[['waiting', l.waiting], ['working', l.working], ['stopped', l.stopped], ['done', l.done]].filter(
        ([, n]) => n
      ).map(([s, n]) => h(
        `button.count.${s}`,
        {
          type: 'button',
          onclick: () => {
            const a = app.view.agents.filter((x) => !x.parent && x.state === s);
            const i = (a.findIndex((x) => x.id === cam.on) + 1) % a.length;
            app.open('agent', a[i].id);
          }
        },
        h('i'),
        `${n} ${{ waiting: n === 1 ? 'needs you' : 'need you', working: 'working', stopped: 'stopped', done: 'finished' }[s]}`
      )),
      DEMO
        ? h('span.demo', {}, 'Demo team')
        : null,
      h(
        'button.iconbtn',
        {
          type: 'button',
          title: 'Whole office (0)',
          'aria-label': 'Show the whole office',
          onclick: () => focusOn(null)
        },
        icon('fit', 17)
      )
    ].filter(Boolean)
  );
}
const grow = () => {
  draft.style.height = 'auto';
  draft.style.height = `${Math.min(150, draft.scrollHeight)}px`;
};
draft.addEventListener('input', grow);
draft.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); composer.requestSubmit(); }
});
composer.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = draft.value.trim(), to = app.keep.room;
  if (!text) return;
  draft.value = '';
  app.drafts[to] = '';
  grow();
  const ok = await app.post('/api/message', {
    to,
    toName: app.byId.get(to)?.name || (to === 'lead' ? app.config.leadName : to),
    text
  });
  if (!ok) { draft.value = text; grow(); }
  const m = viewEl.querySelector('.messages');
  if (m) m.scrollTop = m.scrollHeight;
});

// ------------------------------------------------------------------ search and commands
function finder() {
  const box = $('#finder');
  if (box.open || !app.view) return;
  let items = [], at = 0, later = 0;
  const input = h('input', {
    type: 'search',
    placeholder: 'Find an agent, a file, something you said, or a command',
    'aria-label': 'Search',
    autocomplete: 'off'
  }),
    list = h('div.results', { role: 'listbox' }),
    go = (i) => { box.close(); items[i]?.run(); };
  const commands = [
    ...NAV.map(([k, ico, n]) => ({ t: `Go to ${n}`, i: ico, run: () => app.open(k) })),
    { t: 'Settings', i: 'settings', run: () => app.open('settings') },
    { t: 'Message the team lead', i: 'chat', run: () => app.open('chat', 'lead') },
    {
      t: 'New task',
      i: 'plus',
      run: () => { app.open('tasks'); viewEl.querySelector('.addtask input')?.focus(); }
    },
    { t: 'Standup', i: 'reports', run: () => app.open('reports', 'standup') },
    { t: 'Timeline of today', i: 'reports', run: () => app.open('reports', 'timeline') },
    { t: 'Usage', i: 'reports', run: () => app.open('reports', 'usage') },
    { t: 'File overlaps', i: 'warn', run: () => app.open('reports', 'overlaps') },
    ...(
      floors.list.length > 1
        ? [
          { t: 'Whole building', i: 'office', run: toTower },
          ...floors.list.map((f, i) => ({ t: `Floor ${i + 1}: ${f.name}`, i: 'office', run: () => toFloor(f.id) }))
        ]
        : []
    ),
    { t: 'Wall display', i: 'screen', run: () => wall(true) },
    { t: 'Privacy mode on or off', i: 'people', run: () => app.save({ privacy: !app.config.privacy }) },
    ...['Loft', 'Mission Control', 'Garden', 'Orbit'].map((n, i) => ({
      t: `Office design: ${n}`,
      i: 'office',
      run: () => app.save({ theme: ['loft', 'mission', 'garden', 'orbit'][i] })
    }))
  ];
  const show = () => {
    list.replaceChildren(...items.map((x, i) => h(
      `button${i === at ? '.on' : ''}`,
      {
        type: 'button',
        role: 'option',
        'aria-selected': String(i === at),
        onclick: () => go(i),
        onpointermove: () => {
          if (at !== i) {
            at = i;
            [...list.children].forEach((c, k) => c.classList.toggle('on', k === i));
          }
        }
      },
      x.a
        ? avatar(x.a, 26)
        : icon(x.i, 18),
      h('span.grow', {}, h('strong', {}, x.t), x.s ? h('small', {}, x.s) : null)
    )));
    if (!items.length) list.append(h('p.none', {}, 'Nothing found'));
    list.children[at]?.scrollIntoView({ block: 'nearest' });
  };
  const search = () => {
    const q = input.value.trim().toLowerCase(),
      w = q.split(/\s+/),
      hit = (s) => w.every((x) => s.toLowerCase().includes(x));
    at = 0;
    items = [
      ...app.view.agents.filter((a) => hit(`${a.name} ${a.job} ${a.project} ${a.branch || ''}`)).slice(
        0,
        q ? 8 : 5
      ).map((a) => ({
        t: a.name,
        s: [a.job, STATE[a.state], a.project].filter(Boolean).join(', '),
        a,
        run: () => app.open('agent', a.id)
      })),
      ...commands.filter((c) => hit(c.t)).slice(0, q ? 6 : 5)
    ];
    show();
    clearTimeout(later);
    if (q.length > 2 && !DEMO && !app.config.privacy) later = setTimeout(
      async () => {
        try {
          const r = await (await fetch(`/api/find?q=${encodeURIComponent(q)}`)).json();
          if (input.value.trim().toLowerCase() !== q) return;
          const have = new Set(items.map((x) => x.a?.id));
          items.push(
            ...r.filter((x) => x.hits.length && !have.has(x.id)).slice(0, 6).map((x) => ({
              t: `${x.name}, ${x.job}`,
              s: x.hits[0],
              a: app.byId.get(x.id)
                || {},
              run: () => (app.byId.has(x.id) ? app.open('agent', x.id) : copy(x.resume, 'Copied the command that reopens it'))
            }))
          );
          show();
        } catch {}
      },
      180
    );
  };
  input.addEventListener('input', search);
  input.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length);
      show();
    } else if (e.key === 'Enter') { e.preventDefault(); go(at); }
  });
  box.replaceChildren(h('div.searchbar', {}, icon('search', 18), input, h('kbd', {}, 'esc')), list);
  box.showModal();
  search();
  input.focus();
}
$('#finder').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

// ------------------------------------------------------------------ look
function applyLook() {
  const c = app.config,
    hr = new Date().getHours(),
    light = c.light === 'auto'
    ? (hr >= 7 && hr < 17 ? 'day' : hr >= 17 && hr < 20 ? 'evening' : 'night') : c.light;
  document.documentElement.dataset.ui = c.theme === 'mission' || light === 'night' ? 'dark' : 'light';
  if (world.theme !== c.theme || world.light !== light) { world.setLook(c.theme, light); fitSoon(); }
}
function paintWall() {
  const v = app.view,
    key = `${world.theme}${JSON.stringify([v.lead.waiting, v.lead.working, v.lead.helpersWorking, v.lead.stopped, v.lead.done, v.lead.headline, v.lead.recaps?.[0]?.text])}${Math.floor(Date.now() / 60000)}`;
  if (!gfx || key === boardKey) return;
  boardKey = key;
  paintBoard(boardPic, { ...v, now: Date.now() }, world.theme, app.config.leadName);
  gfx.setPicture('board', boardPic);
  once(); // the clock moves on in a quiet office too
}

let signKey = '', signWide = 0;
function roofSign() {
  const key = `${app.config.company}${world.theme}${world.light}`;
  if (gfx && key !== signKey) {
    signKey = key;
    signWide = paintSign(signPic, app.config.company, world.theme, world.light);
    gfx.setPicture('sign', signPic);
  }
  return signWide;
}
const madePic = document.createElement('canvas');
function paintStands() {
  if (gfx && !tower && world.R && app.shelf.paint(madePic, world.stands(), world.theme)) {
    gfx.setPicture('made', madePic);
    once();
  }
}
let carpetKey = '';
function paintCarpets() {
  const list = world.carpets(), key = `${world.theme}${JSON.stringify(list)}`;
  if (!gfx || key === carpetKey) return;
  carpetKey = key;
  paintNames(namePic, list, world.theme);
  gfx.setPicture('names', namePic);
  once();
}

// ------------------------------------------------------------------ camera
const FOV = 0.42,
  LONG = 0.15,
  HOME = { th: 0.62, ph: 0.6 },
  TOWER = { th: 0.3, ph: 0.2 },
  cam = {
    fov: FOV,
    th: HOME.th,
    ph: HOME.ph,
    d: 60,
    at: [0, 0.6, 0],
    on: null,
    goal: null,
    touched: false,
    ap: 0,
    wall: false,
    next: 0
  };
let hovered = null, fitTimer = 0, sized = '';
const inset = () => {
  const T = tower
    && innerWidth > 900
    ? 1
    : 0,
    r = dock.hidden
    || cam.wall
    || innerWidth <= 900
    ? 0
    : dock.offsetWidth + 24;
  return {
    l: cam.wall
      || innerWidth <= 900
      ? 10
      : 88 + T * 10,
    r: r + 10 + T * 175,
    t: innerWidth <= 900
      && floors.list.length > 1
      && !cam.wall
      ? 112
      : 58,
    b: innerWidth <= 900
      ? innerHeight * 0.52
      : 16
  };
};
function fitted(th, ph, fov = FOV) {
  // the closest view that still shows the whole room in the free part of the window
  const W = innerWidth, H = innerHeight, i = inset(), P = perspective(fov, W / H, 0.4, 2000), pts = world.bounds();
  let at = [0, tower && world.tower ? world.tower.top / 2 : 0.6, 0], d = tower ? 250 : 45;
  for (let k = 0; k < 14; k++) {
    const eye = eyeOf(th, ph, d, at), L = lookAt(eye, at), M = mul4(P, L.m);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) {
      const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15],
        x = (M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w,
        y = (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const fx0 = i.l / W * 2 - 1,
      fx1 = 1 - i.r / W * 2,
      fy0 = i.b / H * 2 - 1,
      fy1 = 1 - i.t / H * 2,
      k2 = Math.max((x1 - x0) / (fx1 - fx0), (y1 - y0) / (fy1 - fy0)),
      ty = Math.tan(fov / 2) * d,
      dx = ((x0 + x1) / 2 - (fx0 + fx1) / 2 * 1) * ty * W / H,
      dy = ((y0 + y1) / 2 - (fy0 + fy1) / 2) * ty;
    at = at.map((v, j) => v + L.s[j] * dx + L.u[j] * dy);
    d = clamp(d * (0.4 + 0.6 * k2), 8, 900);
  }
  return { th, ph, d, at, ap: 0, fov };
}
const eyeOf = (th, ph, d, at) => [
  at[0] + Math.sin(th) * Math.cos(ph) * d,
  at[1] + Math.sin(ph) * d,
  at[2] + Math.cos(th) * Math.cos(ph) * d
];
function focusOn(id) {
  const f = id && id !== 'lead' ? floors.of(app.byId.get(id)) : null;
  if (f && (tower || f !== floors.here)) toFloor(f, true); else if (id === 'lead' && tower) toFloor(floors.here, true);
  cam.on = id;
  world.stay = id === 'lead';
  if (world.stay && world.lead && !world.lead.seated) world.lead.until = 0;
  cam.touched = false;
  aim();
}
function aim() {
  wake(0.5);
  if (tower && world.tower) { cam.goal = fitted(TOWER.th, TOWER.ph, LONG); return; }
  if (!world.R) return;
  const p = cam.on === 'lead' ? world.lead : world.people.get(cam.on);
  if (!p) { cam.on = null; cam.goal = fitted(HOME.th, HOME.ph); return; }
  const t = p.path.length
    && p.spot?.x !== undefined
    ? p.spot
    : p,
    i = inset(),
    d = p.main === false
    ? 6.6
    : 8,
    th = p === world.lead
    ? 0.42
    : Math.sin(t.yaw) > 0.3
    ? 1.02
    : Math.sin(t.yaw) < -0.3
    ? 0.5
    : 0.55,
    ph = 0.36,
    at = [t.x, 0.92 + (p.y || 0), t.z],
    L = lookAt(eyeOf(th, ph, d, at), at),
    W = innerWidth,
    H = innerHeight,
    k = Math.tan(FOV / 2) * d,
    dx = (i.r - i.l) / W * k * W / H,
    dy = (i.t - i.b) / H * k;
  cam.goal = { th, ph, d, at: at.map((v, j) => v + L.s[j] * dx + L.u[j] * dy), ap: 7, fov: FOV };
}
function fitSoon() {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => { if (!cam.touched) aim(); }, 40);
}
function wall(on) {
  cam.wall = on;
  document.body.classList.toggle('wall', on);
  cam.next = 0;
  focusOn(null);
  if (on) {
    document.documentElement.requestFullscreen?.().catch(() => {});
    toast('Press Escape to leave the wall display');
  } else if (document.fullscreenElement) document.exitFullscreen();
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && cam.wall) wall(false); });
// which storey is under the pointer: the nearest one the line of sight passes through
function storeyAt(px, py) {
  if (!world.tower) return null;
  const eye = eyeOf(cam.th, cam.ph, cam.d, cam.at),
    L = lookAt(eye, cam.at),
    k = Math.tan(cam.fov / 2),
    x = (px / innerWidth * 2 - 1) * k * innerWidth / innerHeight,
    y = (1 - py / innerHeight * 2) * k,
    dir = [0, 1, 2].map((i) => L.f[i] + L.s[i] * x + L.u[i] * y);
  let best = null, near = 1e9;
  for (const f of world.tower.floors) {
    let a = 0, b = 1e9;
    [[f.x0, f.x1], [f.y - 0.3, f.y + 4.1], [f.z0, f.z1]].forEach(([lo, hi], i) => {
      const p = (lo - eye[i]) / dir[i], q = (hi - eye[i]) / dir[i];
      a = Math.max(a, Math.min(p, q));
      b = Math.min(b, Math.max(p, q));
    });
    if (a <= b && a < near) { near = a; best = `floor:${f.id}`; }
  }
  return best;
}
const touch = new Map();
let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (touch.size === 1) moved = 0;
  pinch = 0;
});
canvas.addEventListener('pointermove', (e) => {
  const was = touch.get(e.pointerId);
  if (!was) {
    app.hover(tower ? storeyAt(e.clientX, e.clientY) : world.pick(e.clientX, e.clientY, gfx?.project || (() => null)));
    canvas.style.cursor = hovered ? 'pointer' : '';
    return;
  }
  const dx = e.clientX - was[0], dy = e.clientY - was[1];
  touch.set(e.pointerId, [e.clientX, e.clientY]);
  moved += Math.abs(dx) + Math.abs(dy);
  if (moved < 5) return;
  cam.touched = true;
  cam.goal = null;
  wake();
  if (touch.size === 2) {
    const [a, b] = [...touch.values()], len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) cam.d = clamp(cam.d * pinch / len, 5, 90);
    pinch = len;
    pan(dx / 2, dy / 2);
  } else if (e.shiftKey || e.buttons === 2 || e.buttons === 4) pan(dx, dy); else {
    cam.th = clamp(cam.th - dx * 0.0045, -0.3, 1.8);
    cam.ph = clamp(cam.ph + dy * 0.0035, 0.16, 1.4);
  }
});
const pan = (dx, dy) => {
  const L = lookAt(eyeOf(cam.th, cam.ph, cam.d, cam.at), cam.at), k = 2 * Math.tan(cam.fov / 2) * cam.d / innerHeight;
  cam.at = cam.at.map((v, i) => v - L.s[i] * dx * k + L.u[i] * dy * k);
  cam.at[1] = clamp(cam.at[1], -2, tower ? world.tower.top + 3 : 4);
};
for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, (e) => {
  touch.delete(e.pointerId);
  if (ev === 'pointerup' && moved < 5 && tower) {
    const f = storeyAt(e.clientX, e.clientY);
    if (f) toFloor(+f.slice(6));
  } else if (ev === 'pointerup' && moved < 5) {
    const id = world.pick(e.clientX, e.clientY, gfx.project);
    if (id === 'lead') { app.open('chat', 'lead'); } else if (id) app.open('agent', id);
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cam.touched = true;
    cam.goal = null;
    wake();
    if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) cam.d = clamp(
      cam.d * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)),
      tower ? 20 : 5,
      tower ? 700 : 90
    ); else pan(-e.deltaX, 0);
  },
  { passive: false }
);
canvas.addEventListener('dblclick', () => focusOn(null));
addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return finder(); }
  if ($('#finder').open) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (e.key === 'Escape') {
    if (cam.wall) return wall(false);
    if (typing) return document.activeElement.blur();
    if (app.page === 'agent') return app.open('now');
    return focusOn(null);
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === '/') { e.preventDefault(); finder(); } else if (/^[1-5]$/.test(e.key)) app.open(NAV[e.key - 1][0]); else if (
    e.key === '0'
  ) { if (!cam.on && !cam.touched) toTower(); else focusOn(null); } else if (e.key === 'PageUp') nextFloor(
    1
  ); else if (e.key === 'PageDown') nextFloor(-1);
});
addEventListener('resize', fitSoon);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { here(); once(); poll(true); } });

// ------------------------------------------------------------------ name tags
const tagEls = new Map();
function drawTags() {
  const i = inset();
  if (tower) i.r = Math.max(10, i.r - 175);
  const far = !tower
    && innerWidth - i.l - i.r < 620
    && cam.d > 20,
    mode = app.config.labels,
    list = [],
    show = new Set();
  if (tower && world.tower && gfx && innerWidth > 900) for (const f of world.tower.floors) {
    const x = floors.list.find((y) => y.id === f.id), s = x && gfx.project([f.x1 + 0.5, f.y + 2, f.z0]);
    if (s) list.push({
      a: {
        id: `floor:${f.id}`,
        name: x.name,
        job: `${x.people} ${x.people === 1 ? 'agent' : 'agents'}`,
        line: [
          x.waiting
            && `${x.waiting} ${x.waiting === 1 ? 'needs' : 'need'} you`,
          x.stopped
            && `${x.stopped} stopped`,
          x.working
            && `${x.working} working`
        ].filter(Boolean).join(', '),
        state: x.waiting
          ? 'waiting'
          : x.stopped
          ? 'stopped'
          : x.working
          ? 'working'
          : 'done',
        floor: f.id
      },
      s,
      strong: true
    });
  }
  if (mode !== 'off' && gfx && !tower) for (const p of world.people.values()) {
    const a = app.byId.get(p.id);
    if (!a) continue;
    const strong = a.id === hovered || a.id === cam.on || ['waiting', 'stopped'].includes(a.state);
    if (mode === 'auto' && !strong && (a.state === 'asleep' || (world.seats.size > 12 && !cam.on))) continue;
    if (mode === 'auto' && !strong && ((a.parent && cam.d > 16) || (far && a.state !== 'working'))) continue;
    if (
      cam.on
        && cam.d < 14
        && mode === 'auto'
        && a.id !== cam.on
        && a.id !== hovered
        && a.parent !== cam.on
        && a.state !== 'waiting'
    ) continue;
    const q = world.head(p.id), s = gfx.project([q[0], q[1] + 0.12, q[2]]);
    if (s) list.push({ a, s, strong });
  }
  const L = i.l, R = innerWidth - i.r, B = innerWidth <= 900 ? innerHeight - i.b + 30 : innerHeight, placed = [];
  list.sort((x, y) => (y.strong - x.strong) || !!x.a.parent - !!y.a.parent || y.s.y - x.s.y);
  for (const { a, s, strong } of list) {
    let el = tagEls.get(a.id);
    if (!el) {
      el = h('div.tag');
      tags.append(el);
      tagEls.set(a.id, el);
      el.onclick = () => (a.floor ? toFloor(a.floor) : app.open('agent', a.id));
    }
    const long = a.floor
      ? a.id === hovered
      : (strong && !(far && a.id !== hovered)) || a.id === cam.on,
      key = `${a.state}${a.name}${a.job}${long ? a.line : ''}${a.color}${far}${cam.d > 20}${a.id === hovered}`;
    if (el.key !== key) {
      el.key = key;
      el.className = a.floor
        ? `tag storey ${a.state}${a.id === hovered ? ' lit' : ''}`
        : `tag ${a.state}${a.parent ? ' sub' : ''}${far ? ' dot' : cam.d > 20 && a.id !== hovered ? ' short' : ''}`;
      el.replaceChildren(
        h('strong', {}, h('i'), a.floor ? [h('b', {}, a.name), h('em', {}, a.job)] : h('b', {}, a.job || STATE[a.state])),
        long
          && a.line
          ? h('span', {}, a.line)
          : ''
      );
      el.w = el.offsetWidth;
      el.hgt = el.offsetHeight;
    }
    if (a.floor) s.x += el.w / 2 + 12, s.y += el.hgt / 2;
    let x = clamp(s.x, L + el.w / 2, Math.max(L + el.w / 2, R - el.w / 2)),
      y = s.y - 6,
      ok = s.x > L - 30
      && s.x < R + 30
      && s.y > 40
      && s.y < B;
    for (let k = 0; ok && k < 5; k++) {
      const hit = placed.find((b) => Math.abs(b.x - x) < (b.w + el.w) / 2 + 3 && y > b.y - b.h - 3 && y - el.hgt < b.y + 3);
      if (!hit) break;
      y = hit.y - hit.h - 4;
      if (k === 4 || (k > 1 && !strong)) ok = false;
    }
    if (y - el.hgt < 50) y = Math.min(s.y - 6, 50 + el.hgt);
    if (!ok) continue;
    placed.push({ x, y, w: el.w, h: el.hgt });
    show.add(a.id);
    el.style.transform = `translate(${Math.round(x - el.w / 2)}px, ${Math.round(y - el.hgt)}px)`;
    el.style.opacity = 1;
    el.style.visibility = 'visible';
  }
  for (const [id, el] of tagEls) if (!show.has(id)) {
    if (!app.byId.has(id)) { el.remove(); tagEls.delete(id); } else { el.style.opacity = 0; el.style.visibility = 'hidden'; }
  }
}

// ------------------------------------------------------------------ every frame
// Thirty pictures a second only while the camera or somebody is moving. When it stops, one full picture is drawn and held, and news means one more.
// Agents that are just typing are drawn slowly while somebody is at the mouse, and a hidden window is not drawn at all. The sums are in world/pace.js.
let lastT = 0,
  demoAt = 0,
  lively = 3,
  held = false,
  input = 0,
  waiting = 0,
  due = 0,
  pose = '',
  since = 0,
  frames = 0,
  slow = 0,
  offered = false;
const clockNow = () => performance.now() / 1000;
// one picture of what is there now, unless one is about to come anyway
function once() {
  if (waiting && due - performance.now() > 1000 / pace.MOVING) {
    clearTimeout(waiting);
    waiting = 0;
    requestAnimationFrame(frameLoop);
  }
}
function wake(seconds = 0.6) {
  lively = Math.max(lively, clockNow() + seconds);
  once();
}
// what the pace depends on
function pulse(t = clockNow()) {
  const people = [...world.people.values()];
  return {
    calm: calm.matches,
    wall: cam.wall,
    idle: t - input,
    lively: t < lively,
    tower,
    walking: world.flights.length > 0
      || world.pops.size > 0
      || !!world.settle
      || [...people, world.lead].some((p) => p?.path.length),
    standing: !!world.lead && !world.lead.seated,
    typing: people.some((p) => ['working', 'waiting'].includes(p.state)) // whoever asks for you keeps waving
  };
}
const rate = (t) => pace.rate(pulse(t));
const schedule = (fps) => {
  const ms = fps ? 1000 / fps - 6 : 3_600_000;
  due = performance.now() + ms;
  waiting = setTimeout(() => { waiting = 0; requestAnimationFrame(frameLoop); }, ms);
};
// Somebody is here. After a rest the next picture is a long way off, so the first move asks for one, and the hands go on from there.
function here() {
  const rested = clockNow() - input > pace.REST;
  input = clockNow();
  if (rested) once();
}
for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(e, here, { passive: true, capture: true });
addEventListener('focus', () => { here(); once(); });
addEventListener('resize', () => once());
calm.addEventListener('change', () => wake());
function frameLoop(ms) {
  const t = ms / 1000;
  if (t - lastT < 0.0125) return void requestAnimationFrame(frameLoop);
  const gap = t - lastT, dt = held ? 1 / 30 : Math.min(0.3, gap || 0.016); // after a rest, begin gently
  lastT = t;
  if (!gfx || !(world.R || (tower && world.tower))) return schedule(10);
  const size = `${innerWidth}x${innerHeight}${tower ? `t${world.tower.floors.length}` : world.R.key}${dock.hidden}${dock.offsetWidth}`;
  if (size !== sized) {
    const first = !sized;
    sized = size;
    document.documentElement.style.setProperty('--free', `${innerWidth - 100 - inset().r}px`);
    if (!cam.touched) {
      aim();
      if (first) {
        const v = tower ? TOWER : HOME;
        Object.assign(cam, fitted(v.th, v.ph, tower ? LONG : FOV));
        if (!calm.matches) cam.d *= 1.18;
      }
    }
  }
  if (cam.wall && t > cam.next) {
    cam.next = t + 11;
    const pool = [
      null,
      ...[...world.people.values()].filter((p) => p.main && ['working', 'waiting'].includes(p.state)).map((p) => p.id),
      'lead'
    ],
      k = pool.indexOf(cam.on);
    if (floors.list.length > 1 && (tower || k + 1 >= pool.length)) {
      const i = floors.list.findIndex((f) => f.id === floors.here);
      if (tower) toFloor(floors.list[0].id); else if (i + 1 >= floors.list.length) toTower(); else toFloor(floors.list[i + 1].id);
    } else focusOn(pool[(k + 1) % pool.length]);
    cam.touched = false;
  }
  const g = cam.goal;
  if (g) {
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * (cam.wall ? 1.3 : 3.6));
    cam.th += (g.th - cam.th) * k;
    cam.ph += (g.ph - cam.ph) * k;
    const S = cam.d * Math.tan(cam.fov / 2);
    cam.fov += (g.fov - cam.fov) * k;
    cam.d = (S + (g.d * Math.tan(g.fov / 2) - S) * k) / Math.tan(cam.fov / 2);
    cam.at = cam.at.map((v, i) => v + (g.at[i] - v) * k);
    cam.ap += (g.ap - cam.ap) * k;
  }
  if (DEMO && !tower && t > demoAt && !pace.still(pulse(t))) {
    demoAt = t + 5.5;
    const m = [['a1', 'a1h1'], ['a1h2', 'a1'], ['a3', 'lead'], ['lead', 'a2'], ['a1', 'a3'], ['a3h1', 'a3']][
      Math.floor(t / 5.5) % 6
    ];
    world.send(...m);
  }
  const now = tower + [cam.th * 4, cam.ph * 4, cam.fov * 9, Math.log(cam.d) * 9, ...cam.at, cam.ap].map(
    (v) => v.toFixed(2)
  ).join() + world.theme + world.light,
    moved = now !== pose;
  pose = now;
  if (moved) lively = Math.max(lively, t + 0.35);
  const beat = pulse(t),
    fps = pace.rate(beat),
    still = pace.still(beat),
    effort = pace.effort(fps, beat, moved, since);
  since = effort.reuse ? since + 1 : effort.keepShadows ? Infinity : 0; // after a turn, everything is worked out anew once
  if (fps === pace.MOVING && moved && app.config.quality === 'full' && !offered && document.hasFocus()) {
    frames++;
    slow += dt; // not the gap: a rest before this picture does not make the computer slow
    if (frames === 90) { if (slow / frames > 0.06) offerLight(); frames = slow = 0; }
  }
  const scene = tower
    ? world.towerScene()
    : world.update(fps ? dt : 1, t, still),
    eye = eyeOf(cam.th, cam.ph, cam.d, cam.at),
    next = rate(t) || (effort.passing ? pace.MOVING : 0); // somebody may have set off or sat down in this very picture, so one more settles it
  held = !next;
  schedule(next);
  gfx.render({
    ...scene,
    ...effort,
    eye,
    at: cam.at,
    fov: cam.fov,
    back: Math.max(0, cam.d - 60),
    near: Math.max(0.4, cam.d - 90),
    far: cam.d + 700,
    time: calm.matches
      ? 10
      : t,
    detail: app.config.quality,
    focus: cam.d * 0.99,
    aperture: cam.touched
      || cam.fov < 0.4
      ? 0
      : cam.ap
  });
  drawTags();
}
// Never lowers the picture by itself: it says the computer is struggling and lets you choose.
function offerLight() {
  offered = true;
  notice.hidden = false;
  notice.replaceChildren(
    'This computer is working hard to draw the office. ',
    h(
      'button.link',
      { type: 'button', onclick: () => { notice.hidden = true; app.save({ quality: 'light' }); } },
      'Use the light picture'
    ),
    ' ',
    h('button.link', { type: 'button', onclick: () => { notice.hidden = true; } }, 'Keep full quality')
  );
}
app.open(params.get('page') || 'now', params.get('arg'), true);
requestAnimationFrame(frameLoop);
poll();
if (DEMO) window.office = {
  app,
  world,
  cam,
  focusOn,
  gfx,
  rate,
  wake,
  floors,
  toTower,
  toFloor,
  get tower() { return tower; },
  get frame() { return lastT; }
};
