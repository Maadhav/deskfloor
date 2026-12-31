// The building around the floors: slabs, outer walls, columns, roof, entrance and street. The front is open, like a section model, so everyone inside can be seen.
import { quat, child, frame, rng, HALF_PI, TAU } from '../gfx/math.js';
import { mat, lit, base, plant, WOOD, PLASTER, LEAF } from './kit.js';
import { slab, evenly, tree } from './themes.js';

export const STOREY = 4.4;
const CLEAR = 4.02, O = frame(0, 0, 0);
const timber = mat('#b98654', 0.6, 0, WOOD, 0.4), white = mat('#eef1f4', 0.3), grey = mat('#b9c1cb', 0.35, 0.25);
const LOOKS = {
  loft: {
    out: 0.16,
    high: 3.25,
    wall: mat('#8d5b49', 0.88, 0, 8),
    inner: mat('#8d5b49', 0.88, 0, 8),
    side: mat('#ece7dd', 0.9, 0, PLASTER),
    slab: mat('#b3aa9c', 0.85, 0, PLASTER),
    edge: mat('#2b2522', 0.5, 0.3),
    column: base.black,
    frame: base.black,
    coping: mat('#c9c0b0', 0.8, 0, PLASTER),
    roof: mat('#77736c', 0.95, 0, PLASTER),
    pave: mat('#b9b4aa', 0.85, 0, 13),
    road: mat('#55565a', 0.9),
    bulb: '#ffd9a0'
  },
  mission: {
    out: 0.3,
    high: 3.5,
    wall: mat('#2c333e', 0.45, 0.35),
    inner: mat('#1f242c', 0.5, 0.3),
    side: mat('#1f242c', 0.5, 0.3),
    slab: mat('#39414d', 0.4, 0.4),
    edge: lit('#ffa63d', 2.4),
    column: mat('#1a1e25', 0.35, 0.5),
    frame: base.black,
    coping: mat('#4a5361', 0.4, 0.4),
    roof: mat('#262b34', 0.8),
    pave: mat('#39404b', 0.6, 0, 11),
    road: mat('#15181d', 0.8),
    bulb: '#cfe3ff'
  },
  garden: {
    out: 0.98,
    high: 0,
    wall: mat('#efe6d4', 0.9, 0, PLASTER),
    inner: mat('#efe6d4', 0.9, 0, PLASTER),
    side: null,
    slab: mat('#e2d6be', 0.85, 0, PLASTER),
    edge: timber,
    column: timber,
    frame: timber,
    coping: timber,
    roof: mat('#53703a', 0.95, 0, 9),
    pave: mat('#c9bda8', 0.8, 0, 13),
    road: null,
    bulb: '#ffd9a0'
  },
  orbit: {
    out: 0.35,
    high: 3.2,
    wall: white,
    inner: white,
    side: white,
    slab: white,
    edge: lit('#dcecff', 3),
    column: grey,
    frame: grey,
    coping: grey,
    roof: mat('#9aa4b0', 0.5, 0.2),
    pave: grey,
    road: null,
    bulb: '#ffffff'
  },
};

