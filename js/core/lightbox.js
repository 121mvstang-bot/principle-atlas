// 原理圖鑑｜實物照片放大檢視：點 [data-photo] 開啟，背景變暗並模糊，下方顯示說明與來源。
// 若該照片屬於某個圖庫（window.PHOTO_SETS），就瀏覽整組；否則瀏覽同一區塊內的照片。
// 切換：‹ › 按鈕、← → 鍵、手機左右滑、點下方縮圖列；Esc、點背景或 × 關閉。
(() => {
  const P = () => window.PHOTOS || {}, SETS = () => window.PHOTO_SETS || {};
  const src = k => `img/photos/${k}.jpg`;
  const setOf = k => { const S = SETS(); if (S[k]) return S[k]; for (const v of Object.values(S)) if (v.includes(k)) return v; return null; };
  // 縮圖（各頁共用）：window.photoThumb(key, 短標題)；屬於圖庫時右下角顯示張數
  window.photoThumb = (k, label) => { const p = P()[k]; if (!p) return ''; const set = setOf(k);
    return `<button type="button" class="ph-thumb" data-photo="${k}" aria-label="放大：${p[0]}"><img src="${src(k)}" alt="${p[0]}" loading="lazy">${set && set.length > 1 ? `<i class="ph-n">${set.length} 張</i>` : ''}<span>${label || p[0]}</span></button>`; };
  window.photoCount = k => { const s = setOf(k); return s ? s.length : 1; };
  const box = document.createElement('div'); box.className = 'lightbox'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<button type="button" class="lb-x" aria-label="關閉">×</button><button type="button" class="lb-nav lb-prev" aria-label="上一張">‹</button><button type="button" class="lb-nav lb-next" aria-label="下一張">›</button>
    <figure class="lb-fig"><div class="lb-img"><img alt=""><span class="lb-count"></span></div><figcaption><b class="lb-t"></b><p class="lb-d"></p><small class="lb-c"></small></figcaption><div class="lb-strip" role="tablist"></div></figure>`;
  document.body.appendChild(box);
  const img = box.querySelector('.lb-img img'), strip = box.querySelector('.lb-strip'); let list = [], i = 0, last = null;
  function show() { const k = list[i], p = P()[k]; if (!p) return; img.src = src(k); img.alt = p[0];
    box.querySelector('.lb-t').textContent = p[0]; box.querySelector('.lb-d').textContent = p[1];
    const lic = p[3] === '公有領域' ? '公有領域' : p[3] === 'CC0' ? '<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0</a>' : `<a href="https://creativecommons.org/licenses/${p[3].replace(/^CC /, '').split(' ')[0].toLowerCase()}/${p[3].split(' ')[1]}/" target="_blank" rel="noopener">${p[3]}</a>`;
    box.querySelector('.lb-c').innerHTML = p[4] ? `照片：${p[2]} · ${lic} · <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p[4])}" target="_blank" rel="noopener">Wikimedia Commons</a>`
      : `照片：${p[2]}`;   // 本站拍攝（曳引機教具，js/data/mach-parts.js）：沒有 Commons 檔名
    const many = list.length > 1; box.querySelectorAll('.lb-nav').forEach(b => b.hidden = !many); strip.hidden = !many;
    box.querySelector('.lb-count').textContent = many ? `${i + 1} / ${list.length}` : '';
    strip.querySelectorAll('button').forEach((b, j) => { b.setAttribute('aria-selected', j === i); if (j === i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    // 預先載入前後一張
    [i - 1, i + 1].forEach(j => { const kk = list[(j + list.length) % list.length]; if (kk) new Image().src = src(kk); }); }
  function open(k, from) {
    const set = setOf(k);
    if (set) list = set.slice();
    else { const scope = from.closest('.ph-row, .kinds, .step-body, .page, .info-scroll') || document; list = [...new Set([...scope.querySelectorAll('[data-photo]')].map(e => e.dataset.photo))]; }
    list = list.filter(x => P()[x]); i = Math.max(0, list.indexOf(k));
    strip.innerHTML = list.map((x, j) => `<button type="button" role="tab" data-j="${j}" aria-label="${P()[x][0]}"><img src="${src(x)}" alt="" loading="lazy"></button>`).join('');
    last = from; box.hidden = false; show(); document.documentElement.classList.add('lb-open'); requestAnimationFrame(() => box.classList.add('on')); box.querySelector('.lb-x').focus(); }
  function close() { box.classList.remove('on'); document.documentElement.classList.remove('lb-open'); setTimeout(() => { box.hidden = true; img.src = ''; }, 180); if (last) last.focus(); }
  const step = d => { if (list.length < 2) return; i = (i + d + list.length) % list.length; show(); };
  document.addEventListener('click', e => { const t = e.target.closest('[data-photo]'); if (t && !box.contains(t)) { e.preventDefault(); e.stopPropagation(); open(t.dataset.photo, t); } }, true);
  box.addEventListener('click', e => { const sb = e.target.closest('.lb-strip [data-j]');
    if (sb) { i = +sb.dataset.j; show(); } else if (e.target === box || e.target.closest('.lb-x')) close(); else if (e.target.closest('.lb-prev')) step(-1); else if (e.target.closest('.lb-next')) step(1); });
  document.addEventListener('keydown', e => { if (box.hidden) return; if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else return; e.preventDefault(); e.stopPropagation(); }, true);
  // 手機：在照片上左右滑動切換
  let sx = null, sy = 0; const pic = box.querySelector('.lb-img');
  pic.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  pic.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1); }, { passive: true });
})();
