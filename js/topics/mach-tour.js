// 原理圖鑑｜陸上動力頁共用：「自動講解」（12/11 使用者需求 #4）
// 一節的導覽動畫：鏡頭移動、只顯示某些系統、切換外觀、亮起零件、圈出畫面上的按鈕，字幕放在 3D 畫面下方。
// 腳本是一串 cue：{ t（秒，可省略＝接在上一句後面）, dur（秒）, sub（字幕）, shot [[位置], [目標]]（車身座標）,
//   iso（系統清單；null＝全部顯示；省略＝沿用上一句）, look（'sys'|'real'|'flow'；省略＝沿用）, ui（CSS 選擇器：圈出這個介面元素）,
//   pt（[x, y, z] 車身座標：畫一個「點這裡」的脈衝圓）, hl（零件群組 gk 或零件 id：亮起）, panel（手機：這一句把說明欄顯示出來）,
//   fly（鏡頭移動毫秒，預設 1600）, action(api, on)（進入這一句 on = true、離開 on = false） }
// host：各頁提供的介面（見 tractor-lab.js 的 tourHost）
//   stage, fly(shot, ms), cam() → 目前 [位置, 目標]（世界座標）, camTo(cam, ms), getIso(), setIso(list), getLook(), setLook(v), onLook(cb),
//   hl(id | null), project([x, y, z]) → { x, y, ok }（視窗座標）, valid() → 還在同一節、說明欄開著, onUser(cb)（使用者拖曳、縮放 3D）,
//   panel(show)（手機：講解時收起說明欄，讓 3D 畫面變大）, narrow() → 窄螢幕, markDirty()
// 中斷：拖曳 3D → 停止，外觀與系統顯示還原，鏡頭留在使用者拖到的位置；換節、切到汽車、駕駛模式 → 停止，只還原外觀（鏡頭與系統由新的一節決定）；
//   按 × 或 Esc、播完 → 鏡頭飛回開始前的位置，外觀與系統顯示都還原。
// 減少動態（prefers-reduced-motion）：鏡頭直接切換（host.fly 處理），脈衝動畫關閉（tour.css）。
// 語音（可選，預設關）：Web Speech API（speechSynthesis，zh-TW）；開著時一句念完才換下一句（最多多等 8 秒）。

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HAS_TTS = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const ICON = {
  prev: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h2v10H4zM13 3v10L6.5 8z"/></svg>',
  next: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3h2v10h-2zM3 3v10l6.5-5z"/></svg>',
  play: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11L13.5 8z"/></svg>',
  pause: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3h3v10H4zM9 3h3v10H9z"/></svg>',
  voice: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6h3l4-3v10l-4-3H2z"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>' };

export function createTour(host) {
  let S = null;            // 播放中的狀態
  let voiceOn = false; try { voiceOn = localStorage.getItem('lmal.tourVoice') === '1' && HAS_TTS; } catch (e) {}
  let ownLook = false;     // 外觀是講解自己換的（不算使用者操作）

  // ---------- 介面 ----------
  const root = document.createElement('div'); root.className = 'tour-root'; root.hidden = true;
  root.innerHTML = `<div class="tour-card" role="region" aria-label="自動講解">
      <div class="tour-bar" aria-hidden="true"><i></i></div>
      <p class="tour-sub" aria-live="polite"></p>
      <div class="tour-ctl"><span class="tour-k"></span>
        <button type="button" class="tour-b" data-a="prev" aria-label="上一句" title="上一句">${ICON.prev}</button>
        <button type="button" class="tour-b tour-pp" data-a="play" aria-label="暫停" title="暫停（空白鍵）">${ICON.pause}</button>
        <button type="button" class="tour-b" data-a="next" aria-label="下一句" title="下一句">${ICON.next}</button>
        ${HAS_TTS ? `<button type="button" class="tour-b tour-v" data-a="voice" aria-pressed="${voiceOn}" aria-label="語音朗讀" title="語音朗讀（瀏覽器內建語音）">${ICON.voice}<span>語音</span></button>` : ''}
        <button type="button" class="tour-b tour-x" data-a="close" aria-label="結束講解" title="結束講解（Esc）">×</button></div></div>`;
  const spot = document.createElement('div'); spot.className = 'tour-spot'; spot.hidden = true; spot.setAttribute('aria-hidden', 'true');
  const pt = document.createElement('div'); pt.className = 'tour-pt'; pt.hidden = true; pt.setAttribute('aria-hidden', 'true'); pt.innerHTML = '<i></i><span>點一下</span>';
  document.body.append(spot, pt, root);
  const card = root.querySelector('.tour-card'), subEl = root.querySelector('.tour-sub'), bar = root.querySelector('.tour-bar i'), kEl = root.querySelector('.tour-k'), pp = root.querySelector('.tour-pp');
  card.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || !S) return;
    const a = b.dataset.a;
    if (a === 'play') setPaused(!S.paused); else if (a === 'prev') jump(S.i - (S.el - S.cues[S.i].t < 1.2 && S.i > 0 ? 1 : 0));
    else if (a === 'next') { if (S.i + 1 < S.cues.length) jump(S.i + 1); else stop('end'); }
    else if (a === 'voice') { voiceOn = !voiceOn; b.setAttribute('aria-pressed', voiceOn); try { localStorage.setItem('lmal.tourVoice', voiceOn ? '1' : '0'); } catch (e) {} if (voiceOn) say(S.cues[S.i].sub); else hush(); }
    else if (a === 'close') stop('close'); });
  // Esc 只結束講解（捕獲階段先攔下，不讓頁面把說明欄也關掉）；空白鍵暫停（焦點在講解列時）
  addEventListener('keydown', e => { if (!S) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); stop('close'); }
    else if (e.key === ' ' && card.contains(document.activeElement) && !document.activeElement.closest('button:not(.tour-pp)')) { e.preventDefault(); setPaused(!S.paused); } }, true);
  host.onUser(() => { if (S) stop('user'); });
  host.onLook(() => { if (S && !ownLook) S.userLook = true; });

  // ---------- 語音 ----------
  let utter = null, zhVoice = null;
  const pickVoice = () => { if (!HAS_TTS) return; const vs = speechSynthesis.getVoices(); zhVoice = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh/i.test(v.lang)) || null; };
  if (HAS_TTS) { pickVoice(); speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', pickVoice); }
  function say(text) {
    hush(); if (!voiceOn || !HAS_TTS || !text) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[（(][^）)]*[）)]/g, '')); u.lang = 'zh-TW'; if (zhVoice) u.voice = zhVoice; u.rate = 1;
    u.onend = u.onerror = () => { if (utter === u) utter = null; }; utter = u; speechSynthesis.speak(u);
  }
  function hush() { utter = null; if (HAS_TTS) speechSynthesis.cancel(); }

  // ---------- 播放 ----------
  function resolve(script, base) {   // 每一句的時間與「到這一句為止」的 iso、look、shot
    let t = 0, iso = base.iso, look = base.look, shot = null;
    return script.map(c => { const o = Object.assign({}, c); o.t = c.t != null ? c.t : t; o.dur = c.dur || 4; t = o.t + o.dur;
      if ('iso' in c) iso = c.iso; if (c.look) look = c.look; if (c.shot) shot = c.shot;
      o.R = { iso, look, shot }; return o; });
  }
  function start(script, opts = {}) {
    if (S) stop('restart');
    const base = { cam: host.cam(), iso: host.getIso(), look: host.getLook() };
    const cues = resolve(script, base);
    S = { cues, base, i: -1, el: 0, last: performance.now(), paused: false, hold: 0, total: cues[cues.length - 1].t + cues[cues.length - 1].dur, title: opts.title || '自動講解', raf: 0, userLook: false };
    root.hidden = false; document.body.classList.add('touring'); host.stage.classList.add('touring');
    if (host.narrow()) host.panel(false);
    setPaused(false); enter(0, true); loop();
    setTimeout(() => { if (S) pp.focus({ preventScroll: true }); }, 50);
  }
  function setPaused(p) {
    if (!S) return; S.paused = p; S.last = performance.now();
    pp.innerHTML = p ? ICON.play : ICON.pause; pp.setAttribute('aria-label', p ? '繼續播放' : '暫停'); pp.title = p ? '繼續播放（空白鍵）' : '暫停（空白鍵）';
    root.classList.toggle('paused', p);
    if (HAS_TTS && voiceOn) { if (p) speechSynthesis.pause(); else speechSynthesis.resume(); }
  }
  function jump(i) { if (!S) return; i = Math.max(0, Math.min(S.cues.length - 1, i)); S.el = S.cues[i].t; S.hold = 0; enter(i, true); }
  function leave() {
    const c = S && S.cues[S.i]; if (!c) return;
    if (c.action) try { c.action(api, false); } catch (e) { console.error(e); }
    if (c.hl) host.hl(null);
    if (c.panel && host.narrow()) host.panel(false);
  }
  function enter(i, jumped) {
    leave(); S.i = i; const c = S.cues[i], R = c.R;
    if (R.look && R.look !== host.getLook() && !S.userLook) { ownLook = true; host.setLook(R.look); ownLook = false; }
    if (String(R.iso) !== String(host.getIso())) host.setIso(R.iso);
    if (c.shot || (jumped && R.shot)) host.fly(R.shot, c.fly || 1600);
    if (c.hl) host.hl(c.hl);
    if (c.panel && host.narrow()) host.panel(true);
    if (c.action) try { c.action(api, true); } catch (e) { console.error(e); }
    subEl.textContent = c.sub || ''; kEl.textContent = `${S.title}・${i + 1}/${S.cues.length}`;
    say(c.sub); place(); host.markDirty();
  }
  function loop() {
    if (!S) return;
    S.raf = requestAnimationFrame(loop);
    if (!host.valid()) { stop('section'); return; }
    const now = performance.now(), dt = Math.min(0.6, (now - S.last) / 1000); S.last = now;
    if (!S.paused) {
      const c = S.cues[S.i], end = c.t + c.dur;
      if (S.el + dt >= end && utter && voiceOn && S.hold < 8) S.hold += dt;   // 語音還沒念完：停在這一句
      else S.el += dt;
      if (S.el >= S.total) { stop('end'); return; }
      if (S.el >= end) { S.hold = 0; let j = S.i; while (j + 1 < S.cues.length && S.el >= S.cues[j + 1].t) j++; if (j !== S.i) enter(j, false); }
    }
    bar.style.transform = `scaleX(${Math.min(1, S.el / S.total)})`;
    place();
  }
  // 字幕框跟著 3D 畫面；圈選框、點選提示每幀重算（畫面縮放、鏡頭移動）
  function place() {
    if (!S) return;
    const r = host.stage.getBoundingClientRect();
    Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const c = S.cues[S.i];
    let el = null; if (c && c.ui) for (const s of c.ui.split('|')) { const e = document.querySelector(s.trim()); if (e && e.getClientRects().length) { const b = e.getBoundingClientRect(); if (b.width && b.height) { el = e; break; } } }
    spot.hidden = !el;
    if (el) { const b = el.getBoundingClientRect(), p = 5, x = Math.max(2, b.left - p), y = Math.max(2, b.top - p);
      Object.assign(spot.style, { left: x + 'px', top: y + 'px', width: Math.min(innerWidth - 2, b.right + p) - x + 'px', height: Math.min(innerHeight - 2, b.bottom + p) - y + 'px' }); }
    const q = c && c.pt ? host.project(c.pt) : null;
    pt.hidden = !(q && q.ok);
    if (q && q.ok) { pt.style.left = q.x + 'px'; pt.style.top = q.y + 'px'; }
  }
  function stop(why) {
    if (!S) return;
    const s = S; leave(); cancelAnimationFrame(s.raf); hush(); S = null;
    root.hidden = true; spot.hidden = true; pt.hidden = true; document.body.classList.remove('touring'); host.stage.classList.remove('touring');
    if (!s.userLook && s.base.look !== host.getLook()) { ownLook = true; host.setLook(s.base.look); ownLook = false; }
    if (why !== 'section') {
      if (String(s.base.iso) !== String(host.getIso())) host.setIso(s.base.iso);
      if (why !== 'user') host.camTo(s.base.cam, 1200);
      host.panel(true);
    }
    host.markDirty();
    if (api.onStop) api.onStop(why);
  }
  const api = { start, stop, get playing() { return !!S && !S.paused; }, get active() { return !!S }, get cue() { return S ? S.i : -1; }, jump, setPaused, host,
    q: s => document.querySelector(s), narrow: () => host.narrow(), onStop: null };
  return api;
}
