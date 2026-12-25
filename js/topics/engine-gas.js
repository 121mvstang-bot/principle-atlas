// 原理圖鑑｜引擎頁：汽缸內氣體的畫法——體積著色（光線步進）＋粒子
// 體積：未燃混合氣是淡淡的霧（越壓越濃、越熱越偏紅），火焰是從火星塞往外長的亮殼，燒過的氣體依溫度由亮黃 → 橘 → 紅褐 → 灰；
//       末端自燃是突然亮起的白紫色區塊；柴油噴霧是幾道錐形，外圍先著火。
// 粒子：藍 = 空氣、黃 = 燃料、橘紅／灰 = 燒過的氣體。封閉時顆數不變，所以體積變小就變擠；速度隨溫度的平方根。顆數與比例為示意。
import * as THREE from 'three';
import { K, u } from './engine-parts.js?v=1420';

const NMAX = 460, R = 39.4;
// 溫度 → 顏色（與著色器同一組節點）
const RAMP = [[300, '#9aa3ad'], [700, '#a39a9e'], [1100, '#a4574a'], [1500, '#e0482a'], [1900, '#ff7a22'], [2300, '#ff9420'], [2700, '#ffb435'], [3100, '#ffd766']].map(([t, c]) => [t, new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace)]);
export function tempColor(T, out = new THREE.Color()) { for (let i = 1; i < RAMP.length; i++) if (T <= RAMP[i][0] || i === RAMP.length - 1) { const a = RAMP[i - 1], b = RAMP[i]; return out.copy(a[1]).lerp(b[1], Math.max(0, Math.min(1, (T - a[0]) / (b[0] - a[0])))); } return out; }

function noiseTex() { const n = 32, d = new Uint8Array(n * n * n); let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lat = (m) => { const a = new Float32Array(m * m * m); for (let i = 0; i < a.length; i++) a[i] = rnd(); return (x, y, z) => { const X = x * m / n, Y = y * m / n, Z = z * m / n, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z), f = v => v * v * (3 - 2 * v), fx = f(X - i), fy = f(Y - j), fz = f(Z - k), g = (p, q, r) => a[((p % m) * m + (q % m)) * m + (r % m)], L = (p, q, t) => p + (q - p) * t;
    return L(L(L(g(i, j, k), g(i + 1, j, k), fx), L(g(i, j + 1, k), g(i + 1, j + 1, k), fx), fy), L(L(g(i, j, k + 1), g(i + 1, j, k + 1), fx), L(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), fx), fy), fz); }; };
  const A = lat(4), B = lat(8), C = lat(16); let q = 0; for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) for (let z = 0; z < n; z++) d[q++] = 255 * Math.min(1, Math.max(0, (A(x, y, z) * 0.55 + B(x, y, z) * 0.3 + C(x, y, z) * 0.15 - 0.5) * 1.7 + 0.5));
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; }