// B: { x0, x1, z0, z1, n, hall }. One storey's walls and slab, at y.
function storey(L, G, S, B, y, i, light) {
  const { x0, x1, z0, z1 } = B,
    o = S.out,
    left = x0 - o,
    back = z0 - o,
    right = x1 + 0.36,
    top = y + CLEAR,
    night = light !== 'day';
  if (i) {
    slab(L, left, right, y - 0.4, y - 0.12, back, z1 + 0.2, S.slab, 0.02);
    slab(L, left, right + 0.01, y - 0.33, y - 0.19, z1 + 0.2, z1 + 0.225, S.edge, 0.006);
    slab(L, right, right + 0.03, y - 0.33, y - 0.19, back, z1 + 0.2, S.edge, 0.006);
  }
  if (S.high) {
    slab(L, left, x1, y + S.high, top, back, z0, S.inner, 0.004);
    slab(L, left, x0, y + S.high, top, z0, z1, S.side, 0.004);
  } else {
    slab(L, left - 0.1, x1, y - 0.1, top, back - 0.12, back, S.inner, 0.004);
    for (const [a] of evenly(z0, z1, 3.2)) slab(L, left - 0.05, left + 0.17, y - 0.1, top, a, a + 0.22, S.column, 0.02);
    slab(L, left - 0.03, left + 0.05, y + 0.95, y + 1.02, z0, z1, S.column, 0.01);
  }
  // the outer wall on the right, with windows you can see through
  const sill = i ? 0.9 : 0.35, head = i ? 3.15 : 3.3, w0 = x1 + 0.04;
  slab(L, w0, right, y - 0.1, y + sill, back, z1 + 0.1, S.wall, 0.004);
  slab(L, w0, right, y + head, top, back, z1 + 0.1, S.wall, 0.004);
  slab(L, w0 - 0.02, right + 0.07, y + sill - 0.02, y + sill + 0.06, back, z1 + 0.1, S.coping, 0.01);
  const bays = evenly(back, z1 + 0.1, 3.1);
  bays.forEach(([a, b], k) => {
    slab(L, w0, right, y + sill, y + head, a, a + 0.34, S.wall, 0.004);
    slab(L, w0, right, y + sill, y + head, b - 0.34, b, S.wall, 0.004);
    const g0 = a + 0.34, g1 = b - 0.34, mx = (w0 + right) / 2 + 0.04;
    for (const f of [0, 1 / 3, 2 / 3, 1]) {
      const z = g0 + (g1 - g0) * f;
      slab(L, mx - 0.035, mx + 0.035, y + sill, y + head, z - 0.028, z + 0.028, S.frame, 0.004);
    }
    for (const f of [0, 0.7, 1]) {
      const u = y + sill + (head - sill) * f;
      slab(L, mx - 0.035, mx + 0.035, u - 0.028, u + 0.028, g0, g1, S.frame, 0.004);
    }
    slab(
      G,
      mx - 0.004,
      mx + 0.004,
      y + sill,
      y + head,
      g0,
      g1,
      mat(night ? S.bulb : '#cfe2f0', 0.05, 0, 0, night ? 0.32 : 0.14, night ? 0.12 : 0),
      0.002
    );
    if (S === LOOKS.garden || (S === LOOKS.loft && (k + i) % 2)) {
      L.soft(
        O,
        [right + 0.16, y + sill + 0.1, (g0 + g1) / 2],
        [0.12, 0.1, (g1 - g0) * 0.42],
        S === LOOKS.garden
          ? timber
          : base.terracotta,
        0.04
      );
      for (let j = 0; j < 5; j++) L.mesh(
        'bush2',
        O,
        [right + 0.17, y + sill + 0.27, g0 + (g1 - g0) * (0.18 + j * 0.16)],
        [0.17, 0.15, 0.2],
        mat(['#4c7f40', '#669346', '#3d6f40'][(j + i) % 3], 0.6, 0, LEAF, j),
        quat.y(j * 1.7)
      );
    }
  });
  // columns along the open front, and lights hung in rows
  slab(L, left, left + 0.36, y - 0.12, top, z1 - 0.16, z1 + 0.2, S.high ? S.wall : S.column, 0.02);
  slab(L, right - 0.4, right, y - 0.12, top, z1 - 0.16, z1 + 0.2, S.wall, 0.02);
  for (const [a] of evenly(x0, x1, 7).slice(1)) L.rod(O, [a, y - 0.1, z1 - 0.05], [a, top, z1 - 0.05], 0.075, S.column, false);
  for (const [a, b] of evenly(x0 + 4.6, x1, 4)) for (const [c, d] of evenly(z0 + 3.4, z1, 7.4)) {
    const x = (a + b) / 2, z = (c + d) / 2;
    L.box(O, [x, y + 3.2, z], [1.15, 0.022, 0.05], lit(S.bulb, night ? 5 : 1.6), 0.01);
    for (const s of [-0.9, 0.9]) L.rod(O, [x + s, y + 3.22, z], [x + s, top, z], 0.007, base.black);
  }
}

