// The agents. Each one has a pose (a set of joint targets) that eases towards what it should be doing,
// so nobody ever snaps from one position to another. Arms and legs are solved from hand and foot targets.
import { quat, frame, child, norm, sub, cross, dot, scale, add, clamp, lerp, mix, HALF_PI, turn, rng } from '../gfx/math.js';
import { mat, lit, base, CLOTH, mug, MUGS } from './kit.js';

const SHELL = mat('#eceef1', 0.3),
  SHELL2 = mat('#c9ced6', 0.4),
  TROUSER = mat('#2f3646', 0.8, 0, CLOTH),
  SOLE = mat('#f4f4f2', 0.6),
  GLOVE = mat('#e2e5ea', 0.45),
  RIM = mat('#23262e', 0.4, 0.4);
const EYE = { working: '#7fe6ff', waiting: '#ffb23d', stopped: '#ff5a48', done: '#8ff0c0', asleep: '#6f8fc4', lead: '#ffd27a' };
export const MOODS = { calm: 0, happy: 1, focused: 2, asking: 3, asleep: 4, stopped: 5, pleased: 6 };

const REST = {
  hip: [0, 0.455, 0],
  body: [0, 0, 0],
  head: [0, 0, 0],
  lh: [-0.25, 0.46, 0.05],
  rh: [0.25, 0.46, 0.05],
  lf: [-0.095, 0.04, 0.02],
  rf: [0.095, 0.04, 0.02],
  swing: [0.3]
};
const pose = (o) => ({ ...REST, ...o });