const FRAG = `precision highp float; precision highp sampler3D;
uniform sampler3D nz; uniform vec3 cam, spark, inj; uniform float R, y0, y1, yTop, rf, xb, Tb, Tu, den, fuel, time, plume, cut, auto1, shock, dim, soot, sLen, sLiq, sBurn; uniform vec4 kern[6]; uniform vec3 sDir[5]; uniform int sN;
in vec3 wp; out vec4 outC;
vec3 ramp(float T){ vec3 c = vec3(${RAMP[0][1].toArray().map(v => v.toFixed(3))});
${RAMP.slice(1).map((r, i) => `  c = mix(c, vec3(${r[1].toArray().map(v => v.toFixed(3))}), clamp((T - ${RAMP[i][0]}.0) / ${r[0] - RAMP[i][0]}.0, 0.0, 1.0));`).join('\n')}
  return c; }
float n3(vec3 p){ return texture(nz, p).r; }
void main(){
  vec3 ro = cam, rd = normalize(wp - cam);
  float Rm = R * (plume > 0.0 ? 1.7 : 1.0), yT = yTop;
  // 圓柱（軸 = y）與上下平面的交點
  float a = dot(rd.xz, rd.xz), b = dot(ro.xz, rd.xz), c = dot(ro.xz, ro.xz) - Rm * Rm, d = b * b - a * c; if (d < 0.0) discard;
  float s = sqrt(d), t0 = (-b - s) / a, t1 = (-b + s) / a, ta = (y0 - ro.y) / rd.y, tb = (yT - ro.y) / rd.y; if (ta > tb) { float q = ta; ta = tb; tb = q; }
  t0 = max(max(t0, ta), 0.0); t1 = min(t1, tb);
  float tz = -ro.z / rd.z; if (cut > 0.5) { if (rd.z < 0.0) t0 = max(t0, tz); else t1 = min(t1, tz); }   // 和汽缸一樣剖開：只畫 z < 0
  if (t1 <= t0) discard;
  const int N = STEPS; float ds = (t1 - t0) / float(N), jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  vec3 col = vec3(0.0); float al = 0.0, W = R / 100.0;
  vec3 cu = mix(vec3(0.34, 0.58, 0.84), vec3(0.80, 0.66, 0.36), clamp(fuel * 0.32, 0.0, 0.55)); cu = mix(cu, vec3(0.93, 0.42, 0.32), smoothstep(520.0, 1000.0, Tu) * 0.8);
  vec3 cb = ramp(Tb);
  for (int i = 0; i < N; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + jit) * ds); float rr = length(p.xz);
    vec3 q = p / (R * 2.2); float n1 = n3(q * 0.9 + vec3(0.0, -time * 0.10, time * 0.05)), n2 = n3(q * 2.3 + vec3(time * 0.13, -time * 0.22, 0.0));
    vec3 c1 = vec3(0.0); float sg = 0.0;
    if (p.y <= y1) {
      if (rr > R) continue;
      vec3 rel = p - spark; float dist = length(rel), wr = rf * (0.80 + 0.40 * n3(normalize(rel + 1e-4) * 0.42 + vec3(0.0, time * 0.06, time * 0.04))), e = wr - dist;
      float inside = xb >= 0.999 ? 1.0 : smoothstep(-W, W * 1.5, e) * step(0.0005, rf);
      float inside0 = smoothstep(-W * 2.0, W * 5.0, e) * step(0.0005, rf) * step(rf, R * 1.3);
      // 未燃
      float su = (0.16 + 0.55 * den / (den + 7.0) * 1.6) * (0.75 + 0.5 * n1) * 0.012 * 2.0;
      // 已燃：內部亮度不均、溫度越高越濃
      float hot = smoothstep(900.0, 2400.0, Tb), sb = mix(0.022, 0.085, hot) * (0.45 + 1.1 * n2);
      vec3 cbn = ramp(Tb + (n2 - 0.5) * 900.0 * hot + (n1 - 0.5) * 300.0 * hot);
      c1 = mix(cu, cbn, inside); sg = mix(su, sb, inside);
      if (soot > 0.0) { float k = soot * inside * smoothstep(0.25, 0.75, n1 * 0.5 + n2 * 0.5); c1 = mix(c1, vec3(0.07, 0.065, 0.06), min(1.0, k * 1.5)); sg += k * 0.10; }   // 油太多、沒燒完的黑煙
      // 火焰前緣（薄亮殼）
      if (xb < 0.999 && rf > 0.0) { float f = exp(-pow(e / (W * 2.3), 2.0)); c1 = mix(c1, vec3(1.0, 0.96, 0.74), f); sg += f * 0.20; float o = exp(-pow((e + W * 4.4) / (W * 2.2), 2.0)); c1 = mix(c1, vec3(0.36, 0.62, 1.0), o * 0.8); sg += o * 0.06; }
      // 末端自燃
      if (auto1 > 0.0) for (int k = 0; k < 6; k++) { vec4 K4 = kern[k]; if (K4.w <= 0.0) continue; float g = K4.w * (0.75 + 0.6 * n2) - length(p - K4.xyz), f = smoothstep(-W * 2.0, W * 3.0, g); c1 = mix(c1, mix(vec3(0.62, 0.36, 1.0), vec3(1.0, 0.95, 1.0), smoothstep(0.0, R * 0.18, g)), f * auto1 * (1.0 - 0.35 * inside0)); sg += f * 0.16 * auto1 * (1.0 - 0.35 * inside0); }
      // 壓力波：來回反射的亮暗條紋
      if (shock > 0.0) { float w = sin(dist / R * 9.0 - time * 46.0) * sin(p.x / R * 5.0 + time * 38.0); c1 += vec3(0.75, 0.6, 1.0) * max(0.0, w) * shock * 0.28; sg += max(0.0, w) * shock * 0.05; }
      // 噴霧
      if (sLen > 0.0) for (int k = 0; k < 5; k++) { if (k >= sN) break; vec3 v = p - inj; float x = dot(v, sDir[k]); if (x < 0.0 || x > sLen) continue; float rw = 0.35 * W + x * 0.17 * (0.75 + 0.6 * n2), rad = length(v - sDir[k] * x) / rw, core = exp(-rad * rad * 1.8) * smoothstep(sLen, sLen * 0.8, x);
          float lit = sBurn * smoothstep(0.18, 0.45, x / R + (rad - 0.6) * 0.25); vec3 sc = mix(vec3(0.95, 0.86, 0.62), ramp(2050.0 + 700.0 * n2), lit); float sa = core * mix(0.16 * sLiq * (1.0 - 0.6 * x / sLen), 0.20, lit) + lit * exp(-pow((rad - 1.1) / 0.5, 2.0)) * 0.10; float m = clamp(sa / (sa + sg + 1e-4), 0.0, 1.0); c1 = mix(c1, sc, m); sg += sa; }
    } else {   // 開蓋：往上衝的火舌
      float h = (p.y - y1) / (yT - y1), rad = rr / (R * mix(0.95, 1.5, h)), body = smoothstep(1.0, 0.35, rad + (n2 - 0.5) * 0.9 + h * h * 0.8); n2 = n3(q * vec3(2.2, 1.0, 2.2) + vec3(0.0, -time * 1.4, 0.0));
      float g = body * smoothstep(0.25, 0.62, n2 + (1.0 - h) * 0.45); c1 = ramp(mix(2500.0, 1250.0, h) + (n2 - 0.5) * 900.0); sg = g * 0.060 * plume;
    }
    sg *= 100.0 / R * dim; float A = 1.0 - exp(-sg * ds * 1.0); col += (1.0 - al) * A * c1; al += (1.0 - al) * A; if (al > 0.985) break;
  }
  outC = vec4(col, al);
}`;