function roof(L, S, B, y, theme, light) {
  const { x0, x1, z0, z1 } = B, left = x0 - S.out, back = z0 - S.out, right = x1 + 0.36, front = z1 + 0.2, r = rng(5);
  slab(L, left, right, y - 0.4, y - 0.02, back, front, S.slab, 0.02);
  slab(L, left + 0.2, right - 0.2, y - 0.03, y + 0.02, back + 0.2, front - 0.2, S.roof, 0.01);
  slab(L, left, right + 0.01, y - 0.33, y - 0.19, front, front + 0.025, S.edge, 0.006);
  for (const [a, b, c, d] of [
    [left, right, back, back + 0.26],
    [left, right, front - 0.26, front],
    [left, left + 0.26, back, front],
    [right - 0.26, right, back, front]
  ]) {
    slab(L, a, b, y - 0.02, y + 0.6, c, d, S.wall, 0.006);
    slab(L, a - 0.05, b + 0.05, y + 0.6, y + 0.69, c - 0.05, d + 0.05, S.coping, 0.02);
  }
  // the stair house, plant and what each design keeps up here
  const hx = right - 3.6, hz = back + 2.2;
  slab(L, hx - 1.5, hx + 1.5, y, y + 2.5, hz - 1.3, hz + 1.3, S.wall, 0.02);
  slab(L, hx - 1.65, hx + 1.65, y + 2.5, y + 2.64, hz - 1.45, hz + 1.45, S.coping, 0.02);
  slab(L, hx - 0.5, hx + 0.5, y, y + 2.05, hz + 1.3, hz + 1.33, S.frame, 0.01);
  L.box(O, [hx, y + 2.24, hz + 1.38], [0.18, 0.05, 0.05], lit(S.bulb, light === 'day' ? 1.2 : 6), 0.02);
  const unit = (x, z) => {
    L.soft(O, [x, y + 0.55, z], [0.75, 0.42, 0.6], grey, 0.05);
    for (const s of [-0.33, 0.33]) {
      L.mesh('cyl', O, [x + s, y + 0.98, z], [0.27, 0.02, 0.27], base.black);
      L.mesh('ring', O, [x + s, y + 1.0, z], [0.28, 0.02, 0.28], base.steel);
    }
    for (const s of [-0.6, 0.6]) slab(L, x + s - 0.05, x + s + 0.05, y, y + 0.14, z - 0.5, z + 0.5, base.black);
  };
  if (theme !== 'garden') { unit(hx - 3.2, hz); unit(hx - 5.2, hz); }
  if (theme === 'loft') {
    const tx = left + 4, tz = back + 3.4, f = child(O, [tx, y, tz]);
    for (const a of [0, 1, 2, 3]) {
      const c = Math.cos(a * HALF_PI + 0.78) * 1.0, s = Math.sin(a * HALF_PI + 0.78) * 1.0;
      L.rod(f, [c * 1.1, 0, s * 1.1], [c * 0.9, 1.7, s * 0.9], 0.06, base.black, false);
    }
    L.mesh('cyl', f, [0, 1.75, 0], [1.2, 0.05, 1.2], base.black);
    L.mesh('cyl', f, [0, 2.75, 0], [1.08, 0.98, 1.08], mat('#8b5e3c', 0.8, 0, WOOD, 0.6));
    for (const h of [2.1, 2.75, 3.4]) L.mesh('ring', f, [0, h, 0], [1.1, 0.03, 1.1], base.black);
    L.mesh('cone', f, [0, 4.05, 0], [1.24, 0.34, 1.24], mat('#4a3a30', 0.8));
    for (let i = 0; i < 4; i++) plant(L, child(O, [left + 7.5 + i * 1.5, y, front - 1.2]), i % 2, i + 3, base.terracotta);
  }
  if (theme === 'mission') {
    const m = child(O, [left + 3.2, y, back + 3]);
    L.rod(m, [0, 0, 0], [0, 5.2, 0], 0.06, base.steel, false);
    for (let i = 1; i < 6; i++) L.rod(m, [-0.5 + i * 0.05, i * 0.8, 0], [0.5 - i * 0.05, i * 0.8, 0], 0.025, base.steel);
    L.ball(m, [0, 5.25, 0], 0.11, lit('#ff5145', 7));
    for (const [x, s] of [[2.6, 1], [5, 0.75]]) {
      const d = child(m, [x, 0, 0], quat.y(0.5), s);
      L.rod(d, [0, 0, 0], [0, 1.1, 0], 0.09, base.black, false);
      L.mesh('shade', child(d, [0, 1.6, 0.1], quat.x(2.2)), [0, 0, 0], [0.95, 0.3, 0.95], white);
      L.rod(d, [0, 1.6, 0.1], [0, 1.95, 0.75], 0.03, base.steel);
    }
  }
  if (theme === 'garden') {
    const g = ['#4c7f40', '#669346', '#3d6f40', '#7c9f4c'];
    [[0.12, 0.3, 1.25], [0.3, 0.62, 1.0], [0.5, 0.28, 1.35], [0.66, 0.66, 0.95]].forEach(([a, b, s], i) => {
      tree(L, left + (right - left) * a, back + (front - back) * b, s, i + 11, g, y);
    });
    for (let i = 0; i < 26; i++) L.mesh(
      i % 2
        ? 'bush'
        : 'bush2',
      O,
      [left + 0.7 + r() * (right - left - 1.4), y + 0.2, i % 3 ? front - 0.7 - r() * 0.5 : back + 0.7 + r()],
      [0.35, 0.3 + r() * 0.12, 0.35],
      mat(g[i % 4], 0.6, 0, LEAF, i),
      quat.y(i)
    );
  }
  if (theme === 'orbit') {
    for (let i = 0; i < 4; i++) {
      const f = child(O, [left + 9 + i * 2.7, y + 0.9, back + 3.2], quat.x(0.5));
      L.box(f, [0, 0, 0], [1.2, 0.03, 1.5], mat('#15264d', 0.22, 0.5), 0.006);
      for (let k = 0; k < 6; k++) L.box(f, [-1 + k * 0.4, 0.034, 0], [0.008, 0.004, 1.5], base.chrome, 0.002);
      L.rod(O, [left + 9 + i * 2.7, y, back + 3.2], [left + 9 + i * 2.7, y + 0.9, back + 3.2], 0.06, grey, false);
    }
  }
}

