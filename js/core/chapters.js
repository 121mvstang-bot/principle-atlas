// 原理圖鑑｜曳引機頁（#machinery）的章節表。每一節：tractor = 步驟序號（從 0 起算）；null = 不適用；'todo' = 製作中（灰色）。
// 用在：右側系統目錄（tractor-lab.js）、全書目錄（toc.js）。共用原理 id（c）對應 js/core/concepts.js。
// 網址：#machinery；data-goto 'machinery:k'，k 是步驟序號。汽車（#car）、油電車（#cross）的章節在各自的 text 檔與 toc.js。
(() => {
  // names：目錄用的名稱。步驟序號固定不變（新節加在 STEPS 最後），所以舊網址 machinery:k 仍指向同一節；顯示順序依本表（order()）。
  const CH = [
    { n: '1', name: '簡介', names: { tractor: '曳引機簡介' }, subs: [
      { n: '1.1', name: '認識', names: { tractor: '認識曳引機' }, tractor: 13 },
      // 舊 1.2「尺寸、座標與規格」（步驟 14）已刪除（使用者 12/02）；舊連結 machinery:14 由 go() 轉到 1.1
      { n: '1.2', name: '本機', names: { tractor: '本機與操作方式' }, tractor: 0 },   // 12/10：曳引機 1.2 改為介紹教具 Fiat 311R 與頁面操作
    ] },
    { n: '2', name: '引擎', subs: [
      { n: '2.1', name: '引擎本體', tractor: 1, c: 'four-stroke' },
      { n: '2.2', name: '配氣機構', tractor: 2, c: 'valvetrain' },
      { n: '2.3', name: '燃油與進氣', tractor: 3 },                  // 柴油直接噴射
      { n: '2.4', name: '冷卻', tractor: 4, c: 'cooling' },
      { n: '2.5', name: '啟動與電瓶', tractor: 5, c: 'starter' },
    ] },
    { n: '3', name: '傳動', subs: [
      { n: '3.1', name: '離合器', tractor: 6, c: 'clutch' },
      { n: '3.2', name: '變速箱與同步器', names: { tractor: '變速箱' }, tractor: 7, c: 'gearbox' },
      { n: '3.3', name: '差速器', tractor: 8, c: 'differential' },
      { n: '3.4', name: '最終減速與煞車', tractor: 9, c: 'brake' },
      { n: '3.6', name: 'PTO 動力輸出', tractor: 15 },
    ] },
    { n: '4', name: '液壓舉升與三點懸吊', subs: [
      { n: '4.1', name: '液壓泵與控制閥', tractor: 16, c: 'hydraulic' },
      { n: '4.2', name: '油缸與舉升臂', tractor: 10, c: 'hydraulic' },
      { n: '4.3', name: '三點懸吊與農具', tractor: 17, c: 'hydraulic' },
    ] },
    { n: '5', name: '轉向與操縱', subs: [
      { n: '5.1', name: '轉向機構', tractor: 11, c: 'steering' },
      { n: '5.2', name: '踏板、煞車與差速鎖', tractor: 12 },
    ] },
    { n: '6', name: '行走與底盤', subs: [
      { n: '6.1', name: '車輪與輪胎', tractor: 18, c: 'tyre' },
      { n: '6.2', name: '懸吊', names: { tractor: '輪距與斜坡' }, tractor: 19 },
    ] },
    { n: '7', name: '保養', subs: [
      { n: '7.1', name: '出車前檢查', tractor: 20 },   // 12/31：五油三水，原本在 1.3；讀者認識零件之後才看得懂
    ] },
  ];
  const MOVED = { tractor: { '1.3': 20 } };   // 搬過家的節號：舊網址 machinery:1.3 仍找得到（links.js）
  const MODELS = {
    tractor: { name: '曳引機', full: '曳引機（Fiat 311R 教具）', hash: '#machinery' },
  };
  const state = (it, m) => typeof it[m] === 'number' ? 'ok' : it[m] === 'todo' ? 'todo' : 'na';
  const TAG = { todo: '製作中', na: '不適用' };
  const nm = (it, m) => (it.names && it.names[m]) || it.name;
  // 攤平成目錄列：[節號, 名稱, 步驟或 null, 是否小節, 狀態, 共用原理 id]；章本身指向第一個可用的小節
  function rows(m) {
    const out = [];
    for (const g of CH) {
      if (!g.subs) { out.push([g.n, nm(g, m), state(g, m) === 'ok' ? g[m] : null, 0, state(g, m), g.c]); continue; }
      const first = g.subs.find(s => state(s, m) === 'ok');
      out.push([g.n, nm(g, m), first ? first[m] : null, 0, first ? 'ok' : g.subs.some(s => state(s, m) === 'todo') ? 'todo' : 'na']);
      for (const s of g.subs) out.push([s.n, nm(s, m), state(s, m) === 'ok' ? s[m] : null, 1, state(s, m), s.c]);
    }
    return out;
  }
  const leaves = m => CH.flatMap(g => g.subs || [g]).filter(s => state(s, m) === 'ok');
  const order = m => leaves(m).map(s => s[m]);                                   // 步驟序號，依目錄順序（上一步／下一步、節號列）
  const leafOf = (m, step) => leaves(m).find(s => s[m] === step);
  const numOf = (m, step) => { const s = leafOf(m, step); return s ? s.n : ''; };
  const nameOf = (m, step) => { const s = leafOf(m, step); return s ? nm(s, m) : ''; };
  const chapOf = (m, step) => CH.find(g => (g.subs || [g]).some(s => s[m] === step));
  // 全書目錄的列（js/core/toc.js）：章是標題、小節是列；不適用目前模型的灰色
  const tocRows = (m, view) => CH.map(g => {
    const subs = (g.subs || [g]).map(s => { const st = state(s, m); return { n: s.n, t: nm(s, m), to: st === 'ok' ? [view, { step: s[m] }] : null, tag: TAG[st] || '' }; });
    const ok = subs.some(s => s.to); return { n: g.n, t: nm(g, m), items: ok ? subs : [], dis: !ok, tag: ok ? '' : subs[0].tag }; });
  window.MACH_CH = { CH, MOVED, MODELS, state, TAG, nm, rows, order, numOf, nameOf, chapOf, tocRows };
})();
