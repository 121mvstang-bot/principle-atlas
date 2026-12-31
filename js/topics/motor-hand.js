// 原理圖鑑｜馬達頁的手：每一步直接抓 3D 零件。數值仍放在 motor-lab.js 的 dc／br／bl／sv／st，這裡只改它們並跟著動模型
//   1 轉線圈  2 轉線圈、拉開碳刷  3 夾住轉軸  4 把外殼往上拔  5–7 撥外殼、按線圈、轉定子磁場  8–9 拉線圈換粗細、按住外殼  10 加電池  11 扳擺臂  12 撥轉子
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1500';
import * as MG from './motor-geo.js?v=1500';
import { plastic } from './drone-kit.js?v=1500';
import { grabLab, proxy } from './grab-lab.js?v=1500';

const V = (...p) => new THREE.Vector3(...p), O = V(0, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), X1 = V(1, 0, 0), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), TAU = Math.PI * 2;
export function motorHand({ renderer, scene, camera, active, reduce, M, models, OR, RW, C, dc, br, bl, sv, st, PM, step, resync, XP, aim, ops }) {
  const G = grabLab({ view: 'motor', renderer, scene, camera, active, reduce }), B = models.bldc, D = models.brushed, H = { brush: 0, pinch: false, hold: false, turn: false, off: 0, offV: 0 };
  const on = (...a) => () => a.includes(step()), all = () => resync();

  // ---------- 有刷 ----------
  let rate = 0, last = 0;
  G.add({ on: on(0, 1), kind: 'rot', objs: () => [D.coil1, D.coil3], at: () => O, arrowAt: () => V(0, 0, 0.3), dir: () => Z, r: 0.25, start: () => { H.turn = true; dc.free = false; dc.w = 0; rate = 0; last = performance.now(); },
    move: d => { dc.th += d; const n = performance.now(), dt = Math.max(0.008, (n - last) / 1000); last = n; rate = rate * 0.6 + d / dt * 0.4; if (step() === 0) all(); }, end: () => { H.turn = false; dc.w = performance.now() - last > 120 ? 0 : clamp(rate, -9, 9); if (step() === 0) dc.free = true; } });
  G.add({ on: on(1), kind: 'lin', objs: () => D.brush[0], at: () => V(0.13 + H.brush, 0, D.ZC), arrowAt: () => V(0.19, 0.09, D.ZC), dir: () => X1, r: 0.09, pad: 0.05, start: () => { H.lift = true; }, move: d => { H.brush = clamp(H.brush + d, 0, 0.07); }, end: () => { H.lift = false; } });
  // 夾軸的兩塊膠墊：往下壓就夾緊
  const jaw = new THREE.Group(), pad = s => { const p = new THREE.Group(); p.add(M(PG.slab(PG.rect(0.12, 0.05, 0.012), -0.03, 0.03, { b: 0.006 }), '#4d5763')); p.children[0].position.y = s * 0.045; const f = M(PG.slab(PG.rect(0.1, 0.02, 0.006), -0.028, 0.028, { b: 0.004 }), plastic('#d9480f')); f.position.y = s * 0.012; p.add(f); jaw.add(p); return p; }, JU = pad(1), JD = pad(-1); jaw.position.z = 0.565; jaw.visible = false; D.group.add(jaw);
  const gap = () => 0.016 + 0.07 * (1 - br.load / 100);
  G.add({ on: on(2), kind: 'lin', objs: () => [JU], glow: () => [JU, JD], at: () => V(0, gap() + 0.05, 0.565), arrowAt: () => V(0, gap() + 0.16, 0.565), dir: () => V(0, -1, 0), r: 0.09, pad: 0.06, move: d => { br.load = clamp(br.load + d / 0.07 * 100, 0, 100); all(); } });

  // ---------- 無刷：爆炸圖 ----------
  let xs = 0; const bell = () => XP().on ? XP().grip() : [B.rotor];
  G.add({ on: on(3), kind: 'lin', objs: bell, glow: bell, at: () => V(0, 0.1 + 0.58 * XP().k, 0), arrowAt: () => V(0, 0.3 + 1.05 * XP().k, 0), dir: () => Y, r: 0.13, start: () => { xs = XP().k; }, move: (d, sum) => { XP().set(clamp(xs + sum / 0.75, 0, 1)); all(); }, end: s => { if (Math.abs(s) < 0.015) XP().choose('bell'); } });
  // ---------- 無刷：剖面圖。圖貼在切面上，抓的是蓋在上面、看不見的環和齒 ----------
  const up = (r0, r1, a0, a1) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); return new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false, curveSegments: 60 }).rotateX(-Math.PI / 2); };
  const flat = new THREE.Group(); flat.position.y = 0.006; B.group.add(flat);
  const ring = proxy(up(0.78 * RW, 0.965 * RW, 0, TAU - 1e-4), flat), hub = proxy(up(0.08 * RW, 0.3 * RW, 0, TAU - 1e-4), flat), w = TAU / 24 * 0.92, phase = [0, 1, 2].map(x => proxy(PG.merge(B.coils.map((c, i) => c.x === x ? up(0.31 * RW, 0.73 * RW, i * TAU / 12 - w, i * TAU / 12 + w) : null).filter(Boolean)), flat)), stator = [hub, ...phase];
  G.add({ on: on(4, 5, 6), kind: 'rot', objs: () => [ring], at: () => O, arrowAt: () => V(0, 0.012, 0), turn: 1.1, dir: () => Y, r: RW * 0.87, start: () => { H.turn = true; }, move: d => { B.ang += d; }, end: () => { H.turn = false; B.w = 0; } });
  for (const x of [0, 1, 2]) G.add({ on: on(4), kind: 'press', objs: () => [phase[x]], at: () => O, start: () => { bl.only = bl.only === x ? -1 : x; all(); } });
  G.add({ on: on(5), kind: 'press', objs: () => stator, at: () => O, start: () => { document.getElementById('b-step').click(); } });
  G.add({ on: on(6), kind: 'rot', objs: () => stator, at: () => O, arrowAt: () => V(0, 0.012, 0), dir: () => Y, r: RW * 0.5, move: d => { bl.beta = clamp(bl.beta - d * 57.3, -30, 60); all(); } });

  // ---------- 無刷：線的粗細、按住外殼、電池、螺旋槳 ----------
  const lv = kv => Math.round(clamp(Math.log(kv / 300) / Math.log(10), 0, 1) * 12), cache = { }, wound = kv => { const l = lv(kv); if (!cache[l]) { const r = clamp(0.0052 * Math.sqrt(300 * 10 ** (l / 12) / PM.kv), 0.0031, 0.0084), half = TAU / 12 * 0.13, nw = 0.9 * RW * Math.sin(half) + 0.004; cache[l] = MG.coil({ w: nw, h: 0.15, x0: 0.36 * RW, x1: 0.6 * RW, r, layers: Math.max(1, Math.round(0.0156 / r)), seg: r < 0.004 ? 3 : 5 }); } return cache[l]; };
  const kvS = [7, 9], coils = () => B.coils.map(c => c.mesh);
  let kv0 = 0; G.add({ on: () => kvS.includes(step()), kind: 'lin', objs: coils, at: () => V(0.12, 0, 0.18), arrowAt: () => step() === 9 ? V(0.05, -0.02, 0.4) : V(0.06, 0, 0.36), dir: () => Y, r: 0.12, start: () => { kv0 = bl.kv; }, move: (d, s) => { bl.kv = clamp(Math.round(kv0 * 10 ** (s / (step() === 9 ? 0.9 : 0.45)) / 50) * 50, 300, 3000); all(); } });
  let base = 0; G.add({ on: on(7, 8), kind: 'press', objs: () => [B.rotor], at: () => O, start: () => { H.hold = true; base = step() === 7 ? bl.I : bl.Ih; }, end: () => { H.hold = false; H.back = true; } });
  // 扭矩箭頭：繞著外殼的弧，越長越有力
  const arcs = {}, tauM = new THREE.MeshStandardMaterial({ color: '#3b8fd6', roughness: 0.6 }), tauA = new THREE.Mesh(new THREE.BufferGeometry(), tauM); tauA.position.y = 0.19; tauA.visible = false; B.group.add(tauA);
  const arc = n => arcs[n] ||= (() => { const a = n * 0.12, R = 0.2; return PG.merge(new THREE.TorusGeometry(R, 0.009, 10, 4 + n * 2, a).rotateX(-Math.PI / 2), new THREE.ConeGeometry(0.026, 0.06, 16).rotateX(-Math.PI / 2).translate(R, 0, -0.024).rotateY(a)); })();
  // 第 10 步：螺旋槳與電池，尺寸照外殼同一個比例
  const rig = new THREE.Group(), S = RW * 0.96 / 17, cells = [], green = new THREE.MeshStandardMaterial({ color: '#2f9e44', roughness: 0.6 }); let prop = null, lift = null; rig.visible = false; B.group.add(rig);
  for (let i = 0; i < 6; i++) { const c = M(PG.slab(PG.rect(75 * S, 6 * S, 0.03), -17 * S, 17 * S, { b: 0.02, seg: 2 }), plastic('#ffbf47')); c.position.y = (i + 0.5) * 6.6 * S; cells.push(c); }
  const pack = new THREE.Group(), tray = M(PG.slab(PG.rect(80 * S, 3 * S, 0.02), -19 * S, 19 * S, { b: 0.012 }), '#4d5763'); tray.position.y = -1.6 * S; pack.add(tray, ...cells); pack.position.set(-1.45, -0.1, 0.95); rig.add(pack);
  { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 14).translate(0, 0.5, 0), green), hd = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 20).translate(0, 0.055, 0), green); lift = new THREE.Group(); lift.add(sh, hd); lift.sh = sh; lift.hd = hd; lift.position.y = 0.32; rig.add(lift); }
  const loadProp = () => { if (prop === null) { prop = false; import('../drone/quad-model.js?v=1500').then(q => { prop = M(q.driveGeo().ccw.clone().scale(S, S, S), plastic('#4a515b')); prop.position.y = 0.19; B.rotor.add(prop); prop.visible = step() === 9; }); } };
  let c0 = 0; G.add({ on: on(9), kind: 'lin', objs: () => [tray, ...cells.filter(c => c.visible)], at: () => V(-1.45, -0.1 + bl.cells * 6.6 * S, 0.95), arrowAt: () => V(-1.45, 0.12 + bl.cells * 6.6 * S, 0.95), dir: () => Y, r: 0.15, start: () => { c0 = bl.cells; }, move: (d, s) => { bl.cells = clamp(Math.round(c0 + s / (6.6 * S)), 1, 6); all(); } });
  // 滿油門時槳轉得到多快：電壓的極限和「扭矩 ∝ 轉速²」的交點
  const full = () => { const o = ops(), kt = 60 / (TAU * bl.kv), R = PM.R * (PM.kv / bl.kv) ** 2, U = bl.cells * 3.7; if (!o) return { k: 0, I: 0, R }; let a = 0, b = o.full.n; const v = n => (o.full.q * (n / o.full.n) ** 2 / kt) * R + n / bl.kv; if (v(b) > U) for (let i = 0; i < 24; i++) { const m = (a + b) / 2; v(m) > U ? b = m : a = m; } const n = b; return { k: n / o.full.n, I: o.full.q * (n / o.full.n) ** 2 / kt, R }; };

  // ---------- 伺服、步進 ----------
  const SV = models.servo, SP = models.stepper;
  G.add({ on: on(10), kind: 'rot', objs: () => [SV.out], at: () => V(0.13, 0.2, 0.02), dir: () => Y, r: 0.15, turn: 0.9, pad: 0.05, start: () => { H.turn = true; }, move: d => { sv.angle = clamp(sv.angle - d * 57.3, -120, 120); }, end: () => { H.turn = false; } });
  G.add({ on: on(11), kind: 'rot', objs: () => [SP.rotor], at: () => O, arrowAt: () => V(0, 0.2, 0), dir: () => Y, r: 0.13, start: () => { H.turn = true; }, move: d => { H.off += d; }, end: () => { H.turn = false; } });

  return { H, full, find: id => ({ ring: [ring], teeth: phase, A: [phase[0]], B: [phase[1]], C: [phase[2]], jaw: [JU, JD], tau: [tauA], pack: [pack], lift: [lift], prop: prop ? [prop] : [] })[id], reset() { H.brush = H.off = H.offV = 0; H.turn = H.hold = H.back = H.lift = false; H.off0 = 0; B.w = 0; for (const c of B.coils) c.mesh.geometry = kvS.includes(step()) ? wound(bl.kv) : OR.coil; if (step() === 9) loadProp(); G.reset(); },
    tick(dt) { const k = step();
      if (!H.lift && H.brush) H.brush = Math.max(0, H.brush - dt * 0.6); for (const b of D.brush) b.forEach((m, i) => { if (!i && b === D.brush[0]) m.position.x = H.brush; });
      jaw.visible = k === 2; JU.position.y = gap() - 0.016; JD.position.y = -JU.position.y;
      if (kvS.includes(k)) { const g = wound(bl.kv); if (B.coils[0].mesh.geometry !== g) for (const c of B.coils) c.mesh.geometry = g; }
      if (H.hold || H.back) { const key = k === 7 ? 'I' : 'Ih', top = k === 7 ? 50 : 52, goal = H.hold ? top : base; bl[key] += clamp(goal - bl[key], -90 * dt, 60 * dt); if (Math.abs(goal - bl[key]) < 0.05) { bl[key] = goal; H.back = false; } if (!H.hold && !H.back) bl[key] = base; bl[key] = +bl[key].toFixed(1); all(); }
      const t = 60 / (TAU * bl.kv) * bl.I, n = Math.round(clamp(Math.sqrt(t / 1.6), 0, 1) * 40); tauA.visible = k === 7 && n > 0; if (tauA.visible) tauA.geometry = arc(n);
      rig.visible = k === 9; if (prop) prop.visible = k === 9; if (k === 9) { cells.forEach((c, i) => { c.visible = i < bl.cells; }); const L = 0.05 + 0.75 * full().k ** 2; lift.sh.scale.y = L; lift.hd.position.y = L; }
      if (!H.turn && k === 11) { const P = SP.P, goal = Math.round(H.off / P) * P; H.offV += ((goal - H.off) * 900 - H.offV * 22) * dt; H.off += H.offV * dt; } else H.offV = 0;
      return G.tick(dt); } };
}
