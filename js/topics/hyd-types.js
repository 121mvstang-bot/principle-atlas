// 原理圖鑑｜液壓頁第 6 步（油缸型式與液壓馬達）、第 7 步（曳引機的舉升系統）；由 hydraulic-lab.js 載入
// 第 6 步比例 30 mm／單位；第 7 步用曳引機 4.1、4.2 的 CAD 零件（tr-cad.js loadMisc），座標與曳引機頁相同（+x 車頭），泵移近並放大。
import * as THREE from 'three';
import { C, TAU, clamp, lerp, lathe, ringG, rodG, springG } from './hyd-kit.js?v=1300';
import { loadMisc, weld } from './tr-cad.js?v=1300';

const NAMES = { single: '單動', double: '雙動', tele: '伸縮', motor: '馬達' };
const KN = 20, SPR = 0.9;                                    // 6：水平負載 20 kN、回位彈簧約 0.9 kN（教學模型）
const TEL = { r: [1.5, 1.1, 0.7], st: 2.4 };                  // 伸縮缸三節的半徑與每節行程（×30 mm）
const MO = { D: 32, r: 0.05, eta: 0.9 };                      // 液壓馬達：排量 32 cm³、捲筒半徑 50 mm、機械效率 0.9（估計值）
const UC6 = 30;

export function TYPES(u) {
  const { box, ctl, res, gloss, go, SRC } = u;
  return {
    step: { s: '油缸', t: '油缸的型式與液壓馬達', prob: '只能往一邊推的油缸，拉不回來。不同的工作需要不同的構造。', src: ['缸徑、行程、負載、馬達排量為教學模型的設定值', SRC.m2, SRC.m4],
      html: () => `<div class="lab-seg cl-type"><div class="seg" id="hy-ty" role="group" aria-label="型式">${Object.entries(NAMES).map(([k, v]) => `<button type="button" data-v="${k}">${v}</button>`).join('')}</div></div><div id="hy-tb"></div>`,
      adv: { has: '進階：有桿側的面積、伸縮缸的順序、馬達的扭矩', html: () => `<div class="fx"><span class="main">A<sub>有桿</sub> = π (D² − d²) ÷ 4</span></div><div class="fx"><span class="main">T = Δp · V ÷ 2π</span></div>${gloss([['D、d', '缸徑、活塞桿直徑（bore、rod diameter，mm）。'], ['T', '馬達扭矩（torque，N·m）。'], ['Δp', '馬達進出口的壓力差（pressure difference，Pa）。'], ['V', '馬達排量（displacement，m³/轉）：本頁 32 cm³（估計值）。']])}<p class="small">伸縮缸：抬同樣的重物，面積越大需要的壓力越低，所以粗的一節先動；粗的到底後，壓力升高，下一節才動。下降時順序相反。實際的順序也受摩擦與各節自重影響。</p>` } },
    tractor: { s: '整機', t: '曳引機的液壓舉升', prob: '犁重數百公斤。駕駛只動一支控制桿，就要讓它停在想要的高度。', src: [SRC.kv, SRC.own, '3D 使用曳引機頁的 CAD 零件；控制閥與釋壓閥的形式、位置為推測，泵移近並放大，舉升臂與犁為示意'],
      html: () => `<p class="lead">前面的零件接起來，就是曳引機的舉升系統：<b>泵 → 控制閥 → 單動油缸 → 舉升臂 → 下拉桿</b>。引擎帶動泵，座椅下的殼內就是油箱。</p>
        ${box(ctl('hy-lev', '控制桿（想要的高度）', 0, 100, 1) + ctl('hy-tool', '農具質量', 100, 1200, 10))}
        ${res([['hy-tp', '需要的油壓（估計值）'], ['hy-tl', '目前高度']])}
        <p id="hy-say"></p>
        <ul class="simple"><li>控制桿移動閥芯，油缸開始動；到達設定高度時，回饋連桿把閥芯推回中間（3D 沒有畫出回饋連桿）。這叫<b>位置控制</b>（position control）。</li><li>油缸只有 135 mm 的行程（估計值），經過舉升臂放大，下拉桿末端移動約 65 cm（估計值）。距離變長，力就變小。</li><li>150 bar 時約能舉起 800 kg；再重，釋壓閥就打開。</li></ul>
        <p>每個零件在車上的位置：${go(16, '4.1 液壓泵與控制閥')}、${go(10, '4.2 油缸與舉升臂')}、${go(17, '4.3 三點懸吊與農具')}。</p>`,
      adv: { has: '進階：從農具重量算油壓', html: () => `<div class="fx"><span class="main">p = m g h ÷ (A · s · η<sub>m</sub>)</span></div>${gloss([['m', '農具質量（implement mass，kg）。'], ['h', '下拉桿末端的行程（lift height，m）：約 0.65 m（估計值）。'], ['A · s', '油缸面積 × 行程（swept volume，m³）：60 mm 缸徑、135 mm 行程，約 0.38 L（估計值）。'], ['η<sub>m</sub>', '連桿的機械效率（mechanical efficiency）：0.9（估計值）。']])}<p class="small">油缸做的功等於農具得到的位能，所以算出的是整個行程的平均壓力。實際的槓桿比隨舉升臂角度改變，見曳引機 4.2。</p>` } },
  };
}

