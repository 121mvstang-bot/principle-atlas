// 原理圖鑑｜首頁：上方精選主題（即時 3D 封面，進站隨機、定時自動輪換，圓點可手動切換）＋下方主題一覽（卡片格、搜尋）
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

  // ── 主題一覽 ──
  const C = window.CONCEPTS;
  const dom = id => (R.DOMAINS.find(d => d.id === id) || {}).name || '';
  const princOf = id => [...(C ? C.list.filter(c => c.出現處.some(o => o.topic === id)).map(c => c.name + ' ' + c.en) : []), ...((R.get(id) || {}).own || []).map(o => o[0])].join(' ');
  const hay = t => [t.name, t.en, t.blurb, t.keys, princOf(t.id), dom(t.domain)].join(' ').toLowerCase();
  const match = (txt, q) => !q || q.split(/\s+/).every(w => txt.includes(w));
  function card(t) {
    const ok = t.status === 'ok', tag = ok ? 'a' : 'div';
    const thumb = t.thumb ? `<img src="${esc(t.thumb)}" alt="" loading="lazy">` : `<span class="hx-en">${esc(t.en)}</span>`;
    const blurb = ok || !/^［/.test(t.blurb) ? t.blurb : '';   // 規劃中、還沒寫介紹的不顯示佔位字
    return `<${tag} class="hx-card${ok ? '' : ' plan'}"${ok ? ` href="${esc(t.hash)}"` : ` role="button" tabindex="0" aria-disabled="true" data-plan="${esc(t.name)}" title="尚未開放"`}>
      <div class="hx-th">${thumb}</div>
      <div class="hx-cb"><span class="hx-dom">${esc(dom(t.domain))}</span><div class="hx-ct"><b>${esc(t.name)}</b><span class="hx-st${ok ? ' ok' : ''}">${ok ? '可用' : '規劃中'}</span></div>
      ${blurb ? `<p>${esc(blurb)}</p>` : ''}${t.meta ? `<span class="hx-meta">${esc(t.meta)}</span>` : ''}</div></${tag}>`;
  }
  const order = R.DOMAINS.map(d => d.id);
  function render(q) {
    q = (q || '').trim().toLowerCase();
    const ts = R.TOPICS.filter(t => match(hay(t), q))
      .sort((a, b) => (a.status === 'ok' ? 0 : 1) - (b.status === 'ok' ? 0 : 1) || order.indexOf(a.domain) - order.indexOf(b.domain));   // 可用的排前面，再依領域
    $('hx-groups').innerHTML = `<div class="hx-grid">${ts.map(card).join('')}</div>`;
    $('hx-empty').hidden = ts.length > 0;
  }
  // 規劃中的卡片：點了顯示「尚未開放」（router.js 的 SITE_TOAST）
  const planMsg = e => { const c = e.target.closest('[data-plan]'); if (!c) return; if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault();
    const msg = `「${c.dataset.plan}」尚未開放，目前在規劃中。`; if (window.SITE_TOAST) window.SITE_TOAST(msg); };
  $('hx-groups').addEventListener('click', planMsg); $('hx-groups').addEventListener('keydown', planMsg);
  const qi = $('hx-q');
  if (qi) qi.addEventListener('input', () => render(qi.value));
  if ($('hx-groups')) render('');
})();
