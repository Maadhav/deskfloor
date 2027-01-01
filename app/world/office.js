// The living office: who sits where, who walks where, and everything that moves.
import { Layer } from '../gfx/renderer.js';
import { hex, mix, quat, child, frame, clamp, hashOf, lookAt, HALF_PI, TAU } from '../gfx/math.js';
import { mat, lit, base, desk, screens, chair, sofa, coffeeBar, lamp, plant, mug, books, MUGS, CLOTH, PAD } from './kit.js';
import { drawPerson, look, walk, MOODS } from './people.js';
import { THEMES, lookFor } from './themes.js';
import { ROOM } from './floors.js';
import { STOREY, shellOfBuilding, signFrame } from './building.js';

export const STATUS = {
  working: hex('#2fd08a'),
  waiting: hex('#ffab2e'),
  stopped: hex('#ff5145'),
  done: hex('#6aa8ff'),
  asleep: hex('#6f7a90'),
  lead: hex('#ffc861')
};
export const PALETTE = [
  '#2f6fe0',
  '#e2553d',
  '#1c9a80',
  '#8a55d6',
  '#e0a11f',
  '#d9508c',
  '#1b9cc9',
  '#7a9a2a',
  '#b8683a',
  '#5a6d94',
  '#c13f63',
  '#43965a'
];
const SCREEN = { off: 0, code: 1, terminal: 2, web: 3, read: 4, ask: 5, data: 6, sleep: 7, error: 8 };
const CELL = [4.0, 3.72],
  POP = 0.7,
  HELPERS = [[-0.98, 0.42, 1], [0.98, 0.42, 1], [0, 0.42, 1], [1.36, -0.46, 0], [-1.36, -0.46, 0]];

// Places for desks, in the order the room grows: a column, then a row, and so on. A place never moves, so nobody changes desk when the room does.
const PLACES = [[0, 0]];
for (let c = 1, r = 1; PLACES.length < ROOM;) if (c <= r) {
  for (let i = 0; i < r; i++) PLACES.push([c, i]);
  c++;
} else { for (let i = 0; i < c; i++) PLACES.push([i, r]); r++; }

// The room for the places in use. `at` is every place, `cells` only the ones inside the walls.
export function plan(used, cols = 2, rows = 1) {
  for (const i of used) {
    cols = Math.max(cols, PLACES[i][0] + 1);
    rows = Math.max(rows, PLACES[i][1] + 1);
  }
  const loungeW = 4.5, leadD = 3.75;
  const W = loungeW + cols * CELL[0] + 0.35,
    D = leadD + rows * CELL[1] + 0.35,
    x0 = -W / 2,
    z0 = -D / 2,
    at = PLACES.map(([c, r]) => ({
      x: x0 + loungeW + (c + 0.5) * CELL[0],
      z: z0 + leadD + (r + 0.5) * CELL[1],
      yaw: c % 2
        ? HALF_PI
        : -HALF_PI,
      inside: c < cols
        && r < rows
    })),
    cells = at.filter((p) => p.inside);
  return {
    key: `${cols}x${rows}`,
    cols,
    rows,
    at,
    x0,
    x1: W / 2,
    z0,
    z1: D / 2,
    cells,
    hall: x0 + loungeW - 0.15,
    lead: { x: x0 + loungeW + cols * CELL[0] / 2, z: z0 + 2.02 },
    lounge: { x: x0 + 2.1, z: Math.min(z0 + 5.6, D / 2 - 2.3) },
    bar: { x: x0 + 2.35, z: z0 + 0.5 }
  };
}

const spotAt = (f, x, z) => { const p = child(f, [x, 0, z]).p; return [p[0], p[2]]; };

// Names for the carpets, all in one picture: two across, one row for every two places. Painted only when a name or the design changes.
const NAME_W = 1024, NAME_H = 170, NAME_ROWS = Math.ceil(ROOM / 2);
// The company's name for the roof. Returns how wide it is for its height.
export function paintSign(cv, text, theme, light) {
  const c = cv.getContext('2d'),
    font = '800 200px ui-rounded, "SF Pro Rounded", ui-sans-serif, -apple-system, "Segoe UI", sans-serif';
  let s = (text || 'Deskfloor').toUpperCase().slice(0, 26);
  c.font = font;
  const w = Math.ceil(c.measureText(s).width) + 40;
  cv.width = w;
  cv.height = 220;
  c.font = font;
  c.textBaseline = 'alphabetic';
  c.fillStyle = light === 'day'
    ? { loft: '#a8321f', mission: '#ffb454', garden: '#fff6e0', orbit: '#e4682a' }[theme]
    : { loft: '#ffdca0', mission: '#ffb454', garden: '#ffe6b0', orbit: '#dcecff' }[theme];
  c.fillText(s, 20, 182);
  return w / 220;
}
export function paintNames(cv, list, theme) {
  cv.width = NAME_W * 2;
  cv.height = NAME_H * NAME_ROWS;
  const c = cv.getContext('2d'), glow = theme === 'mission' || theme === 'orbit';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  for (const [i, name, color] of list) {
    const x = (i % 2) * NAME_W,
      y = Math.floor(i / 2) * NAME_H,
      rgb = [1, 3, 5].map((k) => parseInt(color.slice(k, k + 2), 16)),
      tone = (to, k) => `rgb(${rgb.map((v, j) => Math.round(v + (to[j] - v) * k)).join()})`;
    let s = String(name).toUpperCase(), size = 148;
    c.save();
    c.beginPath();
    c.rect(x, y, NAME_W, NAME_H);
    c.clip();
    c.fillStyle = glow ? tone([255, 255, 255], theme === 'mission' ? 0.45 : 0.75) : tone([28, 22, 16], 0.76);
    const set = () => {
      c.font = `800 ${size}px ui-rounded, "SF Pro Rounded", ui-sans-serif, -apple-system, "Segoe UI", sans-serif`;
      if ('letterSpacing' in c) c.letterSpacing = `${size * 0.09}px`;
    };
    set();
    const room = NAME_W - 60, w = c.measureText(s).width;
    if (w > room) {
      size = Math.max(84, size * room / w);
      set();
      while (s.length > 2 && c.measureText(`${s}…`).width > room) s = s.slice(0, -1).trimEnd();
      if (s.length < String(name).length) s += '…';
    }
    c.fillText(s, x + NAME_W / 2 + size * 0.045, y + NAME_H / 2 + size * 0.36);
    c.restore();
  }
}

