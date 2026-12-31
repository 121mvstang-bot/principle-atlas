// 原理圖鑑｜無人機頁：說明欄開關與分頁
'use strict';
// ---- 說明欄 ----
const info = document.getElementById('info');
const panelEl = document.getElementById('panel');
const defaultInfo = info.innerHTML;
function mapButtons(current) {
  const order = ['M3', 'M1', 'M2', 'M4']; // 左前 右前 / 左後 右後
  return order.map(id => {
    const m = MOTORS[id];
    return `<button type="button" data-m="${id}" aria-current="${id === current}"><b>${id}</b> ${m.pos}<br><span class="dir ${m.dir}">${m.dir === 'ccw' ? '↺' : '↻'} ${m.dir.toUpperCase()}</span></button>`;
  }).join('');
}
function bindMap() {
  info.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => select('prop:' + b.dataset.m)));

}
function render_info(id) {
  if (!id) { info.innerHTML = defaultInfo; document.getElementById('motor-map').innerHTML = mapButtons(null); bindMap(); return; }
  const m = MOTORS[id];
  info.innerHTML = `
  <div class="ph">
    <button type="button" class="panel-close" id="back" aria-label="關閉說明欄">×</button>
    <div class="eyebrow">2 螺旋槳 · ${id}</div>
    <h2>${m.pos}螺旋槳</h2>
    <p class="sub"><span class="dir ${m.dir}">${m.dir === 'ccw' ? '↺' : '↻'} ${DIR_TXT[m.dir]}</span></p>
    <div class="spec-line">規格 <span class="code" id="v-code">8038</span></div>
    <button type="button" class="topic-link" data-topic="prop" data-id="${id}">深入原理 <b>${PART_TOPIC.prop[1]}</b> →</button>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" data-tab="spec">規格</button><button type="button" role="tab" data-tab="thrust">推力</button><button type="button" role="tab" data-tab="power">消耗功率</button><button type="button" role="tab" data-tab="dir">轉向</button>
    </div>
  </div>
  <div class="pages">
    <section class="page" data-page="spec">
      <div class="ctl"><label for="s-D">槳徑 D</label><output id="v-D"></output>
        <input type="range" id="s-D" min="5" max="10" step="0.1"></div>
      <div class="ctl"><label for="s-P">螺距 P</label><output id="v-P"></output>
        <input type="range" id="s-P" min="2" max="6" step="0.1"></div>
      <div class="ctl viz-row"><label>葉片數 B</label><span></span>
        <div class="seg seg4" role="group" aria-label="葉片數" id="s-B">
          <button type="button" data-b="2">2 葉</button><button type="button" data-b="3">3 葉</button><button type="button" data-b="4">4 葉</button>
        </div></div>
      <div class="viz"><div id="svg-D"></div><div><p id="note-D"></p><p id="note-B" style="margin-top:8px"></p></div></div>
      <div class="viz"><div id="svg-P"></div><p id="note-P"></p></div>
      <button type="button" class="tool-btn" id="prop-reset">回到 8038 兩葉</button>
    </section>

    <section class="page" data-page="thrust">
      <div class="fx">
        <span class="main">T = <span class="term" data-term="#s-P" title="推力係數">C<sub>T</sub></span> · <span class="term" data-term="#s-alt" title="空氣密度">ρ</span> · <span class="term" data-term="#s-rpm" title="轉速">n</span>² · <span class="term" data-term="#s-D" title="直徑">D</span>⁴</span>
        <span class="calc"><span class="eq">=</span> <span id="f-ct"></span> · <span id="f-rho"></span> · <span id="f-n"></span>² · <span id="f-d"></span>⁴ <span class="eq">=</span> <b id="f-T"></b></span>
      </div>
      <table class="gloss">
        <tr><th>T</th><td>推力（thrust，N）：槳把空氣往下推的反作用力。<span class="gv" id="g-T"></span></td></tr>
        <tr><th>C<sub>T</sub></th><td>推力係數（thrust coefficient，無因次）：由<span class="term" data-term="#s-P" title="到規格調整">螺距比</span>、<span class="term" data-term="#s-B" title="到規格調整">葉片數</span>、翼型決定。<span class="gv" id="g-ct"></span></td></tr>
        <tr><th>ρ</th><td>空氣密度（air density，kg/m³）：隨<span class="term" data-term="#s-alt" title="調整海拔">海拔</span>與氣溫升高而降低。<span class="gv" id="g-rho"></span></td></tr>
        <tr><th>n</th><td>轉速（rotational speed，rev/s）。<span class="gv" id="g-n"></span></td></tr>
        <tr><th>D</th><td><span class="term" data-term="#s-D" title="到規格調整">槳徑</span>（diameter，m）。<span class="gv" id="g-d"></span></td></tr>
      </table>
      <div class="ctl"><label for="s-rpm">轉速</label><output id="v-rpm"></output>
        <input type="range" id="s-rpm" min="0" max="30000" step="100"></div>
      <div class="ctl"><label for="s-alt">海拔</label><output id="v-alt"></output>
        <input type="range" id="s-alt" min="0" max="3500" step="50"></div>
      <div class="ctl"><label for="s-mass">全機重量</label><output id="v-mass"></output>
        <input type="range" id="s-mass" min="500" max="3500" step="50"></div>
      ${resBox([['r-T', '單顆推力'], ['r-T4', '四顆總推力'], ['r-twr', '推重比（此轉速）'], ['r-hover', '懸停所需轉速'], ['r-tmax', '滿油門總推力（瞬間）'], ['r-t40', `電池 ${BAT().Icont} A 上限總推力`], ['r-uh', '懸停油門（佔空比）']])}
      <canvas id="curve" aria-label="推力對轉速曲線"></canvas>
    </section>

    <section class="page" data-page="power">
      <div class="fx">
        <span class="main">P = <span class="term" data-term="#s-P" title="功率係數">C<sub>P</sub></span> · ρ · <span class="term" data-term="#s-rpm">n</span>³ · <span class="term" data-term="#s-D">D</span>⁵</span>
        <span class="calc"><span class="eq">=</span> <span id="f-cp"></span> · <span id="f-rho2"></span> · <span id="f-n2"></span>³ · <span id="f-d2"></span>⁵ <span class="eq">=</span> <b id="f-P"></b></span>
      </div>
      <table class="gloss">
        <tr><th>P</th><td>消耗功率（shaft power，W）：馬達須輸出的機械功率；P ∝ n³，T ∝ n²。</td></tr>
        <tr><th>C<sub>P</sub></th><td>功率係數（power coefficient，無因次）：隨<span class="term" data-term="#s-P" title="到規格調整">螺距</span>與<span class="term" data-term="#s-B" title="到規格調整">葉片數</span>增加而增大。<span class="gv" id="g-cp"></span></td></tr>
        <tr><th>ρ</th><td>空氣密度（air density，kg/m³）：隨<span class="term" data-term="#s-alt" title="到推力調整海拔">海拔</span>與氣溫升高而降低。<span class="gv" id="g-rho2"></span></td></tr>
        <tr><th>n</th><td>轉速（rotational speed，rev/s）。<span class="gv" id="g-n2"></span></td></tr>
        <tr><th>D</th><td><span class="term" data-term="#s-D" title="到規格調整">槳徑</span>（diameter，m）。<span class="gv" id="g-d2"></span></td></tr>
      </table>
      <div class="ctl"><label for="s-cells">電池</label><output id="v-cells"></output>
        <input type="range" id="s-cells" min="3" max="6" step="1"></div>
      <div class="ctl"><label for="s-mah">電池容量</label><output id="v-mah"></output>
        <input type="range" id="s-mah" min="1000" max="10000" step="100"></div>
      <canvas id="cv-ptime" class="bar-cv" style="height:150px" aria-label="電池節數、容量與懸停時間"></canvas>
      <div class="legend-row"><span style="--c:var(--ink)">目前節數</span><span style="--c:#c3cad3">其他節數</span><span style="--c:#ff7a1a">目前容量</span></div>
      ${resBox([['r-tip', '槳尖速度'], ['r-eff', '功率負載（g/W）'], ['r-ph', '懸停總耗電'], ['r-time', '估計懸停時間'], ['r-rpmmax', '滿油門轉速・相電流']])}
      <details class="small"><summary>假設</summary>
        <p>C<sub>T</sub> ≈ (0.0176 + 0.17·P/D) × (B/2)<sup>0.6</sup>，C<sub>P</sub> ≈ (0.019 + 0.06·P/D) × (B/2)<sup>0.8</sup>（估計值）：8×3.8 雙葉時 C<sub>T</sub> 0.098、C<sub>P</sub> 0.047、FM 0.52，與第 2 節葉素動量模型一致；小型槳實測 FM 常見 0.5–0.6，APC 廠商理論值（C<sub>T</sub> 0.137）一般偏高。</p>
        <p>滿油門由馬達與槳的平衡點求出：V<sub>t</sub> = I·R + n/K<sub>V</sub>，K<sub>t</sub>(I − I<sub>0</sub>) = 槳的阻力矩；四顆共用電池，端電壓 V<sub>t</sub> = 標稱 − 4I·R<sub>電池</sub>（每芯 6 mΩ，估計值）。R 含馬達線阻 58 mΩ（EMAX 原廠）與電變、導線、接頭 85 mΩ。85 mΩ 是以 Hobbywing 2807 1300KV 6S 實測推力校正的等效值，也吸收了模型沒算到的損耗（如馬達鐵損），不等於電變本身的電阻；電變本身的損耗見第 4 節第 8 步。若不計電池壓降，滿油門推力會高估約 1.5 倍。滿油門時電池電流約 134 A，超過連續上限 99 A，每芯掉到約 2.9 V，只能瞬間出現；評估設計時請看「電池 99 A 上限總推力」：把佔空比壓低，讓電池電流不超過 99 A 時的推力。</p>
        <p>懸停電功率 = 四顆 I·(n/K<sub>V</sub> + I·R)，不計電變開關損耗與機上電子設備。電池標稱 3.7 V/芯（整組 22.2 V），用 80% 容量。槳尖超過 60% 音速標紅。全機重量預設 1195 g（含電池，由材料清單相加，估計值）。</p>
      </details>
    </section>

    <section class="page" data-page="dir">
      <div class="map-cap">▲ 機頭</div>
      <div class="dirs" id="dirs">${dirButtons(id)}</div>
      <button type="button" class="tool-btn" id="dir-reset" style="margin-top:6px">恢復標準</button>
    </section>
  </div>`;
  bindMap(); bindProp(); bindDirs(id); bindTabs('prop');
}
const activeTabs = {};
let tabPart = 'prop';
const refreshPart = (t = activeTabs[tabPart]) => ({ prop: () => (t === 'thrust' || t === 'power') && updateProp(), motor: () => updateMotor(), esc: () => updateEsc(), battery: () => updateBattery(), fc: () => updateFC(), gps: () => updateGPS(), rx: () => updateRX(), telem: () => updateTelem(), frame: () => updateFrame(), pm: () => updatePM(), intro: () => { updateIntro(); introPose(); } }[tabPart] || (() => {}))();
function showTab(t) {
  if (moveDemo && !(tabPart === 'intro' && t === 'move')) { moveDemo = null; showPose(); craft.position.x = craftBase.x + sim.x; craft.position.z = craftBase.z + sim.z; }   // 離開「移動方式」時停止示範，其他分頁才能動模型
  activeTabs[tabPart] = t;
  info.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  info.querySelectorAll('.page').forEach(p => p.hidden = p.dataset.page !== t);
  info.scrollTop = 0;
  refreshPart(t);
}
function bindTabs(part) {
  tabPart = part;
  info.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  const first = info.querySelector('[data-tab]').dataset.tab;
  const want = activeTabs[part];
  showTab(want && info.querySelector(`[data-tab="${want}"]`) ? want : first);
  if (part === 'motor') updateMotor(); if (part === 'esc') updateEsc(); if (part === 'battery') updateBattery(); if (part === 'fc') updateFC(); if (part === 'gps') updateGPS(); if (part === 'rx') updateRX(); if (part === 'telem') updateTelem(); if (part === 'frame') updateFrame(); if (part === 'pm') updatePM();
  advPages(); if (window.DEXP) DEXP.apply();   // 說明欄 v3（explain-drone.js）
}
// 12/11：說明欄的滑桿多半只改數字（例：KV、電池節數、C 數、線阻）；調整時讓 3D 上被選取的零件亮一下，看得出調的是哪一個零件
let pulseRaf = 0;
info.addEventListener('input', e => {
  if (!e.target.matches('input[type=range]') || !selected) return;
  const part = partOfKey(selected), g = part === 'prop' ? props[idOfKey(selected)] : partGroups[selected]; if (!g || !g.mats) return;
  const c0 = new THREE.Color(PROP_SEL), hi = new THREE.Color('#ffffff'), t0 = performance.now(), key = selected;
  cancelAnimationFrame(pulseRaf);
  const step = () => { const k = Math.max(0, 1 - (performance.now() - t0) / 500);
    if (selected !== key) { paint(); return; }
    g.mats.forEach(m => m.color.copy(c0).lerp(hi, 0.7 * k)); markDirty();
    if (k > 0) pulseRaf = requestAnimationFrame(step); else paint(); };
  step();
});
// 12/11：同各原理頁與陸上動力頁（js/core/prereq.js ADV.layer）：公式（.fx）、有公式時的符號表、結果卡下的公式小字不留在正文，
// 收進每個分頁底部的「進階」框（計算方式清單標出是哪一個數字的算法）。數值仍由各 update 依 id 即時更新。
function advPages() {
  if (!window.ADV || !window.ADV.box) return;
  const RX = window.ADV.FORMULA || /[=·×÷√²³∫Σπ∠∝]|\^|<sub>|<sup>| \/ /;
  info.querySelectorAll('section.page').forEach(pg => {
    if (pg.querySelector(':scope > details.adv')) return;
    const how = [];
    pg.querySelectorAll('.res .how').forEach(h => { if (!RX.test(h.innerHTML)) return; const lab = h.parentElement.querySelector('span'); how.push(`<li><b>${lab ? lab.textContent : ''}</b>：${h.innerHTML}</li>`); h.remove(); });
    // 會被 update 整段重寫的公式容器（例：#fx-sig、#busFx）整個搬，才不會重寫後又回到正文
    const fx = [...pg.querySelectorAll('.fx')].filter(e => !e.closest('details')).map(e => { const p = e.parentElement; return p && p !== pg && p.id && p.children.length === 1 ? p : e; });
    const gl = fx.length ? [...pg.querySelectorAll('table.gloss')].filter(e => !e.closest('details')) : [];
    if (!how.length && !fx.length) return;
    const parts = []; if (how.length) parts.push('計算方式'); if (fx.length) parts.push('公式'); if (gl.length) parts.push('符號表');
    const tmp = document.createElement('div'); tmp.innerHTML = window.ADV.box('', '進階：' + parts.join('、')); const det = tmp.firstElementChild, inn = det.querySelector('.adv-in');
    [...fx, ...gl].forEach(e => inn.appendChild(e));
    if (how.length) inn.insertAdjacentHTML('beforeend', `<div class="adv-how"><div class="adv-h">計算方式</div><ul class="simple small">${how.join('')}</ul></div>`);
    const at = pg.querySelector(':scope > details'); if (at) pg.insertBefore(det, at); else pg.appendChild(det);
  });
}
function dirButtons(cur) {
  return ['M3', 'M1', 'M2', 'M4'].map(k => { const m = MOTORS[k];
    return `<button type="button" data-dir="${k}" class="${m.dir !== m.std ? 'off' : ''} ${k === cur ? 'cur' : ''}"><span><b>${k}</b> ${m.pos}</span><span class="dir ${m.dir}">${m.dir === 'ccw' ? '↺ CCW' : '↻ CW'}</span></button>`; }).join('');
}
function bindDirs(cur) {
  const box = info.querySelector('#dirs'); if (!box) return;
  const redraw = () => { box.innerHTML = dirButtons(selId()); bind(); const s = info.querySelector('.sub'); const m = MOTORS[selId()];
    if (s) s.innerHTML = `<span class="dir ${m.dir}">${m.dir === 'ccw' ? '↺' : '↻'} ${DIR_TXT[m.dir]}</span>`; };
  const bind = () => box.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => {
    const m = MOTORS[b.dataset.dir]; m.dir = m.dir === 'ccw' ? 'cw' : 'ccw'; redraw(); }));
  bind();
  info.querySelector('#dir-reset').addEventListener('click', () => { Object.values(MOTORS).forEach(m => m.dir = m.std); redraw(); });
}
const hero = document.getElementById('viewer-section');
function openPanel(id) {
  hideTip();
  hero.classList.add('open'); panelEl.hidden = false;
  select(id);
}
info.addEventListener('click', e => { if (e.target.closest('#back')) closePanel(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !panelEl.hidden) closePanel(); });
function closePanel() {
  hero.classList.remove('open'); panelEl.hidden = true; poseDemo = null; showPose();
  selected = null; paint();
}
function select(key) {
  if (!key) { closePanel(); return; }
  if (!key.includes(':')) key = 'prop:' + key;
  if (key === 'gimbal:main') key = 'cam:main';   // 舊網址
  if (/^(prop|motor|esc):/.test(key) && !MOTORS[idOfKey(key)]) key = 'intro:main';   // 網址打錯：回到簡介，不要空白
  if (key !== 'intro:main' && poseDemo) { poseDemo = null; showPose(); }
  selected = key; paint();
  const part = partOfKey(key), id = idOfKey(key);
  if (part === 'prop') { render_info(id); if (!sim.armed) props[id].burst = 1.6; }
  else if (part === 'motor') renderMotor(id);
  else if (part === 'esc') renderEsc(id);
  else if (part === 'battery') renderBattery();
  else if (part === 'fc') renderFC();
  else if (part === 'gps') renderGPS();
  else if (part === 'rx') renderRX();
  else if (part === 'telem') renderTelem();
  else if (part === 'frame') renderFrame();
  else if (part === 'pm') renderPM();
  else if (part === 'intro') renderIntro();
  else if (window.PAYLOAD_RENDER && PAYLOAD_RENDER[part]) PAYLOAD_RENDER[part]();
}

