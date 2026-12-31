// Four office designs. Each gives its lighting for day, evening and night, a furniture kit, and a shell built around the floor plan.
// R (room): { x0, x1, z0, z1, lead:{x,z}, lounge:{x,z}, bar:{x,z}, cells:[{x,z,yaw}], tint }
import { hex, quat, child, frame, rng, HALF_PI, TAU } from '../gfx/math.js';
import { mat, lit, base, plant, books, WOOD, CLOTH, RUG, PLASTER, LEAF, BARK, vadd } from './kit.js';

const O = frame(0, 0, 0), k3 = (c, k) => c.map((v) => v * k);
const span = (a, b) => [(a + b) / 2, Math.abs(b - a) / 2];
export const slab = (L, x0, x1, y0, y1, z0, z1, m, r = 0.004) => {
  const [x, w] = span(x0, x1), [y, h] = span(y0, y1), [z, d] = span(z0, z1);
  L.box(O, [x, y, z], [w, h, d], m, r);
};
export const evenly = (a, b, step) => {
  const n = Math.max(1, Math.round((b - a) / step));
  return Array.from({ length: n }, (_, i) => [a + (b - a) * i / n, a + (b - a) * (i + 1) / n]);
};

function pendant(L, lamps, x, z, y, on, m, top) {
  L.rod(O, [x, y + 0.14, z], [x, top, z], 0.006, base.black);
  L.mesh('shade', child(O, [x, y, z]), [0, 0, 0], [0.23, 0.14, 0.23], m);
  L.ball(O, [x, y - 0.07, z], 0.062, lit('#ffd9a0', on ? 9 : 0.9));
  if (on) lamps.push({ p: [x, y - 0.25, z], r: 6.5, c: k3([1, 0.68, 0.38], 1.5 * on) });
}
export function tree(L, x, z, s, seed, tones, y = 0) {
  const r = rng(seed), f = frame(x, y, z, r() * 6, s), h = 1.5 + r() * 0.5;
  L.tube(f, [0, -0.05, 0], [0.08, h * 0.5, 0.04], [0, h, 0], 0.12, 0.085, 0.06, mat('#6b4d35', 0.9, 0, BARK));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + r();
    L.tube(
      f,
      [0, h * 0.62, 0],
      [Math.cos(a) * 0.2, h * 0.9, Math.sin(a) * 0.2],
      [Math.cos(a) * 0.55, h + 0.35, Math.sin(a) * 0.55],
      0.05,
      0.035,
      0.02,
      mat('#6b4d35', 0.9, 0, BARK),
      true
    );
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = i ? 0.35 + r() * 0.45 : 0, q = 0.5 + r() * 0.22;
    L.mesh(
      i % 2
        ? 'bush'
        : 'bush2',
      f,
      [Math.cos(a) * d, h + 0.35 + r() * 0.75 - d * 0.25, Math.sin(a) * d],
      [q, q * 0.85, q],
      mat(tones[i % tones.length], 0.6, 0, LEAF, i),
      quat.y(a)
    );
  }
}
function shelf(L, x, z, w, seed, frameM, boardM, h = 2.1) {
  const f = child(O, [x, 0, z]), r = rng(seed);
  for (const s of [-1, 1]) for (const d of [-1, 1]) L.box(f, [s * w, h / 2, d * 0.15], [0.014, h / 2, 0.014], frameM, 0.004);
  for (let i = 0; i < 5; i++) {
    const y = 0.12 + i * (h - 0.16) / 4;
    L.box(f, [0, y, 0], [w, 0.014, 0.165], boardM, 0.005);
    if (i === 4) {
      plant(L, child(f, [w * 0.5, y + 0.014, 0], quat.y(1)), 2, seed);
      plant(L, child(f, [-w * 0.45, y + 0.014, 0]), 2, seed + 4, base.terracotta);
      continue;
    }
    let u = -w + 0.05;
    while (u < w - 0.35) {
      const p = r();
      if (p < 0.6) {
        const n = 5 + Math.floor(r() * 6);
        books(L, child(f, [u, y + 0.014, 0]), n, seed + i * 9 + Math.floor(u * 50), false);
        u += n * 0.048 + 0.05;
      } else if (p < 0.78) {
        books(L, child(f, [u + 0.12, y + 0.014, 0]), 3, seed + i, true);
        u += 0.32;
      } else {
        L.mesh(
          'pot',
          f,
          [u + 0.09, y + 0.1, 0],
          [0.07, 0.085, 0.07],
          [base.ceramic, base.terracotta, base.brass][Math.floor(r() * 3)]
        );
        u += 0.26;
      }
    }
  }
}

