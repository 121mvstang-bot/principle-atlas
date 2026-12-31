// 原理圖鑑｜引擎（#engine）：同一顆單缸引擎從空桶長成完整引擎。章節、小步、說明欄、舞台按鈕、迴圈都在這裡；
// 物理 engine-core.js、3D engine-stage.js／engine-parts.js／engine-gas.js、各章內容 engine-ch1.js…；第 5 章沿用 engines-lab.js（engine-ch5.js 接上）。
// 連結：data-goto="engine:4.3" = 第 4 章第 3 步，第 3 章後半用名稱（engine:knock…，對照表在 js/data/topics.js 的 STEPS）；舊連結 engines:N → 第 5 章第 N 型（router.js 轉過來）。
import { makeStage, MOBILE } from './engine-stage.js?v=1480';
import { makeChart } from './engine-chart.js?v=1480';
import { onFirstVisit } from '../core/first-visit.js?v=1480';
import { regGauge } from './engine-extra.js?v=1480';
import { regProps, regProps3 } from './engine-props.js?v=1480';
import { chapter1 } from './engine-ch1.js?v=1480';
import { chapter2 } from './engine-ch2.js?v=1480';
import { chapter3 } from './engine-ch3.js?v=1480';
import { chapter4 } from './engine-ch4.js?v=1480';
import { chapter5 } from './engine-ch5.js?v=1480';
import { mountHead } from './engine-head.js?v=1480';
import { loadSingle, applySingle } from './engine-cad.js?v=1480';
import { BUILD } from './engine-parts.js?v=1480';
import { makeCycle } from './engine-cycle.js?v=1480';
import { bindParts, did } from './explain.js?v=1480';

