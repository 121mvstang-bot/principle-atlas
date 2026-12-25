// 原理圖鑑｜曳引機頁：每一小步可以抓的零件與後果（機制在 tr-grab.js）。第 2 章；第 3–6 章在 tr-hands2.js
// 狀態 HX（tractor-lab.js 讀）：cut 斷油的缸、tap 油箱開關、pr 低壓油路的壓力、clog 水箱被草屑塞住、stat 節溫器被手扳住（null＝自動）、belt 皮帶、fast 水溫加速
import * as THREE from 'three';
export const HX = { cut: [0, 0, 0, 0], tap: 1, pr: 1, pump: 0, clog: 0, stat: null, belt: 1, beltA: 1, fast: 1, hand: null, jam: 0, shake: 0 };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mod = (a, b) => ((a % b) + b) % b;

export function engineHands(H) {
  const { grab, ts, LAB, P, M, DE, CYL_X, CR, CAM, DECK, R, L, INJ_X, TH, LIFT, CO, setThr, markDirty, info, ENG, CW, model, fuel, es, liftPumpKnob, starter, liftOf, VT, tapPos } = H;
  const th = v => { const e = grab.inp('es-th'); if (e) { e.value = Math.round(mod(v, 720)) % 720; e.dispatchEvent(new Event('input', { bubbles: true })); } else H.setTheta(mod(v, 720)); };
  const at = (f, ...a) => { const d = DE(); return d ? d.at[f](...a) : [0, 99, 0]; };
  const reset = () => { HX.cut.fill(0); HX.clog = 0; HX.stat = null; HX.belt = 1; HX.fast = 1; HX.hand = null; HX.tap = HX.pr = 1; HX.jam = 0; grass.visible = false; if (ts.noFuel) { ts.noFuel = false; if (!ts.run) ts.crankT = 1.2; } };

  // ---------- 2.1.1 推活塞：往下推到底、再往上，曲軸就一直往同一個方向轉（和人搖搖把一樣） ----------
  const off = φ => (R + L - (R * Math.cos(φ) + Math.sqrt(L * L - (R * Math.sin(φ)) ** 2))) / (2 * R), OFF = [0, 180, 180, 0];   // 各缸曲柄相位差（1、4 同相）
  const inv = f => { let a = 0, b = Math.PI; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; off(m) < f ? a = m : b = m; } return (a + b) / 2 * 180 / Math.PI; };
  grab.add('1.0', ...CYL_X.map((x, i) => { let half = 0, f = 0, armed = false; const φ = () => mod(ts.theta + OFF[i], 360);
    return { at: () => [at('piston', i)], r: 0.3, like: 'pis', tip: i ? '' : '推活塞', dir: [0, 1, 0], ar: 0.42, glow: () => DE() ? [DE().parts.pistons[i]] : [],
      begin() { half = φ() >= 180 ? 1 : 0; f = off(φ() * Math.PI / 180); armed = false; },
      drag({ dy, scr }) { const k = scr([x, CR.y + L, 0]).k; let g = clamp(f + dy / (2 * R * k)); const down = half === 0, fwd = down ? g > f : g < f;
        if (armed && !fwd) { half ^= 1; armed = false; }   // 到頭了、手往回：換到下一個行程，方向不變
        f = g; if (half === 0 ? f > 0.985 : f < 0.015) armed = true; const a = inv(f), p = half ? 360 - a : a; let d = mod(p - φ(), 360); if (d > 180) d -= 360; th(ts.theta + d); } }; }));
  // 2.1.2 轉曲軸
  grab.add('1.1', { at: () => CYL_X.flatMap(x => [[x, CR.y, 0], [x + 0.35, CR.y, 0]]), r: 0.42, tip: '轉曲軸', tipAt: () => [CYL_X[1], CR.y, 0], ar: 0.75, glow: () => DE() ? [DE().parts.crank] : [], turn: { c: [CYL_X[1], CR.y, 0], axis: [1, 0, 0], r: 0.5, set: d => th(ts.theta + d * 180 / Math.PI) } });
  // 2.1.3 點一個汽缸：不供油，那一缸就不出力，引擎抖、扭矩少四分之一
  grab.add('1.2', ...CYL_X.map((x, i) => ({ at: () => [[x, (DECK + at('piston', i)[1]) / 2, 0.15], [x, DECK - 0.15, 0.15]], r: 0.3, like: 'cut', tip: i ? '' : '點汽缸斷油', glow: () => DE() ? [DE().parts.pistons[i]] : [], press() { HX.cut[i] = HX.cut[i] ? 0 : 1; if (ts.sf === 0) info.querySelector('#es-play')?.click(); } })));

  // ---------- 2.2 ----------
  const push = (i, k, body) => ({ at: () => [at(body, i, k)], r: 0.2, path: v => { const p = at('push', i, k); return [p[0], p[1] + 0.1 + 0.34 * v, p[2]]; }, get: () => HX.hand && HX.hand.i === i && HX.hand.k === k ? HX.hand.l : 0, set: v => { HX.hand = { i, k, l: v, on: 1 }; }, end() { if (HX.hand) HX.hand.on = 0; } });
  grab.add('2.0', ...CYL_X.flatMap((x, i) => ['in', 'ex'].map(k => ({ ...push(i, k, 'push'), like: 'push', tip: i || k === 'ex' ? '' : '抬推桿', ar: 0.3, glow: () => i === 0 && k === 'in' && DE() ? DE().valve(i, k).slice(0, 2) : [] }))));
  // 2.2.2 轉凸輪軸齒輪：一次一齒。錯三齒，活塞會撞上氣門
  let acc = 0;
  const jam = () => { const s = es.shift; if (Math.abs(s) < 3) { HX.jam = 0; return; }
    let best = 99, a0 = 360; for (let a = 250; a < 470; a++) for (const k of ['in', 'ex']) { const p = mod(a - s * 18, 720), v = 90 / (LAB.cr - 1) + (off(mod(a, 360) * Math.PI / 180) * 2 * R) * H.MM - liftOf(p, k) * 10; if (v < best) { best = v; a0 = a; } }
    HX.jam = 1; HX.shake = 1; th(a0); };
  grab.add('2.1', { at: () => { const p = at('gearK'); return [[p[0], CAM.y, CAM.z], p, [p[0], CAM.y - 0.35, CAM.z]]; }, r: 0.42, tip: '轉齒輪', ar: 0.62, glow: () => DE() && DE().parts.gearK() ? [DE().parts.gearK()] : [], begin() { acc = 0; },
    turn: { c: [-2.3, CAM.y, CAM.z], axis: [1, 0, 0], r: 0.5, set(d) { acc -= d; const st = 0.16; while (Math.abs(acc) > st) { const n = clamp(es.shift + Math.sign(acc), -3, 3); acc -= Math.sign(acc) * st; if (n !== es.shift) { info.querySelector(`#es-shift [data-v="${n}"]`)?.click(); jam(); } else acc = 0; } } } });
  info.addEventListener('click', e => { if (e.target.closest('#es-shift [data-v]') && e.isTrusted) setTimeout(jam, 0); });
  // 2.2.3 直接壓氣門，放手被彈簧推回去
  grab.add('2.2', ...CYL_X.flatMap((x, i) => ['in', 'ex'].map(k => ({ at: () => [at('spring', i, k), at('valve', i, k)], r: 0.2, like: 'val', tip: i || k === 'ex' ? '' : '壓氣門', ar: 0.26, glow: () => i === 0 && DE() ? DE().valve(i, k).slice(3) : [], path: v => { const p = at('spring', i, k); return [p[0], H.SEAT() + 0.2 - 0.17 * v, p[2]]; }, get: () => (HX.hand ? HX.hand.l : 0), set: v => { HX.hand = { i, k, l: v, on: 1 }; }, end() { if (HX.hand) HX.hand.on = 0; } }))));

  // ---------- 2.3 ----------
  // 第 1 步：油箱開關關掉，油路變空、引擎熄火；打開之後要用手壓打油筒把油打滿才發得動
  const tapG = new THREE.Group(); tapG.position.set(tapPos[0], 0.6, tapPos[2]); P.add(tapG); const tapM = M(new THREE.BoxGeometry(0.24, 0.045, 0.06).translate(0.13, 0, 0), '#d9480f', 'fuel'); tapG.add(tapM); let tapA = 0;
  const strokeP = () => { HX.pump = 1; if (HX.tap) { HX.pr = Math.min(1, HX.pr + 0.22); fuel.nudge(0.035); if (HX.pr >= 1 && ts.noFuel) { ts.noFuel = false; ts.crankT = 1.4; } } };
  grab.add('3.0', { at: () => [[LIFT.px, LIFT.y1 + 0.3, LIFT.pz]], r: 0.2, tip: '手壓打油', glow: () => liftPumpKnob() ? [liftPumpKnob()] : [], press: strokeP }, { at: () => [[tapPos[0] + 0.12, 0.6, tapPos[2]]], r: 0.2, tip: '油箱開關', glow: () => [tapM], press() { HX.tap ^= 1; } });
  // 第 2 步：轉放大的柱塞＝改噴油量
  grab.add('3.1', { at: () => [[-2.32, -0.6, 2.05], [-2.32, -0.95, 2.05], [-2.32, -0.3, 2.05]], r: 0.28, tip: '轉柱塞', dir: [1, 0, 0], ar: 0.4, glow: () => fuel.big ? [fuel.big()] : [], drag({ dx }) { grab.sSet('l-q', grab.sGet('l-q') + dx / 220); } });
  // 第 3 步：鬆開高壓油管的螺帽，那一缸漏油、不噴
  grab.add('3.2', ...INJ_X.map((x, i) => ({ at: () => [[x, 0.3, 0.57]], r: 0.16, like: 'nut', tip: i ? '' : '鬆螺帽', glow: () => [nuts[i]], press() { HX.cut[i] = HX.cut[i] ? 0 : 1; } })));
  const nuts = INJ_X.map(x => { const m = M(new THREE.CylinderGeometry(0.042, 0.042, 0.055, 6).translate(0, 0, 0), '#c9cdd1', 'fuel'); m.position.set(x, 0.262, 0.57); P.add(m); return m; });

  // ---------- 2.4 ----------
  // 第 1 步：水箱前面塞了草屑，水溫一直升，用手撥掉
  const NG = 46, grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.018, 0.5, 5), new THREE.MeshLambertMaterial(), NG), gp = [], O = new THREE.Object3D(), gc = new THREE.Color(); P.add(grass); grass.frustumCulled = false; grass.visible = false; grass.raycast = () => {};
  { let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; for (let i = 0; i < NG; i++) { gp.push({ x: 0, y: H.GRILLE.y0 + rnd() * (H.GRILLE.y1 - H.GRILLE.y0), z: (rnd() - 0.5) * 2 * H.GRILLE.z, a: rnd() * 6, b: (rnd() - 0.5) * 0.9, on: 1, vy: 0, dz: 0, dy: 0 }); gp[i].x = H.GRILLE.x + 0.04 - 0.32 * (gp[i].z / H.GRILLE.z) ** 2 + rnd() * 0.05; grass.setColorAt(i, gc.setHSL(0.16 + rnd() * 0.1, 0.55, 0.32 + rnd() * 0.22)); } }
  const drawGrass = () => { gp.forEach((g, i) => { O.position.set(g.x + (g.on ? 0 : g.dz * 0.4), g.y + g.dy, g.z + g.dz); O.rotation.set(g.a, g.b, g.a * 0.7); O.scale.setScalar(g.on || g.dy > -3.5 ? 1 : 1e-4); O.updateMatrix(); grass.setMatrixAt(i, O.matrix); }); grass.instanceMatrix.needsUpdate = true; };
  const wipe = (x, y) => { let n = 0; for (const g of gp) if (g.on) { const s = grab.scr([g.x, g.y, g.z]); if (Math.hypot(s.x - x, s.y - y) < Math.max(30, 0.3 * s.k)) { g.on = 0; g.vy = 0.4; n++; } } if (n) HX.clog = gp.filter(g => g.on).length / NG * 0.92; };
  grab.add('4.0', { enter() { gp.forEach(g => { g.on = 1; g.dy = g.dz = 0; }); HX.clog = 0.92; HX.fast = 5; CW.T = Math.max(CW.T, 78); grass.visible = true; drawGrass(); }, when: () => gp.some(g => g.on), at: () => gp.filter(g => g.on).filter((g, i) => i % 3 === 0).map(g => [g.x, g.y, g.z]), r: 0.35, tip: '撥掉草屑', tipAt: () => [H.GRILLE.x + 0.05, (H.GRILLE.y0 + H.GRILLE.y1) / 2, 0], glow: () => [], begin: s => wipe(s.x, s.y), drag: ({ x, y }) => wipe(x, y) },
    { at: () => [H.CAPP], r: 0.22, tip: '水箱蓋', press() { for (let i = 0; i < (CW.T > 96 ? 26 : 2); i++) grab.puff(H.CAPP, { v: [0, 2.2 + Math.random() * 1.6, 0.3], c: '#a9b8c6', s1: 0.4, T: 1.6, spread: 0.5 }); if (CW.T > 96) CW.T -= 3; } });
  // 第 2 步：扳住節溫器的閥片
  grab.add('4.1', { at: () => [[TH.x, TH.seat - 0.03, TH.z]], r: 0.16, tip: '扳節溫器', ar: 0.22, glow: () => CO.parts ? [CO.parts.valve] : [], path: v => [TH.x, TH.seat - 0.02 - 0.14 * v, TH.z], get: () => HX.stat ?? CW.o, set: v => { HX.stat = v; HX.fast = 4; }, end() { HX.stat = null; HX.fast = 1; } });
  // 第 3 步：按一下皮帶，皮帶掉下來；再按裝回去
  const belt = () => (model().parts.electric || [])[4];
  grab.add('4.2', { at: () => H.BELT, r: 0.22, tip: '拆皮帶', glow: () => [belt()], press() { HX.belt ^= 1; HX.fast = HX.belt ? 1 : 5; } });

  // ---------- 2.5 按住起動馬達的電磁開關 ----------
  grab.add('5.0', { at: () => H.STMP, r: 0.4, tip: '按住起動', glow: () => [starter], hold(on) { if (on) { if (ts.run) { ts.run = false; ts.crankT = 0; setTimeout(() => { if (grab.busy) ts.crankT = 9; }, 500); } else ts.crankT = 9; } else if (ts.crankT > 0) ts.crankT = 0.02; } });

  // ---------- 每幀 ----------
  const drip = [0, 0, 0, 0]; let steam = 0, bh = null, by = 0;
  function tick(dt, sec) {
    const k = grab.key, th720 = mod(ts.theta, 720); let mv = false;
    if (HX.hand && !HX.hand.on) { HX.hand.l -= dt * 9; mv = true; if (HX.hand.l <= 0) HX.hand = null; }
    // 斷缸：抖動
    const nc = HX.cut.reduce((a, b) => a + b, 0), run = ts.run && ts.crankT <= 0; if ((nc && run && ts.sf > 0) || HX.shake > 0) { const A = HX.shake > 0 ? 0.012 * HX.shake : 0.0035 * nc; H.veh.rotation.x = A * Math.sin(performance.now() / (HX.shake > 0 ? 18 : 34)); HX.shake = Math.max(0, HX.shake - dt * 1.8); mv = true; H.shook = true; } else if (H.shook) { H.veh.rotation.x = 0; H.shook = false; mv = true; }
    if (nc && nc >= 3 && run) { ts.rpm = Math.max(0, ts.rpm - dt * 500); if (ts.rpm < 330) { ts.run = false; ts.stall = true; } }   // 只剩一缸：帶不動，熄火
    else if (ts.stall && nc < 3) { ts.stall = false; ts.crankT = 1.4; }
    // 低壓油路
    const tt = HX.tap ? 0 : 1.45; tapA += (tt - tapA) * Math.min(1, dt * 9); if (Math.abs(tt - tapA) > 1e-3) mv = true; tapG.rotation.y = tapA; HX.pump = Math.max(0, HX.pump - dt * 4); const kn = liftPumpKnob(); if (kn) { const y = -0.13 * Math.sin(HX.pump * Math.PI); if (y !== kn.position.y) { kn.position.y = y; mv = true; } }
    if (!HX.tap && run && HX.pr > 0) { HX.pr = Math.max(0, HX.pr - dt / 3.2); mv = true; if (!HX.pr) { ts.run = false; ts.noFuel = true; } }
    if (!HX.tap && !run) HX.pr = 0; if (HX.tap && run) HX.pr = 1;
    fuel.air(1 - HX.pr);
    // 鬆開的高壓螺帽：輪到那一缸就噴出油霧
    nuts.forEach((m, i) => { const y = k === '3.2' && HX.cut[i] ? 0.32 : 0.262; m.position.y += (y - m.position.y) * Math.min(1, dt * 10); m.rotation.y = (m.position.y - 0.262) * 60; if (k === '3.2' && HX.cut[i] && fuel.firing() === i && run) { drip[i] += dt; if (drip[i] > 0.05) { drip[i] = 0; grab.puff([INJ_X[i], 0.3, 0.6], { v: [0, 0.6, 0.7], c: '#e0a11a', s0: 0.02, s1: 0.05, T: 0.7, spread: 0.5, g: 3 }); } } });
    // 冷卻
    if (k === '4.0') { let f = false; for (const g of gp) if (!g.on && g.dy > -3.6) { g.vy -= dt * 7; g.dy += g.vy * dt; g.dz += dt * 0.5 * Math.sign(g.z || 1); f = true; } if (f) { drawGrass(); mv = true; } if (HX.clog === 0) HX.fast = CW.T > 90 ? 6 : 1; }
    if ((k[0] === '4') && CW.T > 100) { steam += dt * (2 + (CW.T - 100) * 0.7); while (steam > 0.35) { steam -= 0.35; grab.puff(H.CAPP, { v: [0, 0.9 + (CW.T - 100) * 0.05, 0.1], c: '#a9b8c6', s1: 0.34, T: 1.5, spread: 0.22 }); } mv = true; if (CW.T > 121 && run) { ts.run = false; ts.hot = true; } }
    if (ts.hot && CW.T < 96) { ts.hot = false; ts.crankT = 1.4; }
    const b = belt(); if (b) { HX.beltA += ((HX.belt ? 1 : 0) - HX.beltA) * Math.min(1, dt * 6); const y = -(1 - HX.beltA) * 1.6; if (Math.abs(y - b.position.y) > 1e-4) { b.position.y = y; b.rotation.x = (1 - HX.beltA) * 0.35; mv = true; } b.visible = b.visible && HX.beltA > 0.02 || HX.beltA > 0.02; }
    return mv; }
  return { tick, reset };
}
