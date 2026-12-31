// 原理圖鑑｜首頁：上方精選主題（即時 3D 封面，進站隨機、定時自動輪換，圓點可手動切換）＋下方主題一覽（三層、搜尋）
// 資料：js/data/topics.js（主題）；搜尋另外比對 js/core/concepts.js 的共用原理與各主題的 own 原理
(() => {
  const R = window.TOPIC_REG; if (!R) return;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const img = $('heroDrone'); if (img) img.src = window.HERO_DRONE || '';

  // ── 精選主題：一次只顯示一個 3D 封面（隱藏的封面不繪製，省 GPU）；進站隨機一個，之後每 ROT 秒自動換下一個 ──
  // 滑鼠停在封面上、分頁不在前景、或系統設定「減少動態效果」時不自動換
  const ROT = 12;
  const secs = [...document.querySelectorAll('.hsec[data-topic]')];
  const feats = R.TOPICS.filter(t => t.feat && secs.some(s => s.dataset.topic === t.feat));
  const ids = feats.map(t => t.feat), dots = $('hx-dots');
  let cur = null, timer = null, hover = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(id) {
    cur = id;
    secs.forEach(s => { const on = s.dataset.topic === id; s.hidden = !on; if (on) { s.classList.remove('hx-in'); void s.offsetWidth; s.classList.add('hx-in'); } });
    if (dots) dots.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === id));
    try { sessionStorage.setItem('lmal.feat', id); } catch (e) {}
    dispatchEvent(new Event('resize'));
  }
  function arm() {
    clearInterval(timer); if (reduce || ids.length < 2) return;
    timer = setInterval(() => { if (hover || document.hidden || document.body.dataset.view !== 'home') return; show(ids[(ids.indexOf(cur) + 1) % ids.length]); }, ROT * 1000);
  }
  if (ids.length) {
    let last = null; try { last = sessionStorage.getItem('lmal.feat'); } catch (e) {}
    const pool = ids.length > 1 ? ids.filter(i => i !== last) : ids;   // 重新整理時不連續出現同一個
    if (dots && ids.length > 1) {
      dots.innerHTML = feats.map(t => `<button type="button" data-t="${t.feat}" aria-label="${esc(t.name)}" title="${esc(t.name)}"></button>`).join('');
      dots.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { show(b.dataset.t); arm(); } });   // 手動切換後重新計時
    }
    show(pool[Math.floor(Math.random() * pool.length)]);
    const feat = document.querySelector('.hx-feat');
    if (feat) { feat.addEventListener('mouseenter', () => { hover = true; }); feat.addEventListener('mouseleave', () => { hover = false; }); }
    arm();
  }
  document.querySelectorAll('[data-next]').forEach(b => b.addEventListener('click', () => { const t = document.querySelector(b.dataset.next); if (t) t.scrollIntoView({ behavior: 'smooth' }); }));

  // ── 主題一覽：依三層分區（系統、元件、理論）；元件區另列各元件的小膠囊（有獨立頁的連到該頁，沒有的連到系統頁那一節） ──
  const C = window.CONCEPTS;
  const dom = id => (R.DOMAINS.find(d => d.id === id) || {}).name || '';
  const princOf = id => [...C.list.filter(c => c.出現處.some(o => o.topic === id) || (c.theory || []).includes(id)).map(c => c.name + ' ' + c.en), ...((R.get(id) || {}).own || []).map(o => o[0])].join(' ');
  const hay = t => [t.name, t.en, t.blurb, t.keys, princOf(t.id), dom(t.domain)].join(' ').toLowerCase();
  const match = (txt, q) => !q || q.split(/\s+/).every(w => txt.includes(w));
  function card(t) {
    const ok = t.status === 'ok', tag = ok ? 'a' : 'div';
    const thumb = t.thumb ? `<img src="${esc(t.thumb)}" alt="" loading="lazy">` : `<span class="hx-en">${esc(t.en)}</span>`;
    return `<${tag} class="hx-card${ok ? '' : ' plan'}"${ok ? ` href="${esc(t.hash)}"` : ` role="button" tabindex="0" aria-disabled="true" data-plan="${esc(t.name)}" title="尚未開放"`}>
      ${ok ? `<div class="hx-th">${thumb}</div>` : ''}
      <div class="hx-cb"><div class="hx-ct"><b>${esc(t.name)}</b>${ok ? (t.meta ? `<span class="hx-meta">${esc(t.meta)}</span>` : '') : '<span class="hx-st">規劃中</span>'}</div>
      ${t.blurb ? `<p>${esc(t.blurb)}</p>` : ''}</div></${tag}>`;
  }
  // 寬卡：一個大標題，底下幾頁各自一個入口；搜尋時只留符合的頁
  function family(F, ts) {
    const L = F.pages.map(([id, n, b]) => ({ t: ts.find(t => t.id === id), n, b })).filter(x => x.t); if (!L.length) return '';
    return `<section class="hx-card hx-fam" aria-labelledby="hx-f-${F.id}"><div class="hx-fh"><b id="hx-f-${F.id}">${esc(F.name)}</b><p>${esc(F.blurb)}</p></div>
      <div class="hx-fl">${L.map(({ t, n, b }) => `<a class="hx-fp" href="${esc(t.hash)}"><div class="hx-th">${t.thumb ? `<img src="${esc(t.thumb)}" alt="" loading="lazy">` : ''}</div><div class="hx-cb"><div class="hx-ct"><b>${esc(n)}</b><span class="hx-meta">${esc(t.meta || '')}</span></div><p>${esc(b)}</p></div></a>`).join('')}</div></section>`;
  }
  const FAM = R.FAMILY || [], inFam = id => FAM.some(F => F.pages.some(p => p[0] === id));
  // 元件膠囊：依所在系統分組
  const comps = q => C.list.filter(c => c.layer === 2 && !(c.page && R.byView(c.page.split(':')[0])) && match([c.name, c.en, ...c.出現處.map(o => C.topicName(o.topic) + ' ' + o.label)].join(' ').toLowerCase(), q));
  const chip = c => { const o = c.出現處[0]; return `<a class="lk" href="#${esc(o.goto.split(':')[0])}" data-goto="${esc(o.goto)}" title="${esc(o.label)}">${esc(c.name)}</a>`; };
  const placeOf = c => [...new Set(c.出現處.map(o => C.topicName(o.topic)))].join('、');
  const groupsOf = cs => [...new Set(cs.map(placeOf))].map(p => `<div><h4>${esc(p)}</h4><div class="lk-row">${cs.filter(c => placeOf(c) === p).map(chip).join('')}</div></div>`).join('');
  function render(q) {
    q = (q || '').trim().toLowerCase();
    const ts = R.TOPICS.filter(t => match(hay(t), q)), cs = comps(q);
    $('hx-groups').innerHTML = R.LAYERS.map(L => {
      const cards = ts.filter(t => t.layer === L.id), ok = cards.filter(t => t.status === 'ok'), plan = cards.filter(t => t.status !== 'ok'), pills = L.id === 2 ? cs : [];
      if (!cards.length && !pills.length) return '';
      return `<section class="hx-layer" id="layer-${L.id}"><div class="hx-lh"><h3>${L.name}</h3><span>${L.desc}</span></div>
        <div class="hx-lb"><div class="hx-grid">${ok.filter(t => !inFam(t.id)).map(card).join('')}${L.id === 1 ? FAM.map(F => family(F, ok)).join('') : ''}${pills.length ? `<div class="hx-comps">${groupsOf(pills)}</div>` : ''}</div>${plan.length ? `<div class="hx-plans">${plan.map(card).join('')}</div>` : ''}</div></section>`; }).join('');
    $('hx-empty').hidden = ts.length + cs.length > 0;
  }
  // 規劃中的卡片：點了顯示「尚未開放」（router.js 的 SITE_TOAST）
  const planMsg = e => { const c = e.target.closest('[data-plan]'); if (!c) return; if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault();
    const msg = `「${c.dataset.plan}」尚未開放，目前在規劃中。`; if (window.SITE_TOAST) window.SITE_TOAST(msg); };
  $('hx-groups').addEventListener('click', planMsg); $('hx-groups').addEventListener('keydown', planMsg);
  const qi = $('hx-q');
  if (qi) qi.addEventListener('input', () => render(qi.value));
  if ($('hx-groups')) render('');
})();
