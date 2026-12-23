// 原理圖鑑｜曳引機 2.3 的五小步：跟著柴油走——油箱與輸油泵 → 濾清器 → 噴油泵 → 高壓油管與噴油嘴 → 預燃室（12/23）
// 每一小步只點亮一段油路（FUEL_ROUTE，tr-tra.js 的示意走線）：粗一圈的亮管＋沿流向前進的亮點；高壓油管只在該缸噴油時亮。
// 小步的切換、按鈕、鏡頭沿用 engine-steps.js（SUBS[3]）；這裡只放內容、3D 疊層與小圖。壓力與油量為估計值，柱塞升程曲線為示意。
import * as THREE from 'three';
import { FUEL_ROUTE, FUEL_COL, INJ_X, PLG_X, filletCurve } from './tr-tra.js?v=1320';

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
    return { g, dots, c, at(s) { dots.forEach((d, i) => d.position.copy(c.getPointAt(mod(s + i / n, 1)))); } }; };
  const S = { lp1: stretch(FUEL_ROUTE.lp1, COL.lp, 0.1, 0.038, 9), lp2: stretch(FUEL_ROUTE.lp2, COL.lp, 0.1, 0.038, 16), lp3: stretch(FUEL_ROUTE.lp3, COL.lp, 0.1, 0.038, 16), ret: stretch(FUEL_ROUTE.ret, COL.ret, 0.07, 0.027, 7) };
  const HP = FUEL_ROUTE.hp.map(p => stretch(p, COL.hp, 0.08, 0.032, 3));
  let sub = -1, run = 0, last = null;
  const inj = i => mod(mod(ts.theta, 720) - OFF[i] + LAB.inj, 720);            // 第 i 缸離開始噴油的曲軸角
  const dur = () => 8 + LAB.q * 0.35;                                         // 噴油期（°）隨油量變長（估計值）
  const show = k => { sub = k; G.visible = k >= 0 && k < 4; S.lp1.g.visible = k === 0; S.lp2.g.visible = k === 1; S.lp3.g.visible = k === 2; S.ret.g.visible = k === 3; last = null; };
  function tick() {
    if (sub < 0) return; const th = ts.theta, d = last == null ? 0 : mod(th - last + 360, 720) - 360; last = th; if (Math.abs(d) < 90) run = mod(run + d / 720, 1);
    for (const k in S) if (S[k].g.visible) S[k].at(run);
    HP.forEach((h, i) => { const e = inj(i), on = sub === 3 && e < dur(); h.g.visible = on; if (on) h.at(e / dur() * 0.33); });
  }
  const firing = () => { for (let i = 0; i < 4; i++) if (inj(i) < dur()) return i; return -1; };

  // ---------- 內容 ----------
  const route = k => `<canvas class="anim" id="es-rt" style="height:58px" aria-label="燃油路線：目前在第 ${k + 1} 段"></canvas>`;
  function subs(H) { const { scrub, cv, res, ctl, link } = H;
    return [
      { s: '油箱', t: '油箱到輸油泵', shot: [[-0.6, 0.8, 10.6], [-4.2, -0.6, 0.6]], hl: null, body: () => `
        <p>油箱在引擎正上方，柴油先靠重力沿著亮黃色的管子往下流，再由<b>輸油泵</b>（lift pump）接手往前送，後面的濾清器和噴油泵才不會斷油。把轉速拉高，管子裡的白點會跑得比較快。</p>
        <p>輸油泵裝在噴油泵側面，外面有一支手動打油筒，換過濾芯以後用它把管路裡的空氣趕出去。它的形式是推測。</p>
        ${route(0)}${ctl('es-rpm', '引擎轉速', ENG.idle, ENG.rated, 10)}${res([['es-r1', '引擎用掉的柴油（估計值）'], ['es-r2', '這一段的壓力']])}`,
        labels: () => [['油箱', [-4.3, 1.3, 1.1]], ['出油開關（示意）', [-5.37, 0.72, 1.0]], ['輸油泵（推測）', [-3.27, -1.45, 1.8]]] },
      { s: '濾清', t: '雙聯柴油濾清器', shot: [[-6.3, 1.5, -9.4], [-4.1, -0.35, -0.7]], hl: null, body: () => `
        <p>油管從引擎後面繞到左側，接進兩個並排的濾杯，叫<b>雙聯柴油濾清器</b>（twin fuel filter）。柴油先濾掉粗的，再濾細的。教具把後面那杯剖開了，紅色的是紙濾芯。</p>
        <p>下一站的噴油泵很怕髒，柱塞和套筒之間只有幾微米的縫（估計值）。一點砂粒跑進去就會刮傷，油從縫裡漏掉，壓力再也上不去。</p>
        ${route(1)}${ctl('es-rpm', '引擎轉速', ENG.idle, ENG.rated, 10)}${res([['es-r1', '每小時通過濾芯（估計值）'], ['es-r2', '這一段的壓力']])}`,
        labels: () => [['前濾杯', [-3.4, -1.25, -1.62]], ['後濾杯（剖開：紙濾芯）', [-4.5, -1.35, -1.62]], ['從輸油泵來', [-5.47, 0.2, -1.6]]] },
      { s: '噴油泵', t: '噴油泵：四支柱塞', shot: [[-2.0, 0.0, 7.2], [-3.9, -0.6, 1.1]], hl: null, body: () => `
        <p>乾淨的柴油繞回右側，進<b>噴油泵</b>（injection pump）。教具在泵身上開了一個窗，裡面四支<b>柱塞</b>（plunger）一缸一支，被泵裡的凸輪照 1-3-4-2 的順序頂起來。</p>
        <p>拖動噴油量，等於在踩油門。扭矩會變大，可是吸進來的空氣幾乎不變，油太多就燒不完，排氣管冒黑煙。所以泵上會限制最大油量。</p>
        ${route(2)}${ctl('l-q', '每次噴油量 q', 5, 60, 1)}${scrub()}${cv('es-cv', 120, '四支柱塞的升程')}${res([['r-lam', '過量空氣係數 λ（估計值）'], ['r-Tq', '這個噴油量的扭矩（估計值）']])}`,
        labels: () => [['第 1 缸柱塞', [PLG_X[0], -0.72, 1.5]], ['第 4 缸柱塞', [PLG_X[3], -0.95, 1.5]], ['進油（示意）', [-4.2, -0.88, 1.4]], ['出油閥座', [PLG_X[2], -0.48, 1.45]]] },
      { s: '噴油嘴', t: '高壓油管與噴油嘴', shot: [[-2.2, 0.7, 7.0], [-3.9, 0.0, 0.8]], hl: null, body: () => `
        <p>柱塞往上一頂，油壓從幾 bar 跳到約 175 bar（估計值），沿著<b>高壓油管</b>（high-pressure line）衝到<b>噴油嘴</b>（injector）。桃紅色的管子平常是暗的，輪到那一缸噴油時才亮一下。</p>
        <p>拖動提前角，四支管子會一起提早或延後亮。噴油嘴頂端會滲出一點點柴油，順著綠色的回油管流回油箱。</p>
        ${route(3)}${ctl('l-inj', '噴油提前角', 5, 30, 1)}${scrub()}${cv('es-cv', 112, '各缸噴油時刻')}${res([['es-r1', '每缸每秒噴油次數'], ['es-r2', '正在噴油']])}`,
        labels: () => [...INJ_X.map((x, i) => [`${i + 1}`, [x, 0.42, 0.57]]), ['回油管', [-2.6, 0.5, 0.75]]] },
      { s: '預燃室', t: '預燃室與著火', park: 714, iso: ['engine'], shot: [[-2.6, 0.0, 4.4], [-3.35, -0.45, 0.15]], hl: null, body: () => `
        <p>噴油嘴下面這個剖開的小球室叫<b>預燃室</b>（pre-chamber）。柴油在裡面先燒起來，燃燒的氣體從下面的小孔衝進汽缸，把活塞往下推。</p>
        <p>油噴進去之後，大約要等 1 ms 才會著火（估計值）。轉速高的時候，同樣 1 ms 曲軸已經轉過更大的角度，所以要提早噴。拖動提前角，看圖上著火的位置跟著移動。</p>
        ${link('3.6', '柴油與壓燃')}${route(4)}${ctl('l-inj', '噴油提前角', 5, 30, 1)}${scrub()}${cv('es-cv', 104, '上死點附近：噴油、延遲、著火')}${res([['r-soc', '著火點（估計值）'], ['es-r2', '壓縮終點空氣溫度（估計值）']])}
        <p class="small muted">同系列 25R 的 1.9 L 柴油引擎是預燃室式，推測 311R 也是。外形和位置為示意。</p>`,
        labels: () => [['噴油嘴', [INJ_X[0], -0.02, 0.5]], ['預燃室（推測）', [-2.86, DECK + 0.16, 0.62]], ['第 1 缸活塞', [-2.86, DECK - 0.42, 0.45]]] },
    ]; }

  // ---------- 小圖 ----------
  function drawRoute(p, k) { const { g, w, ink, muted } = p, y = 22, n = STN.length, X = i => 26 + i / (n - 1) * (w - 52); g.textAlign = 'center';
    for (let i = 0; i < n - 1; i++) { const on = i === k; g.strokeStyle = i < 3 ? FUEL_COL.lp : FUEL_COL.hp; g.globalAlpha = on ? 1 : 0.32; g.lineWidth = on ? 7 : 3; g.beginPath(); g.moveTo(X(i), y); g.lineTo(X(i + 1), y); g.stroke(); }
    g.globalAlpha = 1; const f = k === 4 ? null : k === 3 ? (firing() < 0 ? null : inj(firing()) / dur()) : mod(run * 3, 1); if (f != null) { g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); g.arc(X(k) + (X(k + 1) - X(k)) * f, y, 5, 0, 7); g.fill(); g.stroke(); }
    for (let i = 0; i < n; i++) { const on = i === k || i === k + 1; g.fillStyle = on ? ink : muted; g.beginPath(); g.arc(X(i), y, on ? 5 : 3.5, 0, 7); g.fill(); g.font = `${on ? '700 ' : ''}11px "Noto Sans TC", sans-serif`; g.fillText(STN[i], X(i), y + 24); }
    g.textAlign = 'left'; g.font = '10.5px "Noto Sans TC", sans-serif'; g.fillStyle = FUEL_COL.lp; g.fillText('低壓', X(0) + 14, 11); g.fillStyle = FUEL_COL.hp; g.fillText('高壓', X(3) + 14, 11); }
  function update(k, H) {
    tick(); const { prep, plot, range, axisDeg, dot } = H, n = Math.max(ENG.idle, ts.rpm || 0), th = mod(ts.theta, 720), rt = prep('es-rt'); if (rt) drawRoute(rt, k);
    if (k < 2) { put('es-r1', `${fmt(LAB.q * 1e-6 * 2 * n * 60 / RHO, 1)} 公升／小時`); put('es-r2', '低壓（數值未確認）'); return; }
    if (k === 4) put('es-r2', `${fmt(300 * Math.pow(LAB.cr, 0.35) - 273)} °C`);
    if (k === 3) { const f = firing(); put('es-r1', `${fmt(n / 120, 1)} 次／秒`); put('es-r2', f < 0 ? '—' : `第 ${f + 1} 缸`); }
    const p = prep('es-cv'); if (!p) return; const { g, w, h, muted, ink } = p, C = ['#d9480f', '#1c7ed6', '#2f9e44', '#9c36b5'];
    if (k === 2) { const L = 8, X = a => L + a / 720 * (w - 2 * L), Y = v => h - 22 - v * (h - 60), D = 70, lf = (a, i) => { const e = mod(a - OFF[i] + LAB.inj + 14, 720); return e < D ? Math.sin(Math.PI * e / D) ** 2 : 0; };
      g.fillStyle = muted; g.fillText('柱塞升程（示意；最大約 7 mm，估計值）', L, 12); [0, 1, 2, 3].forEach(i => { plot(g, range(0, 720, 4), a => lf(a, i), X, Y, C[i]); const pk = mod(OFF[i] - LAB.inj - 14 + D / 2, 720); g.fillStyle = C[i]; g.fillText(`${i + 1} 缸`, Math.min(w - 32, X(pk) - 10), Y(1) - 3); }); axisDeg(g, X, h - 22, muted);
      [0, 1, 2, 3].forEach(i => { const v = lf(th, i); if (v > 0.01) dot(g, X(th), Y(v), C[i]); }); g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(th), 18); g.lineTo(X(th), h - 22); g.stroke(); return; }
    if (k === 3) { const L = 40, X = a => L + a / 720 * (w - L - 10), rh = (h - 26) / 4; [0, 1, 2, 3].forEach(i => { const y = 4 + i * rh; g.fillStyle = muted; g.fillText(`${i + 1} 缸`, 6, y + rh / 2 + 4); g.fillStyle = p.line; g.fillRect(L, y + rh / 2, w - L - 10, 1); const a0 = mod(OFF[i] - LAB.inj, 720), a1 = a0 + dur(); g.fillStyle = FUEL_COL.hp; g.fillRect(X(a0), y + 2, X(Math.min(720, a1)) - X(a0), rh - 4); if (a1 > 720) g.fillRect(X(0), y + 2, X(a1 - 720) - X(0), rh - 4); g.fillStyle = ink; g.fillRect(X(OFF[i]) - 0.5, y + 1, 1.5, rh - 2); });
      axisDeg(g, X, h - 20, muted); g.strokeStyle = '#d9480f'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(th), 2); g.lineTo(X(th), h - 20); g.stroke(); return; }
    // 4：上死點附近
    const a0 = -45, a1 = 45, L = 10, X = a => L + (a - a0) / (a1 - a0) * (w - 2 * L), y = 26, H1 = h - 56, dl = 6 * n * 1e-3, s = -LAB.inj, bar = (a, b, c, t) => { g.fillStyle = c; g.fillRect(X(a), y, Math.max(2, X(Math.min(a1, b)) - X(a)), H1); if (X(b) - X(a) > 30) { g.fillStyle = '#fff'; g.fillText(t, X(a) + 5, y + H1 / 2 + 4); } };
    g.fillStyle = muted; g.fillText(`第 1 缸，引擎 ${fmt(n)} rpm`, L, 14); bar(s, s + dl, '#c79a1e', '延遲'); bar(s + dl, 40, '#e8590c', '燃燒'); g.fillStyle = ink; g.fillRect(X(0) - 1, y - 6, 2, H1 + 12); g.fillStyle = muted; g.fillText('上死點', X(0) - 16, h - 8); g.fillText('開始噴油', Math.max(L, X(s) - 24), h - 8); g.fillText('（曲軸角，度）', w - 84, 14);
    const t = th > 360 ? th - 720 : th; if (t >= a0 && t <= a1) dot(g, X(t), y + H1 / 2, '#fff');
  }
  return { subs, update, show, get sub() { return sub; } };
}
