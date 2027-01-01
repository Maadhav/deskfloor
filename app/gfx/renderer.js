// Draws a scene in passes: sun shadows, depth, ambient shading, floor reflection, lit HDR scene, lens and film look.
import { MESHES } from './meshes.js';
import * as S from './shaders.js';
import { quat, point, mul4, lookAt, perspective, ortho, norm, sub, scale } from './math.js';

const STRIDE = 20, KINDS = { round: 0, solid: 1, tube: 2 };

class Batch {
  constructor() {
    this.data = new Float32Array(64 * STRIDE);
    this.count = 0;
    this.dirty = true;
  }
  next() {
    if ((this.count + 1) * STRIDE > this.data.length) {
      const d = new Float32Array(this.data.length * 2);
      d.set(this.data);
      this.data = d;
    }
    this.dirty = true;
    return this.count++ * STRIDE;
  }
}

// A layer is a list of parts grouped by shape. m: {c, rough, metal, glow, mat, p}
export class Layer {
  constructor() { this.batches = new Map(); this.move = null; } // move: where this part of the building stands
  clear() {
    for (const b of this.batches.values()) { b.count = 0; b.dirty = true; }
    return this;
  }
  batch(shape) {
    let b = this.batches.get(shape);
    if (!b) this.batches.set(shape, b = new Batch());
    return b;
  }
  put(shape, f, c, h, m, q, r = 0, ry = r) {
    const b = this.batch(shape),
      i = b.next(),
      d = b.data,
      s = f.s,
      p = point(f, c),
      o = q
      ? quat.mul(f.q, q)
      : f.q;
    const m0 = this.move;
    if (m0) { p[0] += m0[0]; p[1] += m0[1]; p[2] += m0[2]; }
    d[i] = p[0];
    d[i + 1] = p[1];
    d[i + 2] = p[2];
    d[i + 3] = Math.min(r, h[0], h[2]) * s;
    d[i + 4] = h[0] * s;
    d[i + 5] = h[1] * s;
    d[i + 6] = h[2] * s;
    d[i + 7] = Math.min(ry, h[1]) * s;
    d[i + 8] = o[0];
    d[i + 9] = o[1];
    d[i + 10] = o[2];
    d[i + 11] = o[3];
    this.paint(d, i, m);
  }
  paint(d, i, m) {
    d[i + 12] = m.c[0];
    d[i + 13] = m.c[1];
    d[i + 14] = m.c[2];
    d[i + 15] = m.glow ?? 0;
    d[i + 16] = m.rough ?? 0.6;
    d[i + 17] = m.metal ?? 0;
    d[i + 18] = m.mat ?? 0;
    d[i + 19] = m.p ?? 0;
  }
  box(f, c, h, m, r = 0.012, ry = r, q) {
    if (this.move && h[0] > 60) return;
    this.put('box', f, c, h, m, q, r, ry);
  } // small or hard-edged blocks
  soft(f, c, h, m, r = 0.05, ry = r, q) { this.put('soft', f, c, h, m, q, r, ry); } // rounded forms seen up close
  ball(f, c, r, m) { this.put('soft', f, c, [r, r, r], m, null, r, r); }
  mesh(shape, f, c, h, m, q) { this.put(shape, f, c, h, m, q); }
  tube(f, a, b, c, ra, rb, rc, m, thin) {
    // a bendy capsule through three points
    const t = this.batch(thin ? 'wire' : 'tube'),
      i = t.next(),
      d = t.data,
      s = f.s,
      A = point(f, a),
      B = point(f, b),
      C = point(f, c);
    if (this.move) for (const p of [A, B, C]) for (let k = 0; k < 3; k++) p[k] += this.move[k];
    d[i] = A[0];
    d[i + 1] = A[1];
    d[i + 2] = A[2];
    d[i + 3] = ra * s;
    d[i + 4] = B[0];
    d[i + 5] = B[1];
    d[i + 6] = B[2];
    d[i + 7] = rb * s;
    d[i + 8] = C[0];
    d[i + 9] = C[1];
    d[i + 10] = C[2];
    d[i + 11] = rc * s;
    this.paint(d, i, m);
  }
  rod(f, a, b, r, m, thin = true) {
    this.tube(f, a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b, r, r, r, m, thin);
  }
}

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  const compile = (vs, fs, name) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(p, i).name.replace('[0]', '');
      u[n] = gl.getUniformLocation(p, n);
    }
    return { p, u, use() { gl.useProgram(p); return u; } };
  };
  const prog = {
    main: compile(S.mainVS, S.mainFS, 'main'),
    depth: compile(S.depthVS, S.depthFS, 'depth'),
    pre: compile(S.preVS, S.preFS, 'pre'),
    sky: compile(S.farVS, S.skyFS, 'sky'),
    ao: compile(S.fullVS, S.aoFS, 'ao'),
    blur: compile(S.fullVS, S.blurFS, 'blur'),
    down: compile(S.fullVS, S.downFS, 'down'),
    up: compile(S.fullVS, S.upFS, 'up'),
    lens: compile(S.fullVS, S.lensFS, 'lens'),
    post: compile(S.fullVS, S.postFS, 'post'),
    panel: compile(S.panelVS, S.panelFS, 'panel'),
  };

  // shapes
  const shapes = Object.fromEntries(Object.entries(MESHES).map(([name, m]) => {
    const vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    return [name, {
      vb,
      ib,
      n: m.idx.length,
      type: m.idx instanceof Uint32Array
        ? gl.UNSIGNED_INT
        : gl.UNSIGNED_SHORT,
      kind: KINDS[m.kind]
    }];
  }));
  const bound = new WeakMap(), blank = gl.createVertexArray();
  const drawLayers = (layers, u) => {
    for (const layer of layers) for (const [shape, b] of layer.batches) {
      if (!b.count) continue;
      const g = shapes[shape];
      let v = bound.get(b);
      if (!v) {
        v = { vao: gl.createVertexArray(), buf: gl.createBuffer(), size: 0 };
        bound.set(b, v);
        gl.bindVertexArray(v.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.vb);
        for (const [loc, off] of [[0, 0], [1, 12]]) {
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, off);
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib);
        gl.bindBuffer(gl.ARRAY_BUFFER, v.buf);
        for (let k = 0; k < 5; k++) {
          gl.enableVertexAttribArray(2 + k);
          gl.vertexAttribPointer(2 + k, 4, gl.FLOAT, false, STRIDE * 4, k * 16);
          gl.vertexAttribDivisor(2 + k, 1);
        }
      }
      gl.bindVertexArray(v.vao);
      if (b.dirty) {
        gl.bindBuffer(gl.ARRAY_BUFFER, v.buf);
        if (v.size < b.data.length) {
          gl.bufferData(gl.ARRAY_BUFFER, b.data.byteLength, gl.DYNAMIC_DRAW);
          v.size = b.data.length;
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, b.data, 0, b.count * STRIDE);
        b.dirty = false;
      }
      gl.uniform1i(u.uKind, g.kind);
      gl.drawElementsInstanced(gl.TRIANGLES, g.n, g.type, 0, b.count);
    }
    gl.bindVertexArray(null);
  };

  // render targets
  const texture = (w, h, fmt, filter = gl.LINEAR, levels = 1) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (w, h, fmt, depth, filter, levels) => {
    const fb = gl.createFramebuffer(), tex = texture(w, h, fmt, filter, levels);
    let rb = null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    return { fb, tex, rb, w, h };
  };
  const drop = (t) => {
    if (!t) return;
    gl.deleteFramebuffer(t.fb);
    if (t.tex) gl.deleteTexture(t.tex);
    for (const r of [t.rb, t.crb]) if (r) gl.deleteRenderbuffer(r);
  };
  const into = (t) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height);
  };
  const bind = (unit, tex, loc, sampler = null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindSampler(unit, sampler);
    gl.uniform1i(loc, unit);
  };
  const tri = () => {
    gl.bindVertexArray(blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  };

  const SH = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)),
    shadow = { fb: gl.createFramebuffer(), tex: texture(SH, SH, gl.DEPTH_COMPONENT24, gl.NEAREST), w: SH, h: SH };
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow.tex, 0);
  gl.drawBuffers([gl.NONE]);
  const compare = gl.createSampler();
  for (const [k, v] of [
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
  ]) gl.samplerParameteri(compare, k, v);
  const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)?.[0] || 0);

  // The full picture and the smaller one drawn while something moves each keep their targets, so going from one to the other makes nothing new.
  let T = null, kept = false, shaded = '';
  const sets = [];
  const resize = (w, h, detail) => {
    if (T && T.w === w && T.h === h && T.detail === detail) return;
    kept = false;
    const i = sets.findIndex((s) => s.w === w && s.h === h && s.detail === detail);
    if (i >= 0) { sets.push(T = sets.splice(i, 1)[0]); return; }
    if (sets.length > 1) {
      const o = sets.shift();
      [o.pre, o.ao, o.ao1, o.ao2, o.hdr, o.lens, o.refl, o.ms, ...o.bloom].forEach(drop);
    }
    const half = [Math.max(2, w >> 1), Math.max(2, h >> 1)], bloom = [];
    for (let k = 1; k <= 6 && Math.min(w, h) >> k > 4; k++) bloom.push(target(w >> k, h >> k, gl.R11F_G11F_B10F));
    const ms = { fb: gl.createFramebuffer(), crb: gl.createRenderbuffer(), rb: gl.createRenderbuffer(), w, h };
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb);
    for (const [rb, fmt, at] of [[ms.crb, gl.RGBA16F, gl.COLOR_ATTACHMENT0], [ms.rb, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, rb);
    }
    T = {
      w,
      h,
      detail,
      bloom,
      ms,
      pre: target(w, h, gl.RGBA16F, true, gl.NEAREST),
      ao: target(w, h, gl.R8),
      ao1: target(...half, gl.R8),
      ao2: target(...half, gl.R8),
      hdr: target(w, h, gl.RGBA16F),
      lens: target(w, h, gl.RGBA16F),
      refl: target(...half, gl.RGBA16F, true, gl.LINEAR, Math.floor(Math.log2(Math.max(...half))) + 1)
    };
    sets.push(T);
  };

  const pics = new Map(), none = texture(1, 1, gl.RGBA8);
  let VP = new Float32Array(16), css = [1, 1];

  const skyUniforms = (u, L, time) => {
    gl.uniform3fv(u.uZen, L.zen);
    gl.uniform3fv(u.uHor, L.hor);
    gl.uniform3fv(u.uGnd, L.gnd);
    gl.uniform3fv(u.uSunDir, L.sunDir);
    gl.uniform3fv(u.uSunCol, L.sun);
    gl.uniform1i(u.uSkyKind, L.sky);
    gl.uniform1f(u.uTime, time);
  };
  const world = (scene, L, cam, vp, sunM, res, pass) => {
    const u = prog.main.use();
    skyUniforms(u, L, scene.time);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniformMatrix4fv(u.uSunM, false, sunM);
    gl.uniform3fv(u.uEye, cam.eye);
    gl.uniform2f(u.uRes, ...res);
    gl.uniform1i(u.uPass, pass);
    gl.uniform1f(u.uSoft, L.soft);
    gl.uniform1f(u.uReflect, scene.detail === 'light' || scene.stacked ? 0 : L.reflect);
    gl.uniform1f(u.uReflRough, L.reflectBlur);
    gl.uniform1f(u.uAmb, 1);
    gl.uniform1f(u.uZoom, Math.tan(scene.fov / 2) / 0.213 * (scene.stacked ? 0.35 : 1));
    gl.uniform1f(u.uFogNear, L.fog?.[0] ?? 0);
    gl.uniform1f(u.uFogFar, L.fog?.[1] ?? 0);
    gl.uniform3fv(u.uGlowCol, L.softbox);
    gl.uniform3fv(u.uSkyDif, L.ambUp);
    gl.uniform3fv(u.uGndDif, L.ambDown);
    gl.uniform3fv(u.uRoom, L.room);
    const lamps = scene.lamps.slice(0, 26);
    gl.uniform1i(u.uLamps, lamps.length);
    if (lamps.length) {
      gl.uniform4fv(u.uLampP, new Float32Array(lamps.flatMap((l) => [...l.p, l.r])));
      gl.uniform3fv(u.uLampC, new Float32Array(lamps.flatMap((l) => l.c)));
    }
    bind(0, shadow.tex, u.uShadow, compare);
    bind(1, shadow.tex, u.uShadowRaw);
    bind(2, T.ao.tex, u.uAO);
    bind(3, pass === 1 ? T.ao.tex : T.refl.tex, u.uRefl);
    bind(4, pics.get('names') || none, u.uNames);
    gl.uniform1f(u.uNameRows, scene.names || 1);
    gl.uniform1f(u.uNameGlow, L.nameGlow ?? 0.8);
    return u;
  };
  const drawPanels = (scene, vp, pass) => {
    if (!scene.panels.length) return;
    const u = prog.panel.use();
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform1i(u.uPass, pass);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(blank);
    for (const p of scene.panels) {
      const t = pics.get(p.pic);
      if (!t) continue;
      bind(0, t, u.uTex);
      gl.uniform3fv(u.uAt, p.at);
      gl.uniform3fv(u.uX, p.x);
      gl.uniform3fv(u.uY, p.y);
      gl.uniform4f(u.uUV, ...(p.uv || [0, 0, 1, 1]));
      gl.uniform1f(u.uGain, p.gain ?? 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
  const drawSky = (scene, L, cam, tan, mirrored) => {
    const u = prog.sky.use(), m = mirrored ? -1 : 1;
    skyUniforms(u, L, scene.time);
    gl.uniform3fv(u.uRight, cam.s);
    gl.uniform3f(u.uUp, cam.u[0], cam.u[1] * m, cam.u[2]);
    gl.uniform3f(u.uFwd, cam.f[0], cam.f[1] * m, cam.f[2]);
    gl.uniform2f(u.uTan, ...tan);
    gl.uniform1i(u.uFine, mirrored ? 0 : 1);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    tri();
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
  };

  return {
    maxDetail: samples > 0,
    setPicture(name, source) {
      let t = pics.get(name);
      if (!t) pics.set(name, t = gl.createTexture());
      gl.activeTexture(gl.TEXTURE0);
      gl.bindSampler(0, null);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    },
    // scene: { solid:[Layer], glass:[Layer], panels, lamps, look, eye, at, fov, radius, centre, time, detail, focus, aperture, small, keepShadows, reuse }
    render(scene) {
      const full = (window.devicePixelRatio || 1) * (scene.detail === "light" ? 0.66 : 1),
        dpr = scene.small ? Math.min(full, Math.max(1, full * 0.62)) : full,
        w = Math.round(canvas.clientWidth * dpr),
        h = Math.round(canvas.clientHeight * dpr);
      if (w < 8 || h < 8) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      css = [canvas.clientWidth, canvas.clientHeight];
      resize(w, h, scene.detail);
      const L = { ...scene.look, sunDir: norm(scene.look.sunDir) }, R = scene.radius, c = scene.centre;
      const cam = { eye: scene.eye, ...lookAt(scene.eye, scene.at) }, ty = Math.tan(scene.fov / 2), tan = [ty * w / h, ty];
      const P = perspective(scene.fov, w / h, scene.near || 0.4, scene.far || 400),
        back = scene.back
        || 0,
        sunM = mul4(
          ortho(R, R, 1, R * 5),
          lookAt([c[0] + L.sunDir[0] * R * 2.5, c[1] + L.sunDir[1] * R * 2.5, c[2] + L.sunDir[2] * R * 2.5], c).m
        );
      VP = mul4(P, cam.m);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);

      let u;
      const reuse = scene.reuse && kept;
      kept = true;
      const sun = sunM.join(); // another room or another time of day needs new shadows in any case
      if (!reuse && !(scene.keepShadows && shaded === sun)) {
        shaded = sun;
        into(shadow);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        u = prog.depth.use();
        gl.uniformMatrix4fv(u.uVP, false, sunM);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.6, 2.5);
        drawLayers(scene.solid, u);
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      if (!reuse) {
        into(T.pre);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        u = prog.pre.use();
        gl.uniform1f(u.uBack, back);
        gl.uniformMatrix4fv(u.uVP, false, VP);
        drawLayers(scene.solid, u);
        gl.disable(gl.DEPTH_TEST);
        into(T.ao1);
        u = prog.ao.use();
        bind(0, T.pre.tex, u.uPre);
        gl.uniform2f(u.uTan, ...tan);
        gl.uniform2f(u.uRes, T.ao1.w, T.ao1.h);
        gl.uniform3fv(u.uRight, cam.s);
        gl.uniform3fv(u.uUp, cam.u);
        gl.uniform3fv(u.uFwd, cam.f);
        gl.uniform1f(u.uRad, 0.62);
        gl.uniform1f(u.uBack, back);
        tri();
        for (const [from, to, d] of [[T.ao1, T.ao2, [2.2 / w, 0]], [T.ao2, T.ao, [0, 2.2 / h]]]) {
          into(to);
          u = prog.blur.use();
          bind(0, from.tex, u.uTex);
          bind(1, T.pre.tex, u.uPre);
          gl.uniform2f(u.uDir, ...d);
          tri();
        }
        gl.enable(gl.DEPTH_TEST);

        if (L.reflect > 0 && scene.detail !== 'light' && !scene.stacked) {
          const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
            rvp = mul4(VP, flip),
            reye = [cam.eye[0], -cam.eye[1], cam.eye[2]];
          into(T.refl);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          u = world(scene, L, { ...cam, eye: reye }, rvp, sunM, [T.refl.w, T.refl.h], 1);
          drawLayers(scene.solid, u);
          drawPanels(scene, rvp, 1);
          drawSky(scene, L, cam, tan, true);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindSampler(0, null);
          gl.bindTexture(gl.TEXTURE_2D, T.refl.tex);
          gl.generateMipmap(gl.TEXTURE_2D);
        }
      }

      into(T.ms);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      u = prog.depth.use();
      gl.uniformMatrix4fv(u.uVP, false, VP);
      gl.colorMask(false, false, false, false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 2);
      drawLayers(scene.solid, u);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.colorMask(true, true, true, true);
      u = world(scene, L, cam, VP, sunM, [w, h], 0);
      gl.depthFunc(gl.LEQUAL);
      drawLayers(scene.solid, u);
      gl.depthFunc(gl.LESS);
      drawSky(scene, L, cam, tan, false);
      drawPanels(scene, VP, 0);
      if (scene.glass.length) {
        u = world(scene, L, cam, VP, sunM, [w, h], 2);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        drawLayers(scene.glass, u);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms.fb);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.hdr.fb);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

      gl.disable(gl.DEPTH_TEST);
      let pic = T.hdr;
      if (scene.aperture > 0.05 && scene.detail !== 'light') {
        into(T.lens);
        u = prog.lens.use();
        bind(0, pic.tex, u.uTex);
        bind(1, T.pre.tex, u.uPre);
        gl.uniform2f(u.uPx, 1 / w, 1 / h);
        gl.uniform1f(u.uFocus, scene.focus);
        gl.uniform1f(u.uAperture, scene.aperture * h / 900);
        tri();
        pic = T.lens;
      }
      let from = pic;
      T.bloom.forEach((b, i) => {
        into(b);
        u = prog.down.use();
        bind(0, from.tex, u.uTex);
        gl.uniform2f(u.uPx, 1 / from.w, 1 / from.h);
        gl.uniform1i(u.uFirst, i ? 0 : 1);
        tri();
        from = b;
      });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = T.bloom.length - 1; i > 0; i--) {
        into(T.bloom[i - 1]);
        u = prog.up.use();
        bind(0, T.bloom[i].tex, u.uTex);
        gl.uniform2f(u.uPx, 1 / T.bloom[i].w, 1 / T.bloom[i].h);
        tri();
      }
      gl.disable(gl.BLEND);
      into(null);
      u = prog.post.use();
      bind(0, pic.tex, u.uTex);
      bind(1, T.bloom[0].tex, u.uBloom);
      gl.uniform1f(u.uExposure, L.exposure);
      gl.uniform1f(u.uGlow, L.bloom);
      gl.uniform1f(u.uSat, L.sat ?? 1.06);
      gl.uniform1f(u.uVig, L.vignette ?? 0.22);
      gl.uniform1f(u.uCon, L.contrast ?? 0.16);
      gl.uniform3fv(u.uTint, L.tint ?? [1, 1, 1]);
      tri();
    },
    project(p) {
      const v = VP,
        x = v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12],
        y = v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13],
        w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15];
      return w <= 0.3 ? null : { x: (x / w * 0.5 + 0.5) * css[0], y: (0.5 - y / w * 0.5) * css[1], d: w };
    },
  };
}