function street(L, G, S, B, theme, light) {
  const { x0, x1, z0, z1, hall } = B,
    left = x0 - S.out,
    right = x1 + 0.36,
    back = z0 - S.out,
    g = -0.62,
    on = light !== 'day';
  slab(L, left - 0.25, right + 0.25, g, -0.12, back - 0.25, z1 + 0.45, theme === 'orbit' ? grey : S.coping, 0.03);
  if (theme === 'orbit') {
    slab(L, left - 1.4, right + 1.4, g - 0.8, g, back - 1.4, z1 + 3.2, white, 0.3);
    slab(L, left - 1.2, right + 1.42, g - 0.45, g - 0.38, back - 1.2, z1 + 3.22, S.edge, 0.02);
    slab(L, left + 2, right - 2, g - 2.2, g - 0.8, back + 2, z1 - 1, grey, 0.4);
  } else {
    slab(L, left - 4.5, right + 6, g - 0.34, g, back - 2.5, z1 + (S.road ? 4.6 : 7), S.pave, 0.02);
    if (S.road) {
      slab(L, left - 4.5, right + 6, g - 0.34, g - 0.12, z1 + 4.6, z1 + 9.4, S.road, 0.02);
      slab(L, left - 4.5, right + 6, g - 0.3, g + 0.02, z1 + 4.45, z1 + 4.65, S.coping, 0.02);
      for (const [a, b] of evenly(left - 4.5, right + 6, 2.4)) slab(
        L,
        a + 0.5,
        b - 0.5,
        g - 0.12,
        g - 0.108,
        z1 + 6.95,
        z1 + 7.08,
        mat('#e8e4da', 0.8)
      );
    }
  }
  if (theme === 'garden') {
    const r = rng(23);
    L.box(O, [0, g - 0.06, 0], [900, 0.03, 900], mat('#53703a', 0.95, 0, 9));
    for (let i = 0; i < 46; i++) {
      const a = r() * TAU, d = 27 + r() * 48, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (z < 12 && !(x > 0 && z > -6 && x < 30)) tree(
        L,
        x,
        z,
        1.7 + r() * 1.5,
        i + 60,
        i % 5
          ? ['#4c7f40', '#669346', '#3d6f40', '#7c9f4c']
          : ['#7c9444', '#b09a45', '#5f8747'],
        g
      );
    }
  }
  // the way in: steps, doors, a canopy
  for (let i = 0; i < 3; i++) slab(
    L,
    hall - 1.9 - i * 0.18,
    hall + 1.9 + i * 0.18,
    g,
    -0.13 - i * 0.165,
    z1 + 0.4,
    z1 + 0.85 + i * 0.34,
    S.coping,
    0.015
  );
  for (const s of [-1, 1]) {
    slab(L, hall + s * 1.42 - 0.08, hall + s * 1.42 + 0.08, -0.12, 2.75, z1 + 0.14, z1 + 0.3, S.frame, 0.01);
    slab(L, hall + s * 0.03 - 0.02, hall + s * 0.03 + 0.02, 0, 2.6, z1 + 0.2, z1 + 0.24, S.frame, 0.004);
    slab(
      G,
      hall + Math.min(s * 0.05, s * 1.34),
      hall + Math.max(s * 0.05, s * 1.34),
      0,
      2.6,
      z1 + 0.215,
      z1 + 0.225,
      mat('#dcecf6', 0.05, 0, 0, 0.12),
      0.002
    );
    L.rod(O, [hall + s * 0.16, 0.8, z1 + 0.29], [hall + s * 0.16, 1.5, z1 + 0.29], 0.02, base.brass);
  }
  slab(L, hall - 2.1, hall + 2.1, 2.75, 2.93, z1 + 0.05, z1 + 1.95, theme === 'garden' ? timber : S.frame, 0.03);
  slab(L, hall - 2.05, hall + 2.05, 2.8, 2.88, z1 + 1.95, z1 + 1.975, lit(S.bulb, on ? 5 : 1.8), 0.006);
  for (const s of [-1, 1]) plant(L, child(O, [hall + s * 2.75, g, z1 + 1.35], quat.y(s)), 1, 4 + s, base.terracotta);
  if (theme === 'orbit') return;
  const tones = theme === 'garden' ? ['#4c7f40', '#669346', '#3d6f40', '#7c9f4c'] : ['#5b8a4a', '#6f9c55', '#4a7a44'];
  if (theme !== 'mission') for (const [x, z, s] of [
    [right + 3.2, z0 + 1.5, 1.5],
    [right + 3.4, (z0 + z1) / 2 + 1, 1.35],
    [right + 3.1, z1 + 1.6, 1.45],
    [left - 2.4, z1 + 1.8, 1.5]
  ]) tree(L, x, z, s, Math.round(s * 20 + z), tones, g);
  for (const x of [left - 2.2, (x0 + x1) / 2 + 3, right + 3.8]) {
    const z = z1 + 3.9;
    L.rod(O, [x, g, z], [x, g + 3.4, z], 0.045, base.black, false);
    L.mesh('cyl', O, [x, g + 0.08, z], [0.14, 0.08, 0.14], base.black);
    L.ball(O, [x, g + 3.55, z], 0.17, lit(S.bulb, on ? 9 : 1));
  }
}