// Helpers are listed by who did something last. Each keeps the chair they have, and a new one takes the first free chair.
export function chairs(helpers, had = new Map(), n = HELPERS.length) {
  const now = helpers.slice(0, n), free = new Set(Array.from({ length: n }, (_, i) => i));
  for (const id of now) free.delete(had.get(id));
  return new Map(now.map((id) => {
    const k = had.get(id) ?? [...free][0];
    free.delete(k);
    return [id, k];
  }));
}
export class World {
  constructor(gfx) {
    this.gfx = gfx;
    this.fixed = new Layer();
    this.live = new Layer();
    this.glass = new Layer();
    this.lamps = [];
    this.people = new Map();
    this.rooms = new Map();
    this.seats = new Map();
    this.pops = new Map();
    this.floor = null;
    this.flights = [];
    this.R = null;
    this.view = null;
    this.theme = 'loft';
    this.light = 'day';
    this.names = {};
    this.version = 0;
    this.lead = {
      id: 'lead',
      seed: 3.3,
      s: 1.05,
      y: 0.1,
      act: 'lead',
      state: 'lead',
      mood: 0,
      path: [],
      x: 0,
      z: 0,
      yaw: 0,
      look: look(hex('#e0a11f'), 7),
      seated: true,
      until: 0
    };
  }
  setLook(theme, light) {
    if (theme === this.theme && light === this.light && this.R) return;
    this.theme = THEMES[theme] ? theme : 'loft';
    this.light = light;
    if (this.R) this.build();
  }
  // ---- who sits where. A desk comes with its owner and goes when they leave. Everyone else stays put, and the room grows or shrinks around them.
  sync(view, floor = 1) {
    const first = !this.view
      || floor !== this.floor,
      mains = view.agents.filter((a) => !a.parent).slice(0, ROOM),
      ids = new Set(mains.map((a) => a.id)),
      nowS = performance.now() / 1000;
    this.view = view;
    if (floor !== this.floor) {
      this.floor = floor;
      this.people.clear();
      this.pops.clear();
      this.flights = [];
      this.seats = this.rooms.get(floor) || new Map();
      this.rooms.set(floor, this.seats);
    }
    this.tower = null;
    const seats = this.seats, before = [...seats].join();
    for (const [id, i] of seats) if (!ids.has(id)) {
      seats.delete(id);
      if (!first) this.pops.set(i, { t: nowS + 0.5, out: true, color: this.people.get(id)?.color || [0.4, 0.4, 0.4] });
    }
    if (
      seats.size && plan(seats.values()).cells.length > 6 && mains.length * 2.5 < plan(seats.values()).cells.length
    ) {
      const order = [...seats].sort((x, y) => x[1] - y[1]);
      seats.clear();
      this.pops.clear();
      order.forEach(([id], i) => seats.set(id, i));
    } // a nearly empty hall: move closer together
    const taken = new Set(seats.values());
    let k = 0;
    for (const a of mains) if (!seats.has(a.id)) {
      while (taken.has(k)) k++;
      taken.add(k);
      seats.set(a.id, k);
      if (first) this.pops.delete(k); else this.pops.set(k, { t: nowS });
    }
    const old = this.R,
      out = () => [...this.people].filter(([id, p]) => p.main && !ids.has(id)).map(([, p]) => p.cell),
      R = plan([...seats.values(), ...this.pops.keys(), ...(first ? [] : out())]),
      moved = !old
      || old.key !== R.key;
    if (moved) {
      this.R = R;
      if (old && !first) this.shift(R.x0 - old.x0, R.z0 - old.z0);
    }
    const loungers = mains.filter((a) => a.state === 'done'), seen = new Set(), teams = new Map();
    for (const a of view.agents) if (a.parent) teams.set(a.parent, [...(teams.get(a.parent) || []), a.id]);
    this.chairs = new Map([...teams].map(([id, helpers]) => [id, chairs(helpers, this.chairs?.get(id))]));
    for (const a of view.agents) {
      const main = !a.parent;
      let spot;
      if (main) {
        if (!ids.has(a.id)) continue;
        const cell = this.R.at[seats.get(a.id)];
        spot = this.spot(a, cell, loungers.indexOf(a));
      } else {
        if (!ids.has(a.parent)) continue;
        const k = this.chairs.get(a.parent).get(a.id);
        if (k === undefined) continue;
        spot = this.helperSpot(this.R.at[seats.get(a.parent)], k);
      }
      seen.add(a.id);
      const color = hex(a.color || PALETTE[hashOf(a.parent || a.id) % PALETTE.length]);
      let p = this.people.get(a.id);
      if (!p) {
        p = {
          id: a.id,
          seed: (hashOf(a.id) % 1000) / 37,
          path: [],
          look: look(main ? color : mix(color, [0.75, 0.78, 0.82], 0.45), hashOf(a.id) % 9973 + 1),
          s: main
            ? 1
            : 0.84,
          main
        };
        if (first) Object.assign(p, { x: spot.x, z: spot.z, yaw: spot.yaw, spot }); else {
          Object.assign(p, { x: this.R.hall, z: this.R.z1 - 0.25, yaw: Math.PI });
          p.spot = { gate: [[this.R.hall, this.R.z1 - 0.25]] };
        }
        this.people.set(a.id, p);
      }
      p.agent = a;
      p.leaving = false;
      p.color = color;
      p.state = a.state;
      p.cell = this.seats.get(a.parent || a.id);
      p.slot = main ? -1 : this.chairs.get(a.parent).get(a.id);
      this.go(p, spot, false);
      p.next = spot;
      p.mood = {
        working: MOODS.focused,
        waiting: MOODS.asking,
        done: MOODS.happy,
        asleep: MOODS.asleep,
        stopped: MOODS.stopped
      }[a.state];
    }
    for (const [id, p] of this.people) if (!seen.has(id) && !p.leaving) {
      if (first || !p.main || !p.spot?.gate) this.people.delete(id); else {
        p.leaving = true;
        p.path = [...p.spot.gate, [this.R.hall, this.R.z1 - 0.2]];
      }
    }
    if (moved || first) {
      const L = this.lead;
      L.x = this.R.lead.x;
      L.z = this.R.lead.z - 0.66 * L.s;
      L.yaw = 0;
      L.target = { yaw: 0 };
      L.path = [];
      L.act = 'lead';
      L.seated = true;
      this.build();
    } else if (before !== [...seats].join()) this.build();
    const news = view.lead.recaps?.[0]?.at || 0;
    if (!first && news > (this.lastWord || 0) && !this.stay && nowS > (this.nextWalk || 0)) {
      this.toBoard(12);
      this.nextWalk = nowS + 180;
    }
    this.lastWord = Math.max(news, this.lastWord || 0);
  }
  // the room changed size around everyone: keep them where they stand
  shift(dx, dz) {
    if (!dx && !dz) return;
    const go = (q) => { q[0] += dx; q[1] += dz; }, done = new Set();
    this.moved = [dx + (this.moved?.[0] || 0), dz + (this.moved?.[1] || 0)];
    for (const p of this.people.values()) {
      p.x += dx;
      p.z += dz;
      for (const q of [...p.path, ...(p.spot?.gate || [])]) if (!done.has(q)) { done.add(q); go(q); }
      if (p.spot?.x !== undefined) { p.spot.x += dx; p.spot.z += dz; }
    }
    for (const m of this.flights) for (const q of [m.a, m.b]) { q[0] += dx; q[2] += dz; }
  }
  // what is written on each carpet: [place, name, colour]
  carpets() {
    return [...this.seats].map(([id, i]) => {
      const p = this.people.get(id);
      return [i, p?.agent.name || '', p?.agent.color || '#888888'];
    });
  }
  // who has made something: [place, what]. Their work stands on a small easel at the back corner of the carpet.
  stands() {
    return [...this.seats].flatMap(([id, i]) => {
      const a = this.people.get(id)?.agent;
      return a?.made?.n ? [{ place: i, id, made: a.made, color: a.color || '#888888' }] : [];
    });
  }
  size(i, t, calm) {
    const q = this.pops.get(i);
    if (!q || calm) return 1;
    const k = clamp((t - q.t) / POP, 0, 1), e = q.out ? 1 - k * k : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
    return Math.max(0.001, e);
  }
  cellFrame(c) { return frame(c.x, 0, c.z, c.yaw); }
  spot(a, cell, loungeIndex) {
    const f = this.cellFrame(cell),
      aisle = cell.z + CELL[1] / 2,
      out = spotAt(f, 0.55, -1.72),
      gate = [out, [out[0], aisle], [this.R.hall, aisle]];
    if (a.state === 'done') { const s = this.loungeSpots()[loungeIndex]; if (s) return s; }
    if (a.state === 'waiting') {
      const p = spotAt(f, 0.66, -1.38);
      return { x: p[0], z: p[1], yaw: 0.62, act: 'ask', gate: gate.slice(1), key: 'ask' };
    }
    const p = spotAt(f, 0, -1.11), reading = ['read', 'web', 'data'].includes(a.kind);
    return {
      x: p[0],
      z: p[1],
      yaw: cell.yaw,
      act: { working: reading ? 'read' : 'type', stopped: 'slump', asleep: 'sleep' }[a.state]
        || 'read',
      gate,
      seated: true,
      key: 'desk'
    };
  }
  helperSpot(cell, k) {
    const [x, z, face] = HELPERS[k],
      f = this.cellFrame(cell),
      p = spotAt(f, x, z + (face ? 0.54 : -0.54)),
      aisle = cell.z + CELL[1] / 2;
    return {
      x: p[0],
      z: p[1],
      yaw: cell.yaw + (face ? Math.PI : 0),
      gate: [
        spotAt(f, x, face ? 1.7 : -1.72),
        [spotAt(f, x, face ? 1.7 : -1.72)[0], aisle],
        [this.R.hall, aisle]
      ],
      seated: true,
      key: 'desk'
    };
  }
  loungeSpots() {
    const { lounge: l, bar: b, hall } = this.R,
      sofaA = frame(l.x - 1.42, 0, l.z, HALF_PI),
      sofaB = frame(l.x + 0.1, 0, l.z - 1.42, 0),
      S = (f, x, z, yaw, act) => {
        const p = spotAt(f, x, z);
        return {
          x: p[0],
          z: p[1],
          yaw,
          act,
          seated: act === 'lounge',
          gate: [
            [
              p[0] + (act === 'lounge' ? Math.sin(yaw) * 0.6 : 0.1),
              p[1] + (act === 'lounge' ? Math.cos(yaw) * 0.6 : 0.35)
            ],
            [hall, p[1] + 0.5]
          ],
          key: `rest${x}${z}${yaw}`
        };
      };
    return [
      S(sofaA, 0, 0.05, HALF_PI, 'lounge'),
      S(sofaB, 0.42, 0.05, 0, 'lounge'),
      S(frame(b.x, 0, b.z), -0.1, 1.0, 2.7, 'mug'),
      S(sofaA, 0.84, 0.05, HALF_PI, 'lounge'),
      S(frame(b.x, 0, b.z), 0.85, 0.95, -2.4, 'mug'),
      S(sofaB, -0.42, 0.05, 0, 'lounge'),
      S(sofaA, -0.84, 0.05, HALF_PI, 'lounge'),
      S(frame(l.x, 0, l.z), 1.15, 0.55, -1.9, 'mug'),
      S(frame(b.x, 0, b.z), -1.1, 0.95, 2.6, 'mug'),
      S(frame(l.x, 0, l.z), 0.6, 1.35, -2.8, 'mug'),
      S(frame(l.x, 0, l.z), -0.6, 1.5, 2.6, 'mug')
    ];
  }
  go(p, spot, jump) {
    p.target = { yaw: spot.yaw };
    const old = p.spot;
    const act = p.agent.parent
      ? {
        working: ['read', 'web', 'data'].includes(p.agent.kind) ? 'read' : 'type',
        done: 'proud',
        stopped: 'slump'
      }[p.state]
      || 'read'
      : spot.act;
    p.want = act;
    if (jump) {
      p.x = spot.x;
      p.z = spot.z;
      p.yaw = spot.yaw;
      p.path = [];
      p.spot = spot;
      return;
    }
    if (old && old.key === spot.key && Math.hypot(old.x - spot.x, old.z - spot.z) < 0.05) {
      p.spot = spot;
      return;
    }
    if (old && Math.hypot(p.x - spot.x, p.z - spot.z) < 1.4) p.path = [[spot.x, spot.z]]; else {
      const from = [...(old?.gate || [])], to = [...spot.gate].reverse();
      p.path = [...from, ...to, [spot.x, spot.z]];
    }
    p.spot = spot;
  }
  toBoard(secs) {
    const L = this.lead, R = this.R;
    if (!R) return;
    L.until = performance.now() / 1000 + secs;
    if (L.seated) {
      L.seated = false;
      L.path = [[R.lead.x + 1.62, R.lead.z - 0.7], [R.lead.x + 1.9, R.z0 + 0.72]];
      L.target = { yaw: 0.35 };
      L.act = 'present';
    }
  }
  // ---- messages travel as small envelopes from one agent to another
  send(from, to, color) {
    const a = this.head(from), b = this.head(to);
    if (a && b && (this.people.has(from) || this.people.has(to) || this.view.agents.length < 2)) this.flights.push(
      { from, to, a, b, t: 0, color: color || STATUS.lead }
    );
  }
  head(id) {
    const p = id === 'lead' || id === 'you' ? this.lead : this.people.get(id);
    return p
      ? [p.x, (p.y || 0) + (p.path.length || !p.spot?.seated && p !== this.lead ? 1.46 : 1.36) * p.s, p.z]
      : this.R
      && this.view?.agents.length
      ? [this.R.hall, 1.5, this.R.z1 - 0.2]
      : null;
  }

