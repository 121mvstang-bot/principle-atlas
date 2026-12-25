// 原理圖鑑｜引擎頁（#engine）：單缸引擎的物理模型（不碰 DOM、不碰 three.js，可在 Node 單獨測試）
// 單位一律 SI（m、kg、s、Pa、K）；角度對外用度。數值是教學用的簡化模型（單區、準穩態），不是特定引擎的量測值。
// 已開啟核對：汽油層流火焰速度係數（ANSYS Forte 理論手冊）、Douaud–Eyzat 爆震延遲與 Hardenberg–Hase 十六烷值修正（ANSYS Fluent 理論手冊）、
//   柴油著火延遲 Watson：A = 3.45、C = 2100（Brunel 博士論文）；其中壓力指數 −1.02 未核對。
// 未核對原文、依通用教科書形式：曲柄連桿幾何、Wiebe 燃燒率、Hohenberg 散熱、Barnes–Moss 摩擦平均有效壓力、Livengood–Wu 積分、預混比例（Watson）。
export const RAD = Math.PI / 180, P0 = 101325, T0 = 298, R = 287;
export const GAS = { LHV: 44.0e6, AFR: 14.7 }, DIESEL = { LHV: 43.2e6, AFR: 14.5 };
// 示範引擎（自訂的整數尺寸，方缸 80 × 80 mm，402 cc）
export const G = { B: 0.080, S: 0.080, L: 0.130, r: 0.040, A: Math.PI * 0.04 * 0.04, hv: { in: 0.034, ex: 0.028 }, lift: 0.009 };
G.Vd = G.A * G.S;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- 氣體性質 ----------
// 定容比熱（J/kg·K）：空氣到 1500 K 誤差約 3% 內；1800 K 以上加一項代表高溫解離吸熱（估計值，讓定容燃燒溫度落在合理範圍）
export const cv = T => 718 + 0.19 * (T - 300) + (T > 1800 ? 9e-4 * (T - 1800) ** 2 : 0);
export const gamma = T => 1 + R / cv(T);
// 可燃範圍與層流火焰速度（汽油，ANSYS Forte 理論手冊的係數；298 K、1 atm）
export const PHI_MIN = 0.6, PHI_MAX = 1.75;
export const flameSpeed = (phi, Tu = T0, p = P0) => {
  const s0 = Math.max(0, 0.305 - 0.549 * (phi - 1.21) ** 2);
  return s0 * Math.pow(Tu / 298, Math.max(1, 2.4 - 0.271 * Math.pow(phi, 3.51))) * Math.pow(p / P0, Math.min(-0.05, -0.357 + 0.14 * Math.pow(phi, 2.77)));
};
// 每公斤空氣能放出的熱（相對理論混合比全部燒完）：稀的時候燃料不夠、濃的時候氧不夠；中間用平滑的最小值代表混合不均（估計值）
export const heatFrac = phi => phi <= 0 ? 0 : Math.pow(Math.pow(phi, -10) + 1, -0.1) - 0.2 * Math.max(0, phi - 1.12);

// ---------- 曲柄連桿 ----------
// a：曲軸角（rad，0 = 上死點）。回傳活塞離上死點的距離 x、dx/da、d²x/da²
export function slider(a, g = G) {
  const s = Math.sin(a), c = Math.cos(a), q = Math.sqrt(g.L * g.L - g.r * g.r * s * s);
  const x = g.r * (1 - c) + g.L - q, d = g.r * s * (1 + g.r * c / q);
  const dd = g.r * c + g.r * g.r * ((c * c - s * s) / q + g.r * g.r * s * s * c * c / (q * q * q));
  return { x, d, dd, q };
}
// 角度為 a 的活塞在連桿上的力與曲軸力臂（有效力臂 = dx/da）
export const clearance = (cr, g = G) => g.S / (cr - 1);   // 燃燒室換算成活塞頂上方的高度（平頂、平缸頭）