const BODY = u => ({
  single: `<p>油只從一邊推，回程靠彈簧或重物，稱為<b>單動油缸</b>（single-acting cylinder）。只要一條油管，構造簡單。曳引機舉升、修車千斤頂多用這種。</p>${u.box(u.ctl('hy-q6', '流量', 2, 16, 0.5))}${u.res([['hy-6a', '壓力'], ['hy-6b', '速度']])}<ul class="simple"><li>伸出：油壓同時推動負載與壓縮彈簧。</li><li>縮回：油口接油箱，彈簧把油擠出去，只剩很小的力。</li></ul>`,
  double: `<p>兩邊都有油口，伸出與縮回都有力，稱為<b>雙動油缸</b>（double-acting cylinder）。挖土機、裝載機多用這種。活塞桿占掉一部分面積，所以<b>縮回比較快，力比較小</b>。</p>${u.box(u.ctl('hy-rod', '活塞桿直徑', 20, 45, 1) + u.ctl('hy-q6', '流量', 2, 16, 0.5))}${u.bars([['', '速度'], ['hy-v1', '伸出', u.BIG], ['hy-v2', '縮回', u.SMALL], ['', '150 bar 時的最大力'], ['hy-g1', '伸出', u.BIG], ['hy-g2', '縮回', u.SMALL]])}`,
  tele: `<p>一節套一節，縮起來短、伸出來長，稱為<b>伸縮油缸</b>（telescopic cylinder）。傾卸車的車斗多用這種。粗的一節先動；流量不變，<b>越後面的節越細，速度越快、壓力越高</b>。</p>${u.box(u.ctl('hy-w6', '重物', 500, 2000, 50) + u.ctl('hy-q6', '流量', 2, 16, 0.5))}${u.cv('hy-cvt', '壓力與伸出長度')}${u.res([['hy-6a', '壓力'], ['hy-6b', '速度']])}`,
  motor: `<p>把油送進齒輪泵，齒輪就被油推著轉，成為<b>液壓馬達</b>（hydraulic motor）。它把油變成連續的旋轉：<b>流量決定轉速，壓力差決定扭矩</b>。用在絞盤、輪驅動與收割機。</p>${u.box(u.ctl('hy-tq', '重物', 20, 130, 5) + u.ctl('hy-q6', '流量', 2, 16, 0.5))}${u.res([['hy-6a', '壓力差'], ['hy-6b', '轉速']])}`,
});

