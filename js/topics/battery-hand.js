// 原理圖鑑｜電池頁的手：每一步直接抓 3D 零件。數值在 battery-lab.js 的 bs，這裡改它、並跟著動模型
//   1 移動電表探針、拔外皮  2 壓緊疊層、抽掉隔離膜（短路）  3–5、7 轉電流旋鈕、拔掉負載、搬動鋰  4 充太快長鋰刺  6 轉負載旋鈕，看發熱與鼓脹  8 抽出捲繞極片、鐵釘刺軟包、提出方形的極片
import * as THREE from 'three';
import * as PG from './part-geo.js?v=1490';
import { grabLab } from './grab-lab.js?v=1490';

const V = (...p) => new THREE.Vector3(...p), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), X1 = V(1, 0, 0), Y1 = V(0, 1, 0), Z1 = V(0, 0, 1), YELL = '#f6c445';
export function batteryHand(X) {
  const { renderer, scene, camera, active, reduce, kit, bs, W, CELL, resync } = X, { M, tint, plastic } = kit, k = () => bs.step, on = (...a) => () => a.includes(k());
  const G = grabLab({ view: 'battery', renderer, scene, camera, active, reduce }), H = { node: 6, wrap: 0, sp: 1, sep: 0, hot: 0, open: 0, stop: false, den: 0, short: 0, heat: 0, roll: 0, nail: 0, burn: 0, lift: 0 };
  const cyl = (r, l, col, n = 40) => M(PG.alongZ(PG.rod(r, 0, l, Math.min(r, l) * 0.12, { n })), plastic(col));
  // 液晶：字變了才重畫
  function lcd(w, h) { const cv = document.createElement('canvas'); cv.width = 320; cv.height = Math.round(320 * h / w); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); let old = '';
    m.set = (...L) => { const s = L.join('|'); if (s === old) return; old = s; const g = cv.getContext('2d'); g.fillStyle = '#cfe0cf'; g.fillRect(0, 0, 320, cv.height); g.fillStyle = '#17202b'; g.textAlign = 'right'; g.textBaseline = 'middle'; const q = cv.height / L.length; g.font = `600 ${Math.round(Math.min(q * 0.8, 74))}px "IBM Plex Mono", monospace`; L.forEach((x, i) => g.fillText(x, 304, q * (i + 0.54))); t.needsUpdate = true; }; return m; }
  function knob(r, parent, at) { const g = new THREE.Group(); g.position.set(...at); parent.add(g); const b = cyl(r * 1.22, r * 0.25, '#4d5763'), d = new THREE.Group(); d.position.z = r * 0.25; d.add(M(PG.slab(PG.teeth(22, r * 0.93, r, 0.4, 0.5), 0, r * 0.5, { b: r * 0.06 }), plastic('#e9edf1'))); const p = M(PG.slab(PG.rect(r * 0.14, r * 0.62, r * 0.05), r * 0.5, r * 0.56, { b: r * 0.01 }), plastic('#d9480f'), false); p.position.y = r * 0.5; d.add(p); g.add(b, d); return { g, d, set(u) { d.rotation.z = (0.5 - u) * Math.PI * 1.5; } }; }

  // ---------- 1、6：電表（第 6 步變成電子負載：旋鈕調電流） ----------
  const { PX, XE, yOf, pack } = W, box = new THREE.Group(); box.position.set(0.98, -0.02, 0.62); box.rotation.set(-0.25, 0.42, 0); pack.add(box);
  box.add(M(PG.slab(PG.rect(0.46, 0.62, 0.05), -0.07, 0.07, { b: 0.02, seg: 2 }), plastic('#d9480f')), M(PG.slab(PG.rect(0.41, 0.57, 0.03), 0.07, 0.076, { b: 0.002 }), plastic('#39424e'), false));
  const D1 = lcd(0.36, 0.17); D1.position.set(0, 0.17, 0.079); box.add(D1); const kn = knob(0.1, box, [0, -0.12, 0.076]);
  const nodeY = i => i === 0 ? yOf(0) : i === 6 ? yOf(5) : yOf(i - 0.5), NX = XE + 0.12, NZ = i => i % 2 ? 0.1 : -0.1;
  const probe = (col, dz) => { const g = new THREE.Group(); g.add(M(PG.rod(0.008, 0, 0.1, 0.004, { n: 14 }), '#d5dbe2', false), M(PG.merge(PG.rod(0.02, 0.09, 0.3, 0.008, { n: 20 }), PG.at(PG.rod(0.03, 0.09, 0.105, 0.004, { n: 20 }), 0, 0, 0)), plastic(col))); g.rotation.set(0, dz, 0.5); pack.add(g); return g; }, red = probe('#d6322a', -0.35), blk = probe('#24262a', -0.35);
  let wires = null, wk = ''; const lead = () => { const key = red.position.y.toFixed(2) + k(); if (key === wk) return; wk = key; if (wires) { wires.children.slice().forEach(m => { m.geometry.dispose(); }); wires.removeFromParent(); } wires = new THREE.Group(); pack.add(wires);
    for (const [g, c, dx] of [[red, '#d6322a', 0.1], [blk, '#24262a', -0.1]]) { const e = V(0.3, 0, 0).applyEuler(g.rotation).add(g.position), f = V(dx, -0.3, 0).applyEuler(box.rotation).add(box.position); wires.add(M(PG.tubeAlong([e.toArray(), [e.x + 0.14, e.y + 0.06, e.z + 0.05], [(e.x + f.x) / 2 + 0.25, -0.34, (e.z + f.z) / 2 + 0.05], [f.x, f.y - 0.12, f.z], f.toArray()], 0.011, 34, 8), plastic(c), false)); } };
  let n0 = 0; G.add({ on: on(0), objs: () => [red], at: () => red.position, arrowAt: () => red.position.clone().add(V(0.24, 0.13, 0.08)), dir: () => Y1, r: 0.13, pad: 0.07, start: () => { n0 = H.node; }, move: (d, s) => { H.node = clamp(Math.round(n0 + s / 0.073), 0, 6); } });
  G.add({ on: on(0), objs: () => W.skin, at: () => V(PX - 0.6 - H.wrap, 0, 0), arrowAt: () => V(PX - 0.45 - H.wrap, 0.3, 0), dir: () => V(-1, 0, 0), r: 0.13, move: d => { H.wrap = clamp(H.wrap + d, 0, 0.62); } });
  G.add({ on: on(5), kind: 'rot', objs: () => [kn.d], at: () => kn.d.getWorldPosition(V()), dir: () => Z1.clone().transformDirection(box.matrixWorld), r: 0.15, pad: 0.1, move: d => { bs.I = clamp(bs.I - d / (Math.PI * 1.5) * 220, 0, 220); resync(); } });
  const dots = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 9), new THREE.MeshBasicMaterial({ color: YELL })); m.add(new THREE.Mesh(m.geometry, kit.outlineMat)); m.children[0].raycast = () => {}; pack.add(m); return { m, t: (i % 6) / 6, c: i < 6 ? 0 : 1 }; }), P = V();

  // ---------- 2：疊層 ----------
  const { layers, LAY, LX, LY } = W, top = () => LAY[LAY.length - 1];
  G.add({ on: on(1), objs: () => [top().g, LAY[LAY.length - 2].g], at: () => V(LX - 0.3, LY.top * H.sp, 0), arrowAt: () => V(LX - 0.3, LY.top * H.sp + 0.16, 0), dir: () => Y1, r: 0.14, move: d => { H.sp = clamp(H.sp + d / LY.top, 0.36, 1); } });
  const seps = LAY.filter(l => l.kind === 'sep');
  G.add({ on: on(1), objs: () => seps.map(l => l.g), at: () => V(LX - 0.2, 0, 0.35 + H.sep), arrowAt: () => V(LX - 0.1, LAY[2].y * H.sp, 0.55 + H.sep), dir: () => Z1, r: 0.15, move: d => { H.sep = clamp(H.sep + d, 0, 0.78); } });
  const BURN = new THREE.Color('#ff2a00'), heat = (m, base, u) => { tint(m.material, new THREE.Color(base).lerp(BURN, u)); m.material.emissive && m.material.emissive.setRGB(0.6 * u, 0.09 * u, 0); };
  for (const l of LAY) for (const m of l.ms) m.material = m.material.clone();

  // ---------- 3、4、5、7：微觀。旋鈕串在導線上；負載可以拔下來 ----------
  const { MX, micro, load, charger } = W, dial = knob(0.125, micro, [0.62, 1.3, -0.04]), D2 = lcd(0.46, 0.2); D2.position.set(-0.62, 1.06, 0.02); micro.add(D2);
  { const f = M(PG.slab(PG.rect(0.52, 0.26, 0.03), -0.05, 0, { b: 0.01 }), plastic('#39424e')); f.position.copy(D2.position); f.position.z -= 0.005; micro.add(f); }
  const cur = () => bs.mode === 'ch' ? ['Cch', 0.2, 3] : ['C', 0.2, 10];
  G.add({ on: on(2, 3, 4, 6), kind: 'rot', objs: () => [dial.d], at: () => V(MX + 0.62, 1.3, 0), dir: () => Z1, r: 0.2, pad: 0.12, move: d => { const [n, a, b] = cur(); bs[n] = clamp(bs[n] - d / (Math.PI * 1.5) * (b - a), a, b); resync(); } });
  let o0 = 0; G.add({ on: on(2, 3), objs: () => [bs.mode === 'ch' ? charger : load], at: () => V(MX, 1.3 - H.open, 0), arrowAt: () => V(MX, 1.0 - H.open, 0.2), dir: () => V(0, -1, 0), r: 0.12, start: () => { o0 = H.open; }, move: (d, s) => { H.open = clamp(o0 + s, 0, 0.32); }, end: () => { H.snap = H.open > 0.13 ? 0.3 : 0; } });
  G.add({ on: on(4), objs: () => W.electrodes(), at: () => V(MX, 0, 0), arrowAt: () => V(MX, -0.5, 0.45), dir: () => X1, r: 0.2, start: () => { H.s0 = bs.soc; }, move: (d, s) => { W.setSoc(clamp(H.s0 - s / 1.4, 0, 1)); resync(); } });
  G.add({ on: on(6), kind: 'press', objs: () => [W.electrodes()[1]], at: () => V(MX + 0.65, 0, 0), start: () => X.nextChem() });
  // 充太快：石墨表面長出鋰的細刺，碰到隔離膜就短路
  const spikes = Array.from({ length: 11 }, (_, i) => { const m = M(new THREE.ConeGeometry(0.028, 1, 9).translate(0, 0.5, 0).rotateZ(-Math.PI / 2), '#a98be0', true); m.position.set(-0.27, -0.72 + i * 0.144 + Math.sin(i * 7) * 0.03, 0.1 * Math.sin(i * 3)); m.userData.k = 0.72 + 0.28 * Math.sin(i * 5 + 1); micro.add(m); return m; });

  // ---------- 8：三種外形 ----------
  const { cell, pouch, prism, strip, stack } = W;
  G.add({ on: on(7), objs: () => [strip], at: () => V(-0.45 - H.roll, 0, 0.3), arrowAt: () => V(-0.62 - H.roll, -0.1, 0.5), dir: () => V(-1, 0, 0), r: 0.14, move: d => { H.roll = clamp(H.roll + d, 0, 0.85); } });
  const nail = new THREE.Group(); nail.add(M(PG.merge(new THREE.ConeGeometry(0.028, 0.1, 18).rotateX(Math.PI).translate(0, -0.05, 0), PG.alongY(PG.rod(0.028, -0.004, 0.62, 0.004, { n: 18 })), PG.alongY(PG.rod(0.075, 0.6, 0.63, 0.008, { n: 28 }))), '#8f98a3')); scene.add(nail);
  G.add({ on: on(7), objs: () => [nail], at: () => nail.position, arrowAt: () => nail.position.clone().add(V(0.15, 0.4, 0.1)), dir: () => V(0, -1, 0), r: 0.14, pad: 0.1, move: d => { H.nail = clamp(H.nail + d, 0, 0.75); } });
  G.add({ on: on(7), objs: () => [stack], at: () => V(2.15, 0.45 + H.lift, 0), arrowAt: () => V(2.15, 0.76 + H.lift, 0.05), dir: () => Y1, r: 0.14, pad: 0.12, move: d => { H.lift = clamp(H.lift + d, 0, 0.62); } });
  const smoke = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: '#8b939c', transparent: true, opacity: 0, depthWrite: false })); m.raycast = () => {}; m.userData.t = i / 12; scene.add(m); return m; });
  const pm = []; pouch.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) { m.material = m.material.clone(); pm.push([m, '#' + m.material.color.getHexString(), m.userData.col]); } });
  for (const m of W.cells) m.material = m.material.clone();

  function soften(a, b, dt, r) { return a + clamp(b - a, -r * dt, r * dt); }
  return { H, find: id => ({ probe: [red], meter: [box], dial: [dial.g], knob: [kn.g], spike: spikes, nail: [nail] })[id], reset() { Object.assign(H, { node: 6, wrap: 0, sp: 1, sep: 0, hot: 0, open: 0, snap: 0, stop: false, den: 0, short: 0, heat: 0, roll: 0, nail: 0, burn: 0, lift: 0 }); wk = ''; G.reset(); },
    tick(dt) { const s = k(), held = !!G.dragging;
      if (pack.visible) { const five = s === 5; for (const m of [red, blk]) m.visible = s === 0; if (wires) wires.visible = s === 0; box.visible = s === 0 || five;
        blk.position.set(NX, nodeY(0), -0.1); red.position.lerp(P.set(NX, nodeY(H.node), NZ(H.node)), Math.min(1, dt * 16)); if (s === 0) lead(); for (const m of W.skin) m.position.x = -H.wrap;
        kn.set(five ? bs.I / 220 : 0.12); kn.g.visible = true; const V6 = 6 * (X.oc50 - bs.I * CELL.R); D1.set(...(five ? [Math.round(bs.I) + ' A', V6.toFixed(1) + ' V'] : [(H.node * 3.7).toFixed(1) + ' V']));
        const h = five ? clamp(bs.I ** 2 * 6 * CELL.R / 1000, 0, 1) : 0; H.heat = soften(H.heat, h, dt, 0.7); H.puff = soften(H.puff || 0, five && bs.I > CELL.Imax ? clamp((bs.I - CELL.Imax) / 90, 0.25, 1) : 0, dt, 0.22);
        W.cells.forEach((m, i) => { heat(m, '#bcc5cf', H.heat); m.scale.y = 1 + 0.75 * H.puff; m.position.y = yOf(i) * (1 + 0.72 * H.puff); });
        dots.forEach(d => { d.m.visible = five && bs.I > 1; if (!d.m.visible) return; d.t = (d.t + dt * bs.I / 160) % 1; d.m.position.copy(W.leads[d.c].getPointAt(d.c ? 1 - d.t : d.t)); }); }
      if (layers.visible) { const sh = H.sep > 0.25; H.hot = soften(H.hot, sh ? 1 : 0, dt, sh ? 0.8 : 1.5); const j = sh ? 0.006 * Math.sin(performance.now() / 22) : 0;
        LAY.forEach((l, i) => { l.g.position.y = l.y * H.sp + (i % 2 ? j : -j); l.g.position.z = l.kind === 'sep' ? H.sep : 0; if (l.kind === 'neg' || l.kind === 'pos') { const to = l.kind === 'neg' ? 1 : -1; l.g.position.y += to * 0.052 * H.sp * H.hot; l.ms.forEach((m, a) => heat(m, l.cs[a], H.hot * 0.85)); } }); }
      if (micro.visible) { const ch = bs.mode === 'ch', [n, a, b] = cur(); dial.set((bs[n] - a) / (b - a)); if (!held) H.open = soften(H.open, H.snap || 0, dt, 1.6); load.position.y = charger.position.y = 1.3 - H.open;
        if (ch && s === 3) { if (!H.stop) H.den = clamp(H.den + dt * 0.11 * Math.max(0, bs.Cch - 1.1), 0, 0.24); if (H.den >= 0.235 && !H.short) H.short = 0.001; if (bs.Cch <= 1.1 && H.den > 0) H.den = Math.max(0, H.den - dt * 0.12); if (H.short) { H.short = H.den > 0.2 ? Math.min(1, H.short + dt * 1.5) : 0; } } else H.den = H.short = 0;
        spikes.forEach(m => { const L = H.den * m.userData.k; m.visible = L > 0.004; m.scale.set(Math.max(0.001, L), 0.6 + L * 2.4, 0.6 + L * 2.4); });
        W.sepHot(H.short ? H.short * (0.75 + 0.25 * Math.sin(performance.now() / 60)) : 0); H.stop = H.open > 0.05 || H.short > 0; D2.set(H.short ? '0.0 V' : X.volts(H.open > 0.05).toFixed(2) + ' V'); }
      const f = s === 7; nail.visible = f; if (cell.visible) { W.unroll(H.roll); stack.position.y = H.lift; const yN = 1.02 - H.nail; nail.position.set(1.15, yN, 0); if (yN < 0.5) H.burn = Math.min(1, H.burn + dt * 0.55); else if (H.nail < 0.05) H.burn = Math.max(0, H.burn - dt * 0.8);
        for (const [m, c] of pm) heat(m, m.userData.col || c, H.burn * 0.9); pouch.scale.z = 1 + 1.6 * H.burn; }
      smoke.forEach(m => { m.visible = f && H.burn > 0.25; if (!m.visible) return; m.userData.t = (m.userData.t + dt * 0.45) % 1; const t = m.userData.t; m.position.set(1.15 + Math.sin(t * 9 + m.id) * 0.1 * t, 0.5 + t * 0.85, 0.05); m.scale.setScalar(0.5 + t * 1.7); m.material.opacity = 0.5 * H.burn * Math.sin(Math.PI * t); });
      return G.tick(dt); } };
}
