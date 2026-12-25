// 原理圖鑑｜引擎 第 2 章「四個行程」：親手換氣 → 四行程 → 凸輪軸 → 氣門正時 → 二行程
import { Shot, G, P0, R, RAD, VT, slider, solveCycle, valveLift, cv, sample } from './engine-core.js?v=1410';
import { STROKES } from './engine-cycle.js?v=1410';
import { PATHS } from './engine-head.js?v=1410';
const bar = p => p / 1e5, mod = (a, b) => ((a % b) + b) % b;
const SRC = { hey: 'Heywood, J. B.（2018）<i>Internal Combustion Engine Fundamentals</i>, 2nd ed., McGraw-Hill' };
const BASE = ['liner', 'glass', 'piston', 'rings', 'pin', 'rod', 'crank', 'ccase', 'fly', 'stand', 'head', 'plug', 'vin', 'vex', 'sprI', 'sprE'], CAM = ['camP', 'camI', 'camE', 'cspr', 'chain'];
// 各轉速（800 起每 200）能做到的最高充填效率（離線掃描關閉角 0–90°）
const VEB = [0.9, 0.902, 0.904, 0.906, 0.908, 0.911, 0.915, 0.92, 0.923, 0.925, 0.926, 0.92, 0.924, 0.915, 0.917, 0.901, 0.901, 0.894, 0.87, 0.859, 0.855, 0.839, 0.805, 0.775, 0.767, 0.765, 0.757];
const VX = { in: -19.5, ex: 20.5 };
const ZONES = STROKES.map(([t, c], i) => [i * 180, i * 180 + 180, c, t]), AX = { xl: '曲軸角度（轉兩圈）', x: [0, 720], xt: [0, 180, 360, 540, 720], fmtX: v => v + '°' };