// ---------- 火焰幾何：從缸頭中央往外長的球面，被缸壁與活塞截掉 ----------
export const flameArea = (r, h, Rb = G.B / 2) => r <= 0 ? 0 : 2 * Math.PI * r * Math.max(0, Math.min(r, h) - Math.sqrt(Math.max(0, r * r - Rb * Rb)));
export function flameVol(r, h, Rb = G.B / 2) { const n = 24; let v = 0; for (let i = 0; i < n; i++) v += flameArea(r * (i + 0.5) / n, h, Rb) * r / n; return v; }
export function flameRadius(vb, h, Rb = G.B / 2) {   // 已燃體積 → 火焰半徑（二分法）
  const V = Math.PI * Rb * Rb * h, rm = Math.hypot(Rb, h); if (vb >= V * 0.999) return rm * 1.02; if (vb <= 0) return 0;
  let a = 0, b = rm; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; flameVol(m, h, Rb) < vb ? a = m : b = m; } return (a + b) / 2;
}
// 準穩態孔口流量（kg/s）：上游 pu、Tu → 下游 pd
export function orifice(CdA, pu, Tu, pd, k = 1.35) {
  if (pu <= pd || CdA <= 0) return 0; const pr = Math.max(pd / pu, Math.pow(2 / (k + 1), k / (k - 1)));
  return CdA * pu / Math.sqrt(R * Tu) * Math.sqrt(2 * k / (k - 1) * Math.max(0, Math.pow(pr, 2 / k) - Math.pow(pr, (k + 1) / k)));
}

