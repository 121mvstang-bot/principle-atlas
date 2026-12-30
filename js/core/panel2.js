// 原理圖鑑｜說明欄 v2（全站共用，規格見 docs/PANEL.md）
// PANEL.dress(info, { layer, concept | goto, title, steps: [名稱…], k, go(k), prev, next }) 在各頁畫好說明欄之後呼叫：
//   上：層級列（系統｜元件｜原理，目前這層反白）→ 標題 → 內文 → 操作 → 結果 → 一個「更多」（分頁：計算、規格、來源）
//   下（固定）：上一步、進度段、下一步。整欄只有這一組換步按鈕
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const REG = () => window.TOPIC_REG, C = () => window.CONCEPTS;
  const viewName = c => REG().VIEWS[c.page.split(':')[0]].name;
  const uniq = (a, key) => { const s = new Set(); return a.filter(x => !s.has(key(x)) && s.add(key(x))); };

  // 三層各有哪些頁和目前內容相關：{ 1: [{ goto, t }], 2: […], 3: […] }
  function related({ layer, concept, goto }) {
    const out = { 1: [], 2: [], 3: [] }, all = C().list;
    const cs = concept ? [].concat(concept).map(C().get).filter(Boolean) : all.filter(c => c.出現處.some(o => o.goto === goto));
    const place = o => ({ goto: o.goto, t: `${C().topicName(o.topic)} ${o.num}` }), page = c => ({ goto: c.page, t: viewName(c) });
    if (layer !== 1) out[1] = cs.flatMap(c => window.LINK.places(c.id)).filter(o => (REG().get(o.topic) || {}).layer === 1).map(place);
    else out[1] = cs.flatMap(c => c.出現處).filter(o => o.goto !== goto && /^(machinery|car):/.test(o.goto) && o.goto.split(':')[0] !== goto.split(':')[0]).map(o => ({ ...place(o), other: 1 }));
    if (layer !== 2) out[2] = (layer === 1 ? cs.filter(c => c.layer === 2) : all.filter(c => c.layer === 2 && (c.theory || []).some(t => cs.some(x => x.id === t)))).filter(c => c.page).map(page);
    if (layer !== 3) out[3] = [...cs.filter(c => c.layer === 3), ...cs.flatMap(c => c.theory || []).map(C().get)].filter(c => c && c.page).map(page);
    for (const n of [1, 2, 3]) out[n] = uniq(out[n], x => x.t);
    return out;
  }
  function ladder(o) {
    const R = related(o), cell = n => { const name = REG().layer(n).name, L = R[n].filter(x => !x.other);
      if (n === o.layer) return `<span class="p2-l on"><i>${name}</i>${esc(o.here)}</span>`;
      if (!L.length) return `<span class="p2-l none"><i>${name}</i>—</span>`;
      if (L.length === 1) return `<a class="p2-l" href="#${L[0].goto.split(':')[0]}" data-goto="${esc(L[0].goto)}"><i>${name}</i>${esc(L[0].t)}</a>`;
      return `<details class="p2-l"><summary><i>${name}</i>${esc(L[0].t)}<em>+${L.length - 1}</em></summary><div class="p2-pop">${L.map(x => `<a href="#${x.goto.split(':')[0]}" data-goto="${esc(x.goto)}">${esc(x.t)}</a>`).join('')}</div></details>`; };
    return `<nav class="p2-lad" aria-label="同一主題的三層">${[1, 2, 3].map(cell).join('')}</nav>`;
  }

  // 「更多」：把補充、進階、來源併成一個收合區，裡面分頁
  let moreOpen = false, moreTab = '';
  function more(body) {
    const T = [['計算', [...body.querySelectorAll(':scope > details.adv')]], ['補充', [...body.querySelectorAll(':scope > details.more-notes')]], ['來源', [...body.querySelectorAll(':scope > details.more-src, :scope > .en-src')]]]
      .map(([t, ds]) => [t, ds.map(d => { const x = d.querySelector('.adv-in, .more-in') || d; d.remove(); return x; })]).filter(([, a]) => a.length);
    if (!T.length) return;
    const d = document.createElement('details'); d.className = 'p2-more'; d.open = moreOpen; const cur = T.some(([t]) => t === moreTab) ? moreTab : T[0][0];
    d.innerHTML = `<summary>更多<span>${T.map(([t]) => t).join('、')}</span></summary>${T.length > 1 ? `<div class="p2-tabs" role="tablist">${T.map(([t]) => `<button type="button" role="tab" data-mt="${t}" aria-selected="${t === cur}">${t}</button>`).join('')}</div>` : ''}`;
    for (const [t, a] of T) { const p = document.createElement('div'); p.className = 'p2-pane'; p.dataset.pane = t; p.hidden = t !== cur; a.forEach(x => p.appendChild(x)); d.appendChild(p); }
    d.addEventListener('toggle', () => { moreOpen = d.open; });
    d.addEventListener('click', e => { const b = e.target.closest('[data-mt]'); if (!b) return; moreTab = b.dataset.mt; d.querySelectorAll('[data-mt]').forEach(x => x.setAttribute('aria-selected', String(x === b))); d.querySelectorAll('.p2-pane').forEach(p => { p.hidden = p.dataset.pane !== moreTab; }); });
    body.appendChild(d);
  }

  // 進度段：{ t 名稱, n 編號, go, on, gap 前面留空隙 }。曳引機、汽車：同一章的小節各一段，目前這一節展開成它的小步
  const subBar = info => info.querySelector('.es-sub, .trs-sub, .trb-sub'), isOn = b => (b.getAttribute('aria-selected') || b.getAttribute('aria-pressed')) === 'true';
  function segments(info, o) {
    const es = subBar(info), subs = es ? [...es.children] : [], out = [];
    o.steps.forEach((t, i) => { const n = (o.nums || [])[i] || String(i + 1), id = o.sid ? o.sid[i] : i;
      if (i === o.k && subs.length > 1) subs.forEach((b, j) => out.push({ t: b.textContent.replace(/^\d+[.\s]*/, ''), n: j ? String(j + 1) : n, id, on: isOn(b), go: () => { b.click(); foot(info, o); }, gap: !j }));
      else out.push({ t, n, id, on: i === o.k, go: () => o.go(id), gap: !!o.nums }); });
    return out;
  }
  function foot(info, o) {
    const f = info.querySelector(':scope > .p2-foot') || info.appendChild(document.createElement('div')); f.className = 'p2-foot';
    const S = segments(info, o); f.classList.toggle('many', S.length > 5); const k = S.findIndex(s => s.on), pv = S[k - 1] || o.prev, nx = S[k + 1] || o.next;
    f.innerHTML = `<button type="button" class="p2-prev" data-p2="p" ${pv ? '' : 'disabled'} aria-label="上一步${pv ? '：' + esc(pv.t) : ''}">←</button>
      <div class="stepper p2-seg" role="tablist" aria-label="步驟">${S.map((s, i) => `<button type="button" role="tab" data-p2="${i}" data-s="${s.id}" class="${s.gap && i ? 'gap' : ''}" aria-selected="${i === k}" title="${esc(s.t)}" aria-label="${esc(s.n + ' ' + s.t)}"><b>${esc(s.n)}</b></button>`).join('')}</div>
      <button type="button" class="p2-next" data-p2="n" ${nx ? '' : 'disabled'}>${nx ? esc(nx.s || nx.t) + ' →' : '看完了'}</button>`;
    f.onclick = e => { const b = e.target.closest('[data-p2]'); if (!b || b.disabled) return; e.stopPropagation(); const v = b.dataset.p2, t = v === 'p' ? pv : v === 'n' ? nx : S[+v]; if (t) { t.go(); } };
const bar = subBar(info), h4 = info.querySelector('.es-h'), on = bar && [...bar.children].find(isOn);
    if (bar) {   // 第 2 小步起，只留這一小步的內容、結果卡和「更多」；這一節的開場白與正文只在第 1 小步出現
      const body = info.querySelector('.step-body'), later = [...bar.children].findIndex(isOn) > 0;
      for (const e of body.children) if (e.tagName !== 'H3' && !e.contains(bar) && !e.matches('.res, .p2-more')) e.classList.toggle('p2-off', later);
    }
    if (h4) h4.textContent = h4.textContent.replace(/^\d+\.\s*/, ''); else if (on) { let h = info.querySelector('.p2-sub'); if (!h) { h = document.createElement('h4'); h.className = 'es-h p2-sub'; bar.after(h); } }
    const h = info.querySelector('.p2-sub'); if (h && on) h.textContent = on.textContent.replace(/^\d+[.\s]*/, '');
  }

  // o：{ layer, concept 或 goto（層級列用）, here 這一頁的名稱, steps 名稱, k 目前第幾個, go(id), nums 節號, sid 各段的步驟序號, prev／next { t, go } 跨章, chap { list, i, go } }
  function dress(info, o) {
    const body = info.querySelector('.step-body'); if (!body) return; info.classList.add('p2');
    info.querySelectorAll(':scope > .ph, :scope > .step-nav').forEach(e => e.remove());
    body.querySelectorAll('.step-k, .step-kr, .shared-badge, :scope > .lk-row, :scope > .en-next').forEach(e => e.remove());
    body.insertAdjacentHTML('beforebegin', `<div class="ph p2-head">${ladder(o)}${o.chap ? `<details class="p2-chap"><summary>第 ${o.chap.i + 1} 章　${esc(o.chap.list[o.chap.i])}</summary><div class="p2-pop">${o.chap.list.map((t, i) => `<button type="button" data-p2c="${i}" ${i === o.chap.i ? 'aria-current="true"' : ''}>${i + 1}　${esc(t)}</button>`).join('')}</div></details>` : ''}</div>`);
    { const x = info.querySelector(':scope > .panel-close'); if (x) info.querySelector('.p2-head').appendChild(x); }
    if (o.chap) info.querySelector('.p2-chap').onclick = e => { const b = e.target.closest('[data-p2c]'); if (b) { e.stopPropagation(); o.chap.go(+b.dataset.p2c); } };
    more(body); foot(info, o);
    const es = subBar(info); if (es) new MutationObserver((_, m) => { if (info.contains(es)) foot(info, o); else m.disconnect(); }).observe(es, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed'] });
  }
  document.addEventListener('click', e => { document.querySelectorAll('.p2-head details[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
  // 曳引機、汽車：同一章的小節排成一列，上一步／下一步跨章
  function machine(info, model, view, step, subs, prev, next, go, STEPS) { const N = i => window.MACH_CH.numOf(model, i), id = subs.map(s => s[model]);
    dress(info, { layer: 1, goto: `${view}:${step}`, here: `${REG().VIEWS[view].name} ${N(step)}`, steps: id.map(i => STEPS[i].t), nums: id.map(N), sid: id, k: id.indexOf(step), go,
      prev: prev != null && { t: STEPS[prev].t, go: () => go(prev) }, next: next != null && { t: STEPS[next].t, s: STEPS[next].s, go: () => go(next) } }); }
  window.PANEL = { dress, machine, related, more };
})();
