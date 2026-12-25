// 原理圖鑑｜汽車（Countach LP400）的「流體」外觀：各流體的管路與液面（車身座標：+x 車頭、+y 上、+z 右；1 單位 = 0.1 m）。畫法見 mach-flow.js。
// 引擎內的點（化油器喉口、進排氣門、凸輪軸、水泵）由 car-engine.js 的幾何參數換算（E2C：引擎本地 → 車身）；水箱管路沿 car-lab.js COOL 的曲線。
// 進氣、排氣、燃油的走法和 car-engine-cast.js、car-acc.js 的零件一致；位置依一般配置畫（推測）。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createFlow, crankClock, valveFlow } from './mach-flow.js?v=1420';
import { FLUIDS, COOL_T, T2t, coolGrad } from './tractor-flow.js?v=1420';

// 圓角箱形容器（box：[x0, y0, z0, x1, y1, z1]，r：圓角）；液面 level 以上切平（mach-flow.js levelize）
const rbox = (b, r = 0.15) => new RoundedBoxGeometry(b[3] - b[0], b[4] - b[1], b[5] - b[2], 3, r).translate((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
const SPEED = { fuel: 1.2, cool: 2.2, coolR: 2.2, oil: 1.6, oilDrain: 0.5, gear: 0 };   // 進氣、排氣跟著曲軸角與各缸氣門（F.tick）

// ctx：{ stage, root（car 群組）, markDirty, outlines, EN（car-engine.js 模組）, E（buildV12 結果）, E2C, COOL, hidden(), start()（圖例「起動引擎」）}
export function carFlow(ctx) {
  const { EN, E, E2C } = ctx, { C0, CYLS, DECK, HEAD_T } = EN, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const L = (x, y, z) => E2C(x, y, z);                                     // 引擎本地 → 車身
  const ax = (c, t, lat) => { const d = EN.dirOf(c.bank.beta), n = EN.latOf(c.bank.beta); return L(C0.x + d.x * t + n.x * lat, C0.y + d.y * t + n.y * lat, c.z); };   // 汽缸軸線上 t、橫向 lat
  const zEnd = E.zMax + 0.2;                                               // 正時鏈端（車尾側）
  const defs = [];
  // ---- 進氣：化油器喉口上方 → 喉口 → 化油器 → 進氣歧管 → 進氣門（12 喉、每喉一缸）----
  // 12/04 F3：每一喉（每一缸）一段 sp 'in'+i，只在該缸進氣門打開時流（F.tick）
  const air = CYLS.map((c, ci) => { const s = c.b ? 1 : -1, r = (x, y) => L(C0.x + s * x, C0.y + y, c.z);
    return { pts: [r(4.6, 3.0), r(3.9, 3.0), r(2.7, 3.0), r(2.02, 3.13), ax(c, 3.2, 0), ax(c, 2.6, 0), ax(c, DECK + 0.08, c.bank.inner * 0.2)], r: 0.05, sp: 'in' + ci }; });
  const top = L(C0.x + 3.4, C0.y + 3.0, 0);
  defs.push({ id: 'air', ...FLUIDS.air, space: Object.fromEntries(CYLS.map((c, i) => ['in' + i, 0.8])), paths: air, st: [{ t: '化油器喉口', at: [top.x, top.y + 0.5, top.z], main: true }, { t: '進氣歧管', at: L(C0.x + 1.95, C0.y + 3.35, CYLS[8].z).toArray() }] });
  // ---- 排氣：排氣門 → 缸頭外側出口 → 每排一支排氣歧管（往正時鏈端）→ 往下、往後 → 消音器（後軸後方，推測）→ 車尾出口 ----
  const exh = [];
  for (const b of [0, 1]) {   // 走法同 car-engine-cast.js 的排氣歧管
    const cs = CYLS.filter(c => c.b === b), s = b ? 1 : -1, P = (x, y, z) => L(C0.x + s * x, C0.y + y, z);
    cs.forEach((c, i) => { const gk = i < 3 ? 0 : 1, zg = cs[gk * 3 + 2].z + 0.6, yc = gk ? 0.42 : -0.1; exh.push({ pts: [ax(c, DECK + 0.08, -c.bank.inner * 0.2), ax(c, 2.36, -c.bank.inner * 0.63), P(2.05, 1.62, c.z), P(2.3, 1.05, c.z + 0.1), P(2.3, yc + 0.12, Math.min(c.z + 0.6, zg - 0.1)), P(2.28, yc, zg)], r: 0.045, g: [0, 0.06], arrows: false, sp: 'ex' + CYLS.indexOf(c) }); });   // 只在該缸排氣門打開時流
    const z0 = cs[2].z + 0.6;
    exh.push({ pts: [P(2.28, -0.1, z0), P(2.28, -0.1, 3.4), P(2.24, 0.16, 4.2), P(2.2, 0.16, 5.6), P(1.9, -0.1, 6.7), P(1.9, -0.6, 7.7), P(0.9, -0.7, 8.2), P(0.9, -0.8, 9.6), P(0.9, -0.72, 13.2)], r: 0.085, g: [0.06, 1], sp: 'exM' + b });   // 這一排 6 缸的排氣一陣一陣匯進來   // g：紅（熱）→ 灰（冷）
  }
  const em = L(C0.x + 2.3, C0.y + 1.0, 0);
  defs.push({ id: 'exh', ...FLUIDS.exh, space: Object.assign(Object.fromEntries(CYLS.map((c, i) => ['ex' + i, 0.45])), { exM0: 1.4, exM1: 1.4 }), paths: exh, st: [{ t: '排氣歧管', at: [em.x, em.y + 0.3, em.z], main: true }, { t: '消音器（推測）', at: [-3.0, 4.4, 2.1], main: true }, { t: '尾管', at: [-7.6, 4.0, 0.9] }] });
  // ---- 燃油：兩側油箱（引擎兩旁，位置推測）→ 電動油泵 → 化油器上方油管 → 6 具化油器 ----
  const carbX = [0, 1, 2].map(k => E2C(C0.x, C0.y, (CYLS[k * 2].z + CYLS[k * 2 + 1].z) / 2).x);
  const fuel = [];
  for (const s of [-1, 1]) {   // 走法同 car-acc.js（油箱、汽油泵、油管）與 car-engine-cast.js（化油器上方的油管）
    const y = C0.y + 3.62, z = s * 3.06;
    fuel.push({ pts: [V(6.0, 2.5, s * 5.6), V(8.2, 2.5, s * 4.7), V(9.05, 2.6, s * 4.7), V(9.1, 3.9, s * 4.4), V(9.0, 6.3, s * 3.8), V(8.7, 7.75, s * 3.2), V(8.2, y, z), V(3.0, y, z)], r: 0.03 });
    for (const x of carbX) fuel.push({ pts: [V(x, y, z), V(x, y - 0.24, z), V(x, C0.y + 3.0, s * 2.9)], r: 0.022, arrows: false });
  }
  defs.push({ id: 'fuel', ...FLUIDS.fuel, en: 'Petrol', paths: fuel, fills: [-1, 1].map(s => ({ geo: rbox([3.75, 2.05, s < 0 ? -8.15 : 4.3, 8.3, 4.1, s < 0 ? -4.3 : 8.15], 0.25), level: 3.6, opacity: 0.2 })),   // 油箱位置推測
    st: [{ t: '油箱（60 L）', at: [5.8, 4.3, 6.2], main: true }, { t: '油箱（60 L）', at: [5.8, 4.3, -6.2] }, { t: '化油器（6 具）', at: [carbX[1], C0.y + 3.8, 3.1] }, { t: '油管', at: [9.0, 5.9, 3.9] }] });
  // ---- 冷卻水：水泵 → 兩排水套 → 缸頭 → V 內側出水口 → 左右出水管 → 側面水箱 → 回水管 → 水泵 ----
  const cool = [];
  const P0 = L(C0.x + E.pumpPos[0], C0.y + E.pumpPos[1], E.pumpPos[2]), HOT0 = L(C0.x + E.hotPos[0], C0.y + E.hotPos[1], E.hotPos[2]);
  for (const b of [0, 1]) {
    const c = CYLS.filter(q => q.b === b), z0 = c[5].z + 0.4, z1 = c[0].z - 0.3, at = (z, t, lat) => ax(Object.assign({}, c[0], { z }), t, lat);
    cool.push({ pts: [P0, at(z0, 1.2, 0), at(z1, 1.2, 0), at(z1, 2.45, 0), at(z1, 1.75, c[0].bank.inner * 0.85), L(C0.x, C0.y + 1.72, z0), HOT0], r: 0.045, g: [0.12, 1] });   // g：水溫位置（0 冷 → 1 熱，12/04 F3）
  }
  const cv = ctx.COOL ? ctx.COOL.curves : [];
  cv.forEach((c, i) => cool.push({ curve: c, r: 0.08, sp: 'coolR', g: i % 2 ? [0, 0.1] : [1, 1] }));   // 出水管（偶數，熱）、回水管（奇數，冷）（car-lab.js COOL，管半徑 0.13）
  // 側面水箱（car-lab.js COOL：2.8 × 2.3、中心 (4.4, 5.6, ±7.0)、繞 x 傾斜 ±0.35）：上水室橫過 → 4 條散熱管往下 → 下水室 → 回水管
  for (const s of [-1, 1]) {
    const R = (dx, dy) => V(4.4 + dx, 5.6 + dy * Math.cos(0.35), s * (7.0 + dy * Math.sin(0.35)));
    cool.push({ pts: [R(-1.1, 1.08), R(-1.2, 0.98)], r: 0.05, arrows: false, sp: 'coolR', g: [1, 1] }, { pts: [R(-1.2, 0.95), R(0, 0.95), R(1.2, 0.95)], r: 0.05, arrows: false, sp: 'coolR', g: [1, 1] });
    for (const dx of [-0.9, -0.3, 0.3, 0.9]) cool.push({ pts: [R(dx, 0.92), R(dx, 0), R(dx, -0.92)], r: 0.03, sp: 'coolR', g: [1, 0] });   // 散熱管：由上往下變冷
    cool.push({ pts: [R(-1.2, -0.95), R(0, -0.95), R(1.2, -0.95)], r: 0.05, arrows: false, sp: 'coolR', g: [0, 0] }, { pts: [R(0.5, -0.98), R(0.4, -1.08)], r: 0.05, arrows: false, sp: 'coolR', g: [0, 0] });
  }
  defs.push({ id: 'cool', ...FLUIDS.cool, ...COOL_T, paths: cool, fills: [-1, 1].map(s => ({ geo: new THREE.BoxGeometry(2.6, 2.1, 0.22).rotateX(s * 0.35).translate(4.4, 5.6, s * 7.0), opacity: 0.16 })),
    st: [{ t: '水泵', at: [P0.x, P0.y - 0.3, P0.z], main: true }, { t: '水套', at: ax(CYLS[0], 1.8, 0).toArray() }, { t: '水箱（左右各一）', at: [4.4, 7.0, 7.4], main: true }, { t: '出水管（熱）', at: [3.4, 7.5, 2.5] }, { t: '回水管', at: [2.6, 3.1, 4.0] }] });
  // ---- 機油：油底殼 → 機油泵（正時端，推測）→ V 內側主油道 → 7 道主軸承；往上到 4 支凸輪軸 → 回流油底殼 ----
  const G0 = L(C0.x, C0.y + 0.7, E.zMax), G1 = L(C0.x, C0.y + 0.7, E.zMin);
  const oil = [{ pts: [L(C0.x + 0.5, C0.y - 1.45, 0), L(C0.x - 0.5, C0.y - 1.2, E.zMax - 0.2), L(C0.x - 0.9, C0.y - 0.3, E.zMax + 0.1), L(C0.x - 0.3, C0.y + 0.6, E.zMax + 0.05), G0, G1], r: 0.04 }];
  for (let j = 0; j < 7; j++) { const z = (j - 3) * EN.PITCH; oil.push({ pts: [L(C0.x, C0.y + 0.7, z), L(C0.x, C0.y + 0.15, z)], r: 0.025, arrows: false }); }
  for (const cm of E.cams) { const p = cm.g.position; oil.push({ pts: [G0, L(p.x, p.y, E.zMax), L(p.x, p.y, E.zMin)], r: 0.025 }); }
  for (const s of [-1, 1]) oil.push({ pts: [L(C0.x + s * 1.3, C0.y + 2.2, E.zMin + 0.1), L(C0.x + s * 1.5, C0.y + 0.6, E.zMin + 0.1), L(C0.x + s * 1.0, C0.y - 1.2, E.zMin + 0.4)], r: 0.025, sp: 'oilDrain' });
  const cm0 = E.cams[0] ? E.cams[0].g.position : C0;
  defs.push({ id: 'oil', ...FLUIDS.oil, paths: oil, fills: [{ geo: rbox([1.9, 2.55, -1.3, 8.1, 3.15, 1.3], 0.12), level: 2.95, opacity: 0.28 }],   // 油底殼
    st: [{ t: '油底殼', at: [5.0, 2.7, 1.4], main: true }, { t: '主油道', at: G1.toArray() }, { t: '凸輪軸', at: L(cm0.x, cm0.y + 0.3, 0).toArray() }] });
  // ---- 齒輪油：變速箱（座椅之間）與差速器殼的油面 ----
  defs.push({ id: 'gear', ...FLUIDS.gear, paths: [], fills: [{ geo: rbox([9.0, 2.2, -1.2, 13.4, 3.3, 1.2], 0.3), level: 2.85 }, { geo: rbox([-0.9, 2.0, -0.5, 0.9, 2.85, 0.5], 0.2), level: 2.5 }],
    st: [{ t: '變速箱', at: [11.2, 3.4, 1.2], main: true }, { t: '差速器', at: [0, 2.9, 0.6], main: true }] });

  const F = createFlow({ stage: ctx.stage, root: ctx.root, id: 'carflow', defs, markDirty: ctx.markDirty, outlines: ctx.outlines, hidden: ctx.hidden,
    start: ctx.start, go: 'car:5', goName: '2.5', rated: EN.ENG.rated, camera: ctx.camera, picker: ctx.picker, quiet: ctx.quiet });
  // st：{ run（引擎運轉）, crank（起動中）, rpm, paused, th（曲軸角，°）}；ctx.tw()：2.4 算出的水溫（°C）
  // 12/04 F3：進氣、排氣跟著 car-engine.js 的各缸相位（phaseOf）與 liftOf（V12 點火間隔 60°）
  const clk = crankClock();
  F.tick = (dt, st) => {
    const sf = st.sf ?? 1, k = st.run ? Math.max(0.15, st.rpm / EN.ENG.rated) * sf : 0, f = {}, gate = {};   // 12/04 W1：sf 播放速度，燃油、冷卻水、機油也照它放慢
    for (const [id, v] of Object.entries(SPEED)) f[id] = v * k;
    const c = clk(st.th || 0, dt); let extra = '';
    if (st.run || st.crank) {
      const ψs = CYLS.map(cy => EN.phaseOf(cy, st.th || 0));
      const A = valveFlow(ψs, EN.liftOf, 'in', c, { S: 0.8, cap: 3 }), X_ = valveFlow(ψs, EN.liftOf, 'ex', c, { S: 0.45, cap: 2.5 });
      A.each.forEach((e, i) => { f['in' + i] = e.v; gate['in' + i] = e.g; });
      X_.each.forEach((e, i) => { f['ex' + i] = e.v; gate['ex' + i] = e.g; });
      for (const b of [0, 1]) {   // 每排一支排氣歧管：只算這一排 6 缸
        const ix = CYLS.map((cy, i) => (cy.b === b ? i : -1)).filter(i => i >= 0), B = valveFlow(ix.map(i => ψs[i]), EN.liftOf, 'ex', c, { S: 0.45, SM: 1.4, cap: 2.5, capM: 6 });
        f['exM' + b] = B.v; gate['exM' + b] = B.g;
      }
      extra = c.w < 0.5 ? '進氣、排氣跟著各缸氣門開閉一陣一陣地流。' : '實速太快，進氣、排氣改顯示平均流量；選慢動作看各缸氣門的節奏。';
      if (sf > 0 && sf < 1 && st.run) extra += '慢動作：所有流體一起放慢。';
    }
    // 冷卻水溫度（12/04 W1）：照 2.4 的暖機模擬（car-lab.js CW）上色；節溫器關著時水箱那一側不流、維持水箱自己的水溫
    const cw = ctx.cool ? ctx.cool() : { T: 88, Tr: 85, o: 1, txt: '' }, amb = ctx.amb ? ctx.amb() : 30, G = coolGrad(cw, amb);
    f.coolR *= cw.o;
    const scaleTxt = `水溫 ${Math.round(cw.T)} °C（估計值）${cw.o > 0 ? `：出水 ${Math.round(G.Th)}、回水 ${Math.round(G.Tout)} °C` : ''}${cw.txt ? '；' + cw.txt : ''}`;
    return F.update(dt, { moving: (st.run || !!st.crank) && !st.paused, f, gate, grad: G.grad, fillT: { cool: T2t(cw.Tr) }, extra, scaleTxt, run: st.run, crank: !!st.crank, rpm: st.rpm, paused: st.paused });
  };
  return F;
}