// ------------------------------------------------------------------------------------------------ Loft
const loft = {
  name: 'Loft',
  note: 'Brick, oak and tall windows',
  kit: () => ({
    top: base.oak,
    leg: base.black,
    side: mat('#e8e2d6', 0.6),
    trim: base.brass,
    lamp: mat('#1f2937', 0.4, 0.3),
    frame: base.black,
    shape: 'frame',
    chair: (c) => mat(c.map((v) => 0.12 + v * 0.35), 0.85, 0, CLOTH),
    rug: (c) => mat(c.map((v, i) => [0.36, 0.33, 0.29][i] * 0.86 + v * 0.07), 0.95, 0, RUG)
  }),
  lead: { top: base.walnut, side: base.walnut, chair: mat('#5a3420', 0.42) },
  lounge: {
    cloth: mat('#2f5d55', 0.85, 0, CLOTH),
    leg: base.black,
    cushion: mat('#d08a3a', 0.85, 0, CLOTH),
    rug: mat('#b9a88e', 0.95, 0, RUG),
    table: base.walnut,
    bar: [mat('#e4e0d8', 0.25), mat('#2c4a43', 0.55), mat('#b23b2c', 0.3)]
  },
  look: (t) => ({
    day: {
      zen: [0.50, 0.66, 0.92],
      hor: [0.86, 0.87, 0.88],
      gnd: [0.70, 0.67, 0.63],
      sunDir: [-0.78, 1, 0.5],
      sun: [3.1, 2.65, 2.05],
      ambUp: [0.50, 0.55, 0.63],
      ambDown: [0.34, 0.29, 0.24],
      room: [0.16, 0.14, 0.12],
      softbox: [1.5, 1.5, 1.45],
      exposure: 0.98,
      bloom: 0.05
    },
    evening: {
      zen: [0.34, 0.33, 0.56],
      hor: [0.98, 0.56, 0.36],
      gnd: [0.42, 0.29, 0.27],
      sunDir: [-1, 0.72, 0.42],
      sun: [3.3, 1.55, 0.68],
      ambUp: [0.34, 0.31, 0.42],
      ambDown: [0.30, 0.20, 0.15],
      room: [0.18, 0.12, 0.08],
      softbox: [1.1, 0.7, 0.45],
      exposure: 1.02,
      bloom: 0.09
    },
    night: {
      zen: [0.012, 0.018, 0.045],
      hor: [0.035, 0.045, 0.085],
      gnd: [0.02, 0.022, 0.034],
      sunDir: [-0.7, 1, 0.5],
      sun: [0.2, 0.27, 0.46],
      ambUp: [0.15, 0.16, 0.23],
      ambDown: [0.15, 0.105, 0.075],
      room: [0.075, 0.05, 0.03],
      softbox: [0.35, 0.28, 0.2],
      exposure: 1.5,
      bloom: 0.13
    },
  })[t],
  common: { sky: 0, soft: 520, reflect: 0.32, reflectBlur: 0.12, sat: 1.0, contrast: 0.14 },
  height: 3.25,
  shell(L, G, R, t, lamps) {
    const H = this.height,
      on = t === 'day'
      ? 0
      : t === 'evening'
      ? 0.75
      : 1.15,
      brick = mat('#8d5b49', 0.88, 0, 8),
      beam = mat('#8b5e3c', 0.6, 0, WOOD, 0.8),
      wall = mat('#ece7dd', 0.9, 0, PLASTER),
      steel = base.black;
    L.box(O, [0, -0.1, 0], [80, 0.02, 80], mat('#888888', 1, 0, 12));
    slab(L, R.x0 - 0.16, R.x1, -0.08, 0, R.z0 - 0.16, R.z1, mat('#9d8064', 0.45, 0, 2));
    slab(L, R.x0 - 0.16, R.x1 + 0.03, -0.11, -0.03, R.z0 - 0.16, R.z1 + 0.03, mat('#3a2c22', 0.6));
    slab(L, R.x0 - 0.16, R.x1, 0, H, R.z0 - 0.16, R.z0, brick);
    slab(L, R.x0 - 0.2, R.x1 + 0.04, H, H + 0.09, R.z0 - 0.2, R.z0 + 0.04, beam);
    slab(L, R.x0, R.x1, 0, 0.11, R.z0, R.z0 + 0.022, mat('#2b2522', 0.6));
    // tall steel windows along the left side
    slab(L, R.x0 - 0.16, R.x0, 0, 0.42, R.z0, R.z1, wall);
    slab(L, R.x0 - 0.2, R.x0 + 0.1, 0.42, 0.455, R.z0, R.z1, beam);
    slab(L, R.x0 - 0.16, R.x0, H - 0.22, H, R.z0, R.z1, wall);
    slab(L, R.x0 - 0.2, R.x0 + 0.04, H, H + 0.09, R.z0, R.z1 + 0.04, beam);
    for (const [a, b] of evenly(R.z0, R.z1, 2.7)) {
      slab(L, R.x0 - 0.16, R.x0, 0.42, H - 0.2, b - 0.16, b, wall);
      const w = b - a - 0.16, y0 = 0.455, y1 = H - 0.22;
      for (let i = 0; i <= 3; i++) L.box(
        O,
        [R.x0 - 0.08, (y0 + y1) / 2, a + w * i / 3],
        [0.018, (y1 - y0) / 2, i % 3 ? 0.012 : 0.022],
        steel,
        0.003
      );
      for (let j = 0; j <= 4; j++) L.box(
        O,
        [R.x0 - 0.08, y0 + (y1 - y0) * j / 4, a + w / 2],
        [0.018, j % 4 ? 0.012 : 0.022, w / 2],
        steel,
        0.003
      );
      G.box(
        O,
        [R.x0 - 0.08, (y0 + y1) / 2, a + w / 2],
        [0.004, (y1 - y0) / 2, w / 2],
        mat(t === 'night' ? '#101626' : t === 'evening' ? '#ffb27a' : '#dcecf6', 0.05, 0, 0, t === 'night' ? 0.42 : 0.16),
        0.002
      );
      plant(L, child(O, [R.x0 + 0.05, 0.455, b - 0.4]), 2, Math.round(b * 10), base.terracotta);
    }
    // light comes from the open ceiling; the lead's desk gets two brass pendants on a wall bracket
    if (on) for (const c of R.cells) lamps.push({ p: [c.x, 2.5, c.z], r: 5.8, c: k3([1, 0.7, 0.42], 1.9 * on) });
    if (on) lamps.push({ p: [R.lead.x, 2.4, R.lead.z + 0.2], r: 5, c: k3([1, 0.72, 0.42], 1.3 * on) });
    if (R.x1 - R.lead.x > 4.7) shelf(L, R.lead.x + 3.75, R.z0 + 0.22, 0.85, 21, steel, base.oak);
    if (R.x1 - R.lead.x > 6.7) shelf(L, R.lead.x + 5.55, R.z0 + 0.22, 0.85, 34, steel, base.oak);
    plant(L, child(O, [R.x1 - 0.55, 0, R.z0 + 0.6]), 1, 5, base.ceramic);
    plant(L, child(O, [R.x0 + 0.5, 0, R.z1 - 0.55]), 1, 8, base.terracotta);
    plant(L, child(O, [R.lead.x - 2.75, 0, R.z0 + 0.5]), 0, 3, base.ceramic);
  },
};

