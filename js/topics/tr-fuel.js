// 原理圖鑑｜曳引機 2.3 的三小步：跟著柴油走——低壓側（油箱、輸油泵、濾清器）→ 噴油泵 → 噴油嘴與預燃室（12/23）
// 每一小步只點亮一段油路（FUEL_ROUTE，tr-tra.js 的示意走線）：粗一圈的亮管＋沿流向前進的亮點；高壓油管只在該缸噴油時亮。
// 小步的切換、按鈕、鏡頭沿用 engine-steps.js（SUBS[3]）；這裡只放內容、3D 疊層與路線圖。壓力與油量為估計值；第 2 步旁邊的放大柱塞為示意。
import * as THREE from 'three';
import { FUEL_ROUTE, FUEL_COL, INJ_X, PLG_X, filletCurve } from './tr-tra.js?v=1420';

const D2R = Math.PI / 180, OFF = [0, 540, 180, 360], RHO = 0.84;   // 各缸點火角；柴油密度 kg/L（估計值）
const COL = { lp: '#ffb000', hp: '#ff2fa0', ret: '#35c46f' };
const mod = (a, b) => ((a % b) + b) % b;
const STN = ['油箱', '輸油泵', '濾清器', '噴油泵', '噴油嘴', '預燃室'];

export function createFuelSteps(host) {
  const { P, LAB, ts, ENG, fmt, put, DECK } = host;
  const G = new THREE.Group(); G.name = 'fuelGuide'; G.visible = false; P.add(G);
  // 一段油路：外圈亮管＋亮點
  const stretch = (pts, col, R, r, n) => { const c = filletCurve(pts, R), g = new THREE.Group(); G.add(g);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(24, Math.ceil(c.getLength() / 0.04)), r, 10), new THREE.MeshBasicMaterial({ color: col }));
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff' }), geo = new THREE.SphereGeometry(r * 1.75, 12, 8), rim = new THREE.MeshBasicMaterial({ color: '#1c2a3a', side: THREE.BackSide }), rg = new THREE.SphereGeometry(r * 2.15, 12, 8);
    const dots = Array.from({ length: n }, () => { const d = new THREE.Mesh(geo, m); d.add(new THREE.Mesh(rg, rim)); g.add(d); return d; });
    g.add(tube); g.traverse(o => { o.raycast = () => {}; o.userData.noPick = true; }); g.visible = false;
    return { g, dots, c, m0: m, at(s) { dots.forEach((d, i) => d.position.copy(c.getPointAt(mod(s + i / n, 1)))); } }; };
  let airA = 0; const hole = new THREE.MeshBasicMaterial({ color: '#8fc7f0', transparent: true, opacity: 0.55 }), dotM = s => s.m0;   // 空氣泡
  const S = { lp1: stretch(FUEL_ROUTE.lp1, COL.lp, 0.1, 0.038, 9), lp2: stretch(FUEL_ROUTE.lp2, COL.lp, 0.1, 0.038, 16), lp3: stretch(FUEL_ROUTE.lp3, COL.lp, 0.1, 0.038, 16), ret: stretch(FUEL_ROUTE.ret, COL.ret, 0.07, 0.027, 7) };
  const HP = FUEL_ROUTE.hp.map(p => stretch(p, COL.hp, 0.08, 0.032, 3));
  let sub = -1, run = 0, last = null;
  // 第 2 步的放大柱塞（示意，約 6 倍）：上段的斜邊轉到出油孔前面的高度，就是有效行程；噴油量滑桿轉動柱塞
  const big = (() => { const g = new THREE.Group(), R = 0.17, H = 0.5; g.position.set(-2.32, -0.72, 2.0); g.visible = false; G.add(g);
    const tm = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1, ...o }), add = (geo, m, par = g) => { const x = new THREE.Mesh(geo, m); x.raycast = () => {}; par.add(x); return x; };
    const bar = (r, o) => add(new THREE.CylinderGeometry(r, r, 1.15, 40, 1, true, Math.PI / 2, Math.PI), tm(o, { side: THREE.DoubleSide }));   // 套筒：剖開，留後半
    bar(R + 0.09, '#8f98a3'); bar(R + 0.012, '#d9c27a');
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.08, 1.15, 0.02).translate(s * (R + 0.05), 0, 0), tm('#c22a2a'));
    const plg = new THREE.Group(), rot = new THREE.Group(); g.add(plg); plg.add(rot);
    const edge = a => 0.04 + 0.3 * a / (2 * Math.PI);                         // 上段在方位角 a 的高度（場景單位）
    const P0 = [], I = [], N = 72; for (let k = 0; k <= N; k++) { const a = k / N * 2 * Math.PI, x = R * Math.sin(a), z = R * Math.cos(a); P0.push(x, 0, z, x, -edge(a), z); if (k < N) { const i = 2 * k; I.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P0, 3)); lg.setIndex(I); lg.computeVertexNormals();
    add(lg, tm('#eef1f4', { side: THREE.DoubleSide }), rot); add(new THREE.CylinderGeometry(R, R, 0.01, 40), tm('#eef1f4'), rot);
    add(new THREE.CylinderGeometry(R * 0.8, R * 0.8, H, 32).translate(0, -H / 2 - 0.005, 0), tm('#9aa3ad'), rot);
    add(new THREE.CylinderGeometry(R, R, 0.3, 40).translate(0, -H - 0.05, 0), tm('#eef1f4'), rot);
    const mark = add(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 1, 10, 1, true, -0.16, 0.32), new THREE.MeshBasicMaterial({ color: '#ff5a00', side: THREE.DoubleSide }), plg);
    const port = add(new THREE.TorusGeometry(0.045, 0.014, 8, 24).translate(0, 0.2, R + 0.03), new THREE.MeshBasicMaterial({ color: '#1c2a3a' }));   // 出油孔（畫在前面）
    let a = null;
    return { g, set(q, lift, port1) { const t = (q - 5) / 55 * 5.6 + 0.35; a = a == null ? t : a + (t - a) * 0.25; rot.rotation.y = -a; plg.position.y = -0.02 + 0.3 * lift; mark.scale.y = edge(a); mark.position.y = -edge(a) / 2; port.material.color.set(port1 ? '#c2337f' : '#1c2a3a'); return Math.abs(t - a) > 0.002; } }; })();
  const effMM = q => q / RHO / (Math.PI / 4 * 7 * 7);                        // 有效行程（mm）：油量體積 ÷ 柱塞面積（直徑以 7 mm 估計）
  const inj = i => mod(mod(ts.theta, 720) - OFF[i] + LAB.inj, 720);            // 第 i 缸離開始噴油的曲軸角
  const dur = () => 8 + LAB.q * 0.35;                                         // 噴油期（°）隨油量變長（估計值）
  const show = k => { sub = k; G.visible = k >= 0; S.lp1.g.visible = S.lp2.g.visible = k === 0; S.lp3.g.visible = big.g.visible = k === 1; S.ret.g.visible = k === 2; last = null; };
  function tick() {
    if (sub < 0) return; const th = ts.theta, d = last == null ? 0 : mod(th - last + 360, 720) - 360; last = th; if (Math.abs(d) < 90) run = mod(run + d / 720 * (sub === 0 ? 1 - airA : 1), 1);
    for (const k in S) if (S[k].g.visible) S[k].at(run);
    if (sub === 1) { const e = mod(mod(th, 720) - OFF[0] + LAB.inj + 40, 720), l = e < 200 ? Math.sin(Math.PI * e / 200) ** 2 : 0; if (big.set(LAB.q, l, inj(0) < dur())) host.markDirty(); }
    HP.forEach((h, i) => { const e = inj(i), on = sub === 2 && e < dur() && !(host.cut && host.cut(i)); h.g.visible = on; if (on) h.at(e / dur() * 0.33); });
  }
  const firing = () => { for (let i = 0; i < 4; i++) if (inj(i) < dur()) return i; return -1; };

  // ---------- 內容 ----------
  const route = k => `<canvas class="anim" id="es-rt" style="height:58px" aria-label="燃油路線：目前這一段"></canvas>`;
  function subs(H) { const { scrub, res, ctl } = H;
    return [
      { k: 'low', s: '油箱到濾清器', t: '低壓的一段', shot: [[-12.4, 1.9, 7.4], [-4.6, -0.45, 0.1]], hl: null, body: () => `
        <p>柴油從引擎上方的油箱往下流到右側的<b>輸油泵</b>（lift pump），再被送到引擎後面，繞去左側的<b>柴油濾清器</b>（fuel filter）。亮黃色的管子就是這一段，壓力只有約 1 bar（估計值）。</p>
        <p>把轉速拉高，管子裡的白點跑得比較快。濾清器有前後兩個濾杯，教具把後面那杯剖開，看得到紅色的紙濾芯。</p>
        ${route(0)}${ctl('es-rpm', '引擎轉速', ENG.idle, ENG.rated, 10)}${res([['es-r1', '用掉的柴油（估計值）']])}`,
        labels: () => [['油箱', [-4.3, 1.3, 1.1]], ['輸油泵（推測）', [-3.27, -1.45, 1.8]], ['往左側濾清器', [-5.47, 0.62, -0.5]], ['柴油濾清器', [-4.5, -0.9, -1.62]]] },
      { k: 'pump', s: '噴油泵', t: '噴油泵', shot: [[-1.7, 0.0, 6.9], [-3.45, -0.62, 1.1]], hl: null, body: () => `
        <p>濾乾淨的柴油繞回右側，進<b>噴油泵</b>（injection pump）。教具在泵身上開了一個窗，裡面四支<b>柱塞</b>（plunger）一缸一支，照 1-3-4-2 的順序被頂起來。</p>
        <p>拖動噴油量，等於在踩油門。看右邊放大的那支柱塞（示意），它轉一個角度，橘色那一段就變長，每次壓出去的油就多。油太多時空氣不夠燒，排氣管會冒黑煙，見<a href="#engine" data-goto="engine:3.2">混合比</a>。</p>
        ${route(1)}${ctl('l-q', '每次噴油量 q', 5, 60, 1)}${res([['es-r1', '有效行程（估計值）'], ['r-Tq', '這個噴油量的扭矩（估計值）']])}`,
        labels: () => [['第 1 缸柱塞', [PLG_X[0], -0.72, 1.5]], ['第 4 缸柱塞', [PLG_X[3], -0.95, 1.5]], ['進油（示意）', [-4.2, -0.88, 1.4]], ['放大的柱塞（示意）', [-2.32, -0.02, 2.0]]] },
      { k: 'inj', s: '噴油嘴', t: '噴油嘴與預燃室', shot: [[-2.2, 0.6, 6.4], [-3.75, -0.05, 0.8]], hl: null, body: () => `
        <p>泵頂接出四支桃紅色的高壓油管，把約 175 bar 的柴油（估計值）送到缸頭上的<b>噴油嘴</b>（injector）。輪到哪一缸，那支管子就亮一下。</p>
        <p>油先噴進缸頭裡剖開的小球室，叫<b>預燃室</b>（pre-chamber，推測），燒起來以後再衝進汽缸。噴油嘴滲出來的一點油，沿綠色的管子流回油箱。柴油為什麼不用火星塞，見<a href="#engine" data-goto="engine:diesel">柴油與壓燃</a>。</p>
        ${route(2)}${scrub()}${res([['es-r1', '每缸每秒噴油次數'], ['es-r2', '正在噴油']])}`,
        labels: () => [...INJ_X.map((x, i) => [`${i + 1}`, [x, 0.42, 0.57]]), ['預燃室（推測）', [INJ_X[1], DECK + 0.16, 0.62]], ['回油管', [-2.6, 0.5, 0.75]]] },
    ]; }

  // ---------- 小圖 ----------
  const SEG = [[0, 2], [2, 3], [3, 5]];   // 每一小步走過的站（STN 的索引）
  function drawRoute(p, k) { const { g, w, ink, muted } = p, y = 22, n = STN.length, X = i => 26 + i / (n - 1) * (w - 52), [a, b] = SEG[k]; g.textAlign = 'center';
    for (let i = 0; i < n - 1; i++) { const on = i >= a && i < b; g.strokeStyle = i < 3 ? FUEL_COL.lp : FUEL_COL.hp; g.globalAlpha = on ? 1 : 0.32; g.lineWidth = on ? 7 : 3; g.beginPath(); g.moveTo(X(i), y); g.lineTo(X(i + 1), y); g.stroke(); }
    g.globalAlpha = 1; const f = k === 2 ? (firing() < 0 ? null : inj(firing()) / dur()) : mod(run * 3, 1); if (f != null) { g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.arc(X(a) + (X(b) - X(a)) * f, y, 5, 0, 7); g.fill(); g.stroke(); }
    for (let i = 0; i < n; i++) { const on = i >= a && i <= b; g.fillStyle = on ? ink : muted; g.beginPath(); g.arc(X(i), y, on ? 5 : 3.5, 0, 7); g.fill(); g.font = `${on ? '700 ' : ''}11px "Noto Sans TC", sans-serif`; g.fillText(STN[i], X(i), y + 24); }
    g.textAlign = 'left'; g.font = '10.5px "Noto Sans TC", sans-serif'; g.fillStyle = FUEL_COL.lp; g.fillText('低壓', X(0) + 14, 11); g.fillStyle = FUEL_COL.hp; g.fillText('高壓', X(3) + 14, 11); }
  function update(k, H) {
    tick(); const n = Math.max(ENG.idle, ts.rpm || 0), rt = H.prep('es-rt'); if (rt) drawRoute(rt, k);
    if (k === 0) put('es-r1', `${fmt(ts.run ? LAB.q * 1e-6 * 2 * n * 60 / RHO : 0, 1)} L/h`);
    if (k === 1) put('es-r1', `約 ${fmt(effMM(LAB.q), 1)} mm`);
    if (k === 2) { const f = firing(); put('es-r1', `${fmt(n / 120, 1)} 次`); put('es-r2', f < 0 ? '—' : `第 ${f + 1} 缸`); }
  }
  return { subs, update, show, get sub() { return sub; }, firing, big: () => big.g, nudge(d) { run = mod(run + d, 1); },
    air(a) { if (a === airA) return; airA = a; for (const k of ['lp1', 'lp2']) S[k].dots.forEach((d, i) => { const e = (i * 0.618) % 1 < a; d.scale.setScalar(e ? 1.5 : 1); d.material = e ? hole : dotM(S[k]); }); } };
}
