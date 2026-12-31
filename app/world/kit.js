// Materials and furniture. `L` is a Layer, `f` a frame; sizes are in metres and drawn at the frame's own scale.
import { hex, mix, quat, child, frame, rng, HALF_PI, TAU } from '../gfx/math.js';

export const mat = (c, rough = 0.6, metal = 0, id = 0, p = 0, glow = 0) => ({
  c: typeof c === 'string' ? hex(c) : c,
  rough,
  metal,
  mat: id,
  p,
  glow
});
export const lit = (c, glow = 1) => mat(c, 0.5, 0, 17, 0, glow);
export const WOOD = 4, CLOTH = 5, RUG = 6, PLASTER = 7, LEAF = 16, KEYS = 15, BARK = 18, PAD = 19;

export const base = {
  steel: mat('#9aa3b0', 0.32, 0.9),
  black: mat('#1b1e25', 0.48, 0.2),
  white: mat('#eef0f2', 0.42),
  rubber: mat('#17191e', 0.85),
  chrome: mat('#d5dae0', 0.16, 1),
  oak: mat('#c79a63', 0.5, 0, WOOD, 0.3),
  walnut: mat('#6e452b', 0.46, 0, WOOD, 1.3),
  birch: mat('#dcc19a', 0.5, 0, WOOD, 2.1),
  paper: mat('#f3efe6', 0.9),
  brass: mat('#d9a441', 0.28, 0.95),
  leaf: mat('#3f7d45', 0.6, 0, LEAF),
  leafDark: mat('#28603b', 0.6, 0, LEAF),
  leafLight: mat('#79a648', 0.6, 0, LEAF),
  soil: mat('#3a2a1f', 0.98),
  terracotta: mat('#b8623f', 0.75, 0, PLASTER),
  ceramic: mat('#e9e6df', 0.3),
};
const BOOKS = ['#2d4a7a', '#b84a3a', '#d9a441', '#3f6b52', '#e6dfd0', '#5b4a78', '#22262f'].map((c) => mat(c, 0.7));
const MUGS = ['#d8523e', '#f0eee8', '#2f5fae', '#e3a93c', '#2d3340', '#5a9a7a'].map((c) => mat(c, 0.28));

