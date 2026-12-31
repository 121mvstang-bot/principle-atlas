// 原理圖鑑｜汽車頁右上的系統目錄。1–4、6 章在 #car（car86-lab.js），第 5 章在 #carold（carold-lab.js），兩邊用同一份目錄，讀者看起來是同一頁
// 章節表在 js/data/topics.js 的 CAR；節號對到哪一頁哪一步由 LINK.at 查
export const CAR = window.TOPIC_REG.CAR, NUMS = CAR.flatMap(c => c[1].map(r => r[0])), rowOf = n => CAR.flatMap(c => c[1]).find(r => r[0] === n);
export const goNum = n => { const [v, st] = window.LINK.at('car:' + n); if (document.body.dataset.view === v && window.LABS && window.LABS[v]) window.LABS[v].go(+st); else window.LINK.go(v, { step: +st }); };   // 同一頁裡直接換步，鏡頭才會慢慢移過去
// 前一節、後一節（可能在另一頁）：給說明欄的上一步、下一步用
export const near = (n, d) => { const r = rowOf(NUMS[NUMS.indexOf(n) + d]); return r ? { t: r[2], s: r[1], go: () => goNum(r[0]) } : null; };
// 同一章的分段：steps 名稱、nums 節號
export const chapter = n => { const L = CAR[+n[0] - 1][1]; return { steps: L.map(r => r[2]), nums: L.map(r => r[0]), k: L.findIndex(r => r[0] === n) }; };
export function createMenu(el, { colors, onOpen, home }) {   // colors[章] 色塊；onOpen(章, 開或關)；home：離開這一頁的章只展開
  CAR.forEach(([name, L], c) => { const g = document.createElement('div'), sw = (colors[c] || []).map(k => `<i style="background:${k}"></i>`).join('') || '<i style="background:var(--bg)"></i>'; g.className = 'grp';
    g.innerHTML = `<button type="button" class="gb" aria-expanded="false"><span class="sw">${sw}</span><span class="gn">${c + 1}</span>${name}<span class="car">▾</span></button><div class="sub" hidden>${L.map(r => `<button type="button" data-n="${r[0]}"><span class="gn">${r[0]}</span>${r[1]}</button>`).join('')}</div>`;
    g.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) { el.classList.remove('open'); goNum(b.dataset.n); return; } if (e.target.closest('.gb')) { open = open === c ? null : c; if (onOpen) onOpen(c, open === c); mark(); } }); el.appendChild(g); });
  const t = el.querySelector('.t'), tg = () => t.setAttribute('aria-expanded', String(el.classList.toggle('open'))); t.setAttribute('role', 'button'); t.tabIndex = 0; t.addEventListener('click', tg); t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } });
  let open = null, cur = '', on = () => false; const mark = () => { el.querySelectorAll('.grp').forEach((g, c) => { const o = open === c, b = g.querySelector('.gb'); b.setAttribute('aria-expanded', String(o)); b.setAttribute('aria-pressed', String(o && on())); g.querySelector('.sub').hidden = !o; }); el.querySelectorAll('[data-n]').forEach(b => { const v = b.dataset.n === cur; if (v) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); b.setAttribute('aria-pressed', String(v)); }); };
  return { set(n) { cur = n; open = +n[0] - 1; mark(); }, mark, pressed(f) { on = f; } };
}