// ============================================================
// 第 1 章：單次燃燒（時間域）。mode：'fixed' 固定容積、'free' 活塞自由滑動、'crank' 連著曲軸
// ============================================================
export class Shot {
  constructor(o = {}) {
    Object.assign(this, { mode: 'fixed', h0: 0.040, hMax: 0.100, lid: true, fuel: 16, leak: 0, mp: 3, load: 250, turb: 1, I: 0.004, Tfric: 1.2, Tload: 0, th: 0, w: 0, hc: 0.010 }, o);
    this.fill();
  }
  hOf(th) { return this.hc + slider(th).x; }
  // 換上新鮮混合氣（1 bar、常溫）
  fill() {
    if (this.mode === 'crank') this.h = this.hOf(this.th); else this.h = this.h0;
    this.t = 0; this.v = 0; this.T = T0; this.p = P0; this.lit = false; this.xb = 0; this.rf = 0; this.burnt = false; this.work = 0; this.leaked = 0; this.pMax = P0; this.stop = false; this.fail = null;
    this.ma = P0 * G.A * this.h / (R * T0); this.mf = this.fuel * 1e-6 * (this.mode === 'fixed' || this.mode === 'free' ? 1 : this.h / this.h0);
    this.m = this.m0 = this.ma + this.mf; this.phi = this.mf * GAS.AFR / this.ma;
    this.Q = this.ma / GAS.AFR * GAS.LHV * heatFrac(this.phi) * 0.97; this.Tu = T0; this.Tb = T0;
  }
  ignite() {
    if (this.lit || this.burnt) { this.fail = 'burnt'; return false; }
    if (this.phi < PHI_MIN || this.phi > PHI_MAX) { this.fail = this.phi < PHI_MIN ? 'lean' : 'rich'; return false; }
    this.lit = true; this.xb = 0.002; return true;
  }
  // 手動移動活塞（可逆絕熱近似，忽略散熱）
  squeeze(h) { const k = 1.36, r = this.h / h; this.h = h; this.T *= Math.pow(r, k - 1); this.p = this.m * R * this.T / (G.A * h); this.Tu = this.T; }
  step(dt) {
    const V = G.A * this.h, open = !this.lid;
    let dQ = 0;
    if (this.lit && this.xb < 1) {
      const Tb = this.Tb, vb = clamp(this.xb * Tb / Math.max(1, (this.xb * Tb + (1 - this.xb) * this.Tu)), 0, 1);
      this.rf = Math.max(this.rf, flameRadius(vb * V, this.h), 0.0025);
      const S = flameSpeed(this.phi, this.Tu, this.p) * this.turb, rhoU = this.p / (R * this.Tu), A = Math.max(flameArea(this.rf, this.h), 2 * Math.PI * 0.004 ** 2);
      const dx = Math.min(1 - this.xb, rhoU * A * S * dt / this.m0 + (this.xb > 0.93 ? 0.012 * dt / 0.001 : 0));
      this.xb += dx; dQ = dx * this.Q * Math.min(1, this.m / this.m0);
      if (this.xb >= 0.9995) { this.xb = 1; this.burnt = true; this.lit = false; this.rf = Math.hypot(G.B / 2, this.h) * 1.02; }
    }
    // 散熱：靜止氣體的自然對流＋輻射，隨壓力增強（估計值）
    const Aw = 2 * G.A + Math.PI * G.B * this.h, hc = 140 * Math.pow(this.p / P0, 0.5) * this.turb ** 0.5;
    const dW = hc * Aw * (this.T - 320) * dt;
    if (open) { // 開蓋：等壓燃燒，體積不夠就往外流
      const cp = cv(this.T) + R; this.T += (dQ - dW * 1.6) / (this.m * cp); this.T = Math.max(T0, this.T); this.p = P0; const mn = P0 * V / (R * this.T); this.out = Math.max(0, this.m - mn) / dt; this.m = Math.min(this.m, mn);
    } else {
      this.out = 0;
      const dV = G.A * (this.mode === 'free' ? this.v : this.mode === 'crank' ? slider(this.th).d * this.w : 0) * dt;
      let dm = 0; if (this.leak > 0) { dm = orifice(0.8 * this.leak, this.p, this.T, P0) * dt - orifice(0.8 * this.leak, P0, T0, this.p) * dt; dm = Math.min(dm, this.m * 0.2); this.out = dm / dt; if (dm > 0) this.leaked += dm; }
      const c = cv(this.T); this.T += (dQ - dW - this.p * dV - dm * R * (dm > 0 ? this.T : this.T - (c + R) / R * (T0 - this.T) * 0)) / (this.m * c);
      this.T = clamp(this.T, 200, 3400); this.m = Math.max(1e-7, this.m - dm); this.work += (this.p - P0) * dV;
    }
    // 力學
    if (this.mode === 'free' && !this.stop) {
      const F = (this.p - P0) * G.A, f = this.v > 1e-6 ? this.load : Math.abs(F) > this.load ? this.load * Math.sign(F) : F;
      this.v += (F - f) / this.mp * dt; if (this.v < 0 && F > -this.load) this.v = 0; this.h += this.v * dt;
      if (this.h >= this.hMax) { this.h = this.hMax; this.vEnd = this.v; this.v = 0; this.stop = true; }
      if (this.h < 0.006) { this.h = 0.006; this.v = 0; }
    } else if (this.mode === 'crank') {
      const s = slider(this.th), Fg = (this.p - P0) * G.A; this.Tg = Fg * s.d;
      const fr = this.Tfric + this.Tload, mrec = 0.45, Ieff = this.I + mrec * s.d * s.d;
      let T = this.Tg - mrec * s.d * s.dd * this.w * this.w; const w0 = this.w;
      if (Math.abs(this.w) < 0.05 && Math.abs(T) < fr) { this.w = 0; T = 0; } else { const sg = Math.abs(this.w) > 0.05 ? Math.sign(this.w) : Math.sign(T); T -= sg * fr; this.w += T / Ieff * dt; if (w0 * this.w < 0 && Math.abs(this.Tg) < fr) this.w = 0; }
      this.th += this.w * dt; this.h = this.hOf(this.th);
    }
    if (!open) { this.p = this.m * R * this.T / (G.A * this.h); }
    // 未燃區等熵壓縮；已燃區由平均溫度反推
    this.Tu = this.xb < 1 ? T0 * Math.pow(Math.max(0.2, this.p / P0), 0.26) : this.T; this.Tb = this.xb > 0.01 ? clamp((this.T - (1 - this.xb) * this.Tu) / this.xb, this.T, 2900) : 2300;
    this.pMax = Math.max(this.pMax, this.p); this.t += dt;
  }
  advance(dt, sub = 2e-5) { const n = Math.max(1, Math.ceil(dt / sub)); for (let i = 0; i < n; i++) this.step(dt / n); }
}
// 漏氣面積（m²）：gap 為單邊間隙（mm）。沒有活塞環時整圈都漏；有環時只剩環的開口（端隙約 0.3 mm）× 間隙
export const leakArea = (gap, rings) => rings ? 0.0003 * gap * 1e-3 * 1.0 : Math.PI * G.B * gap * 1e-3 * 0.55;   // 0.55：狹長縫隙的流阻（估計值）