export function chapter2(X) {
  const { stage, ui, cyc } = X, { gas, pose, arrow } = stage, adv = window.ADV.box, src = (...a) => `<p class="small muted en-src">延伸閱讀（數值依通用教科書公式，尚未逐條核對原文）：${a.join('；')}</p>`;
  const plugIn = on => { stage.need('plug'); stage.state.plug.home.set(on ? 1.5 * 0.05 : 0, 0, on ? -12.5 * 0.05 : 0); };
  X.plugIn = plugIn;
  const strip = () => `<div class="en-strokes" role="group" aria-label="四個行程">${STROKES.map(([t, c], i) => `<button type="button" data-sk="${i}" style="--c:${c}"><b>${t}</b><span>${['氣門：進開', '氣門全關', '氣門全關', '氣門：排開'][i]}</span></button>`).join('')}</div>`;
  const markStroke = () => { const k = cyc.stroke(); if (k === X.sk) return; X.sk = k; document.querySelectorAll('#eninfo [data-sk]').forEach((b, i) => { const on = i === k; if ((b.getAttribute('aria-pressed') === 'true') !== on) b.setAttribute('aria-pressed', String(on)); }); };
  const strokeClick = e => { const b = e.target.closest('[data-sk]'); if (b) cyc.jump(+b.dataset.sk * 180 + 90 + (b.dataset.sk === '2' ? -55 : 0)); };
  const cycEnter = o => { plugIn(true); X.goA = null; pose.gap = 0; pose.lid = 0; pose.fly = 1.3; cyc.set(o, false); cyc.go = null; cyc.play = true; cyc.last = null; cyc.seed(); };
  X.cycEnter = cycEnter; X.strip = strip; X.markStroke = markStroke; X.strokeClick = strokeClick;

  // ---------- 2.1 手動換氣的狀態 ----------
  const M = { th: Math.PI, nf: 0, nb: 0, I: 0, E: 0, p: P0, Vs: 0, s: null, live: false, done: [0, 0, 0, 0], runs: 0 };
  const Vof = th => (0.010 + slider(th).x) * G.A * 1e6;
  function mReset() { M.th = Math.PI; M.nb = Vof(M.th); M.nf = 0; M.I = M.E = 0; M.Vs = Vof(M.th); M.p = P0; M.live = false; M.s = null; M.done = [0, 0, 0, 0]; M.l = { in: 0, ex: 0 }; gas.fill(1, 200); for (const p of gas.P) p.b = 1; }
  const tasks = () => [['打開排氣門，把活塞推上去', M.done[0]], ['關排氣門、開進氣門，把活塞拉下來', M.done[1]], ['關上進氣門，把活塞推上去', M.done[2]], ['點火', M.done[3]]];
  const drawTasks = () => { const cur = M.done.findIndex(d => !d); ui.set('e-task', tasks().map(([t, d], i) => `<li class="${d ? 'ok' : i === cur ? 'now' : ''}">${t}</li>`).join('')); };
  function mMove(th) { const V0 = Vof(M.th), V1 = Vof(th), dV = V1 - V0, up = Math.cos(th) > Math.cos(M.th); M.th = mod(th, 2 * Math.PI); const n = M.nf + M.nb;
    if (M.I || M.E) { M.p = P0; M.Vs = V1; if (dV < 0) { const k = Math.min(1, -dV / Math.max(n, 1)); M.nb *= 1 - k; M.nf *= 1 - k; } else if (M.I) M.nf += dV; else M.nb += dV; } else M.p = P0 * Math.pow(M.Vs / V1, 1.34);
    const top = V1 < 75, bot = V1 > 425, d = M.done; if (!d[0] && M.E && !M.I && top) d[0] = 1; if (d[0] && !d[1] && M.I && !M.E && bot) d[1] = 1; if (d[1] && !d[2] && !M.I && !M.E && top) d[2] = 1; drawTasks(); }
  function mFire() { const ff = M.nf / Math.max(1, M.nf + M.nb); stage.spark(); if (M.I || M.E || ff < 0.55) { gas.S.flash = 0.9; setTimeout(() => { gas.S.flash = 0; }, 130); }   // 火花有跳，只是點不著
    if (M.I || M.E) return ui.say('氣門還開著，壓力會從那裡跑掉。先關上兩個氣門。'); if (ff < 0.55) return ui.say('缸裡幾乎都是燒過的廢氣，火花點不著。照說明欄的四步換氣。');
    let th = Math.atan2(Math.sin(M.th), Math.cos(M.th)); const nearTop = Math.abs(th) < 0.6; if (nearTop) th = 0.07;
    const s = M.s = new Shot({ mode: 'crank', th, turb: 5, Tfric: 16, I: 0.05, hc: 0.010 }); s.p = M.p; s.T = 298 * Math.pow(M.p / P0, 0.26); s.m = s.m0 = s.p * G.A * s.h / (R * s.T); s.Q = s.m / 15.7 * 44e6 * 0.95 * ff; s.w = nearTop ? 10 : 0; s.phi = 1; s.ignite(); s.phi = 1; M.live = true; M.vs = P0 * G.A * 0.09; M.done[3] = M.done[2] ? 1 : 0; if (M.done[3]) M.runs++; ui.say(''); drawTasks(); stage.pose.shake = 1; gas.S.flash = 0.8; setTimeout(() => { gas.S.flash = 0; }, 120); }

  // ---------- 2.5 二行程：簡化循環（每度一點） ----------
  const X2 = { ep: 0.208 - 0.149, tp: 0.208 - 0.1405 };
  function solve2(fire = 1) { const p = [], Vc = 0.010, n = 360, V = a => (Vc + slider(a * RAD).x) * G.A; let P = 1.1e5, T = 350, m = 0, xb = 0; const T_ = [], xs = [], open = a => slider(a * RAD).x > X2.ep;
    const a0 = Array.from({ length: 360 }, (_, i) => i).filter(i => i > 180 && !open(i))[0]; m = P * V(a0) / (R * T); const Q = m * 0.78 / 15.7 * 44e6 * 0.86 * fire; const o = Array(361);
    for (let k = 0; k <= 360; k++) { const a = mod(a0 + k, 360), s = a > 180 ? a - 360 : a, u = (s + 20) / 48, x = k < 20 || u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-5 * u ** 3), dx = Math.max(0, x - xb), V0 = V(a), V1 = V(a + 1); if (open(a) && k > 20) { P += (1.1e5 - P) * 0.16; T += (420 - T) * 0.05; xb = x || xb; } else { T += (dx * Q - P * (V1 - V0)) / (m * cv(T)); xb = Math.max(xb, x); P = m * R * T / V1; }
      o[a] = { p: P, T, xb: open(a) && a > 125 ? 1 : xb, V: V0 }; } o[360] = o[0]; return o; }
  const two = { th: 200, o: null };

  const steps = [
    // ---------------------------------------------------------------- 2.1
    { s: '換氣', t: '換氣', prob: '第 1 章讓汽缸自動換氣，實際上沒有這種好事。燒完一次，缸裡剩下的全是廢氣，再按點火也不會有反應。',
      parts: BASE, fresh: ['head', 'vin', 'vex', 'sprI', 'sprE'], ground: () => -134, view: { at: [0, 104, -10], az: 18, el: 9, h: 490, w: 420, hm: 520, wm: 300, atm: [0, 104, 0] },
      html: () => `<p>蓋子換成了<b>汽缸蓋</b>（cylinder head），上面多兩個洞，各用一支像圖釘的<b>氣門</b>（valve）塞住。藍色那支管進氣，橘色那支管排氣。</p>
        <p>現在由你來當引擎。直接把氣門按下去，再轉曲軸讓活塞上下，照下面四步做一遍。活塞往上把廢氣推出去，往下把新鮮混合氣吸進來，跟打氣筒很像。</p>
        <ol class="en-task" id="e-task"></ol>
        ${ui.chart('缸內氣體的成分', 74)}${ui.res([['e-r1', '新鮮混合氣'], ['e-r2', '汽缸壓力']])}
        ${adv(`<ul class="simple small"><li>活塞到上死點時，燃燒室還留著一點空間，所以廢氣永遠推不乾淨。本頁壓縮比 9，剩下約 1/9；這些叫<b>殘餘廢氣</b>（residual gas）。</li><li>缸內成分以「均勻混合」計算；廢氣太多就點不著（這裡設定新鮮氣低於 55% 時不著火，估計值）。</li></ul>`, '進階：為什麼推不乾淨')}${src(SRC.hey)}`,
      next: '四個動作做完，曲軸剛好轉了兩圈。接下來讓引擎自己連續跑。',
      labels: () => [['進氣門', [-20, pose.yHead + 92, 0], 'l'], ['排氣門', [22, pose.yHead + 92, 0]], ['進氣道', [-64, pose.yHead + 48, 0], 'l'], ['排氣道', [64, pose.yHead + 44, 0]]],
      enter() { plugIn(true); X.goA = null; pose.mode = 'crank'; pose.hc = 0.010; pose.gap = pose.lid = 0; pose.fly = 1.3; X.head.setTiming(VT); mReset(); drawTasks(); X.chart.set({ x: [0, 1], y: [0, 1], xl: '', yl: '', xt: [], yt: [] }); steps[0].cards(); },
      bar: () => [{ id: 'I', label: M.I ? '關進氣門' : '開進氣門', on: !!M.I }, { id: 'E', label: M.E ? '關排氣門' : '開排氣門', on: !!M.E }, { id: 'fire', label: '點火', icon: 'spark', primary: true, off: M.live }],
      act: { I() { if (M.live) return; M.I ^= 1; if (M.I) { M.p = P0; } M.Vs = Vof(M.th); steps[0].eq(); }, E() { if (M.live) return; M.E ^= 1; M.Vs = Vof(M.th); steps[0].eq(); }, fire: mFire },
      eq() { if (M.I || M.E) { M.p = P0; const V = Vof(M.th), n = M.nf + M.nb; M.nf *= V / n; M.nb *= V / n; } ui.say(''); drawTasks(); steps[0].cards(); },
      leave() { for (const n of ['vin', 'vex', 'sprI', 'sprE']) stage.state[n].hl = 0; },
      goal: () => { const i = M.done.findIndex(d => !d); return [M.runs && i === 0 && M.th === Math.PI ? '四步做完，飛輪被推了一把' : `${i + 1}　${tasks()[i < 0 ? 3 : i][0]}`, M.runs > 0 && i === 0]; },
      busy: () => M.live || X.hold, amb: 6000,
      hands: () => [{ ...cyc.hand, tip: '轉曲軸', down() { X.hold = true; }, up() { X.hold = false; }, when: () => !M.live, move(d) { if (!M.live) { M.dv = d; mMove(M.th + d); steps[0].cards(); } } },
        ...['in', 'ex'].map(k => ({ id: 'm' + k, kind: 'y', left: k === 'in', tip: k === 'in' ? '進氣門' : '排氣門', parts: k === 'in' ? ['vin', 'sprI'] : ['vex', 'sprE'], at: () => [VX[k] * 1.5, pose.yHead + 106 - M.l[k] * 1000, 14], when: () => !M.live, down() { M.dg = 0; M.moved = false; }, move(d) { M.dg += d; const on = k === 'in' ? M.I : M.E; if (on ? M.dg > 4 : M.dg < -4) { M.dg = 0; M.moved = true; steps[0].act[k === 'in' ? 'I' : 'E'](); ui.bar(); } }, up() { if (!M.moved && Math.abs(M.dg) < 1.5) { steps[0].act[k === 'in' ? 'I' : 'E'](); ui.bar(); } } })),
        { id: 'plug', kind: 'tap', mini: true, tip: '點火', parts: ['plug'], at: () => [1.5, pose.yHead + 58, 8], when: () => !M.live, tap: () => { mFire(); ui.bar(); } }],
      tick(dt) { const k = Math.min(1, dt * 12), l = M.l; l.in += ((M.I ? 0.009 : 0) - l.in) * k; l.ex += ((M.E ? 0.0085 : 0) - l.ex) * k;
        if (M.live) { const s = M.s; s.advance(dt * (s.xb < 1 ? 1 / 45 : 1 / 14)); M.p = s.p; const a = mod(s.th, 2 * Math.PI); M.th = a; if ((a > Math.PI * 0.985 && a < Math.PI * 1.3) || s.t > 0.4 || (s.burnt && s.w === 0)) { if (a > 2.6 && a < 4) M.th = Math.PI; M.live = false; M.nb = Vof(M.th); M.nf = 0; M.Vs = Vof(M.th); M.p = P0 * 2.2; M.leak = 1; M.done = [0, 0, 0, 0]; drawTasks(); ui.say(M.runs ? '現在缸裡又是廢氣，要再來一輪。' : ''); ui.bar(); } steps[0].cards(); }
        else if (!M.I && !M.E && M.nb > M.nf * 4 && M.p > P0 * 1.02 && M.leak) { M.p += (P0 - M.p) * Math.min(1, dt); if (M.p < P0 * 1.03) M.leak = 0; steps[0].cards(); }
        for (const [n, on, h] of [['vin', M.I, 'in'], ['vex', M.E, 'ex'], ['sprI', M.I, 'in'], ['sprE', M.E, 'ex']]) if (M['g' + n] !== on) { M['g' + n] = on; stage.state[n].hl = on ? 0.55 : 0; }   // 開著的氣門一直亮著
        pose.th = M.th; stage.apply(); X.head.set(pose.th / RAD, l); const yH = pose.yHead; gas.S.paths = { in: PATHS.in.map(p => [p[0], p[1] + yH, p[2]]), ex: PATHS.ex.map(p => [p[0], p[1] + yH, p[2]]) };
        const s = M.live ? M.s : null, T = 298 * Math.pow(M.p / P0, 0.25); Object.assign(gas.S, { y0: pose.crown, y1: yH, Tu: T, Tb: s ? Math.max(s.T, s.Tb) : 650, T, xb: s ? s.xb : 0, rf: s ? s.rf : 0, den: M.p / P0 * 298 / T, phi: 1, lid: true, spark: [1.5, -5, -12.5] });
        // 粒子：新鮮與廢氣各自跟著份量
        if (!M.live) { const P = gas.P, K = 0.48, fr = P.filter(p => (p.st === 0 || p.st === 1) && !p.b).length, bu = P.filter(p => p.st === 0 && p.b).length, tf = Math.round(M.nf * K), tb = Math.round(M.nb * K), cap = Math.ceil(dt * 300);
          for (const p of P) if (p.st === 0 && p.b) p.old = 1; if (fr < tf - 1) gas.add(Math.min(cap, tf - fr), 1, 'in'); if (fr + bu > tf + tb + 2) gas.remove(Math.min(cap, fr + bu - tf - tb), M.E ? 'ex' : M.I ? 'in' : ''); if (bu < tb - 3 && M.E) { const b0 = gas.P.filter(p => p.st === 5).slice(0, Math.min(cap, tb - bu)); for (const p of b0) { gas.inside(p, 0); p.b = p.old = 1; } } } else for (const p of gas.P) p.old = 0;
        // 氣門開著：氣道口的箭頭跟著活塞吸或推
        M.fl = (M.fl || 0) + ((X.hold ? (M.dv || 0) * slider(M.th).d * 9e4 : 0) - (M.fl || 0)) * Math.min(1, dt * 7); M.dv = 0; const fl = Math.max(-60, Math.min(60, M.fl)); arrow('mi', '#1971c2', 6).set(fl >= 0 ? -108 : -58, yH + 47, 0, fl >= 0 ? 1 : -1, 0, M.I && !M.live ? 26 + Math.abs(fl) * 0.6 : 0); arrow('me', '#d0622f', 6).set(fl <= 0 ? 58 : 108, yH + 44, 0, fl <= 0 ? 1 : -1, 0, M.E && !M.live ? 26 + Math.abs(fl) * 0.6 : 0);
        const F = (M.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, F > 0 ? -1 : 1, Math.abs(F) > 60 ? Math.min(82, 8 + Math.sqrt(Math.abs(F)) * 0.46) : 0); },
      cards() { ui.set('e-r1', `${Math.round(M.nf / Math.max(1, M.nf + M.nb) * 100)} %`); ui.set('e-r2', `${bar(M.p).toFixed(1)} bar`); },
      plot(c) { const cvs = document.getElementById('en-cv'); if (!cvs) return; const w = cvs.clientWidth, h = cvs.clientHeight, r = Math.min(devicePixelRatio, 2); cvs.width = w * r; cvs.height = h * r; const g = cvs.getContext('2d'); g.scale(r, r); const s = (w - 20) / 455, y = 12, H = 30; g.fillStyle = '#8b5e57'; g.fillRect(10, y, M.nb * s, H); g.fillStyle = '#4dabf7'; g.fillRect(10 + M.nb * s, y, M.nf * s, H); g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--muted'); g.strokeRect(10, y, 455 * s, H); g.font = '11px "Noto Sans TC", sans-serif'; g.fillStyle = g.strokeStyle; g.fillText('■ 廢氣', 10, h - 8); g.fillText('■ 新鮮混合氣', 66, h - 8); g.fillStyle = '#8b5e57'; g.fillText('■', 10, h - 8); g.fillStyle = '#4dabf7'; g.fillText('■', 66, h - 8); }, rawPlot: true },

    // ---------------------------------------------------------------- 2.2
    { s: '四行程', concept: 'four-stroke', t: '四行程循環', prob: '剛才那四個動作，引擎在 2,000 rpm 時，一分鐘要重複 1,000 次。',
      parts: BASE, ground: () => -134, view: { at: [0, 104, -10], az: 18, el: 9, h: 490, w: 420, hm: 520, wm: 300, atm: [0, 104, 0] },
      html: () => `<p>活塞從一端走到另一端，叫一個<b>行程</b>（stroke）。進氣、壓縮、動力、排氣各走一趟，曲軸轉兩圈，所以叫<b>四行程循環</b>（four-stroke cycle）。點下面的色塊，可以直接跳到那一段。</p>
        <p>四趟裡只有動力行程在出力，另外三趟都靠飛輪帶著走。把火星塞的線拔掉，它撐不了多久就停了。跟第 1 章還有一點不同，這次點火前先把氣體壓小了，壓力會衝到將近 60 bar，那時候的罐子只有 7 bar 多。</p>
        ${strip()}${ui.seg('e-g', [['pv', '壓力–容積'], ['pa', '壓力–角度'], ['tq', '扭矩']], X.g22 || 'pv')}
        ${ui.chart('一個循環', 176)}${ui.res([['e-r1', '汽缸壓力'], ['e-r2', '氣體溫度']])}
        ${adv(`<ul class="simple small"><li>p–V 圖順時針那一大圈的面積是一個循環做的功；底下扁扁的一圈是換氣要花的功（泵送損失，pumping loss）。</li><li>計算條件：2,000 rpm、壓縮比 9、理論混合比、全油門。單區模型＋Wiebe 燃燒率＋Hohenberg 散熱，每 0.125° 積分一次。</li><li>溫度是全缸平均值；火焰內的溫度更高，約 2,500 K 以上。</li></ul>`, '進階：p–V 圖的面積、計算條件')}${src(SRC.hey, '數值為本站模型計算（估計值）')}`,
      next: '氣門每兩圈各開一次，時間還要抓得準，總不能一直靠手按。',
      labels: () => [['進氣門', [-20, pose.yHead + 92, 0], 'l'], ['排氣門', [22, pose.yHead + 92, 0]]],
      enter() { X.cut = false; cycEnter({ cr: 9, rpm: 2000 }); if (cyc.rpm < 10) cyc.rpm = 24; steps[1].chart(); },
      goal: () => ['轉曲軸，停在壓力最高的那一刻', !X.cut && !cyc.play && cyc.go == null && X.s && X.s.p > cyc.res.pmax * 0.97],
      leave() { if (cyc.rpm < 10) cyc.rpm = 24; },
      spark() { X.cut = !X.cut; X.rp0 = X.cut ? cyc.rpm : X.rp0; cyc.set({ motored: X.cut }); if (!X.cut) { cyc.rpm = X.rp0 || 24; cyc.play = true; cyc.go = null; ui.say(''); } steps[1].chart(); ui.bar(); },
      chart() { const k = X.g22 || 'pv', r = cyc.res; if (k === 'pv') { X.chart.set({ x: [0, 480], y: [0, 70], xl: '容積（cm³）', yl: '壓力（bar）', xt: [0, 120, 240, 360, 480], yt: [0, 20, 40, 60] }); X.pts = cyc.pv(); } else if (k === 'pa') { X.chart.set({ ...AX, y: [0, 70], yl: '壓力（bar）', yt: [0, 20, 40, 60], zones: ZONES }); X.pts = cyc.pa(); } else { X.chart.set({ ...AX, y: [-200, 600], yl: '扭矩（N·m）', yt: [-200, 0, 200, 400, 600], zones: ZONES, pad: 40 }); X.pts = cyc.pa(r, 0, 720, 'tq', 1); } },
      input: { 'e-g': v => { X.g22 = v; steps[1].chart(); } }, click: strokeClick,
      bar: () => [cyc.playBtn(), { html: `<label><span class="en-hidem">速度</span><input type="range" id="e-spd" min="6" max="120" step="2" value="${cyc.rpm}" aria-label="動畫速度"></label>` }, { id: 'cut', label: X.cut ? '接回火星塞' : '拔掉火星塞', on: !!X.cut }], act: { play() { if (X.cut && cyc.rpm < 1) cyc.rpm = 12; cyc.toggle(); }, cut: () => steps[1].spark() },
      hands: () => [{ ...cyc.hand, up(v) { X.hold = false; if (v > 3) { cyc.play = true; if (X.cut) cyc.rpm = Math.min(30, v * 3); ui.bar(); } } }, { id: 'pw', kind: 'tap', tip: '火星塞', parts: ['plug'], at: () => [1.5, pose.yHead + 62, 8], tap: () => steps[1].spark() }],
      tick(dt) { if (X.cut && cyc.play) { cyc.rpm = Math.max(0, cyc.rpm - dt * 6); if (cyc.rpm === 0) { cyc.play = false; ui.say('沒有火花，飛輪的力氣用完就停了。'); ui.bar(); } } cyc.tick(dt); const s = cyc.place(dt); markStroke(); ui.set('e-r1', bar(s.p).toFixed(1) + ' bar'); ui.set('e-r2', Math.round(s.T / 10) * 10 - 270 + ' °C'); X.s = s; },
      plot(c) { const k = X.g22 || 'pv', a = mod(cyc.c, 720); c.lines = [{ pts: X.pts, c: '#e8590c', w: 2, fill: k === 'pv' ? 'rgba(232,89,12,.10)' : null }]; c.dots = [k === 'pv' ? { x: X.s.h * G.A * 1e6, y: bar(X.s.p) } : { x: a, y: k === 'pa' ? bar(X.s.p) : sample(cyc.res.tq, a) }]; } },

    // ---------------------------------------------------------------- 2.3
    { s: '凸輪軸', concept: 'valvetrain', t: '凸輪軸', prob: '音樂盒的滾筒上有凸點，轉到了就撥一下。引擎控制氣門的方法差不多。',
      parts: [...BASE, ...CAM], fresh: CAM, ground: () => -134, view: { at: [0, 190, -30], az: -26, el: 20, h: 420, w: 380, hm: 420, wm: 280, atm: [0, 190, -30] },
      html: () => `<p>氣門上方多了兩根軸，各有一塊像水滴的圓盤，叫<b>凸輪</b>（cam）。尖的那邊轉到下面，氣門就被壓開，轉過去以後，彈簧再把氣門推回去關緊。</p>
        <p>曲軸轉兩圈，每支氣門只能開一次，所以凸輪軸要轉得慢一半。切到背面看，曲軸鏈輪 18 齒，凸輪軸鏈輪 36 齒，中間用<b>正時鏈條</b>（timing chain）連著。盯著兩個黃點，曲軸那顆繞回來兩次，凸輪軸那顆才繞回來一次。</p>
        ${ui.seg('e-face', [['f', '正面：凸輪與氣門'], ['b', '背面：鏈條']], X.face || 'f')}
        ${ui.chart('氣門升程', 150)}${ui.res([['e-r1', '曲軸轉了'], ['e-r2', '凸輪軸轉了']])}
        ${adv(`<ul class="simple small"><li>把氣門關回去的是氣門彈簧（valve spring）。</li><li>這裡用兩根頂置凸輪軸（DOHC）：鏈條帶動進氣側，再用一對同齒數的齒輪帶動排氣側，所以兩軸反向旋轉。</li><li>凸輪軸也可以放在缸體側邊，用推桿和搖臂傳動作（OHV）：見<a href="#machinery" data-goto="machinery:2">曳引機 2.2</a>。</li><li>凸輪輪廓由升程曲線反推，讓平底挺桿在每個角度都剛好貼著。最大升程 9 mm、齒數與彈簧長度為設定值。</li><li>看背面時飛輪淡化、曲軸後端的飛輪凸緣拿掉，曲軸鏈輪才看得到。</li></ul>`, '進階：凸輪軸的位置與輪廓')}${src(SRC.hey, '升程與齒數為設定值')}`,
      next: '照行程來想，氣門應該剛好在上、下死點開關。實際的引擎會故意錯開一點。',
      labels: () => (X.face === 'b' ? [['曲軸鏈輪 18 齒', [18, 0, -64]], ['凸輪軸鏈輪 36 齒', [-54, pose.yHead + 128, -64]], ['正時鏈條', [-26, 180, -64]]] : [['進氣凸輪', [-32, pose.yHead + 138, 0], 'l'], ['排氣凸輪', [36, pose.yHead + 138, 0]], ['氣門彈簧', [-30, pose.yHead + 86, 0], 'l'], ['', null]]),
      enter() { X.turn0 = null; X.tch = false; cycEnter({ cr: 9, rpm: 2000 }); cyc.rpm = 20; X.chart.set({ ...AX, y: [0, 10], yl: '升程（mm）', yt: [0, 3, 6, 9], zones: ZONES }); X.li = []; X.le = []; for (let a = 0; a <= 720; a += 4) { const l = cyc.lift(a); X.li.push([a, l.in * 1000]); X.le.push([a, l.ex * 1000]); } X.c0 = 0; cyc.c = 0; steps[2].faceGo(); },
      goal: () => { const a = mod(cyc.c + 10, 720); return X.face === 'b' ? ['把兩個黃點同時轉到正上方', !cyc.play && X.tch && a < 20] : ['轉到進氣門開到最大', !cyc.play && X.tch && valveLift(mod(cyc.c, 720)).in > 0.0088]; },
      getView: () => X.face === 'b' ? { at: [0, 170, -60], az: 152, el: 12, h: 470, w: 420, hm: 470, wm: 300 } : steps[2].view,
      faceGo() { const b = X.face === 'b'; stage.state.fly.dim = b ? 0.12 : 1; X.head.flange(!b); stage.look(steps[2].getView()); },
      leave() { stage.state.fly.dim = 1; X.head.flange(true); cyc.rpm = 24; }, input: { 'e-face': v => { X.face = v; steps[2].faceGo(); stage.handles(steps[2].hands()); } },
      bar: () => [cyc.playBtn(), { id: 'zero', label: '從頭數', icon: 'reload' }], act: { play: cyc.toggle, zero() { cyc.c = 0; cyc.last = null; cyc.seed(); cyc.play = true; cyc.go = null; } },
      hands: () => [{ ...cyc.hand, down() { X.tch = true; cyc.hand.down(); }, when: () => X.face === 'b' }, { ...cyc.hand, id: 'cam', tip: '轉凸輪', left: X.face !== 'b', parts: ['camI', 'camE'], c: () => [VX.in, pose.yHead + 128], at: () => X.face === 'b' ? [VX.in + 40, pose.yHead + 146, -62] : [VX.in - 34, pose.yHead + 142, 8], down() { X.tch = true; cyc.hand.down(); }, move(d) { cyc.c += d / RAD * 2; } }, ...(X.face === 'b' ? [] : [cyc.valveHand('in', VX.in), cyc.valveHand('ex', VX.ex)])],
      tick(dt) { cyc.springBack(dt); if (Math.abs(cyc.c) > 7200) cyc.c = mod(cyc.c, 720); cyc.tick(dt); cyc.place(dt); ui.set('e-r1', (cyc.c / 360).toFixed(1) + ' 圈'); ui.set('e-r2', (cyc.c / 720).toFixed(1) + ' 圈'); },
      plot(c) { const a = mod(cyc.c, 720), l = cyc.lift(a); c.lines = [{ pts: X.le, c: '#d0622f' }, { pts: X.li, c: '#3f8fdc' }]; c.dots = [{ x: a, y: l.ex * 1000, c: '#d0622f' }, { x: a, y: l.in * 1000, c: '#3f8fdc' }]; } },

    // ---------------------------------------------------------------- 2.4
    { s: '氣門正時', t: '氣門正時', prob: '6,000 rpm 的時候，整個進氣行程只有 5 毫秒。空氣也有重量，不會說動就動、說停就停。',
      parts: [...BASE, ...CAM], ground: () => -134, view: { at: [0, 226, -10], az: 12, el: 8, h: 330, w: 330, hm: 320, wm: 250, atm: [0, 226, 0] },
      html: () => `<p>轉速 5,000，進氣門在下死點準時關上，只吸到六成。抓住藍色的凸輪往回轉，讓它晚一點關。活塞已經開始往上了，進氣管裡的空氣還在往前衝，延到 70° 可以吸到八成多。</p>
        <p>再把轉速降到 1,000。空氣衝得慢，關太晚就被活塞推回去，藍色箭頭整個反過來。上死點附近兩個氣門都開著的那一小段，叫<b>氣門重疊</b>（valve overlap）。</p>
        ${ui.ctl('e-ivc', '進氣門關閉（下死點後）', 0, 90, 1, 0, v => v + '°')}${ui.ctl('e-rpm', '引擎轉速', 800, 6000, 200, 5000, v => v.toLocaleString() + ' rpm')}
        ${ui.chart('各轉速吸進的空氣量（灰線：關在 45°）', 132)}${ui.res([['e-r1', '充填效率'], ['e-r2', '被推回進氣管']])}
        ${adv(`<ul class="simple small"><li><b>充填效率</b>（volumetric efficiency）：實際吸進的空氣質量 ÷ 常溫常壓下剛好裝滿行程容積的質量。</li><li>灰線是關閉角 45° 的結果，方便比較。沒有一個角度在所有轉速都最好，所以現代引擎用<b>可變氣門正時</b>（variable valve timing, VVT）。</li><li>排氣門提早開，是為了讓缸裡剩下的壓力先把廢氣噴出去。</li><li>模型：氣門以孔口流量計算，進氣管以一段 40 cm 長的空氣柱加慣性計算（估計值）。其他正時固定：進氣門上死點前 10° 開，排氣門下死點前 45° 開、上死點後 12° 關（估計值）。</li></ul>`, '進階：充填效率、可變氣門正時與模型')}${src(SRC.hey, '正時與管長為估計值')}`,
      next: '四行程要轉兩圈才推一次。另外有一種引擎，每圈都推。',
      labels: () => [['進氣門', [-20, pose.yHead + 92, 0], 'l'], [cyc.lift(cyc.c).in > 1e-4 && cyc.lift(cyc.c).ex > 1e-4 ? '氣門重疊' : '', cyc.lift(cyc.c).in > 1e-4 && cyc.lift(cyc.c).ex > 1e-4 ? [0, pose.yHead - 4, 0] : null]],
      goal: () => { const b = VEB[Math.round((X.r4 - 800) / 200)]; return ['轉凸輪，讓這個轉速吸進最多空氣', cyc.res.volEff > b * 0.985]; },
      enter() { X.vt = { ...VT, ivc: 0 }; X.iv = 0; X.r4 = 5000; cycEnter({ cr: 9, rpm: 5000, vt: X.vt, knockOff: true }); cyc.slowAt = false; cyc.rpm = steps[3].spd(); X.slow4 = 0; cyc.c = 150; cyc.last = null; cyc.seed(); X.chart.set({ x: [800, 6000], y: [0.4, 1.0], xl: '轉速（rpm）', yl: '充填效率', xt: [800, 2000, 3000, 4000, 5000, 6000], yt: [0.4, 0.6, 0.8, 1.0], fmtY: v => Math.round(v * 100) + '%', pad: 40 }); X.ve0 = X.ve0 || curve(VT); steps[3].curve(); steps[3].cards(); },
      // 一調整就重播進氣門關上的那一段；轉速高，動作也快
      again() { const a = mod(cyc.c, 720); if (a < 150 || a > 262) { cyc.c = 158; cyc.last = null; cyc.seed(); } cyc.go = null; cyc.play = true; cyc.rpm = steps[3].spd() * 0.45; X.slow4 = 1; ui.bar(); }, spd: () => 9 + X.r4 / 6000 * 27,
      // 整條曲線要算七個轉速：一次算一個，不卡畫面
      curve() { const vt = X.vt, a = [], L = [800, 1500, 2300, 3100, 4000, 5000, 6000]; clearTimeout(X.tc4); const f = i => { if (X.vt !== vt || !X.dbg || X.dbg.cur !== steps[3] && X.ve) return; if (i === L.length) { X.ve = a; X.wake && X.wake(); return; } a.push([L[i], solveCycle({ cr: 9, rpm: L[i], vt, knockOff: true }).volEff]); X.tc4 = setTimeout(() => f(i + 1), 0); }; X.tc4 = setTimeout(() => f(0), 90); },
      leave() { cyc.slowAt = true; cyc.rpm = 24; },
      input: { 'e-ivc': v => { X.vt = { ...VT, ivc: v }; if (!X.dragIv) X.iv = v; cyc.set({ vt: X.vt }); steps[3].curve(); steps[3].cards(); steps[3].again(); }, 'e-rpm': v => { X.r4 = v; cyc.set({ rpm: v, vt: X.vt }); steps[3].cards(); steps[3].again(); } },
      bar: () => [cyc.playBtn(), { id: 'bdc', label: '看下死點附近', icon: 'view' }], act: { play: cyc.toggle, bdc() { cyc.c = 165; cyc.last = null; cyc.seed(); cyc.rpm = 7; X.slow4 = 1; cyc.play = true; } },
      hands: () => [{ id: 'ph', kind: 'rot', left: true, tip: '轉凸輪', parts: ['camI'], c: () => [VX.in, pose.yHead + 128], at: () => [VX.in - 30, pose.yHead + 146, 8], down() { X.dragIv = 1; }, up() { X.dragIv = 0; }, move(d) { X.iv = Math.max(0, Math.min(90, X.iv - d / RAD * 2)); ui.put('e-ivc', Math.round(X.iv)); } }],
      tick(dt) { cyc.tick(dt); if (X.slow4 && mod(cyc.c, 720) > 285) { X.slow4 = 0; cyc.rpm = steps[3].spd(); } const s = cyc.place(dt); const a = mod(cyc.c, 720), mi = sample(cyc.res.mi, a), k = Math.min(95, Math.abs(mi) * 2600 * (1000 / X.r4) ** 0.35); arrow('mi', '#1971c2', 6).set(mi >= 0 ? -98 : -54, pose.yHead + 47, 0, mi >= 0 ? 1 : -1, 0, Math.abs(mi) > 4e-4 ? 14 + k * 0.6 : 0); X.s = s; },
      cards() { ui.set('e-r1', Math.round(cyc.res.volEff * 100) + ' %'); const b = bdcBack(cyc.res); ui.set('e-r2', Math.round(b * 100) + ' %'); },
      plot(c) { c.lines = [{ pts: X.ve0, c: '#9aa5b1', w: 1.6 }, X.ve && { pts: X.ve, c: '#1971c2', w: 2.4 }]; c.dots = [{ x: X.r4, y: cyc.res.volEff, c: '#1971c2' }]; } },

    // ---------------------------------------------------------------- 2.5
    { s: '二行程', t: '二行程', prob: '鏈鋸和割草機常用的小引擎，拆開來找不到氣門，也沒有凸輪軸。發動靠右邊那條拉繩，快速往外一扯。',
      parts: ['liner2', 'glass', 'piston2', 'rings', 'pin', 'rod', 'crank', 'ccase2', 'fly', 'stand', 'lid', 'plug', 'reed', 'rope', 'cord'], fresh: ['liner2', 'piston2', 'reed', 'lid'], ground: () => -134, view: { at: [-8, 90, -10], az: 14, el: 8, h: 420, w: 420, hm: 420, wm: 300, atm: [-4, 82, 0] },
      html: () => `<p>它在汽缸壁上直接開洞，活塞經過就等於開和關。活塞往下走，先露出右邊的排氣口，廢氣衝出去，接著露出左邊的掃氣口，新鮮混合氣衝進來，把剩下的廢氣往外趕。這個動作叫<b>掃氣</b>（scavenging）。</p>
        <p>混合氣會先進到下面的曲軸箱，活塞往下時順便壓它一下，它才有力氣衝進汽缸。每圈都點一次火，零件又少，不過大約有四分之一的混合氣還沒燒，就從排氣口溜掉了（估計值）。</p>
        ${ui.chart('轉兩圈的汽缸壓力（灰線：四行程）', 170)}${ui.res([['e-r1', '每兩圈出力'], ['e-r2', '直接溜走的混合氣']])}
        ${adv(`<ul class="simple small"><li>氣口高度決定開關時刻：排氣口在上死點後約 107° 露出，掃氣口約 119°（由 3D 尺寸算出）。</li><li>出力次數是兩倍，實際扭矩卻不到兩倍：排氣口開得早、膨脹沒做完，掃氣也不完整。</li><li>溜走的比例（短路損失）依引擎與轉速約 20–40%，這裡以 25% 畫粒子（估計值）。大型船用柴油機用掃氣泵送純空氣，燃油之後才噴入，沒有這個問題。</li><li>曲軸箱要通過混合氣，不能存機油，所以機油混在燃料裡。左側進氣管的簧片閥只讓氣體往內流（畫法為示意）。</li><li>更多說明見<button type="button" class="en-jump" data-en="5.3">第 5 章：二行程</button>。</li></ul>`, '進階：氣口時刻、短路損失與潤滑')}${src(SRC.hey, '壓力為簡化計算（估計值）')}`,
      next: '氣體怎麼進出講完了。第 3 章看火怎麼燒，還有該加什麼油。',
      labels: () => [['排氣口', [100, 140, 0]], ['掃氣口', [-68, 134, 0], 'l'], ['進氣（簧片閥）', [-128, 0, 0], 'l'], ['曲軸箱', [70, -70, 0]]],
      goal: () => ['拉繩，把它發動', two.run],
      enter() { plugIn(false); two.run = false; two.k = 0; two.px = 0; two.m = two.m || solve2(0); cyc.play = true; pose.mode = 'crank'; pose.hc = 0.010; pose.gap = pose.lid = 0; pose.fly = 1.3; two.o = two.o || solve2(); two.r4 = two.r4 || solveCycle({ cr: 9, rpm: 2000 }); two.th = 200; gas.S.box = [-68, 68, -86, 58]; gas.fill(1, 150); gas.seedBox(90); gas.S.paths = { in2: [[-140, 4, -8], [-100, -6, -8], [-74, -10, -9]], tr: [[-50, 40, -8], [-55, 82, -8], [-56, 118, -8], [-50, 133, -8], [-38, 138, -10], [-18, 156, -14]], ex2: [[118, 134, -8], [80, 137, -8], [50, 140, -8], [38, 143, -9]] };
        X.chart.set({ x: [0, 720], y: [0, 70], xl: '曲軸角度（轉兩圈）', yl: '壓力（bar）', xt: [0, 180, 360, 540, 720], yt: [0, 20, 40, 60], fmtX: v => v + '°' }); two.p2 = []; for (let a = 0; a <= 720; a += 2) two.p2.push([a, bar(two.o[(a) % 360].p)]); two.p4 = []; for (let a = 0; a <= 720; a += 2) two.p4.push([a, bar(sample(two.r4.p, a + 360))]); ui.set('e-r1', '2 次<small>四行程 1 次</small>'); ui.set('e-r2', '約 25 %<small>估計值</small>'); },
      leave() { gas.S.box = null; plugIn(true); },
      bar: () => two.run ? [cyc.playBtn(), { id: 'off', label: '熄火', icon: 'stop' }] : [{ id: 'pull', label: '拉繩', icon: 'play', primary: true }], act: { play: cyc.toggle, off() { two.run = false; two.k = 1; cyc.play = true; }, pull() { two.k = 1; two.pull = 0.3; cyc.play = true; cyc.go = null; } },
      busy: () => cyc.play && (two.run || two.k > 0.02) || X.hold || two.px > 0.5,
      hands: () => [{ ...cyc.hand, move(d) { two.th += d / RAD; }, up() { X.hold = false; if (two.run) ui.bar(); } }, { id: 'rope', kind: 'x', tip: '拉繩', key: 900, parts: ['rope', 'cord'], glow: ['rope'], at: () => two.grip || [160, 62, -48], when: () => !two.run, down() { two.hold = 1; cyc.play = true; }, move(d) { const p = two.px; two.px = Math.max(0, Math.min(90, p + d)); two.th += Math.max(0, two.px - p) * 1.1; }, up(v) { two.hold = 0; if (v > 60) two.k = Math.max(two.k, Math.min(1.1, v / 420)); } }],
      tick(dt) { const a0 = mod(two.th, 360); if (two.pull > 0) { two.pull -= dt; two.px = Math.min(70, two.px + dt * 320); } else if (!two.hold) two.px *= Math.exp(-dt * 6); two.grip = stage.rope(two.px);
        if (!two.run && !two.hold && two.k > 0) { two.k = Math.max(0, two.k - dt * 0.3); if (two.k === 0 && two.tried) ui.say('拉得不夠快，沒有發動。'); two.tried = two.k > 0; }
        const sp = two.run ? 1 : two.k * 1.8; if (cyc.play && !X.hold) { two.th += dt * 24 * 6 * (a0 > 335 || a0 < 50 ? 0.35 + 0.65 * (two.run ? 0 : 1) : 1) * 0.8 * sp; if (!two.run && two.k > 0.4 && a0 > 300 && mod(two.th, 360) < 60) { two.run = true; two.tried = false; ui.say(''); stage.pose.shake = 1.4; ui.bar(); } }
        const lit = two.run, a = mod(two.th, 360), o = (lit ? two.o : two.m)[Math.floor(a)], x = slider(a * RAD).x, eo = x > X2.ep, to = x > X2.tp; pose.th = a * RAD; stage.apply();
        const v = o.V / G.A, xb = !lit ? 0 : eo || a < 340 && a > 180 ? (a < 180 ? 1 : 0) : o.xb; const Tb = xb > 0.01 ? Math.max(o.T, Math.min(2800, (o.T - (1 - xb) * 700) / xb)) : 700; Object.assign(gas.S, { y0: pose.crown, y1: pose.yHead, Tu: xb > 0 && xb < 1 ? 700 : Math.min(o.T, 800), Tb, T: o.T, xb: to && a < 180 ? 1 : xb, rf: xb >= 0.999 ? 0.09 : 0.043 * Math.cbrt(xb) * 1.2, den: Math.min(12, 0.09 / v), phi: 1, lid: true, spark: [0, -5, 0], flash: lit && a > 338 && a < 346 ? 0.8 : 0 });
        // 粒子：曲軸箱吸入 → 掃氣道 → 汽缸；廢氣（與一部分新氣）從排氣口出去
        const adv = cyc.play && sp > 0.05 || X.hold; if (adv) { if (a > 200 && a < 350 && gas.boxCount() < 120) gas.add(Math.ceil(dt * 90), 1, 'in2', 7); if (to) { if (a < 236) gas.fromBox(Math.ceil(dt * 170), 'tr'); } if (eo) { const n = gas.count(); if (n > 40) gas.remove(Math.min(Math.ceil(dt * (a < 180 ? 300 : 150)), n - 40), 'ex2'); } if (a > 175 && a < 182) for (const p of gas.P) if (p.st === 0 && p.b) p.old = 1; if (a > 320) for (const p of gas.P) p.old = 0; }
        const F = (o.p - P0) * G.A; arrow('F', '#e03131', 7).set(0, pose.crown - 2, 40, 0, -1, F > 400 ? Math.min(82, 8 + Math.sqrt(F) * 0.46) : 0); },
      plot(c) { c.lines = [{ pts: two.p4, c: '#9aa5b1', w: 1.8 }, { pts: two.p2, c: '#e8590c', w: 2.2 }]; const a = mod(two.th, 720); c.dots = [{ x: a, y: bar((two.run ? two.o : two.m)[Math.floor(a % 360)].p) }]; } },
  ];
  const curve = vt => { const a = []; for (const r of [800, 1500, 2300, 3100, 4000, 5000, 6000]) a.push([r, solveCycle({ cr: 9, rpm: r, vt, knockOff: true }).volEff]); return a; };
  // 下死點之後被推回的比例
  const bdcBack = r => { let f = 0, b = 0; const dt = 0.5 / (r.q.rpm * 6); for (let i = 40; i < 600; i++) { const m = r.mi[i] * dt; m > 0 ? f += m : b -= m; } return b / Math.max(f, 1e-9); };
  return { n: 2, name: '四個行程', slow: {}, steps };
}
