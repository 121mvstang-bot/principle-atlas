// 原理圖鑑｜曳引機頁第 3–6 章：每一小步可以抓的零件與後果（機制在 tr-grab.js；第 2 章在 tr-hands.js）
// HX 多用到：grip 台架車輪先停（手正在轉齒輪）、dW 手轉出來的車輪角、stopW 握住的半軸、ph 手轉液壓泵
import * as THREE from 'three';
import { HX } from './tr-hands.js?v=1480';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), R2D = 180 / Math.PI;

export function restHands(H) {
  const { grab, ts, LAB, P, M, W, QUAD, HK, dv, veh, info, setLab, setThr, DT, SEL, TY, TS, THR, AX_R, UNIT, front } = H;
  const v = new THREE.Vector3(), arr = q => [q.x, q.y, q.z], local = (o, x, y, z) => arr(veh.worldToLocal(o.localToWorld(v.set(x, y, z))));
  // 依零件名稱找網格（CAD 零件換上後重找）
  const memo = new Map(), alive = m => { for (; m; m = m.parent) if (m === veh) return true; return false; };
  const find = n => { let L = memo.get(n); if (!L || !L.length || !alive(L[0])) { L = []; veh.traverse(m => { if (m.isMesh && m.userData.sub === n && !m.userData.noPick) L.push(m); }); memo.set(n, L); } return L; };
  const mid = n => { const m = find(n)[0]; if (!m) return [0, 99, 0]; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); m.geometry.boundingBox.getCenter(v); return arr(veh.worldToLocal(m.localToWorld(v))); };
  const click = s => info.querySelector(s)?.click(), run = () => ts.run && ts.crankT <= 0, D = DT.DIFF_X, spark = (p, n = 10) => { for (let i = 0; i < n; i++) grab.puff(p, { v: [0, 0.8, 0.8], c: i % 2 ? '#ffb300' : '#ff6a00', s0: 0.025, s1: 0.05, T: 0.55, spread: 1.6, g: 4 }); };
  const roll = d => { HX.roll = (HX.roll || 0) + Math.abs(d); HX.dW = (HX.dW || 0) - d / DT.FINAL; };

  // ---------- 3.1 離合器 ----------
  grab.add('6.0', { at: () => [mid('分離軸承'), mid('分離叉')], r: 0.32, tip: '推分離軸承', ar: 0.4, glow: () => [...find('分離軸承'), ...find('分離叉')], slider: 'l-clPed', path: s => [-6.5 + 0.55 * s, -2.4, 0.15] });
  grab.add('6.1', { at: () => [[-5.95, -1.55, 0.3], [-5.95, -2.4, 0.95], mid('壓板')], r: 0.34, tip: '滴油', glow: () => find('離合器摩擦片'), press() { const m = LAB.clMu > 0.13 ? LAB.clMu - 0.06 : 0.3; for (let i = 0; i < 6; i++) grab.puff([-5.95, -1.2, 0.35], { v: [0, -0.2, 0], c: m > 0.29 ? '#74c0fc' : '#8a5a12', s0: 0.05, s1: 0.06, T: 0.7, spread: 0.25, g: 5 }); grab.sSet('l-clMu', (m - 0.1) / 0.35); } });

  // ---------- 3.2 變速箱：排檔桿走 H 形、按副變速套筒換高低段 ----------
  const GATE = { '1': [1, -1], '2': [-1, -1], '3': [1, 1], R: [-1, 1] }, HI = { '1': '4', '2': '5', '3': '6', R: 'R2' }, LO = { '4': '1', '5': '2', '6': '3', R2: 'R' }, main = g => LO[g] || g, eu = new THREE.Euler(), q4 = new THREE.Quaternion();
  let knob = null; const knobL = g => { if (!g) return new THREE.Vector3(0, 1, 0); if (knob && knob.g === g) return knob.p; const p = new THREE.Vector3(0, -99, 0), w = new THREE.Vector3(); g.traverse(m => { if (!m.isMesh || m.userData.noPick) return; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { w.fromBufferAttribute(a, i); m.localToWorld(w); g.worldToLocal(w); if (w.y > p.y) p.copy(w); } }); knob = { g, p }; return p; };
  const gateAt = (k, f = 1) => { const [a, b] = GATE[k], g = W.lg; v.copy(knobL(g)).multiplyScalar(f).applyQuaternion(q4.setFromEuler(eu.set(b * 0.16, 0, -a * 0.28))).applyQuaternion(q4.identity()); return [g.position.x + v.x, g.position.y + v.y, g.position.z + v.z]; };
  const stick = { at: () => { const p = knobL(W.lg); return [0.55, 0.95, 0.75].map(f => local(W.lg, p.x * f, p.y * f, p.z * f)); }, r: 0.26, tip: '扳排檔桿', dir: [1, 0, 0], ar: 0.42, when: () => !!W.lg, glow: () => [W.lg], begin(s) { const p = grab.scr(gateAt(main(LAB.gear))); s.ox = p.x - s.x; s.oy = p.y - s.y; },
    drag({ x, y, s, scr }) { let b = null, bd = 1e9; for (const k in GATE) { const p = scr(gateAt(k)), d = Math.hypot(p.x - x - s.ox, p.y - y - s.oy); if (d < bd) { bd = d; b = k; } } const g = LO[LAB.gear] ? HI[b] : b; if (g === LAB.gear) return; if (b === 'R' && run()) { spark(mid('倒檔惰輪'), 14); HX.shake = 0.5; } setLab('gear', g); } };
  const range = { at: () => [mid('副變速套筒'), mid('高速段輸入齒輪'), mid('低速段輸入齒輪')], r: 0.32, tip: '切換高低段', tipAt: () => mid('副變速套筒'), glow: () => find('副變速套筒'), press() { setLab('gear', HI[LAB.gear] || LO[LAB.gear] || '4'); } };
  for (const k of ['7.0', '7.1', '7.2']) grab.add(k, stick, range);

  // ---------- 3.3 差速器 ----------
  const crown = () => { const L = []; for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI; L.push([D + 0.72 * Math.cos(a), DT.HY - 0.07 + 0.72 * Math.sin(a), -0.15]); } return L; };
  grab.add('8.0', { at: crown, r: 0.34, tip: '轉盤形齒輪', tipAt: () => [D, DT.HY + 0.7, 0], ar: 0.95, glow: () => find('盤形齒輪'), begin() { HX.grip = 1; }, end() { HX.grip = 0; }, turn: { c: [D, DT.HY, 0], axis: [0, 0, 1], r: 0.75, set: roll } });
  const holdW = (s, n, tip) => ({ at: () => [mid(n), s === 'L' ? [D, DT.HY, -0.9] : [D, DT.HY, 0.9]], r: 0.26, tip, tipAt: () => s === 'L' ? [D, DT.HY, -1.0] : mid(n), glow: () => find(n), hold(on) { HX.stopW = on ? s : null; } });
  grab.add('8.1', holdW('L', '左半軸', '按住左半軸'), holdW('R', '右半軸', '按住右半軸'));

  // ---------- 3.4 最終減速與煞車 ----------
  grab.add('9.0', { at: () => [mid('右最終減速小齒輪'), mid('右半軸')], r: 0.4, tip: '轉半軸', tipAt: () => mid('右最終減速小齒輪'), ar: 0.5, glow: () => [...find('右最終減速小齒輪'), ...find('右半軸')], begin() { HX.grip = 1; }, end() { HX.grip = 0; }, turn: { c: mid('右最終減速小齒輪'), axis: [0, 0, 1], r: 0.35, k: 2, set: roll }, enter() { this.turn.c = mid('右最終減速小齒輪'); } });
  grab.add('9.1', { at: () => { const a = mid('右煞車凸輪臂'); return [a, [a[0], a[1] + 0.25, a[2]], [a[0], a[1] - 0.25, a[2]]]; }, r: 0.26, tip: '拉煞車臂', ar: 0.4, glow: () => find('右煞車凸輪臂'), slider: 'l-pedF', path: s => [D - 0.05 + 0.75 * s, DT.HY - 0.85, 1.95] });

  // ---------- 3.6 PTO ----------
  const pto = on => { const was = LAB.pto === 'on'; if (on === was) return; if (on && ts.rpm > 1200 && run()) { spark(mid('PTO 撥爪離合器'), 22); HX.grind = 1; HX.shake = 0.9; } setLab('pto', on ? 'on' : 'off'); };
  const lpAt = (z, f = 1) => { const p = knobP(W.lp); v.copy(p).multiplyScalar(f).applyQuaternion(q4.setFromEuler(eu.set(0, 0, z))); return [W.lp.position.x + v.x, W.lp.position.y + v.y, W.lp.position.z + v.z]; };
  let kp = null; const knobP = g => { if (kp && kp.g === g) return kp.p; const keep = knob; knob = null; const p = knobL(g).clone(); knob = keep; kp = { g, p }; return p; };
  grab.add('15.0', { at: () => [lpAt(W.lp.rotation.z), lpAt(W.lp.rotation.z, 0.6)], when: () => !!W.lp, r: 0.28, tip: '扳 PTO 桿', ar: 0.42, glow: () => [W.lp], get: () => LAB.pto === 'on' ? 1 : 0, path: s => lpAt(-0.1 + 0.45 * s), set: s => pto(s > 0.5) });
  grab.add('15.1', { at: () => [mid('PTO 撥爪離合器'), mid('PTO 撥叉')], r: 0.34, tip: '推套筒', ar: 0.36, glow: () => [...find('PTO 撥爪離合器'), ...find('PTO 撥叉')], get: () => LAB.pto === 'on' ? 1 : 0, path: s => [-13.65 - 0.4 * s, -2.98, 0.45], set: s => pto(s > 0.5) });
  const tool = () => TS().tool && TS().tool.g, toolC = () => { const g = tool(); if (!g) return [-19.5, -3.5, 0]; TS().tool.bb.getCenter(v); return arr(veh.worldToLocal(g.localToWorld(v))); };
  let sink = 0;
  grab.add('15.2', { at: () => { const c = toolC(); return [c, [c[0], c[1], c[2] - 1.5], [c[0], c[1], c[2] + 1.5]]; }, when: () => !!tool(), r: 0.9, tip: '壓進土裡', ar: 0.8, glow: () => [tool()], slider: 'l-ptoP', path: s => { const c = toolC(); return [c[0], -3.2 - 2.4 * s, c[2]]; } });

  // ---------- 第 4 章 ----------
  grab.add('16.0', { at: () => [mid('液壓泵齒輪')], r: 0.34, tip: '轉泵的齒輪', ar: 0.34, glow: () => find('液壓泵齒輪'), begin() { HX.gripP = 1; }, end() { HX.gripP = 0; }, turn: { c: [-2.07, -1.05, 2.06], axis: [0, 0, 1], r: 0.2, set: d => { HX.ph = (HX.ph || 0) + Math.abs(d) * 0.02; HX.pg = (HX.pg || 0) + d; HX.pump4 = (HX.pump4 || 0) + Math.abs(d); } }, enter() { this.turn.c = mid('液壓泵齒輪'); } });
  const ql = (f = 1) => { const g = QUAD.lever; return local(g, 0, 1.05 * f, 0); }, qAt = s => { const g = QUAD.lever, a = (0.5 - s) * 1.6; v.set(-Math.sin(a) * 1.05, Math.cos(a) * 1.05, 0).applyQuaternion(g.parent.getWorldQuaternion(q4)); const o = g.getWorldPosition(new THREE.Vector3()).add(v.multiplyScalar(g.getWorldScale(new THREE.Vector3()).x)); return arr(veh.worldToLocal(o)); };
  const quad = { at: () => [ql(), ql(0.6)], r: 0.28, tip: '扳控制桿', ar: 0.42, glow: () => [QUAD.lever], slider: 'l-lever', path: qAt };
  grab.add('16.1', quad); grab.add('16.2', { at: () => [mid('控制閥閥芯')], r: 0.24, tip: '推閥芯', dir: [1, 0, 0], ar: 0.32, glow: () => find('控制閥閥芯'), drag({ x, s, scr }) { HX.spool = Math.abs(x - s.x) > 12; const c = scr(mid('控制閥閥芯')), b = scr([-13.4, -0.2, 0]), k = Math.sign(b.x - c.x) || 1; grab.sSet('l-lever', clamp(HK.lift + (x - s.x) * k / 160)); }, end() { grab.sSet('l-lever', HK.lift); } });
  // 抬、放：往一個方向拖就是舉升，反方向是下降，放手停住
  const lift = (o, dir) => ({ ...o, dir, begin(s) { s.a = o.at()[0]; }, drag({ tx, ty, s, scr }) { const a = scr(s.a), b = scr(s.a.map((x, i) => x + dir[i])), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, d = (tx * (b.x - a.x) + ty * (b.y - a.y)) / l; dv.liftUp = d > 10; dv.liftDn = d < -10; }, end() { dv.liftUp = dv.liftDn = false; } });
  grab.add('10.0', lift({ at: () => [mid('舉升油缸活塞'), mid('活塞密封環')], r: 0.34, tip: '推活塞', ar: 0.45, glow: () => find('舉升油缸活塞') }, [-1, 0, 0]));
  // 農具上加鐵塊：一塊 150 kg，抬不動就卡在原地、釋壓閥放油
  const blockG = new THREE.Group(); P.add(blockG); blockG.visible = false; const blocks = Array.from({ length: 6 }, (_, i) => { const m = M(new THREE.BoxGeometry(0.62, 0.3, 0.9), i % 2 ? '#53585f' : '#6b7178', 'hitch'); m.position.set((i % 2 - 0.5) * 0.7, 0.16 + 0.33 * Math.floor(i / 2), 0); blockG.add(m); return m; });
  const nBlock = () => clamp(Math.round((LAB.toolM - 450) / 150), 0, 6), addB = { at: () => { const c = toolC(); return [[c[0], c[1] + 1.0, c[2]]]; }, when: () => !!tool(), r: 0.8, tip: '加鐵塊', tipAt: () => { const c = toolC(); return [c[0], c[1] + 2.6, c[2]]; }, glow: () => [blockG], press() { const m = LAB.toolM >= 1340 ? 450 : LAB.toolM + 150; grab.sSet('l-toolM', (m - 100) / 1400); } };
  grab.add('10.1', lift({ at: () => [toolC(), HK.end ? arr(HK.end) : [-18.45, -2.5, -1.6]], when: () => !!tool(), r: 0.8, tip: '抬犁', ar: 0.9, glow: () => [tool()] }, [0, 1, 0]), addB);
  const NEXT = { none: 'plow', plow: 'tiller', tiller: 'mower', mower: 'none' };
  grab.add('17.0', { at: () => [[HK.end.x, HK.end.y, -1.6], [HK.end.x, HK.end.y, 1.6], ...(tool() ? [toolC()] : [])], r: 0.6, tip: '換農具', glow: () => tool() ? [tool()] : [], press() { setLab('tool', NEXT[LAB.tool] || 'plow'); } });
  grab.add('17.1', { at: () => [toolC()], when: () => !!tool(), r: 0.9, tip: '往後拉', ar: 0.9, glow: () => [tool()], slider: 'l-dTool', path: s => [-17.5 - 5 * s, toolC()[1], 0] }, addB);
  grab.add('17.2', { at: () => [[-16.6, 0.0, 0], [-17.4, -0.4, 0]], r: 0.5, tip: '按上拉桿', glow: () => H.topLink(), press() { click(`#trd-mode [data-v="${info.querySelector('#trd-mode [data-v="pos"]')?.getAttribute('aria-pressed') === 'true' ? 'draft' : 'pos'}"]`); } });

  // ---------- 第 5 章 ----------
  const sw = d => { const e = grab.inp('l-sw'); if (!e) return; swF = clamp((swF ?? +e.value) + d, +e.min, +e.max); e.value = Math.round(swF / 10) * 10; e.dispatchEvent(new Event('input', { bubbles: true })); }; let swF = null; const swB = { begin() { swF = +(grab.inp('l-sw') || {}).value || 0; }, end() { swF = null; } };
  const col = t => { const c = W.sw ? W.sw.position : new THREE.Vector3(-9.05, 2.41, 0.06), a = W.swAxis; return [c.x - a.x * t, c.y - a.y * t, c.z - a.z * t]; };
  grab.add('11.0', { ...swB, at: () => [[-7.75, -0.55, 0.2], [-7.8, -0.2, 0.2], col(3.4), col(3.0), col(2.6)], r: 0.3, tip: '轉蝸桿', tipAt: () => [-7.75, -0.3, 0.2], ar: 0.42, glow: () => H.column(), turn: { c: [-7.75, -0.45, 0.1], axis: arr(W.swAxis), r: 0.3, set: d => sw(d * R2D * 1.6) }, enter() { this.turn.axis = arr(W.swAxis); } });
  const fw = (s, i) => ({ ...swB, at: () => [[-0.35, -4.0, 4.4 * s], [0.9, -4.0, 4.4 * s], [-1.6, -4.0, 4.4 * s]], r: 0.8, like: 'fw', tip: i ? '' : '扳前輪', tipAt: () => [-0.35, -3.0, 4.4 * s], ar: 1.7, glow: () => (H.model().parts[s < 0 ? 'wheel_FL' : 'wheel_FR'] || []), turn: { c: [-0.35, -4.0, 4.0 * s], axis: [0, 1, 0], r: 1.5, set: d => sw(d * R2D * 18) }, });
  grab.add('11.1', fw(-1, 0), fw(1, 1));
  grab.add('11.2', { ...swB, at: () => { const c = col(0), L = [c]; for (let i = 0; i < 6; i++) L.push([c[0] + 0.95 * Math.cos(i), c[1], c[2] + 0.95 * Math.sin(i)]); return L; }, r: 0.5, tip: '轉方向盤', ar: 1.3, glow: () => W.sw ? [W.sw] : [], turn: { c: col(0), axis: arr(W.swAxis), r: 1.1, set: d => sw(d * R2D * 3) }, enter() { this.turn.c = col(0); this.turn.axis = arr(W.swAxis); } }, fw(-1, 1), fw(1, 1));
  const padAt = k => { const g = W.ped && W.ped[k]; if (!g) return [0, 99, 0]; if (!g.userData.pad) { const w = new THREE.Vector3(), b = new THREE.Vector3(-99, 0, 0); g.traverse(m => { if (!m.isMesh || m.userData.noPick) return; const a = m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { w.fromBufferAttribute(a, i); m.localToWorld(w); g.worldToLocal(w); if (w.x > b.x) b.copy(w); } }); g.userData.pad = b; } const b = g.userData.pad; return local(g, b.x - 0.15, b.y, b.z); };
  const ped = (k, s, tip) => ({ at: () => [padAt(k)], r: 0.26, tip, tipAt: () => { const p = padAt(k); return [p[0], p[1], p[2] + (s === 'L' ? -0.35 : 0.35)]; }, glow: () => W.ped ? [W.ped[k]] : [], press() { click(`#sp-side [data-v="${s}"]`); } });
  grab.add('12.0', ped('BL', 'L', '左片'), ped('BR', 'R', '右片'), { at: () => [mid('煞車踏板連接片')], r: 0.2, tip: '連接片', tipAt: () => { const p = mid('煞車踏板連接片'); return [p[0] - 0.7, p[1], p[2]]; }, glow: () => find('煞車踏板連接片'), press() { const on = info.querySelector('#sp-link [data-v="on"]'); click(`#sp-link [data-v="${on && on.getAttribute('aria-pressed') === 'true' ? 'off' : 'on'}"]`); } });
  let tk = null; const thrK = f => { const g = W.thr; if (!tk) { const keep = knob; knob = null; tk = knobL(g).clone(); knob = keep; } return local(g, tk.x * f, tk.y * f, tk.z * f); };
  const hbA = () => { const on = info.querySelector('#sp-hb [data-v="on"]'); return on && on.getAttribute('aria-pressed') === 'true' ? 1 : 0; }, hbAt = (s, f = 1) => { const a = 0.5 + 0.45 * s; return [-10.55 + 2.3 * f * Math.cos(a), -1.55 + 2.3 * f * Math.sin(a), 1.5]; };
  grab.add('12.1', { at: () => [thrK(1), thrK(0.6)], when: () => !!W.thr, r: 0.26, tip: '推手油門', dir: [1, 0, 0], ar: 0.4, glow: () => [W.thr], drag({ dx }) { grab.sSet('sp-hand', (thF = clamp(thF + dx / 170))); }, begin() { thF = grab.sGet('sp-hand'); } },
    { at: () => [hbAt(hbA()), hbAt(hbA(), 0.75)], r: 0.28, tip: '拉手煞車', ar: 0.45, glow: () => find('手煞車桿'), get: hbA, path: s => hbAt(s), set: s => { if ((s > 0.5) !== !!hbA()) click(`#sp-hb [data-v="${s > 0.5 ? 'on' : 'off'}"]`); } }); let thF = 0;
  grab.add('12.2', { at: () => { const p = mid('差速鎖踏鈕'); return [p, [p[0], p[1] - 0.3, p[2]]]; }, r: 0.3, tip: '踩差速鎖', glow: () => find('差速鎖踏鈕'), press() { setLab('dl', LAB.dl === 'lock' ? 'open' : 'lock'); } });

  // ---------- 第 6 章 ----------
  const ZR = () => W.rear.length ? W.rear[0].position.z : -5.7, rim = (r, n = 6) => { const L = [[AX_R.x, AX_R.y, -5.9]]; for (let i = 0; i < n; i++) L.push([AX_R.x + r * Math.cos(i / n * 6.283), AX_R.y + r * Math.sin(i / n * 6.283), -5.9]); return L; }, rl = () => H.model().parts.wheel_RL || [];
  grab.add('18.0', { at: () => [...rim(3), [-0.4, -4.0, -4.4]], r: 1.3, tip: '換輪子', tipAt: () => TY().wheel === 'R' ? [AX_R.x, AX_R.y + 1, -5.9] : [-0.4, -3.4, -4.6], glow: () => TY().wheel === 'R' ? rl() : H.model().parts.wheel_FL || [], press() { click(`#ty-wheel [data-v="${TY().wheel === 'R' ? 'F' : 'R'}"]`); } });
  let sl = 0; grab.add('18.1', { at: () => rim(3), r: 1.4, tip: '撥輪子', tipAt: () => [AX_R.x, AX_R.y + 1.6, -5.9], ar: 2.2, glow: rl, begin() { sl = grab.sGet('l-slip'); }, turn: { c: [AX_R.x, AX_R.y, -5.9], axis: [0, 0, 1], r: 3, set: d => { sl = clamp(sl - d * 0.32); grab.sSet('l-slip', sl); } } });
  grab.add('18.2', { at: () => rim(1.1, 5), r: 0.75, tip: '加鐵塊', tipAt: () => [AX_R.x, AX_R.y + 0.4, -5.9], glow: rl, press() { grab.sSet('ty-iron', (TY().iron + 1) % 5 / 4); } }, { at: () => rim(3.2).slice(1), r: 0.9, tip: '灌水', tipAt: () => [AX_R.x + 1.4, AX_R.y - 2.6, -5.9], glow: () => [], press() { click(`#ty-water [data-v="${TY().water ? 0 : 1}"]`); } });
  const tz = s => (1.2 + 0.7 * s) / 2 / UNIT; grab.add('19.0', { at: () => [1, -1].flatMap(k => { const z = k * tz(grab.sGet('ty-track')); return [[AX_R.x, AX_R.y + 2, z], [AX_R.x, AX_R.y, z], [AX_R.x, AX_R.y - 2, z]]; }), r: 1.3, tip: '拉開輪距', tipAt: () => [AX_R.x, AX_R.y + 2, tz(grab.sGet('ty-track'))], ar: 1.7, glow: () => H.ghost(), dir: [0, 0, 1], begin(s) { s.v0 = grab.sGet('ty-track'); s.k = grab.scr([AX_R.x, AX_R.y, 1]).x > grab.scr([AX_R.x, AX_R.y, 0]).x ? 1 : -1; s.side = s.x > grab.scr([AX_R.x, AX_R.y, 0]).x ? 1 : -1; }, drag({ tx, s, scr }) { const u = Math.abs(scr([AX_R.x, 0, tz(1)]).x - scr([AX_R.x, 0, tz(0)]).x) || 40; grab.sSet('ty-track', clamp(s.v0 + tx * s.side / u)); } });
  const sA = s => { const a = 50 * s / R2D; return [AX_R.x, -6.79 + 7.5 * Math.sin(a), -7.5 * Math.cos(a)]; }; grab.add('19.1', { at: () => [sA(grab.sGet('ty-slope'))], r: 1.3, tip: '抬高地面', ar: 1.5, glow: () => H.slopeRoot(), slider: 'ty-slope', path: sA });

  // ---------- 每幀 ----------
  let acc = 0, soil = 0, heat = 0, pitch = 0;
  const T108 = 108 / 210;
  function tick(dt) {
    const k = grab.key; let mv = false; const every = (n, f) => { acc += dt * n; while (acc > 1) { acc -= 1; f(); } mv = true; };
    if (k === '6.1' && run() && LAB.clMu / 0.3 < T108) every(9, () => { const a = Math.random() * 6.28; grab.puff([-5.95, -2.4 + 0.95 * Math.sin(a), 0.95 * Math.abs(Math.cos(a))], { v: [0, 0.7, 0.2], c: '#7d7468', s1: 0.24, T: 1.2 }); });   // 打滑：摩擦片冒煙
    if (k === '9.1' && LAB.pedF > 30 && LAB.pedF < 150 && run()) { heat = Math.min(1, heat + dt / 2.5); if (heat > 0.5) every(8 * heat, () => grab.puff([D + (Math.random() - 0.5) * 0.7, DT.HY + 0.3, 1.95], { v: [0, 0.6, 0.15], c: '#8b8f94', s1: 0.1, T: 1.1, spread: 0.2 })); } else heat = 0;   // 邊轉邊煞：蹄片發燙
    if (k === '15.2') { const p = LAB.ptoP, c = toolC(); if (dv.pto && run() && tool()) every(1 + p * 0.9, () => grab.puff([c[0] - 1.0, -6.3, (Math.random() - 0.5) * 5], { v: [-1.6, 1 + p * 0.08, 0], c: Math.random() < 0.5 ? '#6b4a2f' : '#8a6a45', s0: 0.12, s1: 0.2, T: 0.9, spread: 0.9, g: 4 })); }
    if (k === '18.1' && LAB.slip > 20 && run()) every(LAB.slip * 0.6, () => grab.puff([AX_R.x - 2.3, -6.1, -6.4 + (Math.random() - 0.5) * 1.8], { v: [-1.2 - LAB.slip * 0.05, 1.2 + LAB.slip * 0.03, 0], c: Math.random() < 0.5 ? '#5b4028' : '#7d5c3b', s0: 0.13, s1: 0.22, T: 0.8, spread: 0.7, g: 5 }));
    // 農具上的鐵塊
    const nb = (k === '10.1' || k === '17.1') && tool() ? nBlock() : 0; if (blockG.visible !== nb > 0) { blockG.visible = nb > 0; mv = true; } if (nb) { const c = toolC(); blockG.position.set(c[0], c[1] + 0.55, c[2]); blocks.forEach((b, i) => { b.visible = i < nb; }); }
    if (k === '10.1' && dv.liftUp && H.HY.blocked) { every(16, () => grab.puff(mid('釋壓閥調整螺絲'), { v: [0, 1.4, 0], c: '#e0a11a', s0: 0.03, s1: 0.06, T: 0.6, spread: 0.6, g: 3 })); H.veh.rotation.x = 0.002 * Math.sin(performance.now() / 20); H.shook = true; }
    // 前輪離地：車頭翹起來
    const want = k === '17.1' && tool() ? clamp(-front() * 1.6 + 0.02, 0, 0.16) : 0; if (Math.abs(want - pitch) > 1e-3) { pitch += (want - pitch) * Math.min(1, dt * 4); mv = true; } else pitch = want; if (pitch || H.pitched) { H.pitch(pitch); H.pitched = !!pitch; }
    return mv; }
  return { tick, reset() { HX.roll = HX.pump4 = 0; HX.grind = HX.spool = false; HX.grip = HX.gripP = 0; HX.stopW = null; dv.liftUp = dv.liftDn = false; } };
}
