// 原理圖鑑｜頁面之間的連結（全站共用）
//   LINK.go(網址, payload)／LINK.take(網址)：跳到另一頁並帶參數；目的頁在 hashchange 時用 take() 取走（只取一次）
//   data-goto="網址:步驟"：任何元素加上就能跳轉（曳引機 machinery:7、理論 torque:2…）
//   data-goto="drone:battery-main"：打開無人機頁的某個零件
//   LINK.pills([id…])：連到元件頁、理論頁的小膠囊；LINK.usedIn(id)：「出現在」一列（元件頁、理論頁放在正文後）。id 見 js/core/concepts.js
//   返回：跨頁跳轉會記住來處，目的頁標題上方出現「← 回到曳引機 3.2」（router.js 的麵包屑列）
(() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const REG = () => window.TOPIC_REG, V = v => REG().VIEWS[v];
  const here = () => (location.hash || '#home').slice(1).split(':')[0];
  const KEY = 'lmal.origin', live = new Set();   // live：這次載入後去過的頁；步驟狀態還在，返回時不必重設
  // 目前這一頁停在哪一步：說明欄節號列的選取項
  const stepHere = () => { const sec = document.querySelector('.view:not([hidden])'), a = sec && [...sec.querySelectorAll(':scope > aside.info')].find(x => !x.hidden && x.offsetParent !== null);
    const on = a && a.querySelector('.stepper [data-s][aria-selected="true"], [data-e][aria-pressed="true"]'); return on ? +(on.dataset.s ?? on.dataset.e) : null; };
  const secOf = (v, step) => { const S = REG().STEPS, C = S[V(v).of || v] || {}; return Object.keys(C).reverse().find(k => k.includes('.') && (C[k] === step || C[k] === v + ':' + step)) || ''; };   // 步驟 → 節號（汽車、油電車）
  const labelOf = (v, step) => { const m = V(v).model, n = m && step != null ? window.MACH_CH.numOf(m, step) : step != null ? secOf(v, step) : ''; return V(v).name + (n ? ' ' + n : ''); };
  const put = (k, o) => { try { sessionStorage.setItem(k, JSON.stringify(o)); } catch (e) {} };
  const LINK = window.LINK = {
    // link = true（data-goto 連結）才記住來處；從目錄、首頁跳轉不需要返回鈕
    go(v, payload, link) {
      const from = here(), T = V(v), F = V(from); try { sessionStorage.removeItem(KEY); } catch (e) {}
      // 無人機整機頁與它的元件頁之間本來就有返回鈕，不重複
      if (link && T && F && (F.of || from) !== (T.of || v) && from !== 'home' && T.parent !== from && F.parent !== v && !(T.parent && T.parent === F.parent)) {
        const s = stepHere(); live.add(from); put(KEY, { to: v, view: from, step: s, label: labelOf(from, s) });
      }
      put('link:' + v, payload || {});
      if (location.hash === '#' + v) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = v;
    },
    take(v) {
      try { const s = sessionStorage.getItem('link:' + v); if (s) { sessionStorage.removeItem('link:' + v); return JSON.parse(s); } } catch (e) {}
      return null;
    },
    // 固定序號 → 現在的 [網址, 步驟]（對照表在 js/data/topics.js 的 STEPS）
    // 有章節編號的系統頁也接受節號：machinery:4.2；節號不存在就到第一節
    at(str) { let [v, st] = str.split(':'); const m = V(v) && V(v).model; if (m && /^\d+\.\d+$/.test(st || '') && window.MACH_CH) { let k = 0; while (k < 60 && window.MACH_CH.numOf(m, k) !== st) k++; st = String(k < 60 ? k : (window.MACH_CH.MOVED[m] || {})[st] ?? 0); }
      const M = REG().STEPS[v], t = M && st !== undefined ? M[st] : undefined; return typeof t === 'string' ? t.split(':') : [v, t === undefined ? st : String(t)]; },
    goto(str) { const [v, st] = LINK.at(str); if (v === 'intro') LINK.go('drone', { open: 'intro:main', tab: st || undefined }, true); else if (v === 'drone' && st) LINK.go('drone', { open: st.replace('-', ':') }, true); else LINK.go(v, { step: +st || 0 }, true); },
    origin(v) { try { const o = JSON.parse(sessionStorage.getItem(KEY)); return o && o.to === v && V(o.view) ? o : null; } catch (e) { return null; } },
    back() { const o = LINK.origin(here()); if (!o) return; try { sessionStorage.removeItem(KEY); } catch (e) {}
      if (!live.has(o.view) && o.step != null) put('link:' + o.view, { step: o.step }); location.hash = o.view; },
    a: (goto, html, title = '') => `<a class="lk" href="#${esc(goto.split(':')[0])}" data-goto="${esc(goto)}"${title ? ` title="${esc(title)}"` : ''}>${html}</a>`,
    // 膠囊：前面小字是層級（元件／理論）；沒有獨立頁的條目不產生
    pill(id) { const c = window.CONCEPTS.get(id); return c && c.page ? LINK.a(c.page, `<i>${REG().layer(c.layer).name}</i>${esc(V(c.page.split(':')[0]).name)}`, c.name) : c && (c.layer === 3 || c.plan) ? `<span class="lk plan" title="規劃中"><i>${REG().layer(c.layer).name}</i>${esc(c.name)}</span>` : ''; },
    pills(ids) { const h = ids.map(LINK.pill).filter(Boolean).join(''); return h ? `<div class="lk-row">${h}</div>` : ''; },
    // 用到這個元件或理論的系統小節（理論：包含用到它的元件的出現處）
    places(id) { const C = window.CONCEPTS, c = C.get(id); if (!c) return []; const seen = new Set(), out = [];
      for (const x of [c, ...C.list.filter(x => (x.theory || []).includes(id))]) for (const o of x.出現處) if (!seen.has(o.goto)) { seen.add(o.goto); out.push({ ...o, name: o.short || x.name }); }
      const T = REG().TOPICS.map(t => t.id); return out.sort((a, b) => T.indexOf(a.topic) - T.indexOf(b.topic) || a.num.localeCompare(b.num, undefined, { numeric: true })); },
    usedIn(id) { const h = LINK.places(id).map(o => LINK.a(o.goto, `<i>${esc(window.CONCEPTS.topicName(o.topic))} ${esc(o.num)}</i>${esc(o.name)}`, o.label)).join('');
      return h ? `<div class="lk-row"><span class="lk-t">出現在</span>${h}</div>` : ''; },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-back]'); if (b) { e.preventDefault(); LINK.back(); return; }
    const g = e.target.closest('[data-goto]'); if (g) { e.preventDefault(); LINK.goto(g.dataset.goto); }
  });
})();