const $ = id => document.getElementById(id), canvas = $('encanvas'), host = canvas && canvas.parentElement, info = $('eninfo'), sec = document.querySelector('[data-view="engine"].view');
const ICON = { spark: '<path d="M13 3 5 13.5h5.5L10 21l8.5-11H13z"/>', reload: '<path d="M19 12a7 7 0 1 1-2.2-5.1M17 3v4.2h-4.2"/>', lid: '<path d="M4 9h16M7 9V6h10v3M6 13v6h12v-6"/>', play: '<path d="M8 5v14l11-7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', stop: '<path d="M7 7h10v10H7z"/>', view: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>' };
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const active = () => document.body.dataset.view === 'engine';
if (canvas && info) onFirstVisit('engine', init);

// 單缸引擎的 CAD 零件（約 1 MB）：1.5 秒內到就直接用；晚到先用程序幾何，等讀者換小步時再換；失敗就一直用程序幾何
async function init() {
  info.innerHTML = '<p class="en-wait" role="status">載入引擎模型…</p>';
  const job = loadSingle().catch(e => { console.warn('單缸引擎 CAD 載入失敗，改用程序幾何', e); return null; }), cad = await Promise.race([job, new Promise(ok => setTimeout(ok, window.ENGINE_CAD_WAIT ?? 1500))]);
  if (cad) applySingle(BUILD, cad);
  const stage = makeStage(canvas, host); regGauge(stage); regProps(stage); regProps3(stage);
  const X = { stage, hold: false }; X.head = mountHead(stage); if (cad) { X.head.useCad(cad); X.cad = cad; } else job.then(c => { X.late = c; }); X.cyc = makeCycle(X);
  // ---------- 說明欄小元件 ----------
  const fmts = {}, els = new Map(), el = id => { let e = els.get(id); if (!e || !e.isConnected) { e = info.querySelector('#' + id); els.set(id, e); } return e; };   // 找過的元素留著，每幀不重找
  const ui = X.ui = {
    ctl(id, label, min, max, step, val, fmt = v => v) { fmts[id] = fmt; return `<div class="ctl"><label for="${id}">${label}</label><output id="${id}-o">${fmt(+val)}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`; },
    seg: (id, list, cur) => `<div class="seg en-seg" id="${id}" role="group" style="grid-template-columns:repeat(${list.length},1fr)">${list.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div>`,
    chart: (label, h = 168) => `<figure class="en-fig"><figcaption>${label}</figcaption><canvas id="en-cv" style="height:${h}px" aria-label="${label}"></canvas></figure>`,
    res: list => `<div class="res">${list.map(([id, t]) => `<div><span>${t}</span><b id="${id}">—</b></div>`).join('')}</div>`,
    set(id, h) { const e = el(id); if (e && e._h !== h) { e._h = h; e.innerHTML = h; } },
    // 會變的句子放說明欄的 en-now；手機看不到說明欄，舞台上也顯示
    now: () => '<p class="ex-now" id="en-now" aria-live="polite"></p>',
    key: L => `<div class="lab-key">${L.map(([c, t]) => `<span><i style="--c:${c}"></i>${t}</span>`).join('')}</div>`,
    say(t) { t = t || ''; if (msg._t === t) return; msg._t = t; msg.textContent = t; msg.hidden = !t || (!MOBILE() && !!el('en-now')); },
    // 3D 裡拖了零件：把滑桿帶到同一個值（範圍與刻度由滑桿決定），走同一條 input 路徑
    put(id, v) { const e = el(id); if (!e) return v; const o = e.value; e.value = v; if (e.value !== o) e.dispatchEvent(new Event('input', { bubbles: true })); return +e.value; },
    pick(id, v) { const b = info.querySelector(`#${id} [data-v="${v}"]`); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); },
    goal(t, ok) { t = t || ''; if (goalEl._t !== t) { goalEl._t = t; goalEl.lastChild.textContent = t; goalEl.hidden = !t; } if (goalEl._k !== !!ok) { goalEl._k = !!ok; goalEl.classList.toggle('ok', !!ok); } },
    bar: () => drawBar(),
    jump: (id, t) => `<button type="button" class="en-jump" data-jump="${id}">${t}</button>`,
  };
  X.chart = { obj: null, set(o) { this.o = o; const cv = info.querySelector('#en-cv'); this.obj = cv ? makeChart(cv, o) : null; }, };
  X.stageParts = (list, fresh = []) => stage.show(list, { fresh });

  // ---------- 章節 ----------
  const CH = [chapter1(X), chapter2(X), chapter3(X), chapter4(X), chapter5(X)];
  const TITLES = [['爆炸與轉動'], ['四個行程'], ['燃燒與燃料'], ['平順與耐用'], ['引擎種類']];
  // 內文的零件名稱：代號就是舞台零件的名稱，逗號分開；第 5 章由各型自己查
  const names = bindParts(info, id => cur && cur.find ? cur.find(id) : id.split(',').map(n => stage.parts[n]).filter(g => g && g.visible), () => X.wake && X.wake());
  let done = [];
  const check = () => { if (cur.now) ui.set('en-now', msg._t || cur.now()); if (cur.did) cur.did(done).forEach((ok, i) => { if (ok && !done[i]) { done[i] = true; did(info, i); } }); names.sync(); };
  let ci = 0, si = 0, cur = null, wake = performance.now();

  // ---------- 舞台上的按鈕、提示 ----------
  const barEl = document.createElement('div'); barEl.className = 'en-bar'; barEl.setAttribute('role', 'group'); barEl.setAttribute('aria-label', '操作'); host.appendChild(barEl);
  const msg = document.createElement('div'); msg.className = 'en-msg'; msg.setAttribute('role', 'status'); msg.hidden = true; host.appendChild(msg);
  const goalEl = document.createElement('div'); goalEl.className = 'en-goal'; goalEl.setAttribute('role', 'status'); goalEl.innerHTML = '<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 12.500 4 4 8-9"/></svg></i><span></span>'; goalEl.hidden = true; host.appendChild(goalEl);   // 小目標：做到了，圓圈變綠
  const slow = document.createElement('div'); slow.className = 'en-slow'; host.appendChild(slow);
  const rv = document.createElement('button'); rv.type = 'button'; rv.className = 'tool-btn en-view'; rv.title = '重設視角'; rv.setAttribute('aria-label', '重設視角'); rv.innerHTML = svg('view') + '<span>重設視角</span>'; host.appendChild(rv); rv.addEventListener('click', () => stage.look(cur.getView ? cur.getView() : cur.view));
  let barKey = '';
  function drawBar() { const L = cur.bar ? cur.bar() : [], k = JSON.stringify(L.map(b => b.html ? 'h' : b)); if (k === barKey) return; barKey = k;
    barEl.innerHTML = L.map(b => b.html || `<button type="button" class="tool-btn${b.primary ? ' go' : ''}" data-act="${b.id}" ${b.off ? 'disabled' : ''} ${b.on !== undefined ? `aria-pressed="${b.on}"` : ''}>${b.icon ? svg(b.icon) : ''}<span>${b.label}</span></button>`).join(''); barEl.hidden = !L.length; }
  barEl.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const f = cur.act && cur.act[b.dataset.act]; if (f) f(); drawBar(); });
  barEl.addEventListener('input', e => { const f = cur.input && cur.input[e.target.id]; if (f) f(+e.target.value); if (e.target.id === 'e-spd') X.cyc.rpm = +e.target.value; });

  // ---------- 說明欄 ----------
  function nav() { const c = CH[ci];
    return `<div class="ph en-ph"><div class="eyebrow">元件 · 引擎</div>
      <nav class="en-ch" aria-label="章">${TITLES.map(([t], i) => `<button type="button" data-ch="${i}" ${CH[i] ? '' : 'disabled'} ${i === ci ? 'aria-current="true"' : ''} class="${i < ci ? 'done' : ''}" title="第 ${i + 1} 章　${t}"><i>${i + 1}</i><span>${t}</span></button>`).join('')}</nav>
      <div class="en-steps" role="tablist" aria-label="小步">${c.steps.map((s, i) => `<button type="button" role="tab" data-st="${i}" aria-selected="${i === si}" class="${i < si ? 'done' : ''}"><i></i><span>${s.s}</span></button>`).join('')}</div></div>`; }
  function render() {
    const c = CH[ci], s = cur, last = si === c.steps.length - 1, nx = !last ? c.steps[si + 1] : CH[ci + 1] ? CH[ci + 1].steps[0] : null, pv = si ? c.steps[si - 1] : ci ? CH[ci - 1].steps[CH[ci - 1].steps.length - 1] : null;
    info.innerHTML = `${nav()}<div class="step-body en-body"><div class="step-k">第 ${ci + 1} 章　${c.name}　${ci + 1}.${si + 1}</div><h3>${s.t}</h3>
      ${s.prob ? s.html().trim().replace(/^<p>/, `<p>${s.prob}`) : s.html()}
      ${s.concept ? window.LINK.usedIn(s.concept) : ''}${s.next ? `<p class="en-next">${s.next}</p>` : ''}</div>
      <div class="step-nav"><button type="button" class="tool-btn" data-go="-1" ${pv ? '' : 'disabled'}>← ${pv ? pv.s : '上一步'}</button><button type="button" class="tool-btn primary" data-go="1" ${nx ? '' : 'disabled'}>${!nx ? '全部看完了' : last ? `第 ${ci + 2} 章：${TITLES[ci + 1][0]} →` : `${nx.t.split('：').pop()} →`}</button></div>`;
    info.querySelectorAll('.en-fig + .res').forEach(r => r.previousElementSibling.appendChild(r));   // 數字放進同一張圖裡，一步只有一塊結果
    if (window.PANEL) window.PANEL.dress(info, { layer: 2, concept: s.concept || window.CONCEPTS.list.filter(x => /^engine/.test(x.page || '')).map(x => x.id), here: `引擎 ${ci + 1}.${si + 1}`, steps: c.steps.map(x => x.t), k: si, go: i => go(ci, i), chap: { list: TITLES.map(t => t[0]), i: ci, go: i => go(i, 0) },
      prev: !si && pv && { t: pv.t, go: () => go(ci - 1, 99) }, next: last && nx && { t: nx.t, s: `第 ${ci + 2} 章`, go: () => go(ci + 1, 0) } });
    info.scrollTop = 0; els.clear();
  }
  function go(c, s, { instant = false } = {}) {
    c = Math.max(0, Math.min(CH.length - 1, c)); s = Math.max(0, Math.min(CH[c].steps.length - 1, s));
    const fwd = !instant && cur && (c === ci && s === si + 1 || c === ci + 1 && s === 0), prev = cur; if (prev && prev.leave) prev.leave();
    if (X.late) { X.cad = X.late; X.late = null; applySingle(BUILD, X.cad); stage.swap(Object.keys(stage.parts).filter(n => X.cad.keys.includes(n) && !/^cam[IE]$|^chain$/.test(n))); X.head.useCad(X.cad); if (X.onSwap) X.onSwap(); }
    ci = c; si = s; cur = CH[c].steps[s]; X.hold = false; X.flow = 1; stage.gas.S.box = null; stage.clearMarks(); ui.say(''); barKey = ''; stage.gas.S.flash = 0; stage.gas.U.shock.value = 0; stage.gas.U.auto1.value = 0; stage.gas.U.sLen.value = 0; stage.gas.S.pAlpha = 1; stage.gas.S.soot = 0; X.sk = -1; wake = performance.now(); ui.goal(''); stage.pose.sx = stage.pose.sy = stage.pose.rx = 0;
    names.clear(); done = []; render(); stage.show(cur.parts, { fresh: fwd ? cur.fresh || [] : [], instant: !fwd }); ui.say(''); cur.enter(prev); stage.apply(); { const cv = info.querySelector('#en-cv'); if (cv) cv.classList.toggle('scrub', !!cur.scrub); }
    X.chart.obj = info.querySelector('#en-cv') ? X.chart.obj : null; sec.classList.toggle('types', !!X.ext); stage.labels(cur.labels ? cur.labels() : []); labFn = cur.labels; stage.handles(cur.hands ? cur.hands() : []); stage.look(cur.getView ? cur.getView() : cur.view, instant);
    slow.textContent = CH[c].slow && CH[c].slow[s] ? '慢動作 ' + CH[c].slow[s] : ''; slow.hidden = !slow.textContent; drawBar(); if (window.MSHEET) window.MSHEET.shown();
    try { sessionStorage.setItem('engine.at', c + '.' + s); } catch (e) {}
  }
  let labFn = null;
  // 標籤位置每幀更新（零件會動）：重算 at
  const relabel = () => { if (!labFn) return; const L = labFn(); stage.relabel(L); };
  info.addEventListener('click', e => { const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.ch) go(+t.dataset.ch, 0); else if (t.dataset.st) go(ci, +t.dataset.st);
    else if (t.dataset.go) { const d = +t.dataset.go; if (d > 0) si + 1 < CH[ci].steps.length ? go(ci, si + 1) : go(ci + 1, 0); else si ? go(ci, si - 1) : go(ci - 1, 99); }
    else if (t.dataset.jump) { const el = info.querySelector('#' + t.dataset.jump), w = el && (el.closest('.ctl') || el); if (w) { w.classList.add('hl'); w.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); setTimeout(() => w.classList.remove('hl'), 1100); } }
    else if (t.closest('.en-seg') && t.dataset.v !== undefined) { const g = t.closest('.en-seg'); g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === t))); const f = cur.input && cur.input[g.id]; if (f) f(t.dataset.v); drawBar(); }
    else if (t.dataset.en) { const [c, k] = t.dataset.en.split('.'); go(c - 1, k - 1); }
    else if (cur.click) cur.click(e); });
  info.addEventListener('input', e => { const id = e.target.id, o = info.querySelector('#' + id + '-o'); if (o && fmts[id]) o.textContent = fmts[id](+e.target.value); const f = cur.input && cur.input[id]; if (f) f(+e.target.value); drawBar(); });

  // 角度圖可以直接拖：cur.scrub(x) 收到橫軸的值
  let scr = false; const scrub = e => { const o = X.chart.obj; if (!o || !o.inv) return; const r = info.querySelector('#en-cv').getBoundingClientRect(); cur.scrub(Math.max(o.x[0], Math.min(o.x[1], o.inv(e.clientX - r.left)))); drawBar(); };
  info.addEventListener('pointerdown', e => { if (e.target.id === 'en-cv' && cur.scrub) { scr = true; scrub(e); } });
  addEventListener('pointermove', e => { if (scr) scrub(e); }); addEventListener('pointerup', () => { scr = false; }); addEventListener('pointercancel', () => { scr = false; });

  // ---------- 連結、迴圈 ----------
  let hashDone = false;
  function take(first) { if (!active()) return; const L = window.LINK, p = L && L.take('engine'), o = L && L.take('engines');
    if (o) { X.type5 = +o.step || 0; return go(4, CH[4].stepOf(X.type5), { instant: true }); }   // 舊連結 engines:N
    const h = /^#engine:([\d.]+)/.exec(location.hash), at = p && p.step != null ? p.step : h && !hashDone ? +h[1] : null; hashDone = true;
    if (at != null) { const v = Math.max(1.1, +at || 1.1), c = Math.floor(v + 1e-6), k = Math.floor((v - c) * 10 + 1e-4); return go(c - 1, Math.max(0, k - 1), { instant: !cur }); }
    if (first) { let a = [0, 0]; try { a = (sessionStorage.getItem('engine.at') || '0.0').split('.').map(Number); } catch (e) {} go(a[0], a[1], { instant: true }); } else stage.resize(); }
  addEventListener('hashchange', () => setTimeout(() => take(false), 0));
  take(true);
  let last = performance.now(), cT = 0;
  // 停著、也沒有人碰：不重畫。busy() 由每一步自己說；碰一下（拖、滑桿、按鈕、轉視角）就醒來
  const awake = X.wake = () => { wake = performance.now(); }; stage.onWake = awake; for (const [e, t] of [[host, 'pointerdown'], [host, 'wheel'], [info, 'pointerdown'], [info, 'input'], [info, 'click'], [host, 'click'], [window, 'resize'], [window, 'hashchange'], [document, 'visibilitychange'], [host, 'keydown'], [info, 'keydown']]) e.addEventListener(t, awake, { passive: true, capture: true });
  host.addEventListener('pointermove', e => { if (e.buttons) awake(); }, { passive: true }); new MutationObserver(awake).observe(document.documentElement, { attributes: true }); new ResizeObserver(awake).observe(host);
  const busy = now => X.ext || stage.isBusy() || (cur.busy ? cur.busy() : cur.act && cur.act.play ? X.cyc.play || X.cyc.go != null : true) || now - wake < (cur.amb || 1400);
  X.dbg = { go, get cur() { return cur; }, stage, X }; window.ENGINE_DBG = X.dbg;
  // 畫質自動調整：連續 45 幀平均超過 30 ms 就先降解析度、再減少體積步數
  let slowN = 0, acc = 0, q = 0;
  const frame = () => { const now = performance.now(), raw = now - last, dt = Math.min(raw / 1000, 0.05); last = now; if (document.hidden || !active() || X.freeze || !busy(now)) return; step(dt);
    if (raw < 400) { acc += raw; if (++slowN >= 45) { if (acc / slowN > 30 && q < 3) { q++; if (q === 1) { stage.renderer.setPixelRatio(1); stage.resize(); } else stage.setSteps(q === 2 ? 16 : 11); } slowN = 0; acc = 0; } } };
  const step = X.dbg.step = dt => { if (X.ext) { if (cur.goal) { const g = cur.goal(); ui.goal(g[0], g[1]); } check(); if ((cT += dt) > 0.03) { cT = 0; const c = X.chart.obj; if (c) { cur.plot(c); c.draw(); } } if (X.typesLab && X.typesLab.frozen) X.typesLab.tick(dt); return; }
    cur.tick(dt); if (cur.goal) { const g = cur.goal(); ui.goal(g[0], g[1]); } check(); stage.setGround(cur.ground ? cur.ground() : -102, cur.foot ? cur.foot() : {}); stage.gas.tick(dt, stage.camera, X.flow || 1); relabel(); stage.render(dt); if ((cT += dt) > 0.03) { cT = 0; const c = X.chart.obj; if (c && c.draw && info.contains(info.querySelector('#en-cv'))) { cur.plot(c); if (!cur.rawPlot) c.draw(); } drawBar(); } };
  X.dbg.freeze = v => { X.freeze = v; if (X.typesLab) X.typesLab.frozen = v; last = performance.now(); };
  import('./loop-guard.js?v=1480').then(m => m.guardLoop(stage.renderer, canvas, frame));
}