  // ---- everything that does not move
  build() {
    const T = THEMES[this.theme],
      L = this.fixed.clear(),
      G = this.glass.clear(),
      R = this.R,
      on = this.light !== 'day';
    this.lamps = [];
    this.version++;
    this.look = lookFor(this.theme, this.light);
    this.T = T;
    this.kit = T.kit();
    const kit = this.kit;
    T.shell(L, G, R, this.light, this.lamps);
    for (const [id, i] of this.seats) if (!this.pops.has(i)) this.station(L, i, this.people.get(id)?.color || [0.4, 0.4, 0.4], 1);
    // the lead: a raised platform, a wider desk, two screens and a high-backed chair
    const lx = R.lead.x,
      lz = R.lead.z,
      dais = this.theme === 'loft'
      ? mat('#8a5a38', 0.45, 0, 4, 2.2)
      : this.theme === 'mission'
      ? mat('#262b34', 0.3, 0.2)
      : this.theme === 'garden'
      ? base.birch
      : mat('#e9edf1', 0.28),
      lk = { ...kit, ...T.lead, trim: this.theme === 'loft' || this.theme === 'garden' ? base.brass : kit.trim };
    L.soft(
      { p: [0, 0, 0], q: quat.id(), s: 1 },
      [lx, 0.05, (R.z0 + lz + 1.05) / 2],
      [2.35, 0.05, (lz + 1.05 - R.z0) / 2],
      dais,
      0.12,
      0.018
    );
    if (this.theme === 'mission' || this.theme === 'orbit') L.box(
      frame(0, 0, 0),
      [lx, 0.02, lz + 1.055],
      [2.2, 0.008, 0.008],
      lit(this.theme === 'mission' ? '#ffa63d' : '#dcecff', 2.6),
      0.004
    );
    const f = frame(lx, 0.1, lz, 0, 1.05);
    if (this.theme !== 'mission' && this.theme !== 'orbit') L.box(
      f,
      [0, 0.008, -0.25],
      [1.75, 0.008, 1.0],
      mat(this.theme === 'garden' ? '#c7b58d' : '#29424a', 0.95, 0, 6),
      0.02,
      0.006
    );
    desk(L, f, lk, 77, { w: 1.22, d: 0.46, lead: true, mat: mat('#3a2a20', 0.6), edge: lit('#ffb454', 2.6) });
    chair(L, child(f, [0, 0, -0.68]), T.lead.chair, base.chrome, true);
    const top = 0.748, put = (x, z, yaw = 0) => child(f, [x, top, z], quat.y(yaw));
    lamp(L, put(-1.08, 0.2, 0.4), base.brass, on, '#ffdca0');
    plant(L, put(1.08, 0.24), 2, 12, base.ceramic);
    mug(L, put(0.36, -0.1, 2), [0, 0, 0], MUGS[3]);
    books(L, put(0.98, -0.12, 0.2), 3, 5, true);
    const n = put(-0.42, -0.2, 0.2);
    L.box(n, [0, 0.006, 0], [0.08, 0.006, 0.11], mat('#1f3a5f', 0.6), 0.004);
    L.rod(n, [0.1, 0.01, -0.07], [0.1, 0.01, 0.07], 0.006, base.brass);
    L.box(
      put(0, 0.36),
      [0, 0.05, 0],
      [0.2, 0.045, 0.012],
      this.theme === 'orbit'
        || this.theme === 'mission'
        ? mat('#15181d', 0.3, 0.4)
        : base.walnut,
      0.008,
      0.008,
      quat.x(-0.25)
    );
    // lounge and coffee
    const S = T.lounge, l = R.lounge, o = frame(0, 0, 0);
    L.soft(o, [l.x - 0.05, 0.009, l.z - 0.1], [1.72, 0.009, 1.55], S.rug, 0.14, 0.008);
    sofa(L, frame(l.x - 1.42, 0, l.z, HALF_PI), 1.26, S.cloth, S.leg, S.cushion);
    sofa(L, frame(l.x + 0.1, 0, l.z - 1.42, 0), 0.84, S.cloth, S.leg, S.cushion);
    const c = frame(l.x + 0.1, 0.018, l.z + 0.05);
    L.mesh('cyl', c, [0, 0.36, 0], [0.5, 0.022, 0.5], S.table);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + 0.4;
      L.rod(c, [Math.cos(a) * 0.26, 0.34, Math.sin(a) * 0.26], [Math.cos(a) * 0.38, 0.01, Math.sin(a) * 0.38], 0.018, S.leg);
    }
    books(L, child(c, [-0.14, 0.382, 0.1], quat.y(0.5)), 3, 8, true);
    mug(L, child(c, [0.2, 0.382, -0.08]), [0, 0, 0], MUGS[0]);
    mug(L, child(c, [0.06, 0.382, 0.27]), [0, 0, 0], MUGS[2]);
    plant(L, child(c, [0.0, 0.382, -0.24]), 2, 3, base.terracotta);
    const fl = frame(l.x - 1.45, 0, l.z - 1.5);
    L.mesh('cyl', fl, [0, 0.015, 0], [0.15, 0.015, 0.15], base.black);
    L.rod(fl, [0, 0.02, 0], [0, 1.6, 0], 0.011, base.black);
    L.mesh('shade', fl, [0, 1.66, 0], [0.19, 0.15, 0.19], mat('#f3e8d2', 0.8, 0, 0, 0, on ? 1.1 : 0.05));
    if (on) this.lamps.push({ p: [l.x - 1.2, 1.5, l.z - 1.2], r: 4.2, c: [1.25, 0.8, 0.42] });
    coffeeBar(L, frame(R.bar.x, 0, R.bar.z), ...S.bar);
    this.boardAt = {
      at: [lx, 2.18, R.z0 + (this.theme === 'garden' ? 0.115 : 0.05)],
      x: [this.theme === 'mission' ? 5.7 : 4.9, 0, 0],
      y: [0, this.theme === 'mission' ? 2 : 1.72, 0]
    };
    const b = this.boardAt, w = b.x[0] / 2, h = b.y[1] / 2;
    const edge = {
      loft: base.black,
      mission: mat('#0d0f13', 0.3, 0.4),
      garden: base.black,
      orbit: mat('#dfe4ea', 0.3)
    }[this.theme];
    L.box(o, [lx, 2.18, b.at[2] - 0.035], [w + 0.05, h + 0.05, 0.03], edge, 0.012);
    if (this.theme === 'mission' || this.theme === 'orbit') this.lamps.push({
      p: [lx, 1.9, R.z0 + 0.9],
      r: 4.5,
      c: [0.5, 0.62, 0.8]
    });
  }

  // one desk with its carpet. The carpet's last number says which name is woven in, and which way round.
  station(L, i, color, s) {
    const kit = this.kit, cell = this.R.at[i], f = this.cellFrame(cell), name = i + 1 + (cell.yaw > 0 ? 0 : 0.5);
    f.s = s;
    if (kit.rug) {
      L.box(f, [0, 0.007, -0.1], [1.78, 0.007, 1.56], mat(mix(color, [0.25, 0.23, 0.2], 0.35), 0.95, 0, CLOTH), 0.03, 0.005);
      L.box(f, [0, 0.009, -0.1], [1.72, 0.008, 1.5], { ...kit.rug(color), p: name }, 0.02, 0.006);
    }
    if (kit.pad) {
      L.soft(f, [0, 0.004, -0.1], [1.72, 0.006, 1.52], { ...kit.pad, mat: PAD, p: name }, 0.22, 0.004);
      for (const s of [-1, 1]) L.box(f, [0, 0.012, -0.1 + s * 1.44], [0.62, 0.003, 0.012], lit(color, 2.2), 0.003);
    }
    const main = child(f, [0, kit.rug ? 0.016 : 0, -0.46]);
    desk(L, main, kit, i * 7 + 1, { lampOn: this.light !== 'day', edge: lit(color, 2.4) });
    chair(L, child(main, [0, 0, -0.66]), kit.chair(color), kit.frame);
  }

  // ---- the whole building, one storey per floor. It is a still picture, drawn again only when the camera moves or somebody's state changes.
  building(view, list, sign = 0) {
    const T = THEMES[this.theme],
      key = JSON.stringify([this.theme, this.light, sign, list.map((f) => [f.id, f.mates.map((a) => [
        a.id,
        a.state,
        a.color,
        a.parent
      ])])]);
    this.view = view;
    if (this.tower?.key === key) return false;
    const plans = list.map((f) => {
      const seats = this.rooms.get(f.id)
        || new Map(),
        mains = f.mates.filter((a) => !a.parent).slice(0, ROOM),
        ids = new Set(mains.map((a) => a.id));
      for (const id of seats.keys()) if (!ids.has(id)) seats.delete(id);
      const taken = new Set(seats.values());
      let k = 0;
      for (const a of mains) if (!seats.has(a.id)) {
        while (taken.has(k)) k++;
        taken.add(k);
        seats.set(a.id, k);
      }
      this.rooms.set(f.id, seats);
      return { f, seats, mains, R: plan(seats.values()) };
    });
    const L = this.towerSolid ||= new Layer(),
      G = this.towerGlass ||= new Layer(),
      big = plan([], Math.max(3, ...plans.map((p) => p.R.cols)), Math.max(2, ...plans.map((p) => p.R.rows))),
      wide = big.x1 - big.x0,
      deep = big.z1 - big.z0,
      lamps = [],
      floors = [];
    L.clear();
    G.clear();
    this.kit = T.kit();
    this.look = lookFor(this.theme, this.light);
    const keep = [this.R, this.lamps];
    plans.forEach(({ f, seats, mains, R: own }, i) => {
      const at = [0, i * STOREY, 0], R = big, byId = new Map(f.mates.map((a) => [a.id, a]));
      L.move = G.move = at;
      this.R = R;
      T.shell(L, G, R, this.light, []);
      floors.push({
        id: f.id,
        move: [big.x0 - own.x0, at[1], big.z0 - own.z0],
        x0: big.x0,
        x1: big.x1,
        z0: big.z0,
        z1: big.z1,
        y: at[1]
      });
      for (const a of mains) this.miniDesk(L, this.cellFrame(R.at[seats.get(a.id)]), a, hex(a.color || PALETTE[
        hashOf(a.id) % PALETTE.length
      ]));
      const kids = new Map(), rest = this.loungeSpots();
      let r = 0;
      for (const a of mains) {
        const c = hex(a.color || PALETTE[hashOf(a.id) % PALETTE.length]),
          spot = this.spot(a, R.at[seats.get(a.id)], a.state === 'done' ? r++ : -1);
        this.miniPerson(L, spot, a.state, c, 1);
      }
      for (const a of f.mates) if (a.parent && seats.has(a.parent)) {
        const n = kids.get(a.parent) || 0;
        kids.set(a.parent, n + 1);
        if (n < HELPERS.length) this.miniPerson(
          L,
          this.helperSpot(R.at[seats.get(a.parent)], n),
          a.state,
          mix(hex(byId.get(a.parent)?.color || '#888888'), [0.75, 0.78, 0.82], 0.45),
          0.84
        );
      }
      const o = frame(0, 0, 0), S = T.lounge, l = R.lounge;
      L.soft(o, [l.x - 0.05, 0.009, l.z - 0.1], [1.72, 0.009, 1.55], S.rug, 0.14, 0.008);
      sofa(L, frame(l.x - 1.42, 0, l.z, HALF_PI), 1.26, S.cloth, S.leg, S.cushion);
      sofa(L, frame(l.x + 0.1, 0, l.z - 1.42, 0), 0.84, S.cloth, S.leg, S.cushion);
      L.box(
        o,
        [R.lead.x, 2.18, R.z0 + 0.03],
        [2.5, 0.9, 0.03],
        mat(this.theme === 'loft' ? '#f4f0e7' : '#0c131d', 0.4, 0, 0, 0, this.theme === 'loft' ? 0 : 0.6),
        0.012
      );
      const n = Math.max(1, f.people), w = 4.6 / n;
      mains.forEach((a, k) => L.box(
        o,
        [R.lead.x - 2.3 + w * (k + 0.5), 2.18, R.z0 + 0.075],
        [
          w * 0.36,
          0.16 + 0.44 * ({ waiting: 1, stopped: 0.8, working: 0.65, done: 0.4 }[a.state] || 0.12),
          0.01
        ],
        lit(STATUS[a.state] || STATUS.asleep, this.light === 'day' ? 0.9 : 1.8),
        0.004
      ));
      const warm = this.light === 'day'
        ? 1.6
        : 1.7,
        c = {
          loft: [1, 0.8, 0.56],
          mission: [2.3, 2.6, 3.1],
          garden: [1, 0.82, 0.55],
          orbit: [0.9, 1, 1.15]
        }[this.theme].map((v) => v * warm);
      for (const x of [0.3, 0.72]) if (lamps.length < 26) lamps.push({
        p: [at[0] + R.x0 + (R.x1 - R.x0) * x, at[1] + 3.1, at[2] + (R.z0 + R.z1) / 2 + 1],
        r: 11,
        c
      });
    });
    L.move = G.move = null;
    [this.R, this.lamps] = keep;
    const at = shellOfBuilding(
      L,
      G,
      this.theme,
      this.light,
      { x0: big.x0, x1: big.x1, z0: big.z0, z1: big.z1, n: plans.length, hall: big.hall },
      lamps
    ),
      len = Math.min(at.w, at.h * sign);
    if (len) signFrame(L, at, len);
    this.look = { ...this.look, sunDir: [-0.42, 0.66, 0.78], fog: this.theme === 'garden' ? [55, 190] : null };
    this.tower = {
      key,
      floors,
      lamps,
      big,
      top: plans.length * STOREY,
      sign: len
        ? {
          pic: 'sign',
          at: [at.at[0] - at.w / 2 + len / 2, at.at[1], at.z],
          x: [len, 0, 0],
          y: [0, len / sign, 0],
          gain: this.light === 'day'
            ? 1
            : 2.6
        }
        : null
    };
    return true;
  }
  miniDesk(L, f, a, color) {
    const kit = this.kit, off = a.state === 'asleep';
    if (kit.rug) L.box(f, [0, 0.009, -0.1], [1.72, 0.008, 1.5], kit.rug(color), 0.02, 0.006); else L.box(
      f,
      [0, 0.004, -0.1],
      [1.72, 0.006, 1.52],
      kit.pad,
      0.05,
      0.004
    );
    L.box(f, [0, 0.012, 1.34], [1.72, 0.008, 0.06], mat(color, 0.8), 0.004);
    L.box(f, [0, 0.725, -0.46], [0.84, 0.022, 0.42], kit.top, 0.01);
    for (const x of [-0.76, 0.76]) L.box(f, [x, 0.35, -0.46], [0.025, 0.35, 0.36], kit.leg, 0.01);
    L.box(f, [0, 1.06, -0.3], [0.42, 0.24, 0.014], base.black, 0.01);
    L.box(
      f,
      [0, 1.06, -0.318],
      [0.395, 0.215, 0.006],
      lit(off ? [0.05, 0.06, 0.09] : STATUS[a.state] || color, off ? 0.4 : 1.1),
      0.004
    );
    L.box(f, [0, 1.335, -0.3], [0.3, 0.012, 0.012], lit(STATUS[a.state] || STATUS.asleep, off ? 0.3 : 3), 0.004);
    L.soft(f, [0, 0.6, -1.42], [0.24, 0.32, 0.06], kit.chair(color), 0.05);
  }
  miniPerson(L, s, state, color, size) {
    const f = frame(s.x, s.seated ? -0.16 : 0.06, s.z, s.yaw, size), eye = lit(STATUS[state] || STATUS.asleep, 2.6);
    L.soft(f, [0, 0.8, 0], [0.2, 0.26, 0.15], mat(color, 0.78), 0.13, 0.12);
    L.soft(f, [0, 1.27, 0.01], [0.21, 0.175, 0.18], mat('#eef0f2', 0.4), 0.13);
    L.soft(f, [0, 1.27, 0.13], [0.165, 0.115, 0.075], base.black, 0.07);
    for (const x of [-0.065, 0.065]) L.box(f, [x, 1.275, 0.203], [0.02, state === 'asleep' ? 0.008 : 0.036, 0.006], eye, 0.006);
    for (const x of [-1, 1]) {
      L.rod(f, [x * 0.21, 0.95, 0], [x * 0.2, 0.68, 0.24], 0.05, mat(color, 0.78));
      L.rod(f, [x * 0.09, 0.56, 0], s.seated ? [x * 0.1, 0.52, 0.34] : [x * 0.1, 0.02, 0], 0.062, base.black);
    }
  }
  towerScene() {
    const t = this.tower;
    return {
      stacked: true,
      solid: [this.towerSolid],
      glass: [this.towerGlass],
      lamps: t.lamps,
      look: this.look,
      names: NAME_ROWS,
      panels: t.sign
        ? [t.sign]
        : [],
      centre: [0, t.top / 2, 0],
      radius: Math.hypot(t.big.x1 * 2 + 8, t.big.z1 * 2 + 10, t.top + 5) / 2
    };
  }

  // ---- everything that does
  update(dt, t, calm) {
    const L = this.live.clear(), R = this.R;
    if (!R) return null;
    const kit = this.kit, W = this.T.name, step = calm ? 100 : dt;
    const boss = this.lead;
    if (!boss.seated && (calm || t > boss.until) && boss.act !== 'back') { // no walk to the board when everything holds still
      boss.path = [[R.lead.x + 1.62, R.lead.z - 0.7], [R.lead.x, R.lead.z - 0.66 * boss.s]];
      boss.act = 'back';
      boss.target = { yaw: 0 };
    }
    walk(boss, step);
    if (boss.act === 'back' && !boss.path.length) { boss.act = 'lead'; boss.seated = true; }
    const waiting = this.view.lead.waiting;
    boss.signal = waiting ? '#ff9d1c' : '#7fe6ff';
    drawPerson(L, boss, calm ? 0 : t, calm ? 1 : dt);
    const lf = frame(R.lead.x, 0.1, R.lead.z, 0, 1.05);
    for (const s of [-1, 1]) {
      const g = child(lf, [s * 0.62, 1.07, 0.15], quat.mul(quat.y(-s * 0.4), quat.x(0.06)));
      L.box(g, [0, 0, 0], [0.33, 0.195, 0.011], mat([0.4, 0.75, 1], 0.2, 0, 1, 6 + (s > 0 ? 0.3 : 0.7), 1.5), 0.008);
      L.soft(g, [0, 0, 0.02], [0.2, 0.12, 0.014], base.black, 0.014, 0.03);
      L.tube(lf, [s * 0.62, 0.76, 0.2], [s * 0.62, 0.86, 0.24], [s * 0.62, 1.05, 0.18], 0.018, 0.016, 0.016, base.black);
      L.soft(lf, [s * 0.62, 0.754, 0.2], [0.11, 0.007, 0.075], base.black, 0.06, 0.006);
    }
    for (const [i, q] of this.pops) if (calm || t - q.t > POP) {
      this.pops.delete(i);
      this.settle = true;
    }
    if (this.settle) {
      this.settle = false;
      const next = plan([
        ...this.seats.values(),
        ...this.pops.keys(),
        ...[...this.people.values()].filter((p) => p.leaving).map((p) => p.cell)
      ]);
      if (next.key !== R.key) { this.sync(this.view, this.floor); return this.update(0, t, calm); }
      this.build();
    }
    const who = new Map([...this.seats].map(([id, i]) => [i, id]));
    for (const [i, q] of this.pops) this.station(
      L,
      i,
      this.people.get(who.get(i))?.color || q.color || [0.4, 0.4, 0.4],
      this.size(i, t, calm)
    );
    const panels = [{
      pic: 'board',
      ...this.boardAt,
      gain: { day: 1.05, evening: 0.95, night: this.theme === 'loft' ? 0.5 : 0.9 }[this.light]
    }];
    this.seats.forEach((i, id) => {
      const p = this.people.get(id), a = p?.agent, f = this.cellFrame(R.at[i]);
      f.s = this.size(i, t, calm);
      const up = kit.rug
        ? 0.016
        : 0,
        st = a
        ? a.state
        : 'off',
        color = a
        ? p.color
        : [0.4, 0.4, 0.4],
        status = STATUS[st]
        || [0.1, 0.1, 0.12];
      const kind = { working: SCREEN[a?.kind] || 1, waiting: 5, stopped: 8, done: 4, asleep: 7, off: 0 }[
        st
      ],
        tint = st === 'waiting'
        ? STATUS.waiting
        : st === 'stopped'
        ? STATUS.stopped
        : color,
        main = child(f, [0, up, -0.46]);
      if (a?.made?.n) this.easel(L, i, R.at[i], f, up, panels);
      screens(L, null, main, kit, {
        kind,
        seed: ((i * 0.173 + 0.11) % 1) * 0.9,
        tint,
        status: lit(status, a ? 3 : 0.2),
        second: st === 'working'
          ? (kind === 1 ? 2 : 1) : st === 'off'
          ? 0
          : 0.0001,
        gain: st === 'waiting'
          ? 1.9
          : 1.5
      });
      if (a?.plan?.length && st !== 'asleep') {
        const n = Math.min(a.plan.length, 12), w = 0.66 / n;
        for (let k = 0; k < n; k++) {
          const s = a.plan[k].status,
            m = s === 'completed'
            ? lit(STATUS.working, 2.2)
            : s === 'in_progress'
            ? lit(STATUS.waiting, 1.6 + (calm ? 0 : Math.sin(t * 4) * 1.1))
            : mat([0.2, 0.22, 0.26], 0.5);
          L.box(main, [-0.33 + w * (k + 0.5), 1.302, 0.118], [w * 0.42, 0.008, 0.008], m, 0.004);
        }
      }
    });
    for (const p of this.people.values()) {
      const a = p.agent;
      walk(p, step);
      if (p.leaving && !p.path.length) { this.people.delete(p.id); this.settle = true; continue; }
      p.act = p.want;
      p.seated = p.spot?.seated && !p.path.length;
      if (!p.main) {
        const cell = R.at[p.cell];
        if (!cell) continue;
        const [x, z, face] = HELPERS[p.slot],
          f = child(this.cellFrame(cell), [x, kit.rug ? 0.016 : 0, z], quat.y(face ? Math.PI : 0));
        f.s = 0.84;
        this.helperDesk(L, f, p, a);
      }
      drawPerson(L, p, calm ? p.seed : t, calm ? 1 : dt);
    }
    this.flights = this.flights.filter((m) => {
      m.t += dt / 1.9;
      const k = m.t;
      if (k >= 1.12) return false;
      const pos = (u) => {
        u = clamp(u, 0, 1);
        const e = u * u * (3 - 2 * u);
        return [0, 1, 2].map((i) => m.a[i] + (m.b[i] - m.a[i]) * e + (i === 1 ? Math.sin(Math.PI * e) * 1.5 + 0.15 : 0));
      };
      const p = pos(k), o = frame(0, 0, 0);
      if (k <= 1) {
        const g = { p, q: quat.mul(quat.y(t * 1.6), quat.x(-0.3)), s: 1 };
        L.box(g, [0, 0, 0], [0.16, 0.105, 0.012], mat('#fffdf7', 0.5, 0, 0, 0, 0.35), 0.01);
        L.tube(g, [-0.15, 0.095, 0.016], [0, -0.05, 0.022], [0.15, 0.095, 0.016], 0.006, 0.006, 0.006, lit(m.color, 1.4), true);
      }
      for (let i = 1; i < 12; i++) {
        const u = k - i * 0.022;
        if (u > 0 && u < 1) L.ball(o, pos(u), 0.03 * (1 - i / 13), lit(m.color, 2.6));
      }
      return true;
    });
    return {
      solid: [this.fixed, this.live],
      glass: [this.glass],
      lamps: this.lamps,
      look: this.look,
      names: NAME_ROWS,
      panels,
      centre: [0, 0.5, 0],
      radius: Math.hypot(R.x1 - R.x0, R.z1 - R.z0) / 2 + 1.2
    };
  }
  easel(L, i, cell, f, up, panels) {
    const side = cell.yaw > 0
      ? 1
      : -1,
      g = child(f, [1.36 * side, up, -1.22 * side], quat.y(0.4 - cell.yaw)),
      wood = {
        loft: base.walnut,
        mission: mat('#2b313b', 0.35, 0.5),
        garden: base.birch,
        orbit: mat('#e4e9ee', 0.3)
      }[this.theme],
      b = child(g, [0, 0.86, 0], quat.x(-0.2)),
      w = 0.4,
      t = 0.26;
    for (const s of [-1, 1]) L.rod(g, [s * 0.09, 1.22, -0.075], [s * 0.3, 0, 0.09], 0.014, wood);
    L.rod(g, [0, 1.22, -0.08], [0, 0, -0.34], 0.014, wood);
    L.box(b, [0, -t - 0.03, 0.02], [w + 0.03, 0.014, 0.035], wood, 0.006);
    L.box(b, [0, 0, 0], [w + 0.012, t + 0.012, 0.01], wood, 0.006);
    const c = child(b, [0, 0, 0.0125]), q = child(b, [1, 0, 0.0125]).p, v = child(b, [0, 1, 0.0125]).p, k = 0.004;
    panels.push({
      pic: 'made',
      at: c.p,
      x: c.p.map((n, j) => (q[j] - n) * 2 * w),
      y: c.p.map((n, j) => (v[j] - n) * 2 * t),
      uv: [(i % 5) / 5 + k, Math.floor(i / 5) / 4 + k, 1 / 5 - k * 2, 1 / 4 - k * 2],
      gain: { day: 0.95, evening: 0.85, night: 0.62 }[this.light]
    });
  }
  helperDesk(L, f, p, a) {
    const kit = this.kit;
    desk(L, f, { ...kit, trim: lit(p.color, 1.6) }, 5, { w: 0.5, d: 0.33, helper: true, lead: true, edge: lit(p.color, 1.6) });
    chair(L, child(f, [0, 0, -0.66]), kit.chair(mix(p.color, [0.6, 0.62, 0.66], 0.4)), kit.frame);
    const kind = a.state === 'working'
      ? SCREEN[a.kind]
      || 1
      : a.state === 'done'
      ? 4
      : 8,
      g = child(f, [0, 0.975, 0.12], quat.x(0.08));
    L.box(
      g,
      [0, 0, 0],
      [0.25, 0.155, 0.01],
      mat(a.state === 'stopped' ? STATUS.stopped : p.color, 0.2, 0, 1, kind + ((p.seed * 0.37) % 1) * 0.9, 1.4),
      0.008
    );
    L.box(g, [0, 0, 0.018], [0.12, 0.08, 0.008], base.black, 0.008);
    L.box(g, [0, 0, 0.028], [0.05, 0.007, 0.003], lit(STATUS[a.state], 3), 0.003);
    L.rod(f, [0, 0.76, 0.17], [0, 0.93, 0.145], 0.013, base.black);
    L.soft(f, [0, 0.753, 0.16], [0.09, 0.006, 0.06], base.black, 0.05, 0.005);
  }
  bounds() {
    if (this.tower) {
      const { big: b, top } = this.tower;
      return [b.x0 - 0.6, b.x1 + 0.6].flatMap((x) => [b.z0 - 0.4, b.z1 + 2.5].flatMap(
        (z) => [-0.7, top + 2.9].map((y) => [x, y, z])
      ));
    }
    const R = this.R, H = this.theme === 'garden' ? 3.0 : 3.1, p = [];
    for (const x of [R.x0, R.x1]) for (const z of [R.z0, R.z1]) for (const y of [0, z === R.z0 || x === R.x0 ? H : 0.4]) p.push(
      [x, y, z]
    );
    return p;
  }
  // who is under the pointer, by distance on screen from their body
  pick(x, y, project) {
    let best = null, near = 46;
    for (const p of [...this.people.values(), this.lead]) {
      const h = this.head(p.id), q = h && project([h[0], h[1] - 0.45, h[2]]);
      if (!q) continue;
      const d = Math.hypot(q.x - x, (q.y - y) * 0.75) * Math.min(1, q.d / 22);
      if (d < near) { near = d; best = p.id; }
    }
    return best;
  }
}