export function mug(L, f, c, m) {
  const p = child(f, c);
  L.mesh('mug', p, [0, 0.05, 0], [0.042, 0.05, 0.042], m);
  L.mesh('disc', p, [0, 0.082, 0], [0.035, 1, 0.035], mat('#2b1810', 0.2));
  L.tube(p, [0.038, 0.077, 0], [0.098, 0.05, 0], [0.036, 0.022, 0], 0.0075, 0.0075, 0.0075, m, true);
}
export function plant(L, f, kind = 0, seed = 1, pot = base.ceramic) {
  const r = rng(seed + 11);
  if (kind === 2) {
    // small desk plant
    L.mesh('pot', f, [0, 0.045, 0], [0.05, 0.045, 0.05], pot);
    L.ball(f, [0, 0.085, 0], 0.038, base.soil);
    for (let i = 0; i < 9; i++) {
      const q = quat.mul(quat.y(i * 2.4), quat.x(0.35 + r() * 0.6));
      L.mesh(
        'leaf',
        f,
        vadd([0, 0.09, 0], quat.rot(q, [0, 0.07, 0])),
        [0.022, 0.07, 0.05],
        i % 2
          ? base.leaf
          : base.leafLight,
        q
      );
    }
    return;
  }
  L.mesh('pot', f, [0, 0.21, 0], [0.22, 0.21, 0.22], pot);
  L.mesh('cyl', f, [0, 0.36, 0], [0.19, 0.015, 0.19], base.soil);
  if (kind === 1) {
    // tall fig: stems and big flat leaves
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + seed,
        h = 1.35 + r() * 0.55,
        tip = [Math.cos(a) * 0.32, h, Math.sin(a) * 0.32],
        mid = [Math.cos(a) * 0.06, h * 0.55, Math.sin(a) * 0.06];
      L.tube(f, [Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05], mid, tip, 0.018, 0.014, 0.008, mat('#6b5237', 0.9), true);
      for (let i = 0; i < 9; i++) {
        const t = 0.32 + i * 0.08,
          u = 1 - t,
          at = [0, 1, 2].map(
            (j) => u * u * [Math.cos(a) * 0.05, 0.34, Math.sin(a) * 0.05][j] + 2 * u * t * mid[j] + t * t * tip[j]
          );
        const q = quat.mul(quat.y(a + i * 2.4), quat.x(0.75 + r() * 0.5));
        L.mesh('leaf', f, vadd(at, quat.rot(q, [0, 0.15, 0])), [0.085, 0.16, 0.09], i % 3 ? base.leaf : base.leafDark, q);
      }
    }
    return;
  }
  for (let i = 0; i < 18; i++) {
    // arching fronds
    const a = i * 2.39996,
      tilt = 0.18 + (i / 18) * 0.95,
      len = 0.62 - (i / 18) * 0.16 + r() * 0.12,
      q = quat.mul(quat.y(a), quat.x(tilt));
    L.mesh(
      'leaf',
      f,
      vadd([0, 0.36, 0], quat.rot(q, [0, len, 0])),
      [0.05 + r() * 0.02, len, 0.34],
      [base.leaf, base.leafDark, base.leafLight][i % 3],
      q
    );
  }
}
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export function chair(L, f, cloth, frameMat = base.black, high = false) {
  const s = child(f, [0, 0, 0]);
  L.soft(s, [0, 0.455, 0.01], [0.235, 0.045, 0.225], cloth, 0.12, 0.04);
  L.mesh('shell', s, [0, high ? 0.93 : 0.83, -0.235], [0.215, high ? 0.36 : 0.25, 0.09], cloth, quat.x(-0.13));
  L.tube(s, [0, 0.43, -0.08], [0, 0.4, -0.31], [0, high ? 0.82 : 0.76, -0.29], 0.022, 0.02, 0.016, frameMat);
  if (high) L.soft(s, [0, 1.33, -0.29], [0.13, 0.065, 0.035], cloth, 0.035, 0.05);
  for (const x of [-1, 1]) {
    L.tube(s, [x * 0.2, 0.43, -0.03], [x * 0.3, 0.44, -0.03], [x * 0.275, 0.63, -0.03], 0.013, 0.013, 0.013, frameMat, true);
    L.soft(s, [x * 0.275, 0.655, 0.02], [0.028, 0.016, 0.115], base.rubber, 0.026, 0.014);
  }
  L.mesh('cyl', s, [0, 0.27, 0], [0.026, 0.15, 0.026], base.chrome);
  L.mesh('cyl', s, [0, 0.13, 0], [0.042, 0.035, 0.042], frameMat);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + 0.3, x = Math.sin(a), z = Math.cos(a);
    L.tube(s, [0, 0.125, 0], [x * 0.15, 0.12, z * 0.15], [x * 0.28, 0.075, z * 0.28], 0.024, 0.019, 0.014, frameMat, true);
    L.ball(s, [x * 0.285, 0.035, z * 0.285], 0.034, base.rubber);
  }
}
export function lamp(L, f, m, on, bulb = '#ffdca0') {
  L.mesh('cyl', f, [0, 0.012, 0], [0.075, 0.012, 0.075], m);
  L.tube(f, [0, 0.02, 0], [-0.09, 0.24, 0], [0.02, 0.4, 0], 0.008, 0.007, 0.007, m, true);
  L.tube(f, [0.02, 0.4, 0], [0.09, 0.47, 0], [0.15, 0.43, 0], 0.007, 0.007, 0.007, m, true);
  L.mesh('shade', f, [0.17, 0.4, 0], [0.075, 0.055, 0.075], m, quat.z(0.28));
  L.ball(f, [0.165, 0.375, 0], 0.03, lit(bulb, on ? 7 : 0.35));
}
export function books(L, f, n, seed, lying) {
  const r = rng(seed);
  let x = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.014 + r() * 0.018, h = 0.09 + r() * 0.045, m = BOOKS[Math.floor(r() * BOOKS.length)];
    if (lying) {
      L.box(f, [0, x + w, 0], [0.105 - r() * 0.02, w, 0.075 - r() * 0.012], m, 0.004, 0.004, quat.y(r() * 0.5 - 0.25));
      x += w * 2;
    } else {
      L.box(f, [x + w, h, 0], [w, h, 0.075], m, 0.004);
      x += w * 2 + 0.002;
    }
  }
}
// kit: { top, leg, side, trim, chair, lamp, shape, holo }
export function desk(L, f, kit, seed, opt = {}) {
  const r = rng(seed + 3), w = opt.w ?? 0.82, d = opt.d ?? 0.41, helper = opt.helper;
  if (kit.shape === 'console') {
    // one sculpted pedestal with a lit edge
    L.soft(f, [0, 0.725, 0], [w + 0.03, 0.028, d + 0.02], kit.top, 0.16, 0.026);
    L.soft(f, [0, 0.36, 0.08], [w * 0.72, 0.36, 0.12], kit.side, 0.1, 0.05);
    L.soft(f, [0, 0.03, 0.05], [w * 0.8, 0.03, 0.24], kit.leg, 0.12, 0.02);
    L.box(f, [0, 0.7, d + 0.012], [w * 0.82, 0.006, 0.006], opt.edge || kit.trim, 0.006);
  } else if (kit.shape === 'pod') {
    L.soft(f, [0, 0.72, 0], [w + 0.02, 0.034, d], kit.top, 0.2, 0.032);
    for (const x of [-1, 1]) L.tube(
      f,
      [x * w * 0.78, 0.7, 0],
      [x * w * 0.98, 0.35, 0.04],
      [x * w * 0.7, 0.02, 0.02],
      0.05,
      0.036,
      0.05,
      kit.leg
    );
    L.soft(f, [0, 0.02, 0.02], [w * 0.78, 0.02, 0.2], kit.leg, 0.16, 0.018);
    L.soft(f, [0, 0.56, d - 0.07], [w * 0.8, 0.12, 0.022], kit.side, 0.02, 0.1);
  } else {
    L.box(f, [0, 0.725, 0], [w, 0.021, d], kit.top, 0.012, 0.01);
    for (const x of [-1, 1]) {
      if (kit.shape === 'trestle') {
        L.rod(f, [x * (w - 0.12), 0.7, 0], [x * (w - 0.05), 0.02, d - 0.05], 0.02, kit.leg);
        L.rod(f, [x * (w - 0.12), 0.7, 0], [x * (w - 0.05), 0.02, -d + 0.05], 0.02, kit.leg);
        L.rod(f, [x * (w - 0.085), 0.36, d * 0.42], [x * (w - 0.085), 0.36, -d * 0.42], 0.014, kit.leg);
      } else {
        for (const z of [-1, 1]) L.box(f, [x * (w - 0.04), 0.352, z * (d - 0.05)], [0.02, 0.352, 0.02], kit.leg, 0.006);
        L.box(f, [x * (w - 0.04), 0.69, 0], [0.018, 0.014, d - 0.06], kit.leg, 0.005);
        L.box(f, [x * (w - 0.04), 0.02, 0], [0.018, 0.014, d - 0.06], kit.leg, 0.005);
      }
    }
    if (!helper) {
      L.box(f, [0, 0.58, d - 0.05], [w - 0.09, 0.105, 0.012], kit.side, 0.008);
      L.box(f, [w - 0.26, 0.42, -0.02], [0.17, 0.27, 0.27], kit.side, 0.012);
      for (let i = 0; i < 3; i++) {
        L.box(f, [w - 0.26, 0.24 + i * 0.18, -0.294], [0.155, 0.08, 0.008], kit.top, 0.006);
        L.box(f, [w - 0.26, 0.275 + i * 0.18, -0.308], [0.04, 0.005, 0.006], base.steel, 0.004);
      }
    }
  }
  const top = 0.748, put = (x, z, yaw = 0) => child(f, [x, top, z], quat.y(yaw));
  L.soft(put(0, -0.2), [0, 0.003, 0], [0.33, 0.003, 0.115], opt.mat || mat('#23272f', 0.85, 0, CLOTH), 0.03, 0.003);
  L.box(put(-0.05, -0.2), [0, 0.012, 0], [0.165, 0.009, 0.058], mat(helper ? '#d9dce2' : '#2b2f38', 0.5, 0, KEYS), 0.008);
  L.soft(put(0.21, -0.2), [0, 0.014, 0], [0.026, 0.013, 0.042], base.white, 0.024, 0.012);
  if (opt.lead) return;
  if (r() > 0.25) mug(L, put(0.34 + r() * 0.1, -0.12 + r() * 0.1, r() * 6), [0, 0, 0], MUGS[Math.floor(r() * MUGS.length)]);
  const extra = Math.floor(r() * 4);
  if (extra === 0) plant(L, put(w - 0.13, d - 0.13), 2, seed, r() > 0.5 ? base.ceramic : base.terracotta);
  if (extra === 1) { books(L, put(w - 0.18, d - 0.16), 3, seed, true); }
  if (extra === 2) { books(L, put(w - 0.24, d - 0.12, 0), 5, seed, false); }
  if (extra === 3) {
    const n = put(w - 0.2, -0.05, 0.3);
    L.box(n, [0, 0.006, 0], [0.075, 0.006, 0.1], BOOKS[Math.floor(r() * 7)], 0.004);
    L.rod(n, [0.095, 0.008, -0.07], [0.095, 0.008, 0.07], 0.005, base.brass);
  }
  if (!helper) lamp(L, put(-w + 0.12, d - 0.14, 0.5), kit.lamp, opt.lampOn, opt.bulb);
}
// The live part of a desk: screens, status light and the plan steps along the front edge.
export function screens(L, G, f, kit, s) {
  const { kind, seed, tint, status, wide } = s,
    holo = kit.holo,
    y = 1.07,
    z = 0.13,
    hw = wide
    ? 0.46
    : 0.355,
    hh = wide
    ? 0.2
    : 0.205,
    m = mat(tint, 0.2, 0, 1, kind + seed * 0.98, kind === 0 ? 0 : s.gain ?? 1.5);
  const one = (g, hx, hy, mm) => {
    L.box(g, [0, 0, 0], [hx, hy, 0.011], mm, 0.008);
    L.soft(g, [0, 0, 0.02], [hx * 0.62, hy * 0.6, 0.014], holo ? kit.leg : base.black, 0.014, 0.03);
  };
  const g = child(f, [0, y, z], quat.x(0.06));
  one(g, hw, hh, m);
  L.box(g, [0, 0, 0.036], [0.075, 0.009, 0.003], status, 0.003);
  L.tube(
    f,
    [0, 0.76, z + 0.06],
    [0, 0.86, z + 0.1],
    [0, y - 0.02, z + 0.035],
    0.018,
    0.016,
    0.016,
    holo
      ? base.chrome
      : base.black
  );
  L.soft(f, [0, 0.754, z + 0.05], [0.12, 0.007, 0.08], holo ? base.chrome : base.black, 0.06, 0.006);
  if (s.second) {
    const g2 = child(f, [-0.56, y - 0.02, z - 0.07], quat.mul(quat.y(0.52), quat.x(0.06)));
    one(g2, 0.225, 0.17, mat(tint, 0.2, 0, 1, s.second + ((seed + 0.37) % 1) * 0.98, kind === 0 ? 0 : 1.2));
    L.tube(f, [-0.54, 0.76, z - 0.02], [-0.54, 0.86, z], [-0.55, y - 0.04, z - 0.05], 0.012, 0.012, 0.012, base.black, true);
    L.soft(f, [-0.54, 0.754, z - 0.02], [0.08, 0.006, 0.06], base.black, 0.05, 0.006);
  }
}
export function sofa(L, f, w, cloth, leg, cushion) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) L.rod(
    f,
    [x * (w - 0.08), 0.14, z * 0.32],
    [x * (w - 0.04), 0.01, z * 0.36],
    0.016,
    leg
  );
  L.soft(f, [0, 0.22, 0], [w, 0.085, 0.42], cloth, 0.05, 0.05);
  const n = Math.round(w * 2 / 0.86), cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w + cw * (2 * i + 1);
    L.soft(f, [x, 0.375, 0.045], [cw - 0.008, 0.085, 0.36], cloth, 0.075, 0.07);
    L.soft(f, [x, 0.65, -0.29], [cw - 0.012, 0.22, 0.1], cloth, 0.09, 0.09, quat.x(-0.16));
  }
  L.soft(f, [0, 0.46, -0.4], [w, 0.27, 0.06], cloth, 0.05, 0.05);
  for (const x of [-1, 1]) L.soft(f, [x * (w + 0.05), 0.4, 0], [0.085, 0.2, 0.42], cloth, 0.08, 0.08);
  if (cushion) {
    L.soft(f, [w - 0.24, 0.6, -0.12], [0.19, 0.18, 0.065], cushion, 0.06, 0.09, quat.mul(quat.y(-0.35), quat.x(-0.3)));
    L.soft(f, [-w + 0.22, 0.6, -0.13], [0.17, 0.165, 0.06], cushion, 0.06, 0.09, quat.mul(quat.y(0.4), quat.x(-0.28)));
  }
}
export function coffeeBar(L, f, top, body, accent) {
  L.box(f, [0, 0.45, 0], [1.6, 0.45, 0.3], body, 0.012);
  L.box(f, [0, 0.925, 0.01], [1.66, 0.026, 0.35], top, 0.012);
  for (let i = 0; i < 4; i++) {
    L.box(f, [-1.2 + i * 0.8, 0.46, 0.304], [0.385, 0.4, 0.008], body, 0.006);
    L.rod(f, [-1.34 + i * 0.8, 0.78, 0.328], [-1.06 + i * 0.8, 0.78, 0.328], 0.007, base.brass);
  }
  const m = child(f, [-0.85, 0.95, 0]);
  L.soft(m, [0, 0.25, -0.03], [0.27, 0.07, 0.2], accent, 0.04);
  L.soft(m, [0, 0.1, -0.14], [0.27, 0.12, 0.09], accent, 0.03);
  L.box(m, [0, 0.018, 0.02], [0.28, 0.018, 0.21], base.steel, 0.01);
  for (const x of [-0.12, 0.12]) {
    L.mesh('cyl', m, [x, 0.165, 0.06], [0.034, 0.024, 0.034], base.chrome);
    L.rod(m, [x, 0.15, 0.08], [x, 0.142, 0.21], 0.013, base.black);
  }
  L.tube(m, [0.23, 0.2, 0.13], [0.3, 0.16, 0.16], [0.27, 0.07, 0.15], 0.007, 0.006, 0.005, base.chrome, true);
  for (let i = 0; i < 5; i++) mug(L, child(m, [-0.2 + i * 0.1, 0.32, -0.03], quat.y(i)), [0, 0, 0], MUGS[(i * 2 + 1) % 6]);
  L.mesh('cyl', f, [-0.28, 1.09, 0], [0.055, 0.14, 0.055], base.black);
  L.mesh('cone', f, [-0.28, 1.31, 0], [0.085, 0.08, 0.085], mat('#c8d6d8', 0.1), quat.x(Math.PI));
  L.mesh('bowl', f, [0.62, 1.01, 0], [0.19, 0.06, 0.19], base.oak);
  [['#c9412f', -0.07, 0.03], ['#d98a26', 0.07, 0.05], ['#7da03a', 0.0, -0.07], ['#c9412f', 0.02, 0.09]].forEach(
    ([c, x, z], i) => L.ball(f, [0.62 + x, 1.06 + (i === 3 ? 0.03 : 0), z], 0.052, mat(c, 0.35))
  );
  plant(L, child(f, [1.25, 0.95, 0]), 2, 4, base.terracotta);
  for (let i = 0; i < 3; i++) mug(L, child(f, [0.12 + i * 0.11, 0.951, 0.08 - (i % 2) * 0.1], quat.y(i * 2)), [0, 0, 0], MUGS[i]);
}
export { MUGS, BOOKS, vadd };