export function makeTypes(X) {
  const { lab, s, V, grp, pt, boxG, zone, oil, net, pipe, cylG, colG, arrow, weight, pump, setBars, drag, grab, plot, fmt, G } = X, { mesh, label } = lab;
  const g = grp(), F = { a: zone(), b: zone() }, Qs = () => s.q6 * 1000 / 60 / (UC6 / 10) ** 3, SLOW = { single: 0.5, double: 0.5, tele: 0.5, motor: 0.1 }, st = { u: 0.2, wait: 0, e: 1.0, md: 1, h: 0, phi: 0, dg: 0 };
  // ---------- 單動、雙動：同一支水平油缸（缸徑 60 mm、行程 150 mm） ----------
  const GH = grp(g), GB = grp(GH), N = net(GH, { dens: 22, size: 0.15 }), x0 = -4, x1 = 2, STK = 5, xp = () => x0 + 0.25 + st.u * STK, rr = () => (s.type === 'double' ? s.rod : 30) / 2 / UC6; let keyH = '';
  const pg = grp(GH), oa = oil(rodG(0.994, 0, 1, { axis: 'x' }), F.a, GH); oa.position.x = x0; let ob = null; const spr = grp(GH), spm = mesh(springG(0.72, 7, 0.06, 3).rotateZ(-Math.PI / 2), C.spr, { parent: spr });
  pipe(GH, [[-3.62, 0.95], [-3.62, 3.0]], 0.2, F.a); const PB = grp(GH); pipe(PB, [[1.62, 0.95], [1.62, 3.0]], 0.2, F.b); const vent = grp(GH); mesh(ringG(0.1, 0.24, 1.1, 1.5), C.dark, { parent: vent, cut: true }).position.x = 1.62;
  for (const x of [-3.4, 1.2]) mesh(boxG(0.7, 1.3, 1.6), C.dark, { parent: GH }).position.set(x, -1.75, -0.3); mesh(boxG(7.4, 0.2, 2.2), C.dark, { parent: GH }).position.set(-1, -2.45, -0.3);
  const arF = arrow(C.force, GH, 0.12), far = [arrow(C.force, GH, 0.07), arrow(C.force, GH, 0.07)];
  const LH = { a: label('', pt(GH, -3.62, 3.35, 0)), b: label('', pt(GH, 1.62, 3.35, 0)), f: label('', pt(GH, 0, 0, 0), 'tq-f'), v: label('通氣孔', pt(GH, 2.3, 1.75, 0)), s: label('回位彈簧', pt(GH, 0.2, -1.55, 0.2)), g: grab('↔ 拖活塞桿', pt(pg, 3.6, 0.85, 0)) };
  let D = 0; drag(pg, { cursor: 'ew-resize', start: p => { D = p.x - st.u * STK; st.dg = 1; }, move: p => { st.u = clamp((p.x - D) / STK, 0, 1); }, end: () => { st.dg = 0; } }, LH.g);
  function buildH() { const k = s.type + rr(); if (k === keyH) return; keyH = k; const r = rr(); GB.clear(); pg.children.filter(o => o.isMesh).forEach(o => o.removeFromParent()); if (ob) ob.removeFromParent();
    mesh(lathe([[0, x0 - 0.28], [1.18, x0 - 0.28], [1.18, x1 + 0.3], [r + 0.012, x1 + 0.3], [r + 0.012, x1], [1, x1], [1, x0], [0, x0]], { axis: 'x' }), C.body, { parent: GB, cut: true });
    mesh(rodG(0.988, 0, 0.5, { axis: 'x' }), '#f2b25a', { parent: pg }); mesh(ringG(0.93, 0.996, 0.17, 0.31, { axis: 'x' }), C.ink, { parent: pg, line: false }); mesh(rodG(r, 0.5, 6.7, { axis: 'x' }), C.steel, { parent: pg }); mesh(rodG(0.55, 6.7, 7.0, { axis: 'x' }), C.steel, { parent: pg });
    ob = s.type === 'double' ? oil(ringG(r + 0.012, 0.994, 0, 1, { axis: 'x' }), F.b, GH) : null; N.chamber('a', [x0, 0], [1, 0], 1); N.chamber('b', [x1, 0], [-1, 0], 1, r); N.path('pa', [[-3.62, 3.0], [-3.62, 0.9]], 0.2); N.path('pb', [[1.62, 3.0], [1.62, 0.9]], 0.2); lens(); N.fill(['a', 'pa', ...(ob ? ['b', 'pb'] : [])]); }
  const lens = () => { N.seg.a.len = xp() - x0; N.seg.b.len = Math.max(0.01, x1 - xp() - 0.5); }; let uH = st.u;
  function tickH(dt) { buildH(); const dbl = s.type === 'double', r = rr(), S1 = Math.PI, S2 = Math.PI * (1 - r * r), q = Qs() * SLOW.single, A1 = 28.27e-4, A2 = A1 * (1 - r * r), vb = 60 / UC6 * SLOW.single; if (st.wait > 0) st.wait -= dt;
    else if (!st.dg && dt) { const v = s.dir > 0 ? q / S1 : -(dbl ? q / S2 : vb); st.u = clamp(st.u + v * dt / STK, 0, 1); if ((st.u >= 1 && s.dir > 0) || (st.u <= 0 && s.dir < 0)) { s.dir *= -1; st.wait = 0.7; } }
    const dx = (st.u - uH) * STK; uH = st.u; const go = st.dg ? Math.sign(dx) || s.dir : s.dir; if (st.dg && dx) s.dir = Math.sign(dx); lens(); if (dx) { const f = { a: [dx * S1, null, 'pa-'], pa: [dx * S1, 'a', null] }, src = []; if (dx > 0) src.push(['pa', dx * S1]); if (dbl) { f.b = [-dx * S2, null, 'pb-']; f.pb = [-dx * S2, 'b', null]; if (dx < 0) src.push(['pb', -dx * S2]); } N.step(1, f, src); } N.draw();
    const pE = (KN + (dbl ? 0 : SPR)) * 1e3 / A1 / 1e5, pR = dbl ? KN * 1e3 / A2 / 1e5 : SPR * 1e3 / A1 / 1e5, pa = go > 0 ? pE : dbl ? 1 : pR, pb = go > 0 ? 1 : pR; F.a.set(pa); F.b.set(pb);
    const x = xp(); pg.position.x = x; oa.scale.x = x - x0; if (ob) { ob.position.x = x + 0.5; ob.scale.x = Math.max(0.01, x1 - x - 0.5); } spr.visible = vent.visible = !dbl; PB.visible = dbl; spr.position.x = x + 0.5; spm.scale.x = Math.max(0.05, x1 - x - 0.5) / 3;
    const L = go > 0 || dbl ? 1.7 : 0; arF.set(V(x + 7.05 + (go > 0 ? 0 : L), 0, 0), V(go > 0 ? 1 : -1, 0, 0), L); LH.f.at.position.set(x + 7.9, 0.75, 0); LH.f.set(go > 0 ? '推 <b>20 kN</b>' : dbl ? '拉 <b>20 kN</b>' : '彈簧拉回'); far.forEach((a, i) => { const X_ = i ? 1.05 : -3.1, on = i ? dbl : true, inn = i ? go < 0 : go > 0; a.set(V(X_, inn ? 3.0 : 2.0, 0), V(0, inn ? -1 : 1, 0), on ? 1.0 : 0); });
    LH.a.set(go > 0 ? `進油 <b>${fmt(pa)} bar</b>` : '回油箱'); LH.b.set(go > 0 ? '回油箱' : `進油 <b>${fmt(pb)} bar</b>`); LH.b.on = dbl; LH.v.on = LH.s.on = !dbl;
    const v1 = s.q6 / 60 / A1, v2 = dbl ? s.q6 / 60 / A2 : 60; if (dbl) { setBars([['hy-v1', v1, `${fmt(v1)} mm/s`], ['hy-v2', v2, `${fmt(v2)} mm/s`]], Math.max(v1, v2)); const f1 = 15e6 * A1 / 1e3, f2 = 15e6 * A2 / 1e3; setBars([['hy-g1', f1, `${fmt(f1, 1)} kN`], ['hy-g2', f2, `${fmt(f2, 1)} kN`]], f1); } else { lab.put('hy-6a', `${fmt(pa)} bar`); lab.put('hy-6b', `${fmt(go > 0 ? v1 : 60)} mm/s`); } return true; }
  // ---------- 伸縮缸 ----------
  const GT = grp(g, 0, -4.4, 0), NT = net(GT, { dens: 22, size: 0.15 }), [R1, R2, R3] = TEL.r, B0 = 0.3, TH = 3.05;
  mesh(cylG(R1, 0, 3.1, { hole: 0.2, w: 0.2, bot: 0.25 }), C.body, { parent: GT, cut: true }); pipe(GT, [[0, -0.2], [0, -0.8], [-3.2, -0.8]], 0.2, F.a);
  const T = [grp(GT), grp(GT), grp(GT)]; mesh(lathe([[R2, 0], [R1 - 0.012, 0], [R1 - 0.012, 0.45], [R1 - 0.1, 0.45], [R1 - 0.1, TH], [R2, TH]]), '#f2b25a', { parent: T[0], cut: true }); mesh(lathe([[R3, 0], [R2 - 0.012, 0], [R2 - 0.012, 0.45], [R2 - 0.1, 0.45], [R2 - 0.1, TH], [R3, TH]]), C.pist, { parent: T[1], cut: true }); mesh(rodG(R3 - 0.012, 0, TH + 0.2), C.steel, { parent: T[2] }); mesh(rodG(1.4, TH + 0.2, TH + 0.4), C.steel, { parent: T[2] });
  const wT = weight(T[2], 0.1), oT = [R1, R2, R3].map(r => oil(colG(r), F.a, GT)); wT.position.y = TH + 0.4; const LT = { w: label('', pt(wT, 0, 1.5, 0), 'tq-f'), p: label('', pt(GT, -3.2, -0.25, 0)), n: [0, 1, 2].map(i => label(`第 ${i + 1} 節`, pt(T[i], [R1, R2, R3][i] + 0.3, TH - 0.35, 0))), g: grab('↕ 拖平台', pt(T[2], -2.3, TH + 0.35, 0)) };
  drag(T[2], { cursor: 'ns-resize', start: p => { D = p.y - st.e; st.dg = 1; }, move: p => { st.e = clamp(p.y - D, 0, 3 * TEL.st); }, end: () => { st.dg = 0; } }, LT.g);
  let volT = 0, inT = false; const SR = [R1, R2, R3].map(r => Math.PI * r * r), exts = () => [0, 1, 2].map(i => clamp(st.e - i * TEL.st, 0, TEL.st)), stage = () => clamp(Math.floor(st.e / TEL.st + (s.dir < 0 ? -1e-6 : 1e-6)), 0, 2);
  const lenT = () => { const [a, b, c] = exts(); NT.seg.a.len = B0 + a; Object.assign(NT.seg.b, { c: [0, B0 + a], len: Math.max(0.01, b) }); Object.assign(NT.seg.c, { c: [0, B0 + a + b], len: Math.max(0.01, c) }); return (B0 + a) * SR[0] + b * SR[1] + c * SR[2]; };
  function initT() { NT.chamber('a', [0, 0], [0, 1], R1); NT.chamber('b', [0, 0], [0, 1], R2); NT.chamber('c', [0, 0], [0, 1], R3); NT.path('p', [[-3.2, -0.8], [0, -0.8], [0, 0]], 0.2); volT = lenT(); NT.fill(['p', 'a', 'b', 'c']); inT = true; }
  function tickT(dt) { if (!inT) initT(); const q = Qs() * SLOW.tele; if (st.wait > 0) st.wait -= dt; else if (!st.dg && dt) { st.e = clamp(st.e + (s.dir > 0 ? 1 : -1.3) * q / SR[stage()] * dt, 0, 3 * TEL.st); if ((st.e >= 3 * TEL.st && s.dir > 0) || (st.e <= 0 && s.dir < 0)) { s.dir *= -1; st.wait = 0.8; } }
    const v = lenT(), dv = v - volT; volT = v; if (dv) { NT.step(1, { p: [dv, 'a', null], a: [dv, 'b', 'p-'], b: [dv, 'c', 'a-'], c: [dv, null, 'b-'] }, dv > 0 ? [['p', dv]] : []); for (const o of NT.P) { const S = NT.seg[o.s]; o.u = Math.min(o.u, S.S * S.len); } } NT.draw();
    const [a, b, c] = exts(), i = stage(), W = s.w6 * G, pi = k => W / (SR[k] * 9e-4) / 1e5, p = pi(i); F.a.set(p); const Y = [B0 + a, B0 + a + b, B0 + a + b + c]; T.forEach((t, k) => { t.position.y = Y[k]; }); oT[0].scale.y = Y[0]; oT[1].position.y = Y[0]; oT[1].scale.y = Math.max(0.001, b); oT[2].position.y = Y[1]; oT[2].scale.y = Math.max(0.001, c); oT[1].visible = b > 0.01; oT[2].visible = c > 0.01; wT.set(s.w6);
    LT.w.set(`重物 <b>${fmt(s.w6)} kg</b>`); LT.p.set(`油壓 <b>${fmt(p)} bar</b>`); LT.n.forEach((l, k) => { l.on = k === i; }); lab.put('hy-6a', `${fmt(p)} bar`); lab.put('hy-6b', `${fmt(s.q6 / 60 * 1000 / (SR[i] * 9) * 10)} mm/s`);
    const m = TEL.st * UC6; plot(lab.q('hy-cvt'), { x: [0, 3 * m], y: [0, 160], xt: [0, m, 2 * m, 3 * m], yt: [0, 50, 100, 150], yl: '壓力 bar', xl: '伸出長度 mm', area: [[0, m, 'rgba(242,178,90,.16)', '第 1 節'], [m, 2 * m, 'rgba(143,177,245,.18)', '第 2 節'], [2 * m, 3 * m, 'rgba(139,150,163,.16)', '第 3 節']], s: [{ p: [0, 1, 2].flatMap(k => [[k * m, pi(k)], [(k + 1) * m, pi(k)]]), c: '#e8590c' }], dots: [[st.e * UC6, p, '#e8590c']] }); return true; }
  // ---------- 液壓馬達 ----------
  const GM = grp(g, 0, 2.0, 0), PM = pump(GM, 0, 0, { ref: 150 }), NM = net(GM, { dens: 24, size: 0.15 }), dy = -PM.a / 2, dr = 0.5; pipe(GM, [[-4.6, 0], [-PM.Xp + 0.02, 0]], 0.2, F.a); pipe(GM, [[PM.Xp - 0.02, 0], [4.6, 0]], 0.2, F.b);
  const dg = grp(GM, 0, dy, 0.1); mesh(ringG(0.12, dr, 0, 0.6).rotateX(Math.PI / 2), C.force, { parent: dg }); for (const z of [0, 0.6]) mesh(ringG(0.12, dr + 0.16, z, z + 0.08).rotateX(Math.PI / 2), C.steel, { parent: dg }); mesh(boxG(0.34, 0.14, 0.05), C.ink, { parent: dg, line: false }).position.set(0.36, 0, 0.7);
  const rope = mesh(rodG(0.035, -1, 0), C.ink, { parent: GM, line: false }), wM = weight(GM, 0.26); rope.position.set(dr, dy, 0.42); const LM = { w: label('', pt(wM, 0, -0.35, 0), 'tq-f'), a: label('', pt(GM, -3.6, 0.65, 0)), b: label('', pt(GM, 3.6, 0.65, 0)), o: label('輸出軸與捲筒', pt(GM, -2.45, dy, 0.6)), g: grab('↕ 拖重物', pt(wM, 1.6, 0.45, 0)) };
  drag(wM, { cursor: 'ns-resize', start: p => { D = p.y - st.h; st.dg = 1; }, move: p => { st.h = clamp(p.y - D, 0, 2.6); }, end: () => { st.dg = 0; } }, LM.g); let hM = 0, inM = false;
  function initM() { PM.lanes(NM, 'g1', 'g2'); NM.path('i', [[-4.6, 0], [-PM.Xp + 0.4, 0]], 0.2); NM.path('o', [[PM.Xp - 0.4, 0], [4.6, 0]], 0.2); NM.fill(['i', 'g1', 'g2', 'o']); inM = true; }
  function tickM(dt) { if (!inM) initM(); const w = Qs() * SLOW.motor / PM.D * TAU; if (st.wait > 0) st.wait -= dt; else if (!st.dg && dt) { st.h = clamp(st.h + st.md * w * dr * dt * (st.md < 0 ? 1.4 : 1), 0, 2.6); if ((st.h >= 2.6 && st.md > 0) || (st.h <= 0 && st.md < 0)) { st.md *= -1; st.wait = 0.7; } }
    const dh = st.h - hM; hM = st.h; const dv = dh / dr / TAU * PM.D; st.phi += dh / dr; if (dv) NM.step(1, { i: [dv, [['g1', 0.5], ['g2', 0.5]], null], g1: [dv / 2, 'o', 'i-'], g2: [dv / 2, 'o', 'i-'], o: [dv, null, [['g1-', 0.5], ['g2-', 0.5]]] }, dv > 0 ? [['i', dv]] : [['o-', -dv]]); NM.draw();
    const Tq = s.tq * G * MO.r, p = Tq * TAU / (MO.D * 1e-6 * MO.eta) / 1e5, up = st.md > 0; PM.turn(st.phi); PM.tint(p, 1); F.a.set(p); F.b.set(1); dg.rotation.z = st.phi; const yw = -5.6 + st.h; wM.set(s.tq); wM.position.set(dr, yw - 1.12 * wM.scale.y, 0.42); rope.scale.y = dy - yw;
    LM.w.set(`重物 <b>${fmt(s.tq)} kg</b>`); LM.a.set(`${up ? '進油' : '出油'} <b>${fmt(p)} bar</b>`); LM.b.set(up ? '回油箱' : '補油'); lab.put('hy-6a', `${fmt(p)} bar`); lab.put('hy-6b', `${fmt(s.q6 * 1000 / MO.D)} rpm`); return true; }
  const body = BODY({ ...X.ui, BIG: X.BIG, SMALL: X.SMALL }), hz = () => s.type === 'single' || s.type === 'double';
  function fillBody() { const b = lab.q('hy-tb'); if (!b) return; b.innerHTML = body[s.type]; s.dir = 1; st.wait = 0; st.md = 1; GH.visible = hz(); GT.visible = s.type === 'tele'; GM.visible = s.type === 'motor'; const B = (id, f, show) => lab.bind(id, () => s[f], show, v => { s[f] = v; });
    B('hy-q6', 'q6', v => `${fmt(v, 1)} L/min`); B('hy-rod', 'rod', v => `${fmt(v)} mm`); B('hy-w6', 'w6', v => `${fmt(v)} kg`); B('hy-tq', 'tq', v => `${fmt(v)} kg`); X.floor(...({ tele: [0, 9, -5.4], motor: [0, 9, -5.4] }[s.type] || [0.5, 14, -2.6])); }
  const hint = () => [s.type === 'tele' ? LT.g : s.type === 'motor' ? LM.g : LH.g];
  return { g, ref: '150', note: () => `慢動作 1/${Math.round(1 / SLOW[s.type])}`, hints: hint, st,
    enter(cb) { lab.bindSeg('hy-ty', () => s.type, v => { s.type = v; fillBody(); X.hints(hint()); lab.frame(); cb(); }); fillBody(); },
    shot: () => s.type === 'tele' ? { c: [-0.2, 0.8, 0], w: 9, h: 15.4, dir: [0.16, 0.14, 1] } : s.type === 'motor' ? { c: [0, -0.9, 0], w: 10.4, h: 11, dir: [0.16, 0.12, 1] } : { c: [2.0, 0.35, 0], w: 14.6, h: 7.4, dir: [0.12, 0.16, 1] },
    tick: d => s.type === 'tele' ? tickT(d) : s.type === 'motor' ? tickM(d) : tickH(d) };
}