// The picture on the wall: the day in numbers, big enough to read from across the room.
export function paintBoard(cv, v, theme, leadName) {
  const c = cv.getContext('2d'),
    W = cv.width,
    H = cv.height,
    light = theme === 'loft',
    bg = { loft: '#f4f0e7', mission: '#070b11', garden: '#14211c', orbit: '#0a1322' }[theme],
    ink = light
    ? '#1c2229'
    : '#f2f6fa',
    soft = light
    ? '#6b6f73'
    : '#8ea0b3',
    font = (w, s) => { c.font = `${w} ${s}px ui-sans-serif, -apple-system, "SF Pro Display", "Segoe UI", sans-serif`; };
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  c.textBaseline = 'alphabetic';
  const pad = W * 0.034,
    fit = (s, w) => {
      if (c.measureText(s).width <= w) return s;
      while (s.length > 3 && c.measureText(`${s}…`).width > w) s = s.slice(0, -1);
      return `${s.trimEnd()}…`;
    };
  font(650, H * 0.078);
  c.fillStyle = soft;
  c.fillText(new Date(v.now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }), pad, H * 0.135);
  c.textAlign = 'right';
  c.fillStyle = ink;
  c.fillText(new Date(v.now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), W - pad, H * 0.135);
  c.textAlign = 'left';
  const cols = [
    ['Need you', v.lead.waiting, '#f59b14'],
    ['Working', v.lead.working, '#1fb877'],
    ['Stopped', v.lead.stopped, '#ef4b40'],
    ['Finished', v.lead.done, '#4d8ff0']
  ],
    cw = (W - pad * 2) / 4;
  cols.forEach(([label, n, col], i) => {
    const x = pad + i * cw;
    c.fillStyle = light ? '#ffffff' : 'rgba(255,255,255,.055)';
    c.beginPath();
    c.roundRect(x + (i ? W * 0.006 : 0), H * 0.2, cw - W * 0.012, H * 0.47, H * 0.03);
    c.fill();
    c.fillStyle = n ? col : light ? '#cfcabd' : '#2c3a48';
    c.beginPath();
    c.arc(x + W * 0.037, H * 0.583, H * 0.026, 0, 7);
    c.fill();
    font(720, H * 0.31);
    c.fillStyle = n ? ink : soft;
    c.fillText(String(n), x + W * 0.028, H * 0.485);
    font(600, H * 0.08);
    c.fillStyle = soft;
    c.fillText(label, x + W * 0.054, H * 0.61);
  });
  font(620, H * 0.092);
  c.fillStyle = ink;
  c.fillText(fit(v.lead.headline, W - pad * 2), pad, H * 0.81);
  font(500, H * 0.072);
  c.fillStyle = soft;
  const last = v.lead.recaps?.[0];
  c.fillText(fit(last ? `Latest: ${last.text}` : `${leadName} keeps this board up to date.`, W - pad * 2), pad, H * 0.925);
}