export function makeGas(scene, { steps = 26 } = {}) {
  const grp = new THREE.Group(); scene.add(grp);
  const U = { nz: { value: noiseTex() }, cam: { value: new THREE.Vector3() }, spark: { value: new THREE.Vector3() }, inj: { value: new THREE.Vector3() }, R: { value: u(R) }, y0: { value: 0 }, y1: { value: 1 }, yTop: { value: 1 }, rf: { value: 0 }, xb: { value: 0 }, Tb: { value: 300 }, Tu: { value: 300 }, den: { value: 1 }, fuel: { value: 1 }, time: { value: 0 }, plume: { value: 0 }, cut: { value: 1 }, auto1: { value: 0 }, shock: { value: 0 }, dim: { value: 1 }, soot: { value: 0 },
    sLen: { value: 0 }, sLiq: { value: 1 }, sBurn: { value: 0 }, sN: { value: 5 }, sDir: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, -1, 0)) }, kern: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, defines: { STEPS: steps }, transparent: true, depthWrite: false, premultipliedAlpha: true,
    vertexShader: 'out vec3 wp; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); wp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: FRAG });
  const vg = new THREE.CylinderGeometry(1, 1, 1, 40, 1); vg.translate(0, 0.5, 0);
  const vol = new THREE.Mesh(vg, mat); vol.renderOrder = 3; vol.raycast = () => {}; vol.frustumCulled = false; grp.add(vol);
  // 火光：照亮缸壁與活塞頂
  const lamp = new THREE.PointLight('#ff9a3c', 0, u(260), 1.2); grp.add(lamp);

  // ---------- 粒子 ----------
  const pos = new Float32Array(NMAX * 3), col = new Float32Array(NMAX * 4), siz = new Float32Array(NMAX);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('pc', new THREE.BufferAttribute(col, 4)); pg.setAttribute('ps', new THREE.BufferAttribute(siz, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { sc: { value: 600 } },
    vertexShader: 'attribute vec4 pc; attribute float ps; uniform float sc; varying vec4 vc; void main(){ vc = pc; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = max(1.5, ps * sc / -m.z); }',
    fragmentShader: 'varying vec4 vc; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float e = smoothstep(1.0, 0.86, r), rim = smoothstep(0.66, 0.78, r); vec3 c = mix(vc.rgb, vc.rgb * 0.42, rim); c = mix(c, vec3(1.0), smoothstep(0.42, 0.1, length(d + vec2(0.14, 0.16)) * 2.0) * 0.55); gl_FragColor = vec4(c, vc.a * e); }' });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 4; pts.raycast = () => {}; grp.add(pts);
  const P = Array.from({ length: NMAX }, () => ({ st: 5 }));
  const cAir = new THREE.Color().setStyle('#6db9ff', THREE.LinearSRGBColorSpace), cFuel = new THREE.Color().setStyle('#ffc53d', THREE.LinearSRGBColorSpace), cAuto = new THREE.Color().setStyle('#e6d0ff', THREE.LinearSRGBColorSpace), tc = new THREE.Color();
  const S = { y0: 100, y1: 140, T: 300, Tu: 300, Tb: 300, xb: 0, rf: 0, phi: 1, n: 0, lid: true, spark: [0, 0, 0], paths: null, dir: 1 };
  const rnd = Math.random, gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.15;
  function inside(p, kind = 0) { const r = R * 0.97 * Math.sqrt(rnd()), a = rnd() * 6.283; Object.assign(p, { st: 0, x: r * Math.cos(a), z: S.full ? r * Math.sin(a) : -Math.abs(r * Math.sin(a)), f: rnd(), vx: gauss(), vy: gauss(), vz: gauss(), k: kind, b: 0, old: 0, to: 0, au: 0, al: 1, w: rnd(), s: 0 }); return p; }
  const frac = phi => phi <= 0 ? 0 : 1 - 1 / (1 + phi / 5);   // 燃料粒子占比：理論混合比時 1 顆燃料配 5 顆空氣（示意）
  // 重新裝填：n 顆，依當量比分成空氣與燃料
  function fill(phi, n = 260) { S.phi = phi; const nf = Math.round(n * frac(phi)); P.forEach((p, i) => { if (i < n) inside(p, i < nf ? 1 : 0); else p.st = 5; }); }
  const count = () => { let c = 0; for (const p of P) if (p.st === 0) c++; return c; };
  function add(m, phi, route, to = 0) { for (const p of P) { if (m <= 0) break; if (p.st !== 5) continue; inside(p, rnd() < frac(phi) ? 1 : 0); if (route && S.paths && S.paths[route]) { p.st = 1; p.s = -rnd() * 0.25; p.rt = route; p.to = to; } m--; } }
  // 二行程曲軸箱裡的混合氣（st 7）→ 沿掃氣道進汽缸
  function fromBox(m, route) { for (const p of P) { if (m <= 0) break; if (p.st !== 7) continue; p.x0 = p.x; p.y0 = p.y; p.z0 = p.z; p.st = 1; p.s = 0; p.rt = route; p.to = 0; p.lerp = 1; m--; } }
  const boxCount = () => { let c = 0; for (const p of P) if (p.st === 7 || p.st === 1 && p.to === 7) c++; return c; };
  const seedBox = n => { for (const p of P) { if (n <= 0) break; if (p.st !== 5) continue; const B = S.box; inside(p, rnd() < frac(1) ? 1 : 0); p.st = 7; p.x = B[0] + rnd() * (B[1] - B[0]); p.y = B[2] + rnd() * (B[3] - B[2]); p.z = -3 - rnd() * 28; n--; } };
  function remove(m, how) { // how：'leak' 從活塞邊漏掉、'up' 從上方散掉、路徑名稱 = 沿排氣道、否則直接淡出
    const c = P.filter(p => p.st === 0); if (how === 'leak') c.sort((a, b) => a.f - b.f); else if (how === 'up') c.sort((a, b) => b.f - a.f); else if (how && S.paths && S.paths[how]) { const [x, , z] = S.paths[how][S.paths[how].length - 1]; c.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z) + (b.f - a.f) * 40); }
    for (const p of c) { if (m <= 0) break; if (how === 'leak') { p.st = 3; p.s = 0; p.a = (rnd() < 0.5 ? 0 : Math.PI) + gauss() * 0.3; p.hot = S.Tb; let ex = 3; for (const e of P) { if (e.st !== 5) continue; Object.assign(e, p, { f: rnd() * 0.3, s: -rnd() * 34, a: (rnd() < 0.5 ? 0 : Math.PI) + gauss() * 0.3, w: rnd(), vx: gauss(), vy: gauss(), vz: gauss() }); if (--ex <= 0) break; } } else if (how === 'up') { p.st = 4; p.y = S.y0 + p.f * (S.y1 - S.y0); } else if (how && S.paths && S.paths[how]) { p.st = 2; p.s = 0; p.rt = how; p.x0 = p.x; p.y0 = S.y0 + p.f * (S.y1 - S.y0); p.z0 = p.z; } else p.st = 6; m--; } }
  const path = (rt, s, o) => { const a = S.paths[rt], t = Math.max(0, Math.min(0.9999, s)) * (a.length - 1), i = Math.floor(t), f = t - i, A = a[i], B = a[i + 1]; o.x = A[0] + (B[0] - A[0]) * f; o.y = A[1] + (B[1] - A[1]) * f; o.z = A[2] + (B[2] - A[2]) * f; return o; };
  const q = { x: 0, y: 0, z: 0 };
  // dt：畫面秒數；flow：沿氣道流動的速度倍率
  function tick(dt, camera, flow = 1) {
    const h = S.y1 - S.y0, sp = u(S.spark[0]);
    U.time.value += dt; U.cut.value = S.full ? 0 : 1; U.dim.value = S.dim || 1; U.soot.value = S.soot || 0; U.cam.value.copy(camera.position); U.y0.value = u(S.y0); U.y1.value = u(S.y1); U.yTop.value = u(S.y1 + (S.lid ? 0 : 105)); U.plume.value += ((S.lid ? 0 : S.plume || 0) - U.plume.value) * Math.min(1, dt * 7); if (U.plume.value < 0.01) U.plume.value = 0;
    U.spark.value.set(sp, u(S.y1 + S.spark[1]), u(S.spark[2])); U.rf.value = u(S.rf * 1000); U.xb.value = S.xb; U.Tb.value = S.Tb; U.Tu.value = S.Tu; U.den.value = S.den || 1; U.fuel.value = S.phi;
    const Rm = U.plume.value > 0 ? u(R) * 1.7 : u(R) * 1.002; vol.scale.set(Rm, Math.max(0.001, U.yTop.value - U.y0.value), Rm); vol.position.y = U.y0.value;
    const heat = (S.xb > 0 ? Math.min(1, S.rf * 1000 / 40) : 0) * Math.max(0, Math.min(1, (S.Tb - 900) / 1500)); lamp.intensity += (heat * 5 + (S.flash || 0) * 9 - lamp.intensity) * Math.min(1, dt * 14); lamp.position.set(sp, u((S.y0 + S.y1) / 2), u(-8)); lamp.color.set(U.auto1.value > 0.3 ? '#cdb0ff' : '#ff9a3c');
    const vu = 30 * Math.sqrt(S.Tu / 300), vb = 30 * Math.sqrt(S.Tb / 300), rfm = S.rf * 1000, ph = S.phi, pf = Math.min(1, 1 / Math.max(ph, 0.01)), pa = Math.min(1, ph);
    for (let i = 0; i < NMAX; i++) { const p = P[i], j = i * 3, c = i * 4;
      if (p.st === 5) { siz[i] = 0; col[c + 3] = 0; continue; }
      let X = 0, Y = 0, Z = 0; if ((p.st === 1 || p.st === 2) && !(S.paths && S.paths[p.rt])) { p.st = 5; siz[i] = 0; continue; }
      if (p.st === 0) {
        const v = (p.b ? vb : vu) * dt; p.x += p.vx * v; p.z += p.vz * v; p.f += p.vy * v / Math.max(6, h); if (rnd() < dt * 1.5) { p.vx = gauss(); p.vy = gauss(); p.vz = gauss(); }
        const r = Math.hypot(p.x, p.z); if (r > R * 0.97) { const nx = p.x / r, nz = p.z / r, d = p.vx * nx + p.vz * nz; if (d > 0) { p.vx -= 2 * d * nx; p.vz -= 2 * d * nz; } p.x = nx * R * 0.965; p.z = nz * R * 0.965; }
        if (!S.full && p.z > -1) { p.z = -1; p.vz = -Math.abs(p.vz); }
        if (p.f < 0.02) { p.f = 0.02; p.vy = Math.abs(p.vy); } if (p.f > 0.98) { p.f = 0.98; p.vy = -Math.abs(p.vy); }
        X = p.x; Z = p.z; Y = S.y0 + p.f * h;
        if (!p.b && S.xb > 0 && (S.xb >= 0.999 || Math.hypot(X - S.spark[0], Y - S.y1 - S.spark[1], Z - S.spark[2]) < rfm * (0.9 + 0.2 * p.w)) && p.w < (p.k ? pf : pa) + 0.001) { p.b = 1; const m = 1 / Math.max(1, r); p.vx = X * m * 1.4; p.vz = Z * m * 1.4; }
        if (p.b && S.xb <= 0) p.b = p.old ? 1 : 0;
      } else if (p.st === 7) { const B = S.box; if (!B) { p.st = 5; siz[i] = 0; continue; } p.x += p.vx * dt * 34; p.y += p.vy * dt * 34; if (p.x < B[0] || p.x > B[1]) { p.x = Math.max(B[0], Math.min(B[1], p.x)); p.vx *= -1; } if (p.y < B[2] || p.y > B[3]) { p.y = Math.max(B[2], Math.min(B[3], p.y)); p.vy *= -1; } X = p.x; Y = p.y; Z = p.z; p.al = 1; }
      else if (p.st === 1) { p.s += dt * 1.5 * flow; if (p.s >= 1 && p.to === 7) { path(p.rt, 1, q); p.st = 7; p.x = X = q.x; p.y = Y = q.y; p.z = Z = q.z; p.lerp = 0; } else if (p.s >= 1) { p.lerp = 0; p.st = 0; path(p.rt, 1, q); p.x = q.x + gauss() * 8; p.z = q.z + gauss() * 8; p.f = Math.max(0.05, 1 - 12 / Math.max(12, h)); p.vy = -Math.abs(p.vy) - 1; p.vx += Math.sign(q.x) * -0.4; p.b = 0; X = p.x; Z = p.z; Y = S.y0 + p.f * h; } else { path(p.rt, p.s, q); const w = 5 * (1 - 0.4 * p.s); X = q.x + p.vx * w * 0.6; Y = q.y + p.vy * w; Z = q.z + p.vz * w; p.al = p.lerp ? 1 : Math.max(0, Math.min(1, p.s * 6)); if (p.lerp) { const e = Math.min(1, p.s / 0.25); X = p.x0 + (X - p.x0) * e; Y = p.y0 + (Y - p.y0) * e; Z = p.z0 + (Z - p.z0) * e; } } }
      else if (p.st === 2) { p.s += dt * 1.5 * flow; if (p.s >= 1) { p.st = 5; siz[i] = 0; continue; } const e = Math.min(1, p.s / 0.22), pt = S.paths[p.rt]; if (e < 1) { const G = pt[pt.length - 1]; X = p.x0 + (G[0] - p.x0) * e; Y = p.y0 + (G[1] - p.y0) * e; Z = p.z0 + (G[2] - p.z0) * e; } else { path(p.rt, 1 - (p.s - 0.22) / 0.78, q); X = q.x + p.vx * 3; Y = q.y + p.vy * 3; Z = q.z + p.vz * 3; } p.al = Math.min(1, (1 - p.s) * 5); }
      else if (p.st === 3) { p.s += dt * 130; const e = Math.max(0, Math.min(1, p.s / 22)), Ry = S.y0 - Math.max(0, p.s - 22); X = p.x + (Math.cos(p.a) * 40.4 - p.x) * e; Z = p.z + (-Math.abs(Math.sin(p.a)) * 40.4 - 0.5 - p.z) * e; Y = p.s < 22 ? S.y0 + p.f * h * (1 - e) + 1 : Ry; const o = Math.max(0, p.s - 82); X += (p.vx * 0.55 - Math.cos(p.a) * 0.25) * o; Z += p.vz * o * 0.2; p.al = p.s < 0 ? 0 : Math.max(0, 1 - o / 66); if (p.al <= 0) { p.st = 5; siz[i] = 0; continue; } }
      else if (p.st === 4) { p.y += dt * (70 + 60 * Math.sqrt((p.b ? S.Tb : 400) / 300)); p.x += p.vx * dt * 26; p.z += p.vz * dt * 26; X = p.x; Y = p.y; Z = p.z; p.al = Math.max(0, 1 - Math.max(0, Y - S.y1 - 20) / 90); if (p.al <= 0) { p.st = 5; siz[i] = 0; continue; } }
      else if (p.st === 6) { p.al -= dt * 4; X = p.x; Z = p.z; Y = S.y0 + p.f * h; if (p.al <= 0) { p.st = 5; siz[i] = 0; continue; } }
      if (p.au > 0) p.au = Math.max(0, p.au - dt * 1.2);
      const C = p.b ? tempColor((p.st === 3 ? p.hot : S.Tb) * 0.96 + 180 * (p.w - 0.5), tc) : p.k ? cFuel : cAir; if (S.soot && p.b && p.w < S.soot) { col[c] = 0.12; col[c + 1] = 0.11; col[c + 2] = 0.1; } else if (p.au > 0) { tc.copy(C).lerp(cAuto, p.au); col[c] = tc.r; col[c + 1] = tc.g; col[c + 2] = tc.b; } else { col[c] = C.r; col[c + 1] = C.g; col[c + 2] = C.b; }
      col[c + 3] = p.al * (S.pAlpha === undefined ? 1 : S.pAlpha); siz[i] = u(p.st === 3 || p.st === 2 ? 3.6 : p.b ? 2.6 : p.k ? 4.2 : 3.2) * (1 + p.au * 0.8); pos[j] = u(X); pos[j + 1] = u(Y); pos[j + 2] = u(Z);
    }
    pg.attributes.position.needsUpdate = pg.attributes.pc.needsUpdate = pg.attributes.ps.needsUpdate = true;
  }
  return { fromBox, boxCount, seedBox, grp, U, S, P, vol, pts, fill, add, remove, count, tick, inside, setSize: (h, fov) => { pm.uniforms.sc.value = h / (2 * Math.tan(fov * Math.PI / 360)); }, NMAX };
}
export { RAMP };