// ==================== 7 曳引機 ====================
export function makeTractor(X) {
  const { lab, s, V, grp, pt, boxG, zone, oil, net, tank, drag, grab, fmt, G, HY } = X, { mesh, label } = lab, g = grp(), S = grp(g, 15.0, 1.6, 0);
  // 樞軸：tractor-lab.js HK、tr-trd.js VALVE；T0、M0（上拉桿）為示意
  const RS = [-13.7, -0.25], A0 = [-15.5, 0.45], LP = [-13.95, -3.2], B0 = [-18.45, -2.5], T0 = [-14.3, -1.35], M0 = [-18.6, -0.75], ROD = 0.9675, YC = -0.95, FR = -11.6, VX = -12.17, VY = -0.24, RVX = -11.98, RVY = -0.06, RVZ = -0.11;
  const rot = (p, c, a) => { const x = p[0] - c[0], y = p[1] - c[1], cs = Math.cos(a), sn = Math.sin(a); return [c[0] + x * cs - y * sn, c[1] + x * sn + y * cs]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), LR = dist(A0, B0), LT = dist(T0, M0), LMB = dist(M0, B0);
  const solve = a => { const A = rot(A0, RS, a), f = b => dist(rot(B0, LP, b), A) - LR; let lo = -0.7, hi = 0.9, fl = f(lo); for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2, fm = f(m); if (fm * fl <= 0) hi = m; else { lo = m; fl = fm; } } return (lo + hi) / 2; };
  const Z = { p: zone(), a: zone(), t: zone() }, tube = (pts, r, z) => { const cu = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2] || 0)), false, 'centripetal'), m = mesh(new THREE.TubeGeometry(cu, 60, r, 12), C.body, { parent: S }); m.material = m.material.clone(); return { m, cu, z }; };
  const rigid = (a, b, w, d, col, z) => { const L = dist(a, b), sh = new THREE.Shape(); sh.absarc(0, 0, w * 1.25, Math.PI / 2, Math.PI * 1.5, false); sh.absarc(L, 0, w, -Math.PI / 2, Math.PI / 2, false); sh.closePath(); const m = mesh(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -d / 2), col, { parent: S }); m.position.z = z; return m; };
  const place = (m, a, b) => { m.position.x = a[0]; m.position.y = a[1]; m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const ZS = [0.95, -0.95], arm = ZS.map(z => rigid(RS, A0, 0.2, 0.18, '#c9d1da', z)), low = ZS.map(z => rigid(LP, B0, 0.17, 0.16, '#f0873a', z)), rods = ZS.map(z => rigid(A0, B0, 0.1, 0.14, '#f2b25a', z * 1.18)), topl = rigid(T0, M0, 0.11, 0.16, C.dark, 0);
  const pin = (p, r, w, col) => mesh(rodG(r, -w, w).rotateX(Math.PI / 2), col, { parent: S }).position.set(p[0], p[1], 0); pin(RS, 0.1, 1.1, C.steel); pin(LP, 0.13, 1.1, C.dark); pin(T0, 0.13, 0.3, C.dark);
  // 犁（示意）：原點在下拉桿末端
  const pw = grp(S); mesh(boxG(0.2, 2.0, 0.2).translate(-0.05, 0.85, 0), C.pist, { parent: pw }); mesh(rodG(0.1, -1.15, 1.15).rotateX(Math.PI / 2), C.pist, { parent: pw }); mesh(boxG(3.2, 0.2, 0.24).translate(-1.6, 0.1, 0), C.pist, { parent: pw }); for (const x of [-1.2, -2.8]) { const h = new THREE.Shape(); h.moveTo(0.1, 0.05); h.lineTo(-0.12, 0.05); h.quadraticCurveTo(-0.25, -0.9, -0.75, -1.45); h.lineTo(0.62, -1.45); h.quadraticCurveTo(0.12, -0.9, 0.1, 0.05); mesh(new THREE.ExtrudeGeometry(h, { depth: 0.16, bevelEnabled: false, curveSegments: 12 }).translate(x, 0, -0.08), '#6d93d8', { parent: pw }); }
  mesh(boxG(8.4, 1.1, 2.6), '#c9a27c', { parent: S }).position.set(-19.2, -5.05, -1.45);
  // 油箱（殼內的油）、泵、油管
  const tk = tank(S, -13.3, -8.0, -2.75, -1.75, Z.t, 1.5); tk.position.z = -0.3; tk.level(-2.05); const PX = -9.0, PY = 0.15, pg = grp(S, PX, PY, 0); pg.scale.setScalar(3.3); pg.rotation.z = Math.PI;
  const prs = tube([[PX - 0.5, PY + 0.62], [PX - 0.52, PY + 0.95], [PX - 0.95, PY + 1.12], [-10.6, PY + 1.12], [-11.0, 0.75], [-11.1, 0.1], [-11.3, VY, -0.114], [-11.62, VY, -0.114]], 0.075, Z.p), suc = tube([[PX + 0.5, PY + 0.62], [PX + 0.52, PY + 0.95], [PX + 0.9, PY + 1.05, -0.2], [PX + 1.2, PY + 0.7, -0.5], [PX + 1.22, -0.8, -0.9], [PX + 0.9, -1.6, -1.0], [PX + 0.6, -2.4, -1.0]], 0.075, Z.t);
  const acu = tube([[VX - 0.16, VY - 0.17], [VX - 0.16, VY - 0.27], [VX - 0.1, VY - 0.38], [FR + 0.05, -0.5], [FR + 0.2, YC + 0.15], [FR + 0.12, YC]], 0.05, Z.a);
  // 控制桿：接在閥芯後端
  const lv = grp(S, -12.95, VY + 1.0, 0.3); mesh(boxG(0.1, 1.5, 0.1).translate(0, 0.72, 0), C.dark, { parent: lv }); mesh(new THREE.SphereGeometry(0.17, 20, 14), C.force, { parent: lv }).position.y = 1.55; mesh(rodG(0.13, -0.16, 0.16).rotateX(Math.PI / 2), C.steel, { parent: lv }); mesh(boxG(0.16, 0.95, 0.1), C.body, { parent: S }).position.set(-12.95, VY + 0.55, -0.15);
  const L = { p: label('', pt(S, PX - 0.35, PY + 1.45, 0)), v: label('控制閥', pt(S, VX + 0.62, VY + 0.34, 0.2)), r: label('釋壓閥', pt(S, RVX - 0.2, 0.62, 0)), c: label('油缸', pt(S, -12.95, -1.28, 0.6)), a: label('舉升臂', pt(S, -14.9, 0.85, 1)), w: label('', pt(pw, -2.3, 0.75, 0), 'tq-f'), k: label('下拉桿', pt(S, -15.9, -3.35, 1)), t: label('殼內的油（油箱）', pt(S, -10.6, -2.4, 0.3)), g: grab('↔ 拖控制桿', pt(lv, 0.3, 1.6, 0)), m: label('載入 CAD 零件…', pt(S, -12.3, -0.6, 0)) }; L.m.on = false;
  let D = 0; drag(lv, { cursor: 'ew-resize', start: p => { D = p.x + s.lev / 100 * 1.4; }, move: p => { s.lev = clamp(Math.round((D - p.x) / 1.4 * 100), 0, 100); lab.sync(); } }, L.g);
  const N = net(S, { dens: 60, size: 0.12 }); N.pts.material.depthTest = false; const xy = c => c.getPoints(40).map(p => [p.x, p.y]); N.path('su', xy(suc.cu).reverse(), 0.075, { off: 0.4, z: -0.55 }); N.path('p', xy(prs.cu), 0.075, { off: 0.4 }); N.path('a', xy(acu.cu), 0.05, { off: 0.4 }); N.fill(['su', 'p', 'a']);
  let Q = null, busy = false; const st = { u: 0.2, sp: 0, phi: 0, rv: 0 };
  function build(c) { const M = (par, n, col, o = {}) => { const ge = o.geo || c.geometry(n); return mesh(ge, col || c.part(n).color, { parent: par, line: o.line !== false, hull: o.line === false ? undefined : weld(ge) }); }, q = {};
    M(S, 'lift_cylinder', C.body); M(S, 'cylinder_cut_face', '#e59a8b', { line: false }); M(S, 'cylinder_cap', C.dark); M(S, 'cylinder_cap_bolts', C.steel); M(S, 'cylinder_stop_ring', C.valve);
    q.pi = grp(S, 0, YC, 0); M(q.pi, 'lift_piston', '#f2b25a'); M(q.pi, 'piston_seals', C.ink, { line: false }); q.rod = grp(S); M(q.rod, 'lift_push_rod', C.steel); q.cr = grp(S, RS[0], RS[1], 0); M(q.cr, 'lift_crank', C.dark); M(q.cr, 'rockshaft', C.steel); M(q.cr, 'lift_crank_pin', C.steel); q.oil = oil(rodG(0.285, 0, 1, { axis: 'x' }), Z.a, S); q.oil.position.y = YC;
    M(S, 'valve_body', C.valve); M(S, 'valve_cut_face', '#e59a8b', { line: false }); q.sp = grp(S, VX, VY, 0); M(q.sp, 'valve_spool', C.spool); M(S, 'relief_body', C.valve); M(S, 'relief_adjuster', C.steel); q.ball = M(S, 'relief_ball', C.spool); q.spr = M(S, 'relief_spring', C.spr);
    M(pg, 'pump_housing', C.body, { geo: c.geometry('pump_housing').clone().translate(2.07, 1.12, -2.105) }); const half = a0 => { const m = new THREE.MeshBasicMaterial(); for (const k of [1, -1]) { const sh = new THREE.Shape(); sh.moveTo(0, k * 0.086); sh.absarc(0, k * 0.086, 0.1032, a0, a0 + Math.PI, false); const o = new THREE.Mesh(new THREE.ShapeGeometry(sh, 16), m); o.position.z = 0.03; o.raycast = () => {}; pg.add(o); } return m; }; q.pin = half(Math.PI / 2); q.pout = half(-Math.PI / 2); q.ge = [['pump_gear_drive', 0.086, C.pist], ['pump_gear_driven', -0.086, '#f2b25a']].map(([n, y, col]) => { const o = grp(pg, 0, y, 0.01); M(o, n, col); return o; }); Q = q; }
  function tick(dt) { if (!Q) return false; const cap = HY.pMax * 1e5 * HY.A * HY.stroke * HY.etaM / (G * HY.hEnd), pN = s.tool * G * HY.hEnd / (HY.A * HY.stroke * HY.etaM) / 1e5, over = pN > HY.pMax, err = s.lev / 100 - st.u, on = err > 0.012 ? 1 : err < -0.012 ? -1 : 0, q = HY.disp * 1500 / 60 * HY.etaV * 1e-6; let v = on > 0 ? (over ? 0 : q / (HY.A * HY.stroke)) : on < 0 ? -1 / HY.tDown : 0; v *= 0.5; if (Math.abs(err) < 0.08) v *= Math.max(0.25, Math.abs(err) / 0.08); const u0 = st.u; st.u = clamp(st.u + v * dt, 0, 1); const du = st.u - u0;
    st.sp = lerp(st.sp, -0.11 * clamp(Math.abs(err) / 0.05, 0, 1) * on, 0.25); st.rv = lerp(st.rv, on > 0 && over ? 1 : 0, 0.25); const p = on > 0 ? Math.min(pN, HY.pMax) : HY.idle, pa = st.u > 0.002 || on > 0 ? Math.min(pN, HY.pMax) : 0; Z.p.set(p); Z.a.set(pa); Z.t.set(0);
    const a = 0.12 - 0.62 * st.u, E = rot([RS[0], RS[1] - 0.7], RS, a), th = Math.asin((YC - E[1]) / ROD), xp = E[0] + ROD * Math.cos(th) + 5 / 154, A = rot(A0, RS, a), B = rot(B0, LP, solve(a));
    Q.pi.position.x = xp; Q.rod.position.set(E[0], E[1], 0); Q.rod.rotation.z = th; Q.cr.rotation.z = a; Q.oil.position.x = xp + 0.098; Q.oil.scale.x = FR - 0.05 - xp - 0.098; Q.sp.position.x = VX + st.sp; Q.ball.position.set(RVX, RVY + 0.065 + 0.05 * st.rv, RVZ); Q.spr.position.set(RVX, RVY + 0.0873 + 0.05 * st.rv, RVZ); Q.spr.scale.y = 1 - 0.05 * st.rv / 0.1626;
    arm.forEach(m => place(m, RS, A)); low.forEach(m => place(m, LP, B)); rods.forEach(m => place(m, A, B)); const d = dist(T0, B), k = clamp((LT * LT + d * d - LMB * LMB) / (2 * LT * d), -1, 1), t = Math.atan2(B[1] - T0[1], B[0] - T0[0]) - Math.acos(k), M = [T0[0] + Math.cos(t) * LT, T0[1] + Math.sin(t) * LT]; place(topl, T0, M); pw.position.set(B[0], B[1], 0); pw.rotation.z = Math.atan2(M[1] - B[1], M[0] - B[0]) - Math.atan2(1.75, -0.15);
    lv.rotation.z = (s.lev / 100 - 0.5) * 0.75; if (dt) st.phi += dt * 1.2; Q.ge[0].rotation.z = -st.phi; Q.ge[1].rotation.z = Math.PI / 10 + st.phi; Q.pin.color.copy(Z.t.F.color); Q.pout.color.copy(Z.p.F.color); for (const o of [prs, suc, acu]) o.m.material.color.copy(o.z.F.color);
    const f = 0.045, fa = du ? Math.sign(du) * f * 0.5 : 0; if (dt) N.step(dt, { su: [f, null, null], p: [f, null, null], a: [fa, null, null] }, [['su', f], ['p', f], ...(fa ? [[fa > 0 ? 'a' : 'a-', f * 0.5]] : [])]); N.draw();
    L.p.set(`泵 <b>${fmt(p)} bar</b>`); L.w.set(`犁 <b>${fmt(s.tool)} kg</b>`); lab.put('hy-tp', `${fmt(pN)} bar`); lab.put('hy-tl', `${fmt(st.u * 100)}%`);
    lab.put('hy-say', on > 0 ? over ? `<b>抬不動</b>：需要 ${fmt(pN)} bar，超過 150 bar，釋壓閥打開。最多約 ${fmt(cap)} kg（估計值）。` : '<b>舉升</b>：閥芯把油送進油缸，活塞往後推。' : on < 0 ? '<b>下降</b>：油缸的油流回殼內，農具靠自重降下。' : '<b>保持</b>：高度到了，閥芯回到中間，油缸的油被封住。'); return true; }
  return { g, hints: [L.g], note: '慢動作 1/2；泵移近並放大', st, tick, shot: () => ({ c: [-0.5, 0.1, 0], w: 15.6, h: 9, dir: [0.08, 0.22, 1] }),
    enter() { lab.bind('hy-lev', () => s.lev, v => fmt(v) + '%', v => { s.lev = v; }); lab.bind('hy-tool', () => s.tool, v => `${fmt(v)} kg`, v => { s.tool = v; }); X.floor(-0.5, 19, -4.1); if (!Q && !busy) { busy = true; L.m.on = true; loadMisc().then(c => { build(c); L.m.on = false; lab.dirty(); }).catch(e => { busy = false; console.error('hydraulic CAD', e); L.m.set('零件模型讀取失敗，請重新整理。'); }); } } };
}