// t: seconds, p: person. Returns joint targets in the person's own space, before scaling.
function target(p, t) {
  const u = t + p.seed,
    s = Math.sin,
    tap = (k) => Math.max(0, s(u * 11 + k * 2.3)) * 0.022,
    breathe = s(u * 1.6) * 0.006;
  const seat = { hip: [0, 0.545 + breathe * 0.5, 0], lf: [-0.11, 0.04, 0.3], rf: [0.11, 0.04, 0.33] };
  if (p.moving) {
    const w = p.walk,
      st = (k) => {
        const a = s(w + k);
        return [0.04 + Math.max(0, Math.cos(w + k)) * 0.085, a * 0.2];
      },
      l = st(0),
      r = st(Math.PI);
    return pose({
      hip: [0, 0.455 + Math.abs(Math.cos(w)) * 0.022, 0],
      body: [0.07, s(w) * 0.09, s(w) * 0.03],
      head: [0, 0.02, 0],
      lf: [-0.085, l[0], l[1]],
      rf: [0.085, r[0], r[1]],
      lh: [-0.25, 0.53 + Math.abs(l[1]) * 0.15, -l[1] * 0.95 + 0.05],
      rh: [0.25, 0.53 + Math.abs(r[1]) * 0.15, -r[1] * 0.95 + 0.05],
      swing: [0.25]
    });
  }
  switch (p.act) {
    case 'type':
    {
      const ph = (u * 0.11 + p.seed) % 1, glance = s(u * 0.31) * 0.14;
      if (ph > 0.86) return pose({
        ...seat,
        hip: [0, 0.545, -0.04],
        body: [-0.13, 0.05, 0],
        head: [glance + 0.12, -0.04, 0.06],
        lh: [-0.14, 0.86, 0.33],
        rh: [0.07, 1.14, 0.21],
        swing: [0.45]
      }); // leans back to think
      if (ph > 0.7) return pose({
        ...seat,
        body: [0.09, -0.04, 0],
        head: [glance, 0.12, 0],
        lh: [-0.13, 0.8 + tap(0), 0.42],
        rh: [0.215 + s(u * 2.1) * 0.02, 0.795, 0.42 + s(u * 1.4) * 0.025],
        swing: [0.32]
      }); // on the mouse
      return pose({
        ...seat,
        body: [0.1, glance * 0.2, 0],
        head: [glance, 0.13 + s(u * 0.7) * 0.03, 0],
        lh: [-0.13 + s(u * 3) * 0.018, 0.795 + tap(0), 0.425],
        rh: [0.05 + s(u * 2.6) * 0.022, 0.795 + tap(1.4), 0.425],
        swing: [0.32]
      });
    }
    case 'read':
    return pose({
      ...seat,
      hip: [0, 0.545, -0.02],
      body: [-0.03, 0, 0],
      head: [s(u * 0.9) * 0.09, 0.06 + s(u * 0.35) * 0.05, 0],
      lh: [-0.16, 0.8, 0.36],
      rh: [0.215, 0.795 + tap(0) * 0.3, 0.42],
      swing: [0.32]
    });
    case 'ask':
    {
      const k = s(u * 0.45) > -0.35 ? 1 : 0;
      return pose({
        body: [0.02, 0, s(u * 1.2) * 0.02],
        head: [s(u * 0.6) * 0.14, -0.08, 0.05 * s(u * 0.9)],
        lh: [-0.235, 0.62, 0.12],
        rh: k
          ? [0.31 + s(u * 7) * 0.075, 1.43, 0.12]
          : [0.13, 0.86, 0.23],
        swing: [0.55]
      });
    }
    case 'sleep':
    return pose({
      ...seat,
      body: [0.66 + breathe * 2, 0, 0],
      head: [0.55, 0.42, 0.35],
      lh: [0.12, 0.8, 0.44],
      rh: [-0.1, 0.81, 0.47],
      swing: [0.95]
    });
    case 'slump':
    return pose({
      ...seat,
      body: [0.15, 0, 0.04],
      head: [0.1, 0.52, 0.12],
      lh: [-0.13, 0.58, 0.2],
      rh: [0.13, 0.58, 0.2],
      swing: [0.3]
    });
    case 'proud':
    return pose({
      ...seat,
      hip: [0, 0.545, -0.05],
      body: [-0.12, 0, 0],
      head: [s(u * 0.5) * 0.25, -0.05, 0],
      lh: [-0.1, 0.82, 0.24],
      rh: [0.1, 0.84, 0.25],
      swing: [0.45]
    });
    case 'lounge':
    {
      const sip = clamp(s(u * 0.55) * 4 - 2.7, 0, 1);
      return pose({
        hip: [0, 0.5, -0.02],
        body: [-0.17, 0, 0],
        head: [s(u * 0.33) * 0.42, -0.02 + sip * 0.1, 0],
        lf: [-0.13, 0.04, 0.36],
        rf: [0.1, 0.04, 0.4],
        lh: [-0.2, 0.56, 0.2],
        rh: lerp3([0.2, 0.74, 0.24], [0.06, 1.05, 0.25], sip),
        swing: [0.35]
      });
    }
    case 'mug':
    {
      const sip = clamp(s(u * 0.55) * 4 - 2.7, 0, 1);
      return pose({
        body: [-0.02, s(u * 0.3) * 0.08, 0],
        head: [s(u * 0.42) * 0.38, sip * 0.05, 0],
        lh: [-0.23, 0.5, 0.06],
        rh: lerp3([0.17, 0.78, 0.25], [0.06, 1.02, 0.27], sip),
        swing: [0.3]
      });
    }
    case 'lead':
    {
      // at the desk: works, then looks up at the room
      const ph = (u * 0.07) % 1;
      if (ph > 0.55) return pose({
        ...seat,
        hip: [0, 0.545, -0.05],
        body: [-0.06, s(u * 0.4) * 0.12, 0],
        head: [s(u * 0.4) * 0.6, -0.04, 0],
        lh: [-0.13, 0.82, 0.33],
        rh: [0.13, 0.82, 0.33],
        swing: [0.45]
      });
      return pose({
        ...seat,
        body: [0.08, 0, 0],
        head: [s(u * 0.5) * 0.3, 0.1, 0],
        lh: [-0.12, 0.795 + tap(0), 0.42],
        rh: [0.06, 0.795 + tap(1), 0.42],
        swing: [0.32]
      });
    }
    case 'present':
    return pose({
      body: [0, -0.25, 0],
      head: [s(u * 0.7) * 0.35 - 0.1, -0.04, 0],
      lh: [-0.42 + s(u * 1.3) * 0.05, 0.98 + s(u * 1.9) * 0.07, 0.12],
      rh: [0.17, 0.74 + s(u * 1.6) * 0.04, 0.22],
      swing: [0.4]
    });
    case 'listen':
    return pose({
      body: [0, 0, 0],
      head: [s(u * 0.5) * 0.12, -0.08 + Math.max(0, s(u * 2.2)) * 0.06, 0],
      lh: [0.06, 0.76, 0.2],
      rh: [-0.04, 0.8, 0.22],
      swing: [0.5]
    });
    default:
    return pose({ head: [s(u * 0.5) * 0.3, 0, 0], body: [0, 0, s(u * 0.8) * 0.02] });
  }
}
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function bend(a, c, l1, l2, pole) {
  // where the elbow or knee goes
  const d = sub(c, a), len = Math.hypot(...d) || 1e-4, L = Math.min(len, (l1 + l2) * 0.998), dir = scale(d, 1 / len);
  const k = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1),
    h = Math.sqrt(Math.max(0, 1 - k * k)) * l1,
    side = norm(sub(pole, scale(dir, dot(pole, dir))));
  return { mid: add(add(a, scale(dir, k * l1)), scale(side, h)), end: add(a, scale(dir, L)) };
}
const curve = (a, m, c) => [0, 1, 2].map((i) => 1.62 * m[i] - 0.31 * (a[i] + c[i]));