// ------------------------------------------------------------------------------------------------ Mission Control
const mission = {
  name: 'Mission Control',
  note: 'Dark floor, lit consoles, wall display',
  kit: () => ({
    top: mat('#2a2f38', 0.32, 0.25),
    leg: mat('#15181d', 0.4, 0.4),
    side: mat('#1d2128', 0.38, 0.3),
    trim: lit('#ffb454', 2.4),
    lamp: base.black,
    frame: mat('#2a2e36', 0.35, 0.6),
    shape: 'console',
    pad: mat('#171b22', 0.5),
    chair: (c) => mat(c.map((v) => 0.02 + v * 0.22), 0.6, 0, CLOTH),
    rug: null
  }),
  lead: { top: mat('#343a45', 0.28, 0.3), side: mat('#1d2128', 0.35, 0.3), chair: mat('#14161b', 0.35) },
  lounge: {
    cloth: mat('#3b414d', 0.8, 0, CLOTH),
    leg: base.chrome,
    cushion: mat('#c77b2b', 0.85, 0, CLOTH),
    rug: mat('#23272f', 0.95, 0, RUG),
    table: mat('#1a1d23', 0.2, 0.4),
    bar: [mat('#15181d', 0.2), mat('#2a2f38', 0.4, 0.3), mat('#d9dde3', 0.25, 0.4)]
  },
  look: (t) => {
    const k = t === 'day' ? 2.9 : t === 'evening' ? 2.0 : 1.35;
    return {
      zen: [0.012, 0.015, 0.022],
      hor: [0.03, 0.036, 0.05],
      gnd: [0.008, 0.009, 0.012],
      sunDir: [-0.45, 1, 0.5],
      sun: k3([0.95, 1.05, 1.25], k),
      ambUp: k3([0.22, 0.25, 0.30], k),
      ambDown: k3([0.10, 0.105, 0.12], k),
      room: [0.03, 0.034, 0.042],
      softbox: k3([0.95, 1.05, 1.2], 0.8 * k),
      exposure: 1.32,
      bloom: 0.15
    };
  },
  common: { sky: 0, soft: 900, reflect: 0.6, reflectBlur: 0.1, sat: 1.05, contrast: 0.26, vignette: 0.34 },
  height: 3.5,
  shell(L, G, R, t, lamps) {
    const H = this.height,
      floor = mat('#272d37', 0.18, 0, 11),
      wall = mat('#363d49', 0.5, 0.2),
      dark = mat('#1f242c', 0.5, 0.3),
      glow = lit('#cfe3ff', 2.6),
      amber = lit('#ffa63d', 2.6);
    L.box(O, [0, -0.16, 0], [80, 0.02, 80], mat('#888888', 1, 0, 12));
    slab(L, R.x0 - 0.3, R.x1, -0.12, 0, R.z0 - 0.3, R.z1, floor);
    slab(L, R.x0 - 0.3, R.x1 + 0.02, -0.085, -0.075, R.z0 - 0.3, R.z1 + 0.02, glow);
    for (const [a, b] of evenly(R.x0, R.x1, 1.6)) {
      slab(L, a + 0.012, b - 0.012, 0.1, H - 0.34, R.z0 - 0.14, R.z0, wall, 0.012);
      slab(L, a + 0.012, b - 0.012, H - 0.3, H, R.z0 - 0.14, R.z0 + 0.06, wall, 0.012);
    }
    slab(L, R.x0 - 0.3, R.x1, 0, H, R.z0 - 0.3, R.z0 - 0.1, dark);
    slab(L, R.x0, R.x1, H - 0.335, H - 0.315, R.z0 - 0.1, R.z0 + 0.03, glow);
    slab(L, R.x0, R.x1, 0.03, 0.06, R.z0 - 0.1, R.z0 + 0.012, amber);
    // a row of server cabinets behind glass on the left
    slab(L, R.x0 - 0.3, R.x0 - 0.16, 0, H, R.z0, R.z1, dark);
    for (const [a, b] of evenly(R.z0 + 0.1, R.z1, 0.86)) {
      const z = (a + b) / 2, r = rng(Math.round(z * 77));
      slab(L, R.x0 - 0.16, R.x0 + 0.3, 0.04, 2.35, a + 0.02, b - 0.02, mat('#101318', 0.4, 0.4), 0.012);
      for (let i = 0; i < 13; i++) {
        const y = 0.22 + i * 0.158;
        L.box(O, [R.x0 + 0.305, y, z], [0.008, 0.066, 0.36], mat('#232831', 0.45, 0.4), 0.004);
        for (let j = 0; j < 4; j++) if (r() > 0.35) L.box(
          O,
          [R.x0 + 0.316, y + (j % 2 ? 0.02 : -0.02), z - 0.29 + j * 0.05],
          [0.003, 0.0065, 0.011],
          lit(r() > 0.22 ? '#5fe0a8' : '#ffb03a', 2.6 * (0.4 + r())),
          0.002
        );
      }
      slab(L, R.x0 + 0.295, R.x0 + 0.315, 2.36, 2.385, a + 0.03, b - 0.03, glow);
    }
    const xs = [...new Set(R.cells.map((c) => c.x))], zs = [...new Set(R.cells.map((c) => c.z))];
    for (const x of xs) for (const z of zs) lamps.push({ p: [x, 2.5, z], r: 5.2, c: k3([0.75, 0.88, 1.1], 0.75) });
    lamps.push(
      { p: [R.lead.x, 2.2, R.z0 + 1.1], r: 5.5, c: [0.75, 0.95, 1.25] },
      { p: [R.lounge.x, 1.9, R.lounge.z], r: 5, c: [1.5, 0.85, 0.36] },
      { p: [R.bar.x, 1.9, R.bar.z + 0.6], r: 3.6, c: [1.3, 0.8, 0.4] }
    );
    // a lit ring over the lounge
    L.mesh('ring', O, [R.lounge.x + 0.05, 1.95, R.lounge.z], [0.62, 0.03, 0.62], lit('#ffd3a0', 2.4));
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3;
      L.rod(
        O,
        [R.lounge.x + 0.05 + Math.cos(a) * 0.57, 1.97, R.lounge.z + Math.sin(a) * 0.57],
        [R.lounge.x + 0.05, 3.3, R.lounge.z],
        0.004,
        base.black
      );
    }
    plant(L, child(O, [R.x1 - 0.5, 0, R.z0 + 0.55]), 1, 5, mat('#30353f', 0.4));
    plant(L, child(O, [R.lead.x - 2.8, 0, R.z0 + 0.55]), 0, 3, mat('#30353f', 0.4));
  },
};

