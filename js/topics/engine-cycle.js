// 原理圖鑑｜引擎頁第 2–4 章共用：把 solveCycle 算好的一個循環放進 3D（活塞、氣門、氣體、粒子、火花），可播放、可拖曲軸
import { solveCycle, sample, valveLift, flameRadius, VT, G, R, P0, RAD, DA } from './engine-core.js?v=1410';
import { PATHS } from './engine-head.js?v=1410';
const N0 = 230, MREF = P0 / (R * 298) * G.Vd, mod = (a, b) => ((a % b) + b) % b;
export const STROKES = [['進氣', '#4dabf7'], ['壓縮', '#7c6ff0'], ['動力', '#e8590c'], ['排氣', '#868e96']];
export function makeCycle(X) {
  const { stage } = X, { gas, pose, arrow } = stage, C = { c: 200, play: true, rpm: 24, opt: {}, vt: VT, res: null, n: 0, slowAt: true };
  C.set = (o, merge = true) => { C.opt = merge ? { ...C.opt, ...o } : { ...o }; C.vt = C.opt.vt || VT; C.res = solveCycle(C.opt); X.head.setTiming(C.vt); pose.hc = C.res.hc; return C.res; };
  C.press = { in: 0, ex: 0 }; C.lift = c => { const l = valveLift(mod(c, 720), C.vt); if (C.press.in > l.in) l.in = C.press.in; if (C.press.ex > l.ex) l.ex = C.press.ex; return l; };   // press：用手壓開的氣門（m）
  C.stroke = () => Math.floor(mod(C.c, 720) / 180);
  C.state = (c = C.c) => { const r = C.res, xb = sample(r.xb, c), T = sample(r.T, c), Tu = xb < 1 && xb > 0 ? sample(r.Tu, c) : T, p = sample(r.p, c), h = sample(r.V, c) / G.A, Tb = xb > 0.01 ? Math.max(T, Math.min(2950, (T - (1 - xb) * Tu) / xb)) : 800;
    const vb = xb <= 0 ? 0 : xb >= 0.999 ? 1 : xb * Tb / (xb * Tb + (1 - xb) * Tu); return { xb, T, Tu, Tb, p, h, m: sample(r.m, c), rf: xb <= 0 ? 0 : flameRadius(vb * G.A * h, h) }; };
  C.seed = () => { const s = C.state(), n = Math.round(N0 * s.m / MREF); gas.fill(C.res.q.diesel ? 0 : C.res.q.phi, n); if (s.xb >= 0.99) for (const p of gas.P) p.b = 1; C.last = C.c; };
  C.jump = c => { C.go = c; C.play = false; X.ui.bar(); };
  // 直接轉到某一格（按行程按鈕時平順轉過去）
  C.tick = dt => { if (C.go != null) { let d = mod(C.go - C.c + 360, 720) - 360; if (Math.abs(d) < 1.5) { C.c = C.go; C.go = null; } else C.c += Math.sign(d) * Math.min(Math.abs(d), dt * Math.max(60, Math.abs(d) * 4)); }
    else if (C.play && !X.hold) { const c = mod(C.c, 720), near = C.slowAt && c > 325 && c < 420 ? 0.3 : 1; C.c += dt * (C.win ? C.win[2] : C.rpm * 6 * near);
      if (C.win && C.c >= C.win[1]) { C.hold = (C.hold || 0) + dt; C.c = C.win[1]; if (C.hold > 0.7) { C.hold = 0; C.rewind(); } } } };
  // win = [起, 迄, 每秒幾度]：只重複播放燃燒前後這一段
  C.rewind = () => { C.c = C.win ? C.win[0] : 0; C.last = null; C.rung = false; C.seed(); };
  // 放進 3D；o.arrow：畫活塞推力，o.flash：火花亮度
  C.place = (dt, o = {}) => {
    const c = mod(C.c, 720), s = C.state(), L = C.lift(c), dc = C.last == null ? 0 : C.c - C.last, r = C.res; pose.mode = 'crank'; pose.th = c * RAD; stage.apply(); X.head.set(c, L);
    const yH = pose.yHead, sh = p => [p[0], p[1] + yH, p[2]]; gas.S.paths = { in: PATHS.in.map(sh), ex: PATHS.ex.map(sh) }; if (C.feed) feedPaths(yH);
    const phi = r.q.diesel ? 0 : r.q.phi; Object.assign(gas.S, { y0: pose.crown, y1: yH, T: s.T, Tu: s.Tu, Tb: s.Tb, xb: s.xb, rf: s.rf, den: s.m / (s.h * G.A) / 1.18, phi, lid: true, spark: C.top ? [0, -3, 0] : [1.5, -5, -12.5] });
    if (C.last != null && mod(C.last, 720) > 600 && c < 120) for (const p of gas.P) if (p.st === 0 && p.b) p.old = 1;
    if (c > 300 && c < 330) for (const p of gas.P) p.old = 0;
    fx(c, s, dt, yH);
    // 粒子數跟著缸內質量；往前轉時走氣道，往回拖時直接增減
    const t = Math.round(N0 * s.m / MREF), n = gas.count() + gas.P.reduce((a, p) => a + (p.st === 1), 0), cap = Math.max(2, Math.ceil(dt * 420));
    if (dc >= 0 && Math.abs(dc) < 40) { if (n < t - 1 && L.in > 2e-4) addIn(Math.min(cap, t - n), phi); else if (n > t + 1) gas.remove(Math.min(cap * 2, n - t), L.ex > 2e-4 ? 'ex' : L.in > 2e-4 ? 'in' : ''); else if (n < t - 6 && L.in <= 2e-4) gas.add(t - n, phi); }
    else if (Math.abs(n - t) > 3) { if (n < t) { gas.add(t - n, phi); if (s.xb >= 0.99) for (const p of gas.P) if (p.st === 0) p.b = 1; } else gas.remove(n - t); }
    // 火花
    const cs = 360 - (r.q.spark || 0); if (!r.q.diesel && !r.q.motored) gas.S.flash = c >= cs && c < cs + 7 ? 0.8 : 0;
    if (o.arrow !== false && !C.jet) { const F = (s.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, F > 0 ? -1 : 1, Math.abs(F) > 400 ? Math.min(82, 8 + Math.sqrt(Math.abs(F)) * 0.46) : 0); }
    if (c > 345 && c < 420 && s.xb > 0.02 && C.play) stage.pose.shake = Math.max(stage.pose.shake, 0.35);
    X.flow = Math.max(0.6, Math.min(4, (C.play ? C.rpm : 24) / 24)); C.last = C.c; return s; };
  // 進氣：有供油裝置時，燃料從噴油點加入，不和空氣一起從頭走
  function feedPaths(yH) { const sh = p => [p[0], p[1] + yH, p[2]], In = PATHS.in, S = gas.S; S.paths.inA = [[-190, 47, -8], [-150, 47, -8], [-112, 47.5, -8], [-80, 48, -8], ...In.slice(1)].map(sh); S.paths.inF = C.feedP ? C.feedP.map(sh) : [[-80, 60, -6], [-60, 50, -7], ...In.slice(2)].map(sh); }
  function addIn(n, phi) { if (!C.feed) return gas.add(n, phi, 'in');
    const f = phi / 5 / (1 + phi / 5); for (let i = 0; i < n; i++) Math.random() < f ? gas.add(1, 1e6, 'inF') : gas.add(1, 0, 'inA'); }
  // 爆震與柴油噴霧
  function fx(c, s, dt, yH) { const U = gas.U, r = C.res, kn = r.knock, K = 0.05, full = gas.S.full;
    if (kn != null && c >= kn && c < kn + 70) { const e = c - kn, g = Math.min(1, e / 5), rest = Math.min(1, r.kFrac * 3.2); U.auto1.value = Math.exp(-Math.max(0, e - 4) / 13); U.shock.value = rest * Math.exp(-e / 16);
      for (let i = 0; i < 6; i++) { const a = full ? i * 1.05 + 0.3 : (i % 3) * 1.1 + 0.4; U.kern.value[i].set(33 * Math.cos(a) * K, (yH - 4 - (i % 2) * 5) * K, (full ? 33 * Math.sin(a) : -16 * Math.sin(a) - 2) * K, i < 2 + rest * 6 ? g * (6 + 11 * rest) * K * (0.8 + 0.3 * (i % 3)) : 0); }
      if (!C.rung && e < 14) { C.rung = true; stage.pose.shake = 1.6 * rest + 0.4; for (const p of gas.P) if (p.st === 0 && !p.b) p.au = 1; if (C.onKnock) C.onKnock(rest); } }
    else { U.auto1.value = U.shock.value = 0; if (kn == null || c < kn) C.rung = false; }
    if (r.q.diesel) { const c0 = 360 - r.q.inj, dur = 8 + 30 * r.q.phi, e = c - c0, on = e > 0 && e < dur + 14, J = C.jet; U.sLen.value = on ? Math.min(37, 8 * Math.sqrt(e * 2.2)) * K : 0; U.sLiq.value = e < dur ? 1 : Math.max(0, 1 - (e - dur) / 14); U.sBurn.value = r.soc != null && c > 360 + r.soc ? Math.min(1, (c - 360 - r.soc) / 5) * (e < dur ? 1 : Math.max(0, 1 - (e - dur) / 16)) : 0;
      const P = J ? J.p : [0, -1.5, 0]; U.inj.value.set(P[0] * K, (yH + P[1]) * K, P[2] * K); U.sN.value = J ? 1 : 5; if (J) { U.sDir.value[0].set(...J.d).normalize(); U.sBurn.value = U.sBurn.value > 0 ? 1 : 0; if (!U.sBurn.value) U.sLen.value = 0; } else for (let i = 0; i < 5; i++) U.sDir.value[i].set(Math.cos(i * 1.2566 + 0.3), -0.055, Math.sin(i * 1.2566 + 0.3)).normalize();
      if (U.sBurn.value > 0.1 && !J && dt > 0) { let bn = 0; for (const p of gas.P) if (p.b) bn++; if (bn < N0 * r.q.phi * Math.min(1, s.xb + 0.15)) for (const p of gas.P) { if (p.st !== 0 || p.b) continue; const a = Math.atan2(p.z, p.x) - 0.3, d = Math.abs(a / 1.2566 - Math.round(a / 1.2566)) * 1.2566; if (d < 0.3 && Math.hypot(p.x, p.z) > 9 && Math.random() < dt * 5) p.b = 1; } }
      // 擴散燃燒：沒有單一火焰前緣，已燃區以整體變亮表示
      gas.S.Tu = s.T; if (s.xb > 0.01) { gas.S.rf = s.xb > 0.97 ? 0.09 : 0; gas.S.Tb = Math.max(1000, s.T); gas.S.xb = s.xb > 0.97 ? 1 : 0.001; } }
    else U.sLen.value = 0; }
  C.hand = { id: 'crk', kind: 'rot', tip: '拖曲軸', parts: ['crank', 'rod', 'cw', 'fly', 'piston'], at: () => [Math.sin(pose.th) * 74, Math.cos(pose.th) * 74, 26], down() { X.hold = true; C.play = false; C.go = null; X.ui.bar(); }, move(d) { C.c += d / RAD; }, up() { X.hold = false; } };
  // 直接按氣門：往下壓就開，放手彈簧推回去
  C.valveHand = (k, x) => ({ id: 'v' + k, kind: 'y', left: k === 'in', tip: k === 'in' ? '壓進氣門' : '壓排氣門', parts: k === 'in' ? ['vin', 'sprI'] : ['vex', 'sprE'], at: () => [x, pose.yHead + 112, 14], down() { C.pressing = k; C.play = false; X.ui.bar(); }, move(d) { C.press[k] = Math.max(0, Math.min(0.009, C.press[k] - d / 1000)); }, up() { C.pressing = null; } });
  C.springBack = dt => { for (const k of ['in', 'ex']) if (C.pressing !== k && C.press[k]) { C.press[k] *= Math.exp(-dt * 22); if (C.press[k] < 5e-5) C.press[k] = 0; } };
  C.playBtn = () => ({ id: 'play', label: C.play ? '暫停' : '播放', icon: C.play ? 'pause' : 'play', primary: !C.play });
  C.toggle = () => { C.play = !C.play; C.go = null; };
  // 圖：p–V、壓力–角度
  C.pv = (r = C.res) => { const a = []; for (let i = 0; i <= 720 / DA; i += 4) a.push([r.V[i] * 1e6, r.pk[i] / 1e5]); return a; };
  C.pa = (r = C.res, a0 = 0, a1 = 720, k = 'pk', q = 1e-5, st = 2) => { const a = []; for (let i = a0 / DA; i <= a1 / DA; i += st) a.push([i * DA, r[k][i] * q]); return a; };
  return C;
}