export function look(color, seed) {
  const r = rng(seed), c = color, dark = mix(c, [0, 0, 0], 0.45);
  return {
    cloth: mat(c, 0.78, 0, CLOTH, 0.1),
    dark: mat(dark, 0.8, 0, CLOTH),
    shine: mat(c, 0.35),
    hat: Math.floor(r() * 8),
    cup: MUGS[Math.floor(r() * 6)],
    bag: r() > 0.62,
    vest: r() > 0.6
  };
}

export function drawPerson(L, p, t, dt) {
  const T = target(p, t);
  if (!p.pose) p.pose = structuredClone(T);
  const k = 1 - Math.exp(-dt * (p.moving ? 16 : 7.5));
  for (const j in T) for (let i = 0; i < T[j].length; i++) p.pose[j][i] = lerp(p.pose[j][i], T[j][i], k);
  const J = p.pose, S = p.look, f = frame(p.x, p.y || 0, p.z, p.yaw, p.s), lead = p.state === 'lead';
  const qb = quat.mul(quat.y(J.body[1]), quat.mul(quat.z(-J.body[2]), quat.x(J.body[0]))),
    B = child(f, J.hip, qb),
    at = (v) => add(J.hip, quat.rot(qb, v));

  for (const [s, foot] of [[-1, J.lf], [1, J.rf]]) {
    // legs and shoes
    const hip = add(J.hip, [s * 0.088, -0.02, 0]),
      a = [foot[0], foot[1] + 0.055, foot[2] - 0.025],
      { mid, end } = bend(hip, a, 0.235, 0.225, [s * 0.1, 0.12, 1]);
    L.tube(f, hip, curve(hip, mid, end), end, 0.078, 0.066, 0.05, TROUSER);
    const pitch = clamp((foot[1] - 0.04) * 4, 0, 0.6),
      g = child(f, [end[0], end[1] - 0.05, end[2] + 0.03], quat.mul(quat.y(s * 0.12), quat.x(pitch)));
    L.soft(g, [0, 0.014, 0.022], [0.056, 0.042, 0.096], S.shine, 0.052, 0.038);
    L.soft(g, [0, -0.026, 0.024], [0.06, 0.014, 0.102], SOLE, 0.055, 0.012);
  }
  L.soft(B, [0, 0.0, 0], [0.148, 0.085, 0.118], TROUSER, 0.11, 0.07);
  L.soft(B, [0, 0.225, 0], [0.172, 0.222, 0.132], { ...S.cloth, p: 0.1 }, 0.125, 0.13);
  L.mesh('ring', B, [0, 0.055, 0], [0.171, 0.022, 0.134], S.dark);
  L.mesh('ring', B, [0, 0.43, 0.004], [0.108, 0.03, 0.1], S.dark);
  L.box(B, [0, 0.235, 0.1325], [0.0045, 0.165, 0.003], S.dark, 0.002);
  if (S.vest) for (const s of [-1, 1]) L.soft(B, [s * 0.09, 0.13, 0.122], [0.045, 0.036, 0.013], S.dark, 0.012, 0.012);
  L.tube(B, [-0.075, 0.42, 0.08], [0, 0.33, 0.17], [0.062, 0.29, 0.142], 0.004, 0.004, 0.004, S.dark, true);
  L.box(B, [0.07, 0.252, 0.136], [0.029, 0.037, 0.006], SHELL, 0.006);
  L.box(B, [0.07, 0.262, 0.1425], [0.018, 0.013, 0.002], lit(EYE[p.state] || EYE.working, 1.6), 0.002);
  if (S.bag && !p.seated) {
    L.soft(B, [0, 0.24, -0.19], [0.125, 0.17, 0.075], S.dark, 0.06);
    L.soft(B, [0, 0.17, -0.262], [0.09, 0.075, 0.022], S.shine, 0.02, 0.03);
    for (const s of [-1, 1]) L.tube(
      B,
      [s * 0.11, 0.4, -0.12],
      [s * 0.15, 0.42, 0.14],
      [s * 0.125, 0.12, 0.1],
      0.014,
      0.014,
      0.014,
      S.dark,
      true
    );
  }

  for (const [s, hand] of [[-1, J.lh], [1, J.rh]]) {
    // arms and hands
    const sh = at([s * 0.178, 0.37, 0]),
      pole = quat.rot(qb, [s * J.swing[0], -0.7, -0.55]),
      { mid, end } = bend(sh, hand, 0.225, 0.225, pole);
    L.tube(f, sh, curve(sh, mid, end), end, 0.066, 0.055, 0.045, S.cloth);
    const dir = norm(sub(end, mid)), wrist = add(end, scale(dir, 0.012)), palm = add(end, scale(dir, 0.055));
    L.tube(f, add(end, scale(dir, -0.012)), wrist, add(end, scale(dir, 0.02)), 0.05, 0.051, 0.05, S.dark, true);
    L.ball(f, palm, 0.05, GLOVE);
    L.tube(
      f,
      palm,
      add(palm, [-s * 0.03, 0.02, 0.012]),
      add(palm, add(scale(dir, 0.03), [-s * 0.046, 0.024, 0.01])),
      0.021,
      0.02,
      0.018,
      GLOVE,
      true
    );
    L.tube(
      f,
      palm,
      add(palm, scale(dir, 0.03)),
      add(palm, add(scale(dir, 0.05), [0, -0.012, 0])),
      0.041,
      0.037,
      0.03,
      GLOVE,
      true
    );
    if (s > 0 && (p.act === 'lounge' || p.act === 'mug') && !p.moving) mug(
      L,
      {
        p: child(f, add(palm, [-0.01, -0.03, 0.055])).p,
        q: quat.mul(quat.y(p.yaw - 0.6), quat.x(-(J.head[1] > 0.03 ? 0.35 : 0))),
        s: p.s
      },
      [0, 0, 0],
      S.cup
    );
  }

  L.tube(B, [0, 0.42, 0], [0, 0.46, 0], [0, 0.5, 0.005], 0.055, 0.052, 0.055, RIM, true);
  const H = child(B, [0, 0.655, 0.012], quat.mul(quat.y(J.head[0]), quat.mul(
    quat.x(J.head[1] - J.body[0] * 0.55),
    quat.z(J.head[2])
  ))),
    hood = lead
    ? mat('#fbf3e2', 0.28)
    : SHELL;
  L.soft(H, [0, 0, 0], [0.235, 0.195, 0.21], hood, 0.17, 0.165);
  L.soft(H, [0, -0.012, 0.106], [0.2, 0.138, 0.128], RIM, 0.115, 0.115);
  const state = p.state,
    mood = state === 'lead'
    ? (Math.sin((t + p.seed) * 0.21) > 0.82 ? 1 : 0) : p.moving
    ? 0
    : p.mood
    ?? 0,
    bl = (t * 0.31 + p.seed) % 1,
    open = bl > 0.965
    ? Math.abs((bl - 0.9825) / 0.0175)
    : 1;
  L.soft(
    H,
    [0, -0.012, 0.118],
    [0.185, 0.123, 0.13],
    mat(EYE[state] || EYE.working, 0.07, 0, 3, mood + clamp(open, 0.05, 0.97), clamp(
      J.head[0] * 1.4 + Math.sin(t * 0.7 + p.seed) * 0.35,
      -1,
      1
    )),
    0.108,
    0.108
  );
  for (const s of [-1, 1]) {
    L.mesh('cyl', H, [s * 0.236, -0.005, -0.005], [0.066, 0.022, 0.066], S.shine, quat.z(HALF_PI));
    L.mesh(
      'ring',
      H,
      [s * 0.254, -0.005, -0.005],
      [0.05, 0.008, 0.05],
      lit(EYE[state] || EYE.working, state === 'asleep' ? 0.35 : 1.8),
      quat.z(HALF_PI)
    );
    L.mesh('cyl', H, [s * 0.256, -0.005, -0.005], [0.034, 0.01, 0.034], SHELL2, quat.z(HALF_PI));
  }
  hat(L, H, S, p, t, lead);
}