// ============================================================
// 第 1 章第 5 步：連續運轉（每圈點火一次、壓縮前不加壓：1860 年代 Lenoir 引擎的做法）
// ============================================================
export class Runner {
  constructor(o = {}) { Object.assign(this, { Rf: 0.15, tf: 0.04, load: 1.2, fire: 65 * RAD, w: 0, th: 0, on: true }, o); this.s = new Shot({ mode: 'crank', turb: 4, Tfric: 5, I: 0.004 }); this.s.th = this.th; this.setFly(this.Rf); this.phase = 'idle'; this.turns = 0; this.shots = 0; }
  setFly(r) { this.Rf = r; this.If = 0.5 * 7800 * Math.PI * r ** 4 * this.tf; this.s.I = 0.004 + this.If; }
  start(w = 24) { const s = this.s; s.th = 0; s.w = w; s.lid = true; s.fill(); this.phase = 'in'; this.turns = 0; this.shots = 0; this.stalled = false; }
  // 一圈：0–48° 吸入新鮮混合氣（1 bar）→ 點火 → 膨脹到 180° → 180–360° 排出（1 bar）
  step(dt) {
    const s = this.s, a0 = ((s.th / RAD) % 360 + 360) % 360; s.Tload = this.load * Math.min(4, (s.w / 25) ** 2);   // 負載像風扇：隨轉速平方增加，所以會停在一個穩定轉速
    if (this.phase === 'in' || this.phase === 'ex') { s.p = P0; s.m = P0 * G.A * s.h / (R * s.T); if (this.phase === 'in') { s.T = T0; s.xb = 0; } else s.T += (450 - s.T) * Math.min(1, dt / 0.03); s.Q = 0; }
    s.step(dt);
    const a = ((s.th / RAD) % 360 + 360) % 360;
    if (this.phase === 'in' && a >= this.fire / RAD && a < 180) { const w = s.w, tb = s.work; s.fill(); s.work = tb; s.w = w; if (this.on) { s.ignite(); this.shots++; } this.phase = 'pow'; }
    else if (this.phase === 'pow' && a >= 180) this.phase = 'ex';
    else if (a < a0 - 180) { if (this.phase !== 'pow') this.phase = 'in'; this.turns++; }
    if (Math.abs(s.w) < 0.4) this.stalled = true;
  }
  advance(dt, sub = 4e-5) { const n = Math.max(1, Math.ceil(dt / sub)); for (let i = 0; i < n && !this.stalled; i++) this.step(dt / n); }
}

