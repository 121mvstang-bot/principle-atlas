// 原理圖鑑｜電子調速器頁的手：1 拔電池插頭  2 按開關（同一組上下都開＝短路）  3、4、5、8 推桿  4 按住馬達加負載  5 晃訊號線  6 按處理器或對調馬達線  7 掀飛控、燒掉一顆開關
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1490';
import { grabLab, proxy } from './grab-lab.js?v=1490';
const V = (...p) => new THREE.Vector3(...p), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), X1 = V(1, 0, 0), Y1 = V(0, 1, 0), TAU = Math.PI * 2;
const FADE = { 2: { at: [0.62, -0.1, 0.62], key: 'duty', a: 0, b: 100, st: 1 }, 3: { at: [1.02, -0.1, 0.66], key: 'beta', a: 0, b: 30, st: 1 }, 4: { at: [-0.75, -0.1, 0.92], key: 'thr', a: 0, b: 100, st: 1 }, 7: { at: [0, -0.1, 0.54], key: 'I', a: 0, b: 60, st: 0.5 } }, L = 0.86;
export function escHand({ renderer, scene, camera, active, reduce, es, W, plastic, M, resync, ROWS, PE }) {
  const G = grabLab({ view: 'esc', renderer, scene, camera, active, reduce }), on = (...a) => () => a.includes(es.step), { single, stack, fets, bellG, MOT, mcu, sigWire, swapA, swapB, motorWires, fc, fets4, plug } = W;
  const H = { plug: 0, snap: 0, short: null, hp: 0, lp: 2, goal: null, load: 0, held: false, noise: 0, swap: 1, lift: 0, burn: null, burnT: 0, over: 0, stall: 0 };
  // 推桿：一支桿子管這一步的一個量
  const fd = new THREE.Group(), kn = new THREE.Group(); scene.add(fd); fd.add(M(PG.slab(PG.rect(L + 0.2, 0.2, 0.05), 0, 0.05, { b: 0.012, seg: 2, holes: [PG.rect(L + 0.06, 0.022, 0.01)] }).rotateX(-Math.PI / 2), plastic('#4d5763')), kn);
  kn.add(M(PG.slab(PG.rect(0.075, 0.15, 0.02), 0.052, 0.12, { b: 0.014, seg: 2 }).rotateX(-Math.PI / 2), plastic('#d9480f')), M(PG.slab(PG.rect(0.012, 0.15, 0.004), 0.119, 0.123, { b: 0.001 }).rotateX(-Math.PI / 2), plastic('#fbfcfd'), false));
  const F = () => FADE[es.step];
  let u0 = 0; G.add({ on: () => !!F(), objs: () => [kn], at: () => fd.position.clone().add(V(kn.position.x, 0.1, 0)), arrowAt: () => fd.position.clone().add(V(kn.position.x, 0.2, 0)), dir: () => X1, r: 0.13, pad: 0.11, start: () => { u0 = es[F().key]; }, move: (d, s) => { const f = F(); es[f.key] = clamp(Math.round((u0 + s / L * (f.b - f.a)) / f.st) * f.st, f.a, f.b); resync(); } });
  // 1 電池插頭
  let p0 = 0; G.add({ on: on(0), objs: () => [plug], at: () => V(-1.6 - H.plug, 0, -0.05), arrowAt: () => V(-1.52 - H.plug, 0.17, -0.05), dir: () => V(-1, 0, 0), r: 0.13, pad: 0.1, start: () => { p0 = H.plug; }, move: (d, s) => { H.plug = clamp(p0 + s, 0, 0.8); }, end: () => { H.snap = H.plug > 0.12 ? 0.7 : 0; } });
  // 2 六顆開關：按上面的換來源、按下面的換回路
  fets.forEach((leg, p) => leg.forEach((f, s) => G.add({ on: on(1), kind: 'press', objs: () => [f.mesh], at: () => V(), start: () => { if (s) H.lp = p; else H.hp = p; es.paused = true; const i = ROWS.findIndex(r => r.p === H.hp && r.n === H.lp); if (i < 0) { H.short = p; H.goal = null; } else { H.short = null; H.goal = (i + 0.5) * Math.PI / 3; } W.pauseBtn(); } })));
  G.add({ on: on(1), kind: 'rot', objs: () => [bellG], at: () => MOT, arrowAt: () => MOT.clone().add(V(0, 0.24, 0)), dir: () => Y1, r: 0.2, start: () => { H.short = H.goal = null; H.turn = true; }, move: d => { es.ang -= d * es.dir; W.update(); }, end: () => { H.turn = false; } });
  G.add({ on: on(3), kind: 'press', objs: () => [bellG], at: () => MOT, start: () => { H.held = true; }, end: () => { H.held = false; } });
  // 5 晃訊號線
  G.add({ on: on(4), kind: 'free', arrow: false, objs: () => [sigWire], at: () => V(-1.0, 0.05, 0.36), dir: () => Y1, move: (d, s, dx, dy) => { H.noise = Math.min(1, H.noise + Math.hypot(dx, dy) / 60); } });
  // 6 韌體改轉向、對調兩條馬達線
  G.add({ on: on(5), kind: 'press', objs: () => [mcu], at: () => V(-0.24, 0.05, 0.12), start: () => { es.dir *= -1; resync(); } });
  G.add({ on: on(5), kind: 'press', objs: () => H.swap > 0 ? [motorWires[0], motorWires[2]] : [swapA, swapB], at: () => V(1, 0, 0), start: () => { H.swap *= -1; } });
  // 7 掀飛控、按開關燒掉一顆
  const stk = () => es.layout === 'stack';
  G.add({ on: () => es.step === 6 && stk(), objs: () => [fc], at: () => V(0, 0.36 + H.lift, 0), arrowAt: () => V(0.2, 0.55 + H.lift, 0), dir: () => Y1, r: 0.12, move: d => { H.lift = clamp(H.lift + d, 0, 0.42); W.ribbon(H.lift); } });
  G.add({ on: () => es.step === 6 && stk(), kind: 'press', objs: () => fets4.map(f => f.mesh), at: () => V(), start: () => { H.burn = H.burn ? null : 'stack'; } });
  G.add({ on: () => es.step === 6 && !stk(), kind: 'press', objs: () => fets.flat().map(f => f.mesh), at: () => V(), start: () => { H.burn = H.burn ? null : 'single'; } });
  const smoke = Array.from({ length: 14 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshBasicMaterial({ color: '#7d858e', transparent: true, opacity: 0, depthWrite: false })); m.raycast = () => {}; m.visible = false; m.userData.t = i / 14; scene.add(m); return m; });
  return { H, short(p) { H.hp = H.lp = p; H.short = p; H.goal = null; es.paused = true; W.pauseBtn(); }, reset() { Object.assign(H, { plug: 0, snap: 0, short: null, hp: 0, lp: 2, goal: null, load: 0, held: false, turn: false, noise: 0, swap: 1, lift: 0, burn: null, burnT: 0, over: 0, stall: 0 }); W.ribbon(0); G.reset(); },
    tick(dt) { const f = F(), go = (a, b, r) => a + clamp(b - a, -r * dt, r * dt); fd.visible = !!f; if (f) { fd.position.set(...f.at); kn.position.x = ((es[f.key] - f.a) / (f.b - f.a) - 0.5) * L; }
      if (!G.dragging) H.plug = go(H.plug, H.snap, 1.6); plug.position.x = -H.plug; plug.visible = es.step === 0;
      H.load = go(H.load, H.held ? 1 : 0, 3); H.noise = Math.max(0, H.noise - dt * 0.9); H.stall = H.held && es.beta > 18 ? Math.min(1, H.stall + dt * 1.6) : Math.max(0, H.stall - dt * 2);
      H.over = es.step === 7 && es.I > PE.A ? Math.min(1, H.over + dt * 0.25 * (1 + (es.I - PE.A) / 6)) : Math.max(0, H.over - dt * 0.6); H.burnT = go(H.burnT, H.burn || H.short != null ? 1 : 0, 1.4);
      const s6 = H.swap < 0 && es.step === 5; for (const p of [0, 2]) motorWires[p].visible = !s6; swapA.visible = swapB.visible = s6; fc.position.y = H.lift;
      // 冒煙：短路的那一組、燒掉的那一顆、長時間超過額定
      const at = H.short != null ? [W.FX[H.short], 0.06, 0] : H.burn === 'stack' ? [0.19, 0.05, 0.19] : H.burn ? [W.FX[1], 0.06, -0.14] : [W.FX[1], 0.06, 0], q = Math.max(H.burnT, H.over);
      smoke.forEach(m => { m.visible = q > 0.15; if (!m.visible) return; m.userData.t = (m.userData.t + dt * 0.5) % 1; const t = m.userData.t; m.position.set(at[0] + Math.sin(t * 8 + m.id) * 0.08 * t, at[1] + t * 0.75, at[2] + Math.cos(m.id) * 0.06 * t); m.scale.setScalar(0.4 + t * 1.6); m.material.opacity = 0.5 * q * Math.sin(Math.PI * t); });
      return G.tick(dt); } };
}