function hat(L, H, S, p, t, lead) {
  if (lead) {
    L.tube(H, [0, 0.18, -0.04], [0, 0.3, -0.05], [0, 0.34, -0.03], 0.01, 0.008, 0.007, RIM, true);
    L.ball(H, [0, 0.36, -0.03], 0.034, lit(p.signal || EYE.lead, 2.2 + Math.sin(t * 3) * 0.6));
    L.soft(H, [0, 0.182, 0], [0.034, 0.022, 0.15], S.shine, 0.03, 0.02);
    return;
  }
  const h = S.hat;
  if (h === 0) {
    L.tube(H, [-0.25, 0.02, -0.01], [0, 0.46, -0.01], [0.25, 0.02, -0.01], 0.019, 0.022, 0.019, RIM);
    for (const s of [-1, 1]) L.soft(H, [s * 0.262, -0.005, -0.005], [0.036, 0.082, 0.072], S.dark, 0.034, 0.07);
  } // headphones
  else if (h === 1) {
    L.mesh('dome', H, [0, 0.128, -0.018], [0.232, 0.13, 0.226], S.cloth);
    L.soft(H, [0, 0.098, 0.235], [0.135, 0.011, 0.1], S.cloth, 0.095, 0.01, quat.x(0.2));
    L.ball(H, [0, 0.262, -0.018], 0.018, S.dark);
  } // cap
  else if (h === 2) {
    L.mesh('dome', H, [0, 0.15, -0.02], [0.226, 0.15, 0.216], S.cloth);
    L.mesh('ring', H, [0, 0.08, -0.016], [0.246, 0.034, 0.232], S.dark);
    L.ball(H, [0, 0.315, -0.02], 0.045, S.dark);
  } // beanie
  else if (h === 3) {
    L.tube(H, [0.1, 0.17, -0.06], [0.11, 0.26, -0.08], [0.15, 0.32, -0.08], 0.009, 0.007, 0.006, RIM, true);
    L.ball(H, [0.153, 0.332, -0.08], 0.021, S.shine);
  } // antenna
  else if (h === 4) for (let i = 0; i < 4; i++) L.soft(
    H,
    [0, 0.2 - Math.abs(i - 1.2) * 0.012, 0.09 - i * 0.075],
    [0.018, 0.052 - Math.abs(i - 1) * 0.008, 0.034],
    S.shine,
    0.018,
    0.04,
    quat.x(-0.25 - i * 0.18)
  ); // crest
  else if (h === 5) {
    L.soft(H, [0, 0.187, 0], [0.05, 0.016, 0.155], S.shine, 0.045, 0.014);
    L.soft(H, [0, 0.198, 0], [0.018, 0.012, 0.14], S.dark, 0.016, 0.01);
  } // racing stripe
  else if (h === 6) for (const s of [-1, 1]) L.mesh(
    'cone',
    H,
    [s * 0.14, 0.215, -0.02],
    [0.058, 0.066, 0.042],
    S.shine,
    quat.z(-s * 0.32)
  ); // ears
  else {
    L.mesh('ring', H, [0, 0.118, 0.004], [0.232, 0.02, 0.216], S.cloth);
    L.tube(H, [0.03, 0.12, -0.21], [0.05, 0.08, -0.3], [0.1, 0.0, -0.27], 0.02, 0.016, 0.01, S.cloth, true);
  } // headband
}

export function walk(p, dt) {
  if (!p.path.length) {
    p.yaw = turn(p.yaw, p.target.yaw, Math.min(1, dt * 6));
    p.moving = false;
    return;
  }
  let left = dt * 1.95 * p.s;
  p.moving = true;
  p.walk = (p.walk || 0) + dt * 8.6;
  while (left > 0 && p.path.length) {
    const [x, z] = p.path[0], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > 0.02) p.yaw = turn(p.yaw, Math.atan2(dx, dz), Math.min(1, dt * 8));
    if (d <= left) { p.x = x; p.z = z; p.path.shift(); left -= d; } else { p.x += dx / d * left; p.z += dz / d * left; left = 0; }
  }
}
