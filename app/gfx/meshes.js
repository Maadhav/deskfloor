// Every shape in the office. Three kinds of vertex data, matched in shaders.js:
//   round  a block whose corner radius survives any size
//   solid  ordinary geometry in a -1..1 box, scaled per instance
//   tube   a bendy capsule through three points (arms, legs, cables, stems)
import { TAU, HALF_PI, norm, cross, sub } from './math.js';

const pack = (kind, v, idx) => ({
  kind,
  v: new Float32Array(v),
  idx: v.length / 6 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)
});
const grid = (rows, cols, idx, wrap = false, base = 0) => {
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < (wrap ? cols : cols - 1); c++) {
    const a = base + r * cols + c, b = base + r * cols + ((c + 1) % cols);
    idx.push(a, b, a + cols, b, b + cols, a + cols);
  }
};

function round(n) {
  const v = [], idx = [], cols = 4 * (n + 1), rows = 2 * (n + 1);
  for (let r = 0; r < rows; r++) {
    const top = r <= n, k = top ? r : r - n - 1, lat = top ? HALF_PI * (1 - k / n) : -HALF_PI * (k / n);
    for (let c = 0; c < cols; c++) {
      const quad = Math.floor(c / (n + 1)), a = (quad + (c % (n + 1)) / n) * HALF_PI;
      v.push(
        quad === 0
          || quad === 3
          ? 1
          : -1,
        top
          ? 1
          : -1,
        quad < 2
          ? 1
          : -1,
        Math.cos(lat) * Math.cos(a),
        Math.sin(lat),
        Math.cos(lat) * Math.sin(a)
      );
    }
  }
  grid(rows, cols, idx, true);
  for (const row of [0, rows - 1]) {
    const p = [0, 1, 2, 3].map((q) => row * cols + q * (n + 1));
    idx.push(p[0], p[1], p[2], p[0], p[2], p[3]);
  }
  return pack('round', v, idx);
}

function tube(rings, seg, caps) {
  const v = [], idx = [], rows = [];
  for (let k = 0; k <= caps; k++) rows.push([0, -Math.cos(HALF_PI * k / caps), Math.sin(HALF_PI * k / caps)]);
  for (let k = 1; k < rings; k++) rows.push([k / rings, 0, 1]);
  for (let k = 0; k <= caps; k++) rows.push([1, Math.sin(HALF_PI * k / caps), Math.cos(HALF_PI * k / caps)]);
  for (const [t, along, out] of rows) for (let c = 0; c < seg; c++) v.push(
    t,
    along,
    out,
    Math.cos(c / seg * TAU),
    Math.sin(c / seg * TAU),
    0
  );
  grid(rows.length, seg, idx, true);
  return pack('tube', v, idx);
}

// profile: [radius, height] from bottom to top; a third value of 1 marks a hard edge
function lathe(profile, seg) {
  const v = [], idx = [], rows = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0, hard0] = profile[i], [r1, y1, hard1] = profile[i + 1];
    const face = norm([y1 - y0, r0 - r1, 0]);
    const at = (j, own) => {
      const p = profile[j];
      if (p[2]) return own;
      const n = [0, 0, 0];
      for (const k of [j - 1, j]) if (profile[k] && profile[k + 1]) {
        const f = norm([profile[k + 1][1] - profile[k][1], profile[k][0] - profile[k + 1][0], 0]);
        n[0] += f[0];
        n[1] += f[1];
      }
      return norm(n);
    };
    rows.push([[r0, y0, at(i, face)], [r1, y1, at(i + 1, face)]]);
  }
  for (const pair of rows) {
    const base = v.length / 6;
    for (const [r, y, n] of pair) for (let c = 0; c < seg; c++) {
      const a = c / seg * TAU, x = Math.cos(a), z = Math.sin(a);
      v.push(r * x, y, r * z, n[0] * x, n[1], n[0] * z);
    }
    grid(2, seg, idx, true, base);
  }
  return pack('solid', v, idx);
}

function surface(rows, cols, at, thick = 0) {
  const v = [], idx = [], P = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) P.push(at(r / (rows - 1), c / (cols - 1)));
  const N = P.map((_, i) => {
    const r = Math.floor(i / cols),
      c = i % cols,
      g = (rr, cc) => P[Math.min(rows - 1, Math.max(0, rr)) * cols + Math.min(cols - 1, Math.max(0, cc))];
    return norm(cross(sub(g(r + 1, c), g(r - 1, c)), sub(g(r, c + 1), g(r, c - 1))));
  });
  if (!thick) {
    P.forEach((p, i) => v.push(...p, ...N[i]));
    grid(rows, cols, idx);
    return pack('solid', v, idx);
  }
  for (const s of [1, -1]) {
    const base = v.length / 6;
    P.forEach((p, i) => v.push(...p.map((x, k) => x + N[i][k] * thick * s), ...N[i].map((x) => x * s)));
    grid(rows, cols, idx, false, base);
  }
  const edge = [];
  for (let c = 0; c < cols; c++) edge.push(c);
  for (let r = 1; r < rows; r++) edge.push(r * cols + cols - 1);
  for (let c = cols - 2; c >= 0; c--) edge.push((rows - 1) * cols + c);
  for (let r = rows - 2; r > 0; r--) edge.push(r * cols);
  const base = v.length / 6, mid = P.reduce((a, p) => a.map((x, k) => x + p[k] / P.length), [0, 0, 0]);
  edge.forEach((i) => {
    const o = norm(sub(P[i], mid));
    for (const s of [1, -1]) v.push(...P[i].map((x, k) => x + N[i][k] * thick * s), ...o);
  });
  edge.forEach((_, i) => {
    const a = base + i * 2, b = base + ((i + 1) % edge.length) * 2;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  });
  return pack('solid', v, idx);
}

