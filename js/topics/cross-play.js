// 原理圖鑑｜Corolla Cross 頁第 3–6 章：可以直接玩的東西，和做錯的後果
// 打方向盤、壓卡鉗、踩踏板、抬輪子、打氣、拔維修插頭、拆 12 V 接頭；鎖死的輪胎會滑、壞掉的避震器會一直彈、沒氣的輪胎會塌
import * as THREE from 'three';
import { CAR } from './cross-spec.js?v=1490';
import { C, PG, TAU, V, box, clamp, cube, flex, hose, hoseGeo, lerp, ly, lz, merge } from './cross-geo.js?v=1490';
import { createGrab } from './grab.js?v=1490';
export function createPlay({ lab, kit, mods, s, want, U, UI, sh }) {
  const G = createGrab(lab), ch = mods.chassis.ref, hv = mods.hv.ref, M = (g, c, o) => { const m = kit.M(g, c, o); return m; }, root = new THREE.Group(); lab.scene.add(root); const grp = (...k) => { const g = new THREE.Group(); for (const o of k) g.add(o); root.add(g); return g; }, sec = n => s.sec === n, D = Math.PI / 180;
  Object.assign(U, { eps: 1, abs: 1, damp: 1, bq: 0, plug: 1, clamp12: 1, hold: '', wheelHold: '' });
  const Y = V(0, 1, 0), wp = o => { const p = V(0, 0, 0); o.updateWorldMatrix(true, false); return p.setFromMatrixPosition(o.matrixWorld); }, sync = () => lab.sync();
  // ---------- 1.1 打開引擎蓋、車門、尾門、加油口蓋：拉一下就開，點一下開關 ----------
  for (const [k, tip, r] of [['hood', '引擎蓋', 1.6], ['doorFL', '前門', 1.5], ['doorRL', '後門', 1.5], ['doorFR', '', 1.5], ['doorRR', '', 1.5], ['hatch', '尾門', 1.6], ['flap', '', 0.8]]) { const { at, dir, len } = sh.handle(k); let v0 = 0;
    G.add({ on: () => sh.ready() && (sec('1.1') && sh.mode() === 'solid' || sh.mode() !== 'off' && sec('7.1') && UI.sub === 0 && k === 'hood'), objs: () => sh.objs(k), pad: k === 'hatch' ? 1.6 : 0.7, at, dir: () => dir, r, tip: tip, tipAt: () => at().add(V(0, 0.9, 0)), start() { v0 = sh.amount(k); }, move(d, q) { sh.open(k, v0 + q / len); }, end(q) { sh.open(k, Math.abs(q) < 0.12 ? (v0 > 0.5 ? 0 : 1) : sh.amount(k) > (v0 > 0.5 ? 0.75 : 0.25) ? 1 : 0); lab.dirty(); } }); }
  // ---------- 5.1 方向盤 ----------
  const colD = V(4.0, 1.85, 0).normalize(), turn = d => { s.steer = clamp(s.steer + d / D * (sec('5.1') && !U.eps ? 0.4 : 1), -480, 480); sync(); };
  G.add({ on: () => sec('5.1'), objs: () => [ch.steer.rot], kind: 'rot', at: () => V(9.7, 9.35, 3.75), dir: () => colD, r: 2.3, tip: '轉方向盤', tipAt: () => V(9.6, 11.9, 3.75), move: turn });
  // 地上的輪跡：兩個前輪照目前角度會走的圓弧
  const NS = 40, tr = [0, 1].map(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((NS + 1) * 6), 3)); const I = []; for (let i = 0; i < NS; i++) I.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3); g.setIndex(I); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#e8590c', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false })); m.frustumCulled = false; m.raycast = () => {}; root.add(m); return m; });
  let tk = null; function trace(on) { for (const m of tr) m.visible = on; if (!on || tk === s.steer) return; tk = s.steer; const a = s.steer / 15 * D, T = Math.abs(a) < 0.004 ? 1e6 : CAR.wb / Math.tan(a), cx = CAR.wb, len = 26; tr.forEach((m, j) => { const p = m.geometry.attributes.position, z0 = j ? -7.8 : 7.8, rr = Math.hypot(cx, T - z0), sg = Math.sign(T), a0 = Math.atan2(-cx, -(T - z0) * sg);
    for (let i = 0; i <= NS; i++) { const l = i / NS * len; for (const [e, w] of [[0, -0.9], [1, 0.9]]) { let x, z; if (Math.abs(T) > 1e5) { x = -l; z = z0 + w; } else { const r = rr + w * sg * -1, b = l / rr, ux = Math.sin(a0 + b), uz = Math.cos(a0 + b); x = cx + ux * r; z = T + uz * r * sg; } p.setXYZ(2 * i + e, x, -0.07, z); } } p.needsUpdate = true; }); }
  // 3.4 按住或轉動前輪在 cross-hand.js

  // ---------- 5.2、5.3 煞車 ----------
  const setB = v => { want.brake = clamp(v, 0, 1); sync(); };
  G.add({ on: () => sec('5.2') && UI.bv !== 'disc', objs: () => [ch.brake.pedal], pad: 1, at: () => V(6.9, 5.1, 4.3), dir: () => V(-1, -0.12, 0), r: 1.1, tip: '踩踏板', tipAt: () => V(7.5, 4.3, 4.3), move: d => setB(want.brake + d * 0.75), end: () => setB(0) });
  G.add({ on: () => sec('5.2') && UI.bv === 'disc', objs: () => [ch.brake.K.fl.slide], at: () => V(-1.45, 3.65, 7.5), dir: () => V(0, 0, -1), r: 0.5, tip: '往內壓卡鉗', tipAt: () => V(-1.95, 3.75, 7.9), move: d => setB(want.brake + d * 1.6), end: () => setB(0) });
  // 碟盤發熱：疊一層發光的面，溫度越高越亮
  const heatM = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#ff3b0a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })), heatO = []; for (const k of ['fl', 'fr', 'rl', 'rr']) { const o = ch.brake.K[k].spin.children[0], m = new THREE.Mesh(o.userData.g0 || o.geometry, heatM[k[0] === 'f' ? 0 : 1]); m.raycast = () => {}; ch.brake.K[k].spin.add(m); heatO.push(m); }
  let heat = 0;

  // ---------- 5.3 路面：急煞時輪子鎖死或 ABS ----------
  const UX = 4.4, road = grp(), rot = new THREE.Group(), mv = new THREE.Group(); road.add(rot); rot.add(mv);
  const roadM = new THREE.MeshStandardMaterial({ color: '#4a5059', roughness: 0.92, metalness: 0 }), slab = new THREE.Mesh(new THREE.BoxGeometry(420, 1, 190).translate(-30, -0.62, 0), roadM); slab.receiveShadow = true; slab.raycast = () => {}; rot.add(slab);
  const dash = new THREE.Mesh(merge(Array.from({ length: 14 }, (_, i) => [-54, -18, 18, 54].map(z => cube(12, 0.03, 0.9, -200 + i * 30, -0.1, z))).flat()), new THREE.MeshBasicMaterial({ color: '#f1f3f5' })); dash.raycast = () => {}; mv.add(dash);
  const cones = Array.from({ length: 5 }, (_, i) => { const g = new THREE.Group(); g.add(M(merge(ly([[0, 0.5], [1.1, 0.5], [0.25, 5.2], [0, 5.2]], 20, 0.05), box(3, 0.5, 3, 0, 0.25, 0, 0.3, 0.08)), '#f2601a'), M(ly([[0.72, 2.3], [0.93, 2.3], [0.7, 3.4], [0.5, 3.4]], 20, 0.01), '#ffffff', { line: false })); g.userData = { z: (i - 2) * 3.7, v: null }; rot.add(g); return g; });
  const skid = ['fl', 'fr', 'rl', 'rr'].map((k, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 1.8).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: '#15181c', transparent: true, opacity: 0.75 })); m.position.set(i < 2 ? 0 : 26.4, -0.09, i % 2 ? -7.8 : 7.8); m.raycast = () => {}; m.visible = false; rot.add(m); return m; });
  const Q = { ph: 'go', d: 13, x: 0, lat: 0, vl: 0, run: 0, wait: 0, res: '', lock: false, d0: 13 };
  function reset() { Object.assign(Q, { ph: 'go', d: Q.d0, lat: 0, vl: 0, run: 0, wait: 0, res: '', lock: false }); want.brake = 0; want.v = 50; for (const m of skid) m.visible = false; for (const c of cones) { c.visible = false; c.userData.v = null; c.rotation.set(0, 0, 0); } sync(); }
  function panic() { if (Q.ph === 'stop') reset(); if (Q.ph !== 'go') return; Q.ph = 'brake'; s.v = 50; for (const c of cones) c.visible = true; want.brake = 1; }
  G.add({ on: () => sec('5.3') && !UI.park, objs: () => [ch.W.fl.spin, ch.W.fr.spin], pad: 5, at: () => V(-3, 5, 0), dir: () => V(0, 0, 1), r: 5, tip: '點車頭急煞，左右拖打方向', tipAt: () => V(-7, 11, 0), end(q) { if (Math.abs(q) < 0.25) panic(); }, move: d => { s.steer = clamp(s.steer + d * 28, -300, 300); sync(); } });
  function drive(dt) {   // 回傳這一刻輪子是否鎖死
    const mu = U.mu, T = dt * 0.45; mv.position.x = (mv.position.x + s.v / 3.6 * UX * T) % 30; roadM.color.set(mu > 0.8 ? '#4a5059' : mu > 0.3 ? '#39434f' : '#c9dcea'); roadM.roughness = mu > 0.8 ? 0.92 : mu > 0.3 ? 0.3 : 0.12;
    const a = s.steer / 15 * D; if (Q.ph === 'go') { s.v = lerp(s.v, 50, 1 - Math.exp(-dt * 3)); Q.vl = 0; Q.lat *= Math.exp(-dt * 2); }
    else if (Q.ph === 'brake') { const lock = !U.abs, v = s.v / 3.6; Q.lock = lock; const ax = mu * 9.81 * (lock ? 0.8 : 1), ay = lock ? 0 : Math.sign(a) * Math.min(v * v * Math.abs(Math.tan(a)) / 2.64, 0.75 * mu * 9.81), v1 = Math.max(0, v - ax * T); Q.vl += ay * T; if (v1 <= 0) Q.vl = 0; Q.lat += Q.vl * T; Q.d -= (v + v1) / 2 * T; Q.run += (v + v1) / 2 * T; s.v = v1 * 3.6; if (lock) for (const m of skid) { m.visible = true; m.scale.x = Math.max(0.01, Q.run * UX); }
      if (Q.d <= 0 && !Q.res) { if (Math.abs(Q.lat) < 1.75) { Q.res = 'hit'; for (const c of cones) c.userData.v = V(-v * UX * (0.7 + Math.random() * 0.5), 9 + Math.random() * 9, (Math.random() - 0.5) * 16); } else Q.res = 'miss'; }
      if (v1 <= 0) { Q.ph = 'stop'; if (!Q.res) Q.res = 'ok'; } }
    else if (dt) { want.brake = 1; }
    rot.position.z = -Q.lat * 10; rot.rotation.y = clamp(Q.vl * 0.05, -0.25, 0.25);
    for (const c of cones) { const u = c.userData; if (!u.v) c.position.set(-9.3 - 1.5 - Q.d * UX, -0.1, u.z); else { u.v.y -= 40 * dt; c.position.addScaledVector(u.v, dt); c.rotation.x += dt * 5; c.rotation.z += dt * 7; if (c.position.y < 0.9) { c.position.y = 0.9; u.v.set(u.v.x * 0.5, Math.abs(u.v.y) * 0.3, u.v.z * 0.5); if (u.v.length() < 2) u.v.set(0, 0, 0); } } }
    return Q.ph !== 'go' && Q.lock; }

  // ---------- 6.1、6.2 抬輪子：放手後彈簧自己回來 ----------
  const sus = { fl: [0, 0], fr: [0, 0], rl: [0, 0], rr: [0, 0] }, lift = {}, stage = k => { const x = k[0] === 'f' ? 0 : 26.4, z = (k[0] === 'f' ? 7.8 : 7.85) * (k[1] === 'l' ? 1 : -1), top = grp(M(merge(box(4.6, 0.42, 3.2, 0, -0.32, 0, 0.12, 0.05), [-1, 1].map(q => cube(0.5, 0.05, 2.9, q * 1.9, -0.095, 0))), '#59636f'), M(merge([-1.45, -0.5, 0.45, 1.4].map(q => cube(0.42, 0.03, 0.34, q, -0.095, 1.38))), '#f2b705', { line: false })), rodM = grp(M(ly([[0, -1], [0.42, -1], [0.42, 0], [0, 0]], 24, 0.01), C.steel)), base = grp(M(merge(ly([[0.44, -2.6], [0.7, -2.6], [0.7, -1.5], [0.6, -1.4], [0.44, -1.4]], 30, 0.04), box(3, 0.3, 2.6, 0, -2.75, 0, 0.12, 0.05)), C.body2)); for (const g of [top, base, rodM]) { g.position.set(x, 0, z); } lift[k] = { top, rodM, base, x, z }; };
  ['fl', 'rl', 'rr'].forEach(stage);
  const bump = { fl: ['bp', '6.1'], rl: ['bp', '6.2'], rr: ['bq', '6.2'] };
  for (const [k, [key, n]] of Object.entries(bump)) G.add({ on: () => sec(n), objs: () => [ch.W[k].spin, lift[k].top], at: () => V(lift[k].x, 3.3 + s.susp[k], lift[k].z), dir: () => Y, r: 1.7, arrowAt: () => V(lift[k].x + (k[0] === 'f' ? -4.3 : 4.3), 3.3, lift[k].z), tip: k === 'rr' ? '這一輪也可以抬' : '抓住輪子往上抬', tipAt: () => V(lift[k].x, 7.6 + s.susp[k], lift[k].z),
    move: d => { U.both = 0; U[key] = clamp(U[key] + d * 100, 0, 80); sus[k][0] = U[key] / 100; sus[k][1] = 0; sync(); }, end: () => { U[key] = 0; sync(); } });
  function springs(dt, S) { const to = { fl: S.bump === 'f' ? U.bp / 100 : 0, rl: S.bump === 'r' ? U.bp / 100 : 0, rr: S.bump === 'r' ? (U.both ? U.bp : U.bq) / 100 : 0 }; let mvg = false, w = TAU * 1.35, z = U.damp ? 0.32 : 0.015; const g = G.dragging;
    to.fr = sus.fl[0] * 0.12; for (const k of ['fl', 'rl', 'rr', 'fr']) { const o = sus[k], held = g && g.on() && ((k === 'fl' && sec('6.1')) || (k === 'rl' && g === GB.rl) || (k === 'rr' && g === GB.rr)); if (held) { mvg = true; } else for (let i = 0; i < 4; i++) { const h = dt / 4; o[1] += (w * w * (to[k] - o[0]) - 2 * z * w * o[1]) * h; o[0] += o[1] * h; } o[0] = clamp(o[0], -0.75, 0.9); if (Math.abs(o[1]) + Math.abs(o[0] - to[k]) > 2e-3) mvg = true; else if (!held) { o[0] = to[k]; o[1] = 0; } s.susp[k] = o[0]; }
    if (S.bump === 'r' && !U.both) { const a = sus.rl[0], b = sus.rr[0]; s.susp.rl = a + b * 0.08; s.susp.rr = b + a * 0.08; }   // 扭力樑把一點動作帶到另一側
    return mvg; }
  const GB = {}; { const all = G.list; GB.rl = all[all.length - 2]; GB.rr = all[all.length - 1]; }

  // ---------- 6.3 打氣筒、氣嘴、胎壁鼓起、接地印 ----------
  const px = 4.9, pz = 10.9, pump = grp(M(merge(ly([[0, 0.2], [0.42, 0.2], [0.42, 4.6], [0.34, 4.72], [0.12, 4.72], [0, 4.72]], 30, 0.03), ly([[0.42, 0.2], [0.55, 0.2], [0.5, 0.6], [0.42, 0.7]], 30, 0.02)), '#c8372d'), M(merge(box(2.6, 0.24, 0.9, 0, 0, 0, 0.3, 0.06), ly([[0, 0.1], [0.62, 0.1], [0.55, 0.3], [0, 0.3]], 28, 0.03)), C.dark)); pump.position.set(px, 0.05, pz);
  const hnd = grp(M(ly([[0, -4.2], [0.09, -4.2], [0.09, 0.2], [0, 0.2]], 14, 0.01), C.steel), M(lz([[0, -1.1], [0.16, -1.1], [0.19, -0.9], [0.19, -0.3], [0.13, -0.24], [0.13, 0.24], [0.19, 0.3], [0.19, 0.9], [0.16, 1.1], [0, 1.1]], 20, 0.03).translate(0, 0.25, 0), C.rubber)); let ph = 0.2;
  const gau = grp(M(lz([[0, -0.12], [0.62, -0.12], [0.7, -0.04], [0.7, 0.12], [0.62, 0.12], [0.62, 0.06], [0, 0.06]], 36, 0.02), C.steel2), M(PG.slab(PG.circle(0.62, 0, 0, 40), 0.06, 0.08, { b: 0 }), '#ffffff', { line: false }), M(merge(Array.from({ length: 10 }, (_, i) => cube(0.03, i % 3 ? 0.08 : 0.14, 0.02, 0, 0.5, 0.09).rotateZ(2.2 - i / 9 * 4.4))), C.rubber, { line: false }), M(merge(PG.slab(PG.poly([[2.2 - 2.2, 0.36], [0.1, 0.58], [-0.1, 0.58]], 0), 0.085, 0.09, { b: 0 }).rotateZ(2.2 - (230 - 100) / 220 * 4.4)), '#2f9e44', { line: false })), nd = M(merge(cube(0.045, 0.52, 0.02, 0, 0.2, 0.11), lz([[0, 0.08], [0.07, 0.08], [0.07, 0.13], [0, 0.13]], 12, 0)), '#e03131', { line: false }); gau.add(nd); gau.position.set(px, 1.55, pz + 0.62);
  const hoM = M(hoseGeo(0.09, 16, 8), C.rubber, { line: false }), hoS = hose(hoM); root.add(hoM);
  const val = grp(M(merge(lz([[0, 0], [0.13, 0], [0.13, 0.3], [0.17, 0.32], [0.17, 0.62], [0, 0.62]], 16, 0.015)), C.brass)); val.position.set(2.05, 3.3, 8.45);
  hoS([[px - 0.3, 0.45, pz], [px - 1.2, 0.4, pz + 0.9], [px - 2.0, 0.6, pz + 0.8], [2.7, 2.2, 10.3], [2.05, 3.3, 9.05]]);
  const air = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#74c0fc', transparent: true, opacity: 0.7 })); m.raycast = () => {}; root.add(m); return m; });
  const setP = v => { U.bar = clamp(v, 60, 340); sync(); }; let leak = false, ta = 0;
  G.add({ on: () => sec('6.3'), objs: () => [hnd], at: () => V(px, 5.2 + ph * 2.6, pz), dir: () => Y, r: 1.3, pad: 1.1, tip: '上下拉，打氣', tipAt: () => V(px - 1.2, 7.7, pz), arrowAt: () => V(px - 1.5, 6.0, pz), move: d => { const n = clamp(ph + d / 2.6, 0, 1); if (n < ph) setP(U.bar + (ph - n) * 14); ph = n; } });
  G.add({ on: () => sec('6.3'), objs: () => [val], kind: 'press', at: () => V(2.05, 3.3, 9), dir: () => Y, pad: 0.6, tip: '按住放氣', tipAt: () => V(2.2, 4.3, 9.2), start() { leak = true; }, end() { leak = false; } });
  // 地面與接地印：印子拉到輪子外側，五條胎紋各自變色
  const gnd = grp(M(box(14, 0.5, 9.6, 0.8, -0.25, 9.4, 0.3, 0.05), '#59636f')), ribs = [-0.75, -0.375, 0, 0.375, 0.75].map(z => { const m = new THREE.Mesh(PG.slab(PG.rect(1, 0.31, 0.1), 0, 0.03, { b: 0 }).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4dabf7' })); m.position.set(-2.8, 0.02, 11.6 + z * 1.25); m.scale.z = 1.25; m.raycast = () => {}; gnd.add(m); return m; });
  const fl = []; ch.cutTyre.children.forEach(m => fl.push(flex(m, 0.6))); let pk = null; const warm = new THREE.Color('#e03131'), blue = new THREE.Color('#4dabf7'), cc = new THREE.Color();
  function tyre() { const p = U.bar; if (pk === p) return; pk = p; const th = 1.85, c = Math.cos(th), n = Math.sin(th), sink = Math.min(0.62, 0.15 * (230 / p) ** 1.35), R0 = 3.41 - sink;   // 變形量在畫面上放大，看得出差別
    // 每個角度能長到多大：碰到地面的地方外徑被壓到地面，整段橡膠等比例縮，擠出來的往兩側鼓
    const f = (x, y, z, o) => { let X = x * c - y * n, W = x * n + y * c, Z = z; const r = Math.hypot(X, W); if (W < 0 && r > 2.35) { const rm = Math.min(3.41, R0 * r / -W), k = (rm - 2.35) / 1.06, u = (r - 2.35) / 1.06, q = (2.35 + (r - 2.35) * k) / r, w = Math.exp(-((X / 1.9) ** 2)); X *= q; W *= q; Z += Math.sign(z) * Math.min(1, Math.abs(z) * 2) * (3.41 - R0) * 0.95 * w * Math.sin(Math.PI * clamp(u * 0.92 + 0.04)); } o[0] = X * c + W * n; o[1] = -X * n + W * c; o[2] = Z; }; for (const g of fl) g(f);
    gnd.position.y = 3.3 - R0; nd.rotation.z = 2.2 - clamp((p - 100) / 220, -0.12, 1.08) * 4.4; const len = clamp(4218 / p / 18, 0.55, 3.2) * 1.0; ribs.forEach((m, i) => { const e = Math.abs(i - 2) / 2, load = p < 230 ? 1 + (e - 0.45) * (230 - p) / 90 : 1 - (e - 0.45) * (p - 230) / 60; m.scale.x = len * clamp(0.75 + load * 0.25, 0.3, 1.25) * (load < 0.25 ? 0.5 : 1); m.material.color.copy(cc.copy(blue).lerp(warm, clamp((load - 1) * 0.9))); m.material.opacity = 1; }); }

  // ---------- 4.1 維修插頭、4.3 電瓶接頭與啟動鈕 ----------
  let py = 0, cy = 0; const hvOn = () => U.plug && U.clamp12 && U.key !== 0; U.key = 1;
  G.add({ on: () => sec('4.1'), objs: () => [hv.grip], at: () => V(25.3, 7.6 + py, 5), dir: () => Y, r: 0.9, pad: 0.6, tip: '技師的做法：往上拔', tipAt: () => V(25.6, 9.4 + py, 5), arrowAt: () => V(26.6, 7.6, 5), move: d => { py = clamp(py + d, 0, 1.5); }, end: () => { py = py > 0.55 ? 1.3 : 0; } });
  G.add({ on: () => sec('4.3'), objs: () => [hv.clampN], at: () => V(hv.clampAt.x, hv.clampAt.y + cy, hv.clampAt.z), dir: () => Y, r: 0.9, pad: 0.7, tip: '拔掉負極', tipAt: () => V(hv.clampAt.x - 0.6, hv.clampAt.y + 1.7 + cy, hv.clampAt.z), arrowAt: () => V(hv.clampAt.x - 1.1, hv.clampAt.y + 0.3, hv.clampAt.z), move: d => { cy = clamp(cy + d, 0, 1.4); }, end: () => { cy = cy > 0.5 ? 1.2 : 0; } });
  const btn = grp(M(lz([[0, 0], [0.62, 0], [0.7, 0.08], [0.7, 0.22], [0.6, 0.3], [0.56, 0.24], [0, 0.24]], 32, 0.02), C.dark), M(lz([[0, 0.24], [0.5, 0.24], [0.5, 0.34], [0.44, 0.4], [0, 0.4]], 30, 0.02), '#e9ecef'), M(merge(lz([[0.17, 0.4], [0.22, 0.4], [0.22, 0.42], [0.17, 0.42]], 24, 0, { a0: 0.5, a1: TAU - 0.5 }), cube(0.05, 0.22, 0.02, 0, 0.16, 0.41)), C.rubber, { line: false })), lampM = new THREE.MeshBasicMaterial({ color: '#51cf66' }), lampR = new THREE.Mesh(lz([[0.52, 0.25], [0.57, 0.25], [0.57, 0.32], [0.52, 0.32]], 32, 0), lampM); btn.add(lampR, M(box(0.2, 0.2, 0.7, 0, 0, -0.33, 0.04, 0.02), C.steel2)); btn.scale.setScalar(1.6); btn.position.set(7.7, 8.7, 1.4); btn.rotation.set(0, Math.PI / 2, 0, 'YXZ');
  G.add({ on: () => sec('4.3'), objs: () => [btn], kind: 'press', at: () => V(7.7, 8.7, 1.4), dir: () => Y, pad: 1.1, tip: '啟動鈕', tipAt: () => V(7.7, 10.6, 1.4), start() { U.key = U.key ? 0 : 1; U.tried = !!U.key; sync(); } });
  // 4.2：同樣送 40 kW，電壓低的時候電纜發燙
  const hotM = new THREE.MeshBasicMaterial({ color: '#ff1a00', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), hotO = new THREE.Mesh(hv.cableG, hotM); hotO.raycast = () => {}; root.add(hotO);

  return { G, Q, panic, reset, get plugged() { return U.plug; }, hvOn, heat: () => heat,
    enter(S) { G.reset(); py = cy = 0; heat = 0; Object.assign(U, { key: 1, clamp12: 1, plug: 1, tried: false, bq: 0, damp: 1, eps: 1, abs: 1, wheelHold: '' }); ph = 0.2; for (const k in sus) sus[k][0] = sus[k][1] = 0; if (S.n === '5.3') reset(); if (S.ctlB) { want.brake = 0; s.brake = 0; } if (S.n === '6.3') U.bar = 230; pk = tk = null; },
    kick() { sus[sec('6.2') ? 'rl' : 'fl'][0] = 0.45; lab.dirty(); }, springs, lock: () => sec('5.3') && !UI.park && Q.ph !== 'go' && Q.lock,
    tick(dt, S) { let m = G.tick(dt); const r53 = sec('5.3') && !UI.park, l1 = sec('6.1'), l2 = sec('6.2'), t3 = sec('6.3');
      trace(sec('5.1')); road.visible = r53; for (const k in lift) { const o = lift[k], on = k === 'fl' ? l1 : l2, y = s.susp[k]; for (const g of [o.top, o.rodM, o.base]) g.visible = on; if (on) { o.top.position.y = y; o.rodM.position.y = y - 0.5; } }
      pump.visible = hnd.visible = gau.visible = hoM.visible = val.visible = gnd.visible = t3; btn.visible = sec('4.3');
      if (r53) { drive(dt); m = true; } else if (S.ctlB) { if (want.brake > 0.01) { s.v = Math.max(0, s.v - want.brake * 0.9 * 9.81 * 3.6 * dt * 0.4); want.v = s.v; } else want.v = 50; const q = s.hyd * s.v / 50; heat = clamp(heat + (q * 1.1 - heat * 0.16) * dt); if (heat > 0.003 || s.v > 0) m = true; }
      if (!S.ctlB) heat = 0; heatM[0].opacity = heat * 0.95; heatM[1].opacity = heat * 0.5; { const v = heat > 0.004 && kit.group('brake.front').userData.on !== false; for (const o of heatO) o.visible = v; }
      if (t3) { if (leak) { setP(U.bar - 45 * dt); m = true; } ta += dt; air.forEach((o, i) => { const a = (ta * 1.6 + i / 10) % 1; o.visible = leak; o.position.set(2.05 - Math.sin(i * 7) * a * 0.8, 3.3 + Math.cos(i * 5) * a * 0.8, 9.1 + a * 1.9); o.material.opacity = 0.8 * (1 - a); }); hnd.position.set(px, 5.0 + ph * 2.6, pz); tyre(); } else for (const o of air) o.visible = false;
      const was = U.plug + '' + U.clamp12; if (sec('4.1')) { U.plug = py > 0.5 ? 0 : 1; hv.grip.position.y = hv.gripY + py; } else hv.grip.position.y = hv.gripY; if (sec('4.3')) { const c = cy > 0.45 ? 0 : 1; if (U.clamp12 && !c) U.key = 0; U.clamp12 = c; } hv.setClamp(sec('4.3') ? cy : 0); if (was !== U.plug + '' + U.clamp12) { sync(); m = true; } if (sec('4.1') || sec('4.3')) s.on = !!hvOn(); lampM.color.set(U.clamp12 ? (U.key ? '#51cf66' : '#f59f00') : '#343a40'); btn.children[1].position.z = U.key ? -0.05 : 0;
      hotO.visible = sec('4.2'); if (hotO.visible) hotM.opacity = clamp((200 / U.u) ** 2 * 0.85 - 0.05);
      return m; } };
}