// ------------------------------------------------------------------------------------------------ Garden
const garden = {
  name: 'Garden',
  note: 'Open air, trees and a pond',
  kit: () => ({
    top: base.birch,
    leg: mat('#f2f0ea', 0.45),
    side: mat('#dcc19a', 0.55, 0, WOOD, 0.7),
    trim: base.brass,
    lamp: mat('#f2f0ea', 0.4),
    frame: mat('#f2f0ea', 0.45),
    shape: 'trestle',
    chair: (c) => mat(c.map((v) => 0.2 + v * 0.5), 0.85, 0, CLOTH),
    rug: (c) => mat(c.map((v, i) => [0.56, 0.50, 0.40][i] * 0.88 + v * 0.07), 0.95, 0, RUG)
  }),
  lead: { top: base.oak, side: base.oak, chair: mat('#7a4a2a', 0.5) },
  lounge: {
    cloth: mat('#e9e0cf', 0.9, 0, CLOTH),
    leg: base.oak,
    cushion: mat('#cf6f4a', 0.85, 0, CLOTH),
    rug: mat('#a9b48c', 0.95, 0, RUG),
    table: base.oak,
    bar: [base.oak, mat('#f0ede4', 0.6), mat('#3f7d6a', 0.35)]
  },
  look: (t) => ({
    day: {
      zen: [0.24, 0.46, 0.90],
      hor: [0.74, 0.86, 0.96],
      gnd: [0.30, 0.38, 0.20],
      sunDir: [-0.62, 1, 0.55],
      sun: [3.5, 3.15, 2.5],
      ambUp: [0.46, 0.58, 0.78],
      ambDown: [0.22, 0.26, 0.14],
      room: [0.05, 0.06, 0.05],
      softbox: [0.6, 0.6, 0.6],
      exposure: 0.92,
      bloom: 0.05
    },
    evening: {
      zen: [0.22, 0.26, 0.55],
      hor: [1.0, 0.55, 0.34],
      gnd: [0.25, 0.2, 0.13],
      sunDir: [-1, 0.6, 0.5],
      sun: [3.7, 1.7, 0.7],
      ambUp: [0.34, 0.33, 0.48],
      ambDown: [0.2, 0.16, 0.1],
      room: [0.06, 0.04, 0.03],
      softbox: [0.6, 0.4, 0.25],
      exposure: 1.0,
      bloom: 0.1
    },
    night: {
      zen: [0.008, 0.016, 0.045],
      hor: [0.03, 0.05, 0.1],
      gnd: [0.012, 0.02, 0.014],
      sunDir: [-0.6, 1, 0.5],
      sun: [0.24, 0.33, 0.55],
      ambUp: [0.07, 0.09, 0.16],
      ambDown: [0.04, 0.045, 0.03],
      room: [0.03, 0.022, 0.014],
      softbox: [0.2, 0.2, 0.2],
      exposure: 1.55,
      bloom: 0.15
    },
  })[t],
  common: { sky: 1, soft: 620, reflect: 0.2, reflectBlur: 0.3, sat: 1.1, contrast: 0.18, fog: [20, 52] },
  height: 2.9,
  shell(L, G, R, t, lamps) {
    const on = t === 'day'
      ? 0
      : t === 'evening'
      ? 0.8
      : 1.2,
      timber = mat('#b98654', 0.6, 0, WOOD, 0.4),
      greens = ['#4c7f40', '#669346', '#3d6f40', '#7c9f4c'],
      autumn = ['#7c9444', '#b09a45', '#5f8747'],
      r = rng(9),
      xs = [...new Set(R.cells.map((c) => c.x))],
      zs = [...new Set(R.cells.map((c) => c.z))];
    L.box(O, [0, -0.09, 0], [90, 0.03, 90], mat('#53703a', 0.95, 0, 9));
    slab(L, R.x0, R.x1, -0.1, 0, R.z0, R.z1, mat('#c9bda8', 0.8, 0, 13), 0.05);
    slab(L, R.x0 - 0.1, R.x1 + 0.1, -0.12, -0.03, R.z0 - 0.1, R.z1 + 0.1, mat('#a89a84', 0.85), 0.05);
    // hedge and trees behind, flowers along the edge
    for (const [a, b] of evenly(R.x0 - 0.2, R.x1, 0.62)) L.mesh(
      r() > 0.5
        ? 'bush'
        : 'bush2',
      O,
      [(a + b) / 2, 0.42, R.z0 - 0.5 + r() * 0.12],
      [0.45, 0.5 + r() * 0.12, 0.42],
      mat(greens[Math.floor(r() * 3)], 0.6, 0, LEAF, r() * 9),
      quat.y(r() * 6)
    );
    for (const [a, b] of evenly(R.z0 - 0.2, R.z1 - 2.6, 0.62)) L.mesh(
      r() > 0.5
        ? 'bush'
        : 'bush2',
      O,
      [R.x0 - 0.5 + r() * 0.12, 0.38, (a + b) / 2],
      [0.42, 0.44 + r() * 0.12, 0.45],
      mat(greens[Math.floor(r() * 3)], 0.6, 0, LEAF, r() * 9),
      quat.y(r() * 6)
    );
    const petals = ['#f2c94c', '#ffffff', '#e8788a', '#c98be0', '#f2994a'].map((c) => mat(c, 0.6));
    if (!L.move) for (let i = 0; i < 150; i++) {
      const side = r() > 0.45,
        x = side
        ? R.x1 + 0.35 + r() * 1.1
        : R.x0 + r() * (R.x1 - R.x0),
        z = side
        ? R.z0 + r() * (R.z1 - R.z0)
        : R.z1 + 0.35 + r() * 0.8,
        h = 0.1 + r() * 0.13;
      L.rod(O, [x, -0.06, z], [x + r() * 0.04, h, z], 0.005, base.leaf);
      L.ball(O, [x + 0.02, h + 0.015, z], 0.022 + r() * 0.014, petals[Math.floor(r() * 5)]);
    }
    if (!L.move) [
      [R.x0 - 2.1, R.z0 - 1.4, 1.5],
      [R.x0 + 2.6, R.z0 - 2.3, 1.25],
      [R.lead.x + 4.6, R.z0 - 2.0, 1.45],
      [R.x1 + 1.9, R.z0 - 0.4, 1.3],
      [R.x0 - 2.5, R.z0 + 4.6, 1.2],
      [R.lead.x - 2.4, R.z0 - 3.6, 1.7]
    ].forEach(([x, z, s], i) => tree(L, x, z, s, i + 3, i % 3 === 1 ? autumn : greens));
    if (!L.move) for (let i = 0; i < 26; i++) {
      const a = r() * TAU, d = 17 + r() * 24;
      if (Math.cos(a) * 0.6 + Math.sin(a) * 0.8 < 0.55) tree(
        L,
        Math.cos(a) * d,
        Math.sin(a) * d,
        1.4 + r() * 1.2,
        i + 30,
        i % 4 ? greens : autumn
      );
    }
    // pond in the near left corner
    if (!L.move) {
      const px = R.x0 - 1.9, pz = R.z1 - 0.9;
      L.mesh('cyl', O, [px, -0.055, pz], [1.55, 0.03, 1.25], mat('#1f5a66', 0.05, 0, 14));
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * TAU;
        L.mesh(
          'bush2',
          O,
          [px + Math.cos(a) * 1.6, -0.04, pz + Math.sin(a) * 1.3],
          [0.15 + r() * 0.1, 0.09 + r() * 0.05, 0.15 + r() * 0.08],
          mat(['#9a958a', '#b5afa3', '#837f77'][i % 3], 0.85),
          quat.y(r() * 6)
        );
      }
      for (let i = 0; i < 6; i++) L.mesh(
        'cyl',
        O,
        [px - 0.6 + r() * 1.3, -0.02, pz - 0.5 + r() * 1.0],
        [0.12 + r() * 0.06, 0.005, 0.12],
        base.leafLight
      );
    }
    // timber frame carrying the big display behind the lead
    const bx = R.lead.x;
    for (const s of [-1, 1]) {
      slab(L, bx + s * 2.62 - 0.07, bx + s * 2.62 + 0.07, 0, 3.2, R.z0 + 0.03, R.z0 + 0.17, timber, 0.012);
    }
    slab(L, bx - 2.85, bx + 2.85, 3.16, 3.28, R.z0 - 0.02, R.z0 + 0.22, timber, 0.012);
    slab(L, bx - 2.55, bx + 2.55, 1.18, 3.13, R.z0 + 0.05, R.z0 + 0.1, mat('#2b2522', 0.6), 0.01);
    slab(L, bx - 2.55, bx + 2.55, 0.12, 1.12, R.z0 + 0.07, R.z0 + 0.11, timber, 0.01);
    // pergola over the lounge
    const lx = R.lounge.x, lz = R.lounge.z, pw = 1.9, pd = 1.75, ph = 2.75;
    for (const x of [-1, 1]) for (const z of [-1, 1]) slab(
      L,
      lx + x * pw - 0.055,
      lx + x * pw + 0.055,
      0,
      ph,
      lz + z * pd - 0.055,
      lz + z * pd + 0.055,
      timber,
      0.01
    );
    for (const z of [-1, 1]) slab(
      L,
      lx - pw - 0.25,
      lx + pw + 0.25,
      ph,
      ph + 0.12,
      lz + z * pd - 0.04,
      lz + z * pd + 0.04,
      timber,
      0.008
    );
    for (let i = 0; i <= 9; i++) {
      const x = lx - pw + i * pw * 2 / 9;
      slab(L, x - 0.022, x + 0.022, ph + 0.12, ph + 0.2, lz - pd - 0.25, lz + pd + 0.25, timber, 0.006);
    }
    for (let i = 0; i < 20; i++) L.mesh(
      'bush',
      O,
      [lx - pw - 0.1 + r() * 0.9, ph + 0.18 + r() * 0.1, lz - pd + r() * pd * 2],
      [0.24, 0.12, 0.24],
      mat(greens[i % 4], 0.6, 0, LEAF, i),
      quat.y(i)
    );
    // umbrellas on two bays, festoon lights over the rest
    const posts = [];
    for (const x of [Math.min(...xs) - 2.1, Math.max(...xs) + 2.05]) for (const z of zs) {
      slab(L, x - 0.03, x + 0.03, 0, 2.75, z - 0.03, z + 0.03, timber, 0.008);
      posts.push([x, z]);
    }
    for (const z of zs) {
      const a = Math.min(...xs) - 2.1, b = Math.max(...xs) + 2.05, n = Math.round((b - a) / 2);
      for (let i = 0; i < n; i++) {
        const u = a + (b - a) * i / n, v = a + (b - a) * (i + 1) / n, m = (u + v) / 2;
        L.tube(O, [u, 2.7, z], [m, 2.32, z], [v, 2.7, z], 0.006, 0.006, 0.006, base.black, true);
        for (let k = 1; k < 6; k++) {
          const s = k / 6;
          L.ball(O, [u + (v - u) * s, 2.7 - 0.76 * s * (1 - s) - 0.05, z], 0.034, lit('#ffd89a', on ? 8 : 1.3));
        }
        if (on && i % 2 === 0) lamps.push({ p: [m, 2.2, z], r: 6, c: k3([1, 0.66, 0.34], 1.35 * on) });
      }
    }
    if (on) lamps.push(
      { p: [lx, 2.1, lz], r: 5, c: k3([1, 0.62, 0.3], 1.4 * on) },
      { p: [bx, 2.3, R.z0 + 1.4], r: 5, c: k3([1, 0.72, 0.42], 1.1 * on) }
    );
    plant(L, child(O, [bx - 3.0, 0, R.z0 + 0.45]), 1, 5, base.terracotta);
    plant(L, child(O, [bx + 3.0, 0, R.z0 + 0.45]), 0, 7, base.terracotta);
  },
};

