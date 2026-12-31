// 原理圖鑑｜後驅跑車 5.1 甩尾的車輛模型（不含畫面，可以單獨在 node 裡跑）
// 平面三自由度（前後、左右、轉向）＋四輪轉速。輪胎用摩擦圓：前後與左右的滑動合在一起算，合力不超過 μ × 荷重，滑過頭會掉到約 76%。
// 荷重隨前後、左右加速度移動。座標：u 往前、v 往左、yaw 逆時針為正。單位 m、kg、s。標「估」的參數是估計值。A＝AE86、Z＝86（ZN6）
export const RATIO = { A: { g: [3.587, 2.022, 1.384, 1, 0.861], r: 3.484, f: 4.3 }, Z: { g: [3.626, 2.188, 1.541, 1.213, 1, 0.767], r: 3.437, f: 4.3 } };
export const SPEC = {   // 扭矩：AE86 的 149 N·m 是舊算法（gross），這裡打 85 折當作實際能用的（估）
  A: { m: 950, wf: 0.53, L: 2.4, tf: 1.355, tr: 1.345, h: 0.50, R: 0.28, Iz: 1300, T: 127, n0: 5200, red: 7600, lsd: [35, 0.4], rf: 0.56, lock: 38, mu: 0.88, abs: false },
  Z: { m: 1250, wf: 0.53, L: 2.57, tf: 1.52, tr: 1.54, h: 0.46, R: 0.304, Iz: 1900, T: 205, n0: 6500, red: 7400, lsd: [15, 0.32], rf: 0.58, lock: 38, mu: 0.98, abs: true },
};
export const ROAD = { dry: 1, wet: 0.62, ice: 0.22 };
const G = 9.81, B = 12.6, CC = 1.45, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sgn = x => x < 0 ? -1 : 1;
export const AS = { free: 0.94, held: 0.74, auth: 0.71, rate: 4, damp: 1 };   // 手感：放開與轉動時前輪自動回正的比例、方向盤的力道、轉速上限、車身轉動的阻尼
export const curve = s => Math.sin(CC * Math.atan(B * s));                       // 滑動量 → 用掉摩擦圓的幾成；0.15 附近最大
export function torque(id, n) { const c = SPEC[id], k = clamp(n, 800, 9000) / c.n0; return c.T * clamp(0.62 + 0.76 * k - 0.38 * k * k, 0.45, 1); }   // 全油門扭矩（估）
export function createSim() {
  const s = { id: 'A', X: 0, Y: 0, yaw: 0, u: 0, v: 0, r: 0, d: 0, ax: 0, ay: 0, w: [0, 0, 0, 0], rot: [0, 0, 0, 0], Fz: [0, 0, 0, 0], F: [[0, 0], [0, 0], [0, 0], [0, 0]], use: [0, 0, 0, 0], sl: [0, 0, 0, 0], gear: 2, rpm: 900, thr: 0, vsc: false, vscOn: false, mu: 1, low: 0, in: { steer: 0, thr: 0, brk: 0, hand: 0 } };
  // 車輪順序 fl fr rl rr
  function place(id, o = {}) { Object.assign(s, { id, X: 0, Y: 0, yaw: 0, u: 0, v: 0, r: 0, d: 0, ax: 0, ay: 0, gear: 2, thr: 0, vscOn: false }, o); const c = SPEC[id]; s.w = [0, 0, 0, 0].map(() => s.u / c.R); s.rev = false; }
  function step(dt) {
    const c = SPEC[s.id], a = c.L * (1 - c.wf), b = c.L * c.wf, I = s.in, W = c.m * G, mu = c.mu * s.mu, sp = Math.hypot(s.u, s.v), D = Math.PI / 180;
    // 方向盤：放開時前輪被後傾角帶著，自己轉向車子真正在走的方向
    const align = sp > 1.5 && s.u > -0.5 ? Math.atan2(s.v + a * s.r, Math.max(1, s.u)) : 0, lim = c.lock * D, fac = 1 / (1 + Math.max(0, sp - 9) * 0.045), want = I.raw != null ? clamp(I.raw, -lim, lim) : clamp(align * (AS.free + (AS.held - AS.free) * Math.min(1, Math.abs(I.steer) * 1.6)) + I.steer * lim * fac * AS.auth, -lim, lim);
    s.d += clamp(want - s.d, -AS.rate * dt, AS.rate * dt);
    // 油門、檔位（自動選檔，停住時踩煞車＝倒車）
    let thr = I.thr; const wr = (s.w[2] + s.w[3]) / 2, rt = RATIO[s.id]; if (I.brk < 0.05) s.rev = s.u < 0.6; if (I.brk > 0.1 && s.rev && s.gear > 0 && I.thr < 0.05) s.gear = -1; else if (s.gear < 0 && I.thr > 0.05) s.gear = 2;
    if (s.gear > 0) { const n = k => Math.abs(wr) * rt.g[k - 1] * rt.f * 60 / 6.283; if (n(s.gear) > c.red * 0.985 && s.gear < 4 && sp > 0.72 * Math.abs(wr) * c.R) s.gear++; else if (s.gear > (s.low ? 1 : 2) && n(s.gear - 1) < c.red * (s.gear === 2 ? s.low : 0.62)) s.gear--; }   // low：可以退回 1 檔的轉速比例（乾地甩尾要用，2 檔的力氣轉不動後輪）
    const back = s.gear < 0, gr = (back ? -rt.r : rt.g[s.gear - 1]) * rt.f; if (back) thr = I.brk; const brk = back ? 0 : I.brk;
    // 車身穩定系統：車頭轉得比方向盤要的還多，就收油、單獨煞外側前輪
    let vb = 0; s.vscOn = false; if (s.vsc && sp > 4) { const lm = 0.85 * mu * G / sp, ref = clamp(s.u * Math.tan(I.steer * lim * fac) / c.L, -lm, lm), be = Math.atan2(s.v, Math.abs(s.u)), over = s.r - ref; if ((Math.abs(over) > 0.12 && over * s.r > 0) || Math.abs(be) > 0.09) { s.vscOn = true; thr *= clamp(1 - Math.abs(over) * 2.4 - Math.abs(be) * 5, 0, 1); vb = clamp(Math.abs(over) * 1.1 + Math.abs(be) * 2.2, 0, 0.8) * sgn(s.r); } }
    s.thr += (thr - s.thr) * Math.min(1, dt * 14); const n = Math.max(2600 * Math.min(1, s.thr * 3), Math.abs(wr * gr) * 60 / 6.283), cut = n > c.red ? 0 : 1; s.rpm = Math.max(900, n);
    const Te = s.thr * cut * torque(s.id, n) * 0.9 - (1 - s.thr) * 14 * clamp(Math.abs(wr * gr) / 100, 0, 1) * sgn(wr * gr), Td = Te * gr;
    const dw = s.w[2] - s.w[3], cap = c.lsd[0] + c.lsd[1] * Math.abs(Td), Tl = clamp(dw * 260, -cap, cap) / 2;
    // 荷重轉移：加速往後、轉彎往外
    const tl = c.m * s.ax * c.h / c.L, lf = c.m * s.ay * c.h * c.rf / c.tf, lr = c.m * s.ay * c.h * (1 - c.rf) / c.tr, Wf = (W * b / c.L - tl) / 2, Wr = (W * a / c.L + tl) / 2; s.Fz = [Wf - lf, Wf + lf, Wr - lr, Wr + lr].map(x => Math.max(0, x));
    const pos = [[a, c.tf / 2], [a, -c.tf / 2], [-b, c.tr / 2], [-b, -c.tr / 2]]; let Fx = 0, Fy = 0, M = 0;
    for (let i = 0; i < 4; i++) { const [x, y] = pos[i], vx = s.u - s.r * y, vy = s.v + s.r * x, d = i < 2 ? s.d : 0, C = Math.cos(d), S = Math.sin(d), wx = vx * C + vy * S, wy = -vx * S + vy * C, sx = s.w[i] * c.R - wx, sy = -wy, ref = Math.max(Math.abs(wx), 2.2), m = Math.hypot(sx, sy), sl = m / ref, k = m > 1e-6 ? curve(sl) : 0, N = mu * s.Fz[i] * (1 - 0.06 * (s.Fz[i] / (W / 4) - 1)), f = N * k, fx = m > 1e-6 ? f * sx / m : 0, fy = m > 1e-6 ? f * sy / m : 0;
      s.sl[i] = m; s.use[i] = k; const X = fx * C - fy * S, Y = fx * S + fy * C; s.F[i] = [X, Y]; Fx += X; Fy += Y; M += x * Y - y * X;
      const rear = i > 1, Iw = rear ? 0.9 + 0.11 * gr * gr / 2 : 0.8; let Tb = brk * (rear ? 0.36 : 0.64) * c.m * G * 0.62 * c.R * 1.05; if (c.abs && brk > 0 && sl > 0.16 && wx > 2 && s.w[i] * c.R < wx) Tb *= 0.25; if (rear) Tb += I.hand * 1500; if (vb && (vb > 0 ? i === 1 : i === 0)) Tb += Math.abs(vb) * 1900;
      const T = (rear ? Td / 2 + (i === 2 ? -Tl : Tl) : 0) - fx * c.R, kf = m > 1e-6 ? f / m * c.R * c.R : 0; let w = s.w[i] + T * dt / (Iw + kf * dt); if (Tb) { const q = Tb * dt / (Iw + kf * dt); w = Math.abs(w) <= q ? 0 : w - sgn(w) * q; } s.w[i] = w; s.rot[i] += w * dt; }
    Fx -= 0.012 * W * clamp(s.u, -1, 1) + 0.42 * s.u * Math.abs(s.u); const ax = Fx / c.m, ay = Fy / c.m; s.ax += (ax - s.ax) * Math.min(1, dt * 9); s.ay += (ay - s.ay) * Math.min(1, dt * 9);
    s.u += (ax + s.r * s.v) * dt; s.v += (ay - s.r * s.u) * dt; s.r += (M - (I.raw != null ? 0 : AS.damp) * s.r * c.Iz) / c.Iz * dt; if (sp < 0.25 && !I.thr && !(back && I.brk)) { const q = Math.exp(-dt * 12); s.u *= q; s.v *= q; s.r *= q; }
    s.yaw += s.r * dt; const cy = Math.cos(s.yaw), sy2 = Math.sin(s.yaw); s.X += (s.u * cy - s.v * sy2) * dt; s.Y += (s.u * sy2 + s.v * cy) * dt; }
  const beta = () => Math.hypot(s.u, s.v) < 1.5 ? 0 : Math.atan2(s.v, s.u);       // 車身角度：車頭和實際前進方向差多少
  return { s, place, step, run(dt) { const n = Math.max(1, Math.ceil(dt / 0.002)); for (let i = 0; i < n; i++) step(dt / n); }, beta, speed: () => Math.hypot(s.u, s.v) };
}
// 示範駕駛：繞著 (0, 0) 逆時針甩尾；R 半徑（10–12 m）、bt 想要的車身角度（弧度）。直接給前輪角（in.raw），兩組參數（乾地、濕地）是搜尋調出來的
const AP = { dry: [2.455, 0.077, 0.85, 0.123, 0.031, 0.487, 0.458, 0.189, 1.106, 1.214, 0.232], wet: [3.234, 0.077, 1.354, 0.196, 0.084, 1.182, 0.748, 0.444, 0.846, 1.182, 0.091] };
export function autopilot(sim, R = 11, bt = 0.5) { const s = sim.s, P = s.mu > 0.8 ? AP.dry : AP.wet, c = SPEC[s.id], d = Math.hypot(s.X, s.Y) || 1, vx = s.u * Math.cos(s.yaw) - s.v * Math.sin(s.yaw), vy = s.u * Math.sin(s.yaw) + s.v * Math.cos(s.yaw), er = clamp(d - R + (vx * s.X + vy * s.Y) / d * P[0], -6, 6), sp = sim.speed();
  const e = clamp(bt - er * P[1], 0.1, 0.9) + sim.beta(), v0 = Math.sqrt(P[8] * c.mu * s.mu * G * R), al = sp > 1.5 ? Math.atan2(s.v + c.L * (1 - c.wf) * s.r, Math.max(1, s.u)) : 0;
  Object.assign(s.in, { raw: al * P[2] + P[3] + er * P[4] + e * P[5] - (s.r - sp / R) * P[6], thr: clamp(P[7] + e * P[9] + (v0 - sp) * P[10], 0, 1), brk: 0, hand: 0 }); }