// ============================================================
// 第 2–4 章：完整循環（曲軸角域）。c：循環角 0–720°，0 = 進氣上死點、360 = 壓縮上死點（點火）
// ============================================================
export const VT = { ivo: 10, ivc: 45, evo: 45, evc: 12 };   // 進氣門：上死點前開、下死點後關；排氣門：下死點前開、上死點後關（度，估計值）
export function valveLift(c, vt = VT) {   // 回傳 { in, ex }（m）；曲線為 sin² 型（示意）
  const f = (a, b) => { let d = c; if (d < a) d += 720; if (d > a + 720) d -= 720; return d >= a && d <= b ? Math.sin(Math.PI * (d - a) / (b - a)) ** 2 : 0; };
  const li = Math.max(f(-vt.ivo, 180 + vt.ivc), f(720 - vt.ivo, 900 + vt.ivc)), le = Math.max(f(540 - vt.evo, 720 + vt.evc), f(-180 - vt.evo, vt.evc));
  const flat = x => 1 - (1 - x) ** 1.6;
  return { in: G.lift * flat(li), ex: G.lift * 0.95 * flat(le) };
}
const wiebe = (u, m = 2, a = 5) => u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-a * Math.pow(u, m + 1));
// Douaud–Eyzat 的係數乘上這個常數，讓 RON 95、壓縮比 10、最佳點火時機剛好在爆震邊緣（本模型的校正，估計值）
const KNOCK_K = 2.9;
export const DA = 0.5;   // 輸出取樣（度）
// 預設每 0.5° 積分一次、跑 3 個循環：拖滑桿時約 10 ms；和 0.125°、5 個循環比，扭矩與壓力差不到 1%
// o：cr 壓縮比、rpm、phi、spark（上死點前，度）、on（辛烷值 RON）、pin（進氣歧管壓力 Pa）、vt（氣門正時）
//    diesel: true 時 inj（噴油開始，上死點前）、cn（十六烷值）、phi 為整體當量比；motored: true 不燃燒
export function solveCycle(o = {}) {
  const q = Object.assign({ cr: 10, rpm: 2000, phi: 1.0, spark: 24, on: 95, pin: P0 * 0.98, vt: VT, diesel: false, inj: 10, cn: 50, idi: false, motored: false, burn: 1, ideal: false, knockOff: false, da: 0.5, nc: 3 }, o);
  const F = q.diesel ? DIESEL : GAS, hc = clearance(q.cr), Vc = hc * G.A, w = q.rpm * 2 * Math.PI / 60, dps = q.rpm * 6, dA = q.da, NC = q.nc, n = 720 / dA, dt = dA / dps;
  const Sp = 2 * G.S * q.rpm / 60, k = Math.round(DA / dA), N = 720 / DA;
  const out = { q, p: new Float32Array(N + 1), T: new Float32Array(N + 1), Tu: new Float32Array(N + 1), xb: new Float32Array(N + 1), V: new Float32Array(N + 1), tq: new Float32Array(N + 1), lin: new Float32Array(N + 1), lex: new Float32Array(N + 1), mi: new Float32Array(N + 1), me: new Float32Array(N + 1), m: new Float32Array(N + 1), Vc, hc };
  // 燃燒長度：火焰速度越慢、轉速越高（以角度計）越長（估計值，2000 rpm、理論混合比約 52°）
  const SL = Math.max(0.03, flameSpeed(q.phi)), S1 = flameSpeed(1.05), canBurn = !q.motored && (q.diesel ? q.phi > 0.02 : q.phi >= PHI_MIN && q.phi <= PHI_MAX);
  const dur = 52 * Math.pow(q.rpm / 2000, 0.28) * Math.pow(S1 / SL, 0.55) * Math.pow(10 / q.cr, 0.15) * q.burn;
  const ap = 9.5e-4, Lr = 0.40, Vp = 1.0e-4;   // 進氣歧管一根：截面 9.5 cm²、長 40 cm、氣門前容積 100 cc（估計值）
  let m, T, p, pp = q.pin, mr = 0, bf = 0.06, mfresh = 0;
  { const V = Vc; p = 1.05 * P0; T = 900; m = p * V / (R * T); }
  let ivcM = 0, res = {};
  for (let cyc = 0; cyc < NC; cyc++) {
    const last = cyc === NC - 1; let kn = 0, Tu = 0, pu0 = 0, Tu0 = 0, xb = 0, xk = 0, xbk = 1, fresh = 0, back = 0, short = 0, Wg = 0, Wp = 0, Qw = 0, pmax = 0, pmaxA = 360, Tmax = 0, Qin = 0, soc = null, idA = 0, idI = 0, pre = 0, mAir = 0, Tcmp = 0, pcmp = 0, dpm = 0, pPrev = p, kA = null, m50 = null;
    const resid = m * 1;
    for (let i = 0; i <= n; i++) {
      const c = i * dA, a = c * RAD, s = slider(a), V = Vc + G.A * s.x, dV = G.A * s.d * dA * RAD, L = valveLift(c, q.vt);
      if (i % k === 0 && last) { const j = i / k; out.p[j] = p; out.T[j] = T; out.Tu[j] = Tu || T; out.xb[j] = xb; out.V[j] = V; out.tq[j] = (p - P0) * s.d * G.A; out.lin[j] = L.in; out.lex[j] = L.ex; out.m[j] = m; }
      if (i === n) break;
      // --- 換氣 ---
      const Ai = 0.62 * Math.min(Math.PI * G.hv.in * 0.88 * L.in, Math.PI * (G.hv.in * 0.42) ** 2), Ae = 0.62 * Math.min(Math.PI * G.hv.ex * 0.88 * L.ex, Math.PI * (G.hv.ex * 0.42) ** 2);
      let dmi = 0, dme = 0, H = 0;
      if (Ai > 0) { const f = orifice(Ai, pp, 305, p, 1.38), b = orifice(Ai, p, T, pp, 1.33); dmi = (f - b) * dt; H += f * dt * 1005 * 305 - b * dt * (cv(T) + R) * T; if (f > 0) fresh += f * dt; back += b * dt; }
      { const pb = 1.06 * P0; if (Ae > 0) { const f = orifice(Ae, p, T, pb, 1.3), b = orifice(Ae, pb, 750, p, 1.33); dme = (f - b) * dt; H += b * dt * (cv(750) + R) * 750 - f * dt * (cv(T) + R) * T; } }
      mr += (ap / Lr * (q.pin - pp) - 0.5 * Math.abs(mr) * mr / (ap * 1.18 * Lr)) * dt; pp += 1.38 * R * 305 / Vp * (mr * dt - dmi); pp = clamp(pp, 2e4, 2.5e5);
      // --- 燃燒 ---
      let dQ = 0; const sinceS = c - (360 - (q.diesel ? q.inj : q.spark));
      if (c > 180 + q.vt.ivc && c - dA <= 180 + q.vt.ivc) { ivcM = m; mAir = Math.max(0, m - resid * 0.55 * 1) / (q.diesel ? 1 : 1 + q.phi / F.AFR); Tu0 = T; pu0 = p; }
      if (c > 180 + q.vt.ivc && c < 540 - q.vt.evo) {
        if (!q.diesel) {
          if (canBurn) { const x1 = kA !== null ? 1 - (1 - xbk) * Math.exp(-(c - kA) / 0.8) : wiebe(sinceS / dur); const xx = Math.max(xb, x1); dQ = (xx - xb) * mAir / F.AFR * F.LHV * heatFrac(q.phi) * 0.96; xb = xx; }
          Tu = Tu0 * Math.pow(p / pu0, 0.255);   // 未燃區等熵（γ ≈ 1.34）
          if (canBurn && xb < 0.97 && kA === null && c > 300) { const pat = p / P0; kn += dt * 1000 / (KNOCK_K * 17.68 * Math.pow(q.on / 100, 3.402) * Math.pow(pat, -1.7) * Math.exp(3800 / Tu)); if (kn >= 1 && !q.knockOff && xb < 0.95) { kA = c; xbk = xb; } }
        } else {
          Tu = T;
          if (canBurn && sinceS >= 0 && soc === null) { const pb = p / 1e5, Ea = 75 / (q.cn + 25);   // 著火延遲（ms，Watson；活化能隨十六烷值的比例取自 Hardenberg–Hase）
            idI += dt * 1000 / (3.45 * Math.pow(Math.max(1, pb), -1.02) * Math.exp(2100 * Ea / T) * (q.idi ? 0.8 : 1)); idA = sinceS;
            if (idI >= 1) { soc = c; pre = clamp(1 - 0.9 * Math.pow(Math.max(0.05, q.phi), 0.37) / Math.pow(Math.max(0.1, idA / dps * 1000), 0.26), 0.05, 0.6); if (q.idi) pre *= 0.4; } }   // 預混比例：Watson 關聯式
          if (soc !== null) { const u = c - soc, xp = wiebe(u / (7 * Math.pow(q.rpm / 2000, 0.3)), 1.6, 6), xd = wiebe(u / (34 + 60 * q.phi), 0.25, 5) , xx = Math.max(xb, pre * xp + (1 - pre) * xd); dQ = (xx - xb) * mAir / F.AFR * F.LHV * q.phi * 0.985; xb = xx; }
        }
      }
      if (m50 === null && xb >= 0.5) m50 = c - 360;
      // --- 散熱（Hohenberg）、能量平衡 ---
      const hw = q.ideal ? 0 : 130 * Math.pow(V, -0.06) * Math.pow(p / 1e5, 0.8) * Math.pow(T, -0.4) * Math.pow(Sp + 1.4, 0.8) * (q.idi ? 1.35 : 1);
      const dW = hw * (2.25 * G.A + Math.PI * G.B * (hc + s.x)) * (T - 440) * dt; Qw += dW;
      const cvT = cv(T), dm = dmi - dme; Qin += dQ;
      T += (dQ - dW - p * dV + H - dm * cvT * T) / (m * cvT); m = Math.max(1e-6, m + dm); T = clamp(T, 220, 3600);
      const s2 = slider(a + dA * RAD), pn = m * R * T / (Vc + G.A * s2.x);
      if (c >= 180 && c < 540) Wg += (p + pn) / 2 * dV; else Wp += (p + pn) / 2 * dV;
      if (c > 200 && c < 520 && !(kA !== null)) dpm = Math.max(dpm, (pn - p) / dA);
      p = pn; if (Math.abs(c - (360 - 12)) < dA) { } if (Math.abs(c - 360) < dA / 2) { Tcmp = T; pcmp = p; }
      if (p > pmax) { pmax = p; pmaxA = c; } Tmax = Math.max(Tmax, T);
      if (last && i % k === 0) { const j = i / k; out.mi[j] = dmi / dt; out.me[j] = dme / dt; }
    }
    // 摩擦平均有效壓力（Barnes–Moss 型，汽油；柴油加 0.5 bar 估計）
    const kr = q.rpm / 1000, fmep = q.ideal ? 0 : (0.97 + 0.15 * kr + 0.05 * kr * kr + (q.diesel ? 0.5 : 0)) * 1e5;
    const W = Wg + Wp, mf = Qin / F.LHV / (0.97);
    res = { pmax, pmaxA: pmaxA - 360, Tmax, Wg, Wp, W, Qin, Qw, imep: W / G.Vd, imepg: Wg / G.Vd, bmep: W / G.Vd - fmep, fmep, mAir, mFuel: q.motored ? 0 : mAir / F.AFR * q.phi, eta: 0, volEff: mAir / (P0 / (R * T0) * G.Vd), knock: kA, kFrac: kA === null ? 0 : 1 - xbk, kI: kn, soc: soc === null ? null : soc - 360, idA, pre, dur, Tcmp, pcmp, dpm: dpm / 1e5, back, m50, resid: resid / Math.max(ivcM, 1e-9) };
    const E = res.mFuel * F.LHV; res.eta = E ? Wg / E : 0; res.etab = E ? res.bmep * G.Vd / E : 0; res.torque = res.bmep * G.Vd / (4 * Math.PI); res.power = res.torque * w;
  }
  Object.assign(out, res);
  // 爆震：把末端氣體同時燒掉造成的壓力波疊回曲線（第一圓周模態約 6–7 kHz；振幅依剩餘未燃比例估計）
  out.pk = out.p; if (out.knock !== null) { out.pk = Float32Array.from(out.p); const f = 6400, A = Math.min(25e5, 45e5 * out.kFrac); for (let j = 0; j <= N; j++) { const d = j * DA - out.knock; if (d > 0 && d < 60) out.pk[j] += A * Math.exp(-d / 14) * Math.sin(2 * Math.PI * f * d / dps); } }
  return out;
}
export const sample = (arr, c) => { const u = (((c % 720) + 720) % 720) / DA, i = Math.floor(u), f = u - i; return arr[i] + (arr[Math.min(i + 1, arr.length - 1)] - arr[i]) * f; };
export const ottoEff = (r, k = 1.4) => 1 - Math.pow(r, 1 - k);