// ------------------------------------------------------------------------------------------------ Orbit
const orbit = {
  name: 'Orbit',
  note: 'A white station above the planet',
  kit: () => ({
    top: mat('#f3f5f7', 0.25),
    leg: mat('#c8ced6', 0.3, 0.3),
    side: mat('#dfe4ea', 0.3),
    trim: lit('#ff8a3c', 2),
    lamp: mat('#f3f5f7', 0.3),
    frame: mat('#dfe4ea', 0.3),
    shape: 'pod',
    holo: true,
    pad: mat('#59636f', 0.35),
    chair: (c) => mat(c.map((v) => 0.1 + v * 0.55), 0.5),
    rug: null
  }),
  lead: { top: mat('#ffffff', 0.2), side: mat('#ff7a2f', 0.35), chair: mat('#ff7a2f', 0.4) },
  lounge: {
    cloth: mat('#e8ebef', 0.6, 0, CLOTH),
    leg: base.chrome,
    cushion: mat('#ff7a2f', 0.7, 0, CLOTH),
    rug: mat('#39424f', 0.95, 0, RUG),
    table: mat('#f3f5f7', 0.2),
    bar: [mat('#ffffff', 0.18), mat('#d5dbe2', 0.35), mat('#ff7a2f', 0.35)]
  },
  look: (t) => {
    const k = t === 'day' ? 1 : t === 'evening' ? 0.72 : 0.36;
    return {
      zen: [0.30, 0.36, 0.46],
      hor: [0.55, 0.62, 0.74],
      gnd: [0.05, 0.08, 0.14],
      sunDir: [-0.7, 1, 0.62],
      sun: k3(t === 'evening' ? [2.9, 2.0, 1.35] : [2.5, 2.5, 2.55], k),
      ambUp: k3([0.42, 0.48, 0.58], k),
      ambDown: k3([0.2, 0.24, 0.32], k),
      room: k3([0.16, 0.17, 0.19], k),
      softbox: k3([1.7, 1.8, 2.0], k),
      exposure: t === 'night'
        ? 1.35
        : 0.98,
      bloom: 0.1
    };
  },
  common: {
    sky: 2,
    soft: 420,
    reflect: 0.45,
    reflectBlur: 0.06,
    sat: 1.08,
    contrast: 0.22,
    vignette: 0.3
  },
  height: 3.2,
  shell(L, G, R, t, lamps) {
    const H = this.height,
      white = mat('#eef1f4', 0.28),
      grey = mat('#b9c1cb', 0.35, 0.25),
      dark = mat('#2a313b', 0.4, 0.4),
      glow = lit('#dcecff', t === 'night' ? 2 : 3),
      orange = mat('#ff7a2f', 0.4);
    slab(L, R.x0 - 0.35, R.x1 + 0.05, -0.1, 0, R.z0 - 0.35, R.z1 + 0.05, mat('#b4bdc8', 0.3, 0, 10), 0.05);
    slab(L, R.x0 - 0.5, R.x1 + 0.2, -0.4, -0.1, R.z0 - 0.5, R.z1 + 0.2, white, 0.14);
    slab(L, R.x0 - 0.3, R.x1 + 0.22, -0.2, -0.17, R.z0 - 0.3, R.z1 + 0.22, glow, 0.01);
    if (!L.move) slab(L, R.x0, R.x1 - 0.4, -0.85, -0.4, R.z0, R.z1 - 0.4, grey, 0.3);
    if (!L.move) slab(L, R.x0 + 1, R.x1 - 1.4, -1.25, -0.8, R.z0 + 1, R.z1 - 1.4, dark, 0.2);
    // back wall: rounded panels with a wide strip window above them
    for (const [a, b] of evenly(R.x0, R.x1, 1.75)) {
      const x = (a + b) / 2, w = (b - a) / 2 - 0.02, mid = Math.abs(x - R.lead.x) < 2.8;
      L.soft(O, [x, mid ? H / 2 : 0.62, R.z0 - 0.12], [w, mid ? H / 2 : 0.62, 0.11], white, 0.09, 0.09);
      if (!mid) {
        L.box(O, [x, 0.62, R.z0 + 0.0], [w * 0.55, 0.012, 0.006], glow, 0.005);
        L.soft(O, [x, H - 0.24, R.z0 - 0.12], [w, 0.24, 0.13], white, 0.1, 0.1);
        G.box(O, [x, 1.87, R.z0 - 0.12], [w + 0.02, 0.66, 0.01], mat('#a8c6e6', 0.04, 0, 0, 0.1), 0.004);
      }
      L.tube(O, [a, 0, R.z0 - 0.02], [a, H / 2, R.z0 - 0.08], [a, H, R.z0 - 0.02], 0.045, 0.045, 0.045, grey);
    }
    // left wall: big round portholes
    for (const [a, b] of evenly(R.z0, R.z1, 2.9)) {
      const z = (a + b) / 2, w = (b - a) / 2;
      L.soft(O, [R.x0 - 0.12, 0.38, z], [0.11, 0.38, w - 0.02], white, 0.09, 0.09);
      L.soft(O, [R.x0 - 0.12, H - 0.24, z], [0.13, 0.24, w - 0.02], white, 0.1, 0.1);
      for (const e of [a, b]) L.tube(O, [R.x0 - 0.04, 0, e], [R.x0 - 0.1, H / 2, e], [R.x0 - 0.04, H, e], 0.06, 0.05, 0.06, grey);
      G.box(O, [R.x0 - 0.12, 1.75, z], [0.01, 1.12, w - 0.02], mat('#a8c6e6', 0.04, 0, 0, 0.1), 0.004);
      L.mesh('ring', O, [R.x0 - 0.1, 1.76, z], [1.06, 0.07, 1.06], white, quat.z(HALF_PI));
      L.mesh('ring', O, [R.x0 - 0.07, 1.76, z], [0.93, 0.02, 0.93], glow, quat.z(HALF_PI));
      L.box(O, [R.x0 - 0.02, 0.4, z], [0.006, 0.012, w * 0.7], orange, 0.005);
      for (const s of [-1, 1]) for (const u of [0.72, H - 0.55]) L.soft(
        O,
        [R.x0 - 0.12, u, z + s * (w - 0.2)],
        [0.08, 0.3, 0.2],
        white,
        0.06,
        0.06
      );
    }
    for (const c of R.cells) lamps.push({ p: [c.x, 2.6, c.z], r: 5.5, c: t === 'night' ? [1.0, 1.15, 1.4] : [0.3, 0.34, 0.4] });
    if (t !== 'day') lamps.push(
      { p: [R.lounge.x, 2, R.lounge.z], r: 5, c: [1.4, 0.8, 0.45] },
      { p: [R.lead.x, 2.4, R.z0 + 1.2], r: 5, c: [1, 1.05, 1.15] }
    );
    // antenna mast and solar wings outside
    const mx = R.x1 + 0.4, mz = R.z0 + 1.6;
    if (!L.move) for (const s of [0, 1]) {
      const f = child(O, [mx + 1.9 + s * 2.3, 0.25, mz], quat.mul(quat.z(0.12), quat.x(-0.35)));
      L.box(f, [0, 0, 0], [1.08, 0.015, 0.75], mat('#15264d', 0.22, 0.5), 0.006);
      for (let i = 0; i < 7; i++) L.box(f, [-0.93 + i * 0.31, 0.018, 0], [0.006, 0.004, 0.75], base.chrome, 0.002);
      for (let i = 0; i < 4; i++) L.box(f, [0, 0.018, -0.56 + i * 0.375], [1.08, 0.004, 0.006], base.chrome, 0.002);
      L.box(f, [0, 0, 0], [1.12, 0.022, 0.03], grey, 0.01);
    }
    if (!L.move) L.rod(O, [R.x1, -0.2, mz], [mx + 5.4, 0.55, mz], 0.05, grey, false);
    plant(L, child(O, [R.x1 - 0.5, 0, R.z0 + 0.55]), 1, 5, white);
    plant(L, child(O, [R.lead.x - 2.95, 0, R.z0 + 0.55]), 0, 3, orange);
    plant(L, child(O, [R.x0 + 0.5, 0, R.z1 - 0.5]), 0, 9, white);
  },
};

export const THEMES = { loft, mission, garden, orbit };
export function lookFor(name, light) {
  const T = THEMES[name] || loft;
  return { ...T.common, ...T.look(light) };
}