function foliage(detail, seed) {
  const rows = detail, cols = detail * 2, v = [], idx = [], P = [];
  const bump = (x, y, z) => 1 + 0.13 * Math.sin(x * 5.1 + seed) * Math.sin(y * 4.7 + seed * 2) * Math.sin(
    z * 5.3 + seed * 3
  ) + 0.09 * Math.sin(x * 11 + z * 7 + seed) * Math.cos(y * 9.5);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const a = r / (rows - 1) * Math.PI,
      b = c / cols * TAU,
      d = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)],
      k = bump(...d) * 0.88;
    P.push(d.map((x) => x * k));
  }
  P.forEach((p, i) => {
    const r = Math.floor(i / cols),
      c = i % cols,
      g = (rr, cc) => P[Math.min(rows - 1, Math.max(0, rr)) * cols + (cc + cols) % cols];
    const n = r === 0 || r === rows - 1 ? p : cross(sub(g(r, c + 1), g(r, c - 1)), sub(g(r + 1, c), g(r - 1, c)));
    v.push(...p, ...norm(n));
  });
  grid(rows, cols, idx, true);
  return pack('solid', v, idx);
}

const B = 0.05;
export const MESHES = {
  box: round(2),
  soft: round(5),
  tube: tube(12, 12, 3),
  wire: tube(8, 6, 1),
  cyl: lathe([[0, -1, 1], [1 - B, -1], [1, -1 + B * 1.4], [1, 1 - B * 1.4], [1 - B, 1], [0, 1, 1]], 28),
  cone: lathe([[0, -1, 1], [1, -1, 1], [0.02, 1, 1], [0, 1, 1]], 24),
  shade: lathe(
    [[1, -1], [0.98, -0.94], [0.52, 0.86], [0.44, 1], [0.4, 0.97], [0.47, 0.82], [0.93, -0.92], [1, -1]],
    28
  ),
  dome: lathe(
    [
      [1, -1],
      [0.98, -0.6],
      [0.86, -0.05],
      [0.62, 0.48],
      [0.3, 0.86],
      [0.06, 1],
      [0.05, 0.94],
      [0.28, 0.8],
      [0.58, 0.43],
      [0.81, -0.08],
      [0.93, -0.6],
      [1, -1]
    ],
    32
  ),
  mug: lathe(
    [[0, -1, 1], [0.84, -1], [0.93, -0.9], [1, 0.92], [0.97, 1], [0.9, 0.96], [0.84, -0.6], [0, -0.66, 1]],
    24
  ),
  pot: lathe(
    [[0, -1, 1], [0.62, -1], [0.7, -0.93], [0.98, 0.86], [1, 1], [0.9, 1], [0.86, 0.72], [0, 0.7, 1]],
    28
  ),
  bowl: lathe(
    [[0, -1, 1], [0.4, -1], [0.72, -0.55], [0.95, 0.3], [1, 1], [0.93, 0.96], [0.66, -0.35], [0, -0.7, 1]],
    28
  ),
  ring: lathe(
    Array.from({ length: 13 }, (_, i) => { const a = -i / 12 * TAU; return [0.86 + 0.14 * Math.cos(a), Math.sin(a)]; }),
    36
  ),
  disc: lathe([[0, 0, 1], [1, 0, 1]], 40),
  leaf: surface(9, 5, (t, u) => {
    const w = Math.sin(Math.min(1, t * 1.04) * Math.PI) ** 0.75 * (1 - t * 0.25) * 0.97 + 0.03, x = (u - 0.5) * 2;
    return [x * w, t * 2 - 1 - 0.1 * x * x * w, -(t * t) * 0.9 + Math.abs(x) * w * 0.28];
  }),
  shell: surface(
    9,
    9,
    (t, u) => {
      const y = t * 2 - 1, x = (u - 0.5) * 2, w = 1 - 0.18 * Math.max(0, y) ** 2 - 0.1 * Math.max(0, -y) ** 3;
      return [x * w, y, x * x * 0.62 + 0.14 * y * y - 0.3];
    },
    0.075
  ),
  bush: foliage(13, 1.7),
  bush2: foliage(13, 4.1),
};
