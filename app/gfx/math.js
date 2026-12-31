// Vectors, quaternions and matrices. Plain arrays, column-major matrices.
export const TAU = Math.PI * 2, HALF_PI = Math.PI / 2;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const turn = (a, b, t) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
};

export const quat = {
  id: () => [0, 0, 0, 1],
  x: (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)],
  y: (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
  z: (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)],
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ],
  rot: (q, v) => {
    const x = q[0], y = q[1], z = q[2], w = q[3], a = v[0], b = v[1], c = v[2];
    const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
    return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
  },
};

// A frame is a position, a rotation and a uniform size. Parts are placed relative to one.
export const frame = (x, y, z, yaw = 0, s = 1) => ({ p: [x, y, z], q: quat.y(yaw), s });
export const child = (f, c, q = null) => ({ p: point(f, c), q: q ? quat.mul(f.q, q) : f.q, s: f.s });
export const point = (f, c) => {
  const s = f.s, p = quat.rot(f.q, [c[0] * s, c[1] * s, c[2] * s]);
  return [f.p[0] + p[0], f.p[1] + p[1], f.p[2] + p[2]];
};

export function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[
    c * 4 + 1
  ] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
export function lookAt(eye, at) {
  const f = norm(sub(at, eye)), s = norm(cross(f, Math.abs(f[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0])), u = cross(s, f);
  return {
    m: new Float32Array([
      s[0],
      u[0],
      -f[0],
      0,
      s[1],
      u[1],
      -f[1],
      0,
      s[2],
      u[2],
      -f[2],
      0,
      -dot(s, eye),
      -dot(u, eye),
      dot(f, eye),
      1
    ]),
    f,
    s,
    u
  };
}
export function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  return new Float32Array([
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + near) / (near - far),
    -1,
    0,
    0,
    (2 * far * near) / (near - far),
    0
  ]);
}
export const ortho = (r, t, near, far) => new Float32Array([
  1 / r,
  0,
  0,
  0,
  0,
  1 / t,
  0,
  0,
  0,
  0,
  -2 / (far - near),
  0,
  0,
  0,
  -(far + near) / (far - near),
  1
]);

export const hex = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
};
export const rng = (seed) => {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
};
export const hashOf = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