// Everything around the floors. Returns where the sign on the roof goes.
export function shellOfBuilding(L, G, theme, light, B, lamps) {
  const S = LOOKS[theme], y = B.n * STOREY;
  for (let i = 0; i < B.n; i++) storey(L, G, S, B, i * STOREY, i, light);
  roof(L, S, B, y, theme, light);
  street(L, G, S, B, theme, light);
  if (light !== 'day') lamps.push({ p: [B.hall, 2.5, B.z1 + 1.3], r: 6, c: [1.4, 0.95, 0.55] });
  const z = B.z1 - 0.35, h = 1.7, w = h * 8, at = [B.x0 + 1.2 + w / 2, y + 1.15 + h / 2, z];
  return { at, w, h, y, z };
}
export function signFrame(L, S, wide) {
  const x0 = S.at[0] - S.w / 2, x1 = x0 + wide;
  for (const u of [S.y + 1.1, S.y + 2.9]) L.rod(O, [x0, u, S.z - 0.12], [x1, u, S.z - 0.12], 0.035, base.black, false);
  const n = Math.max(2, Math.round(wide / 1.8));
  for (let i = 0; i <= n; i++) {
    const x = x0 + wide * i / n;
    L.rod(O, [x, S.y, S.z - 0.12], [x, S.y + 2.95, S.z - 0.12], 0.035, base.black, false);
    L.rod(O, [x, S.y, S.z - 1.1], [x, S.y + 2.2, S.z - 0.12], 0.025, base.black);
  }
}
