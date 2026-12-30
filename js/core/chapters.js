// 原理圖鑑｜陸上動力頁（#machinery）的統一章節表：曳引機與汽車共用一套編號，章節是兩台的聯集。
// 每一節：tractor / car = 該模型頁的步驟序號（從 0 起算）；null = 不適用（灰色、不可點）；'todo' = 製作中（灰色）。
// 用在：右側系統目錄（tractor-lab.js、car-lab.js）、全書目錄（toc.js）。共用原理 id（c）對應 js/core/concepts.js。
// 網址：#machinery = 曳引機、#car = 汽車（同一個 section，router.js 把 car 當成 machinery 的別名）；data-goto 'machinery:k'／'car:k'，k 是步驟序號。
(() => {
  // names：兩台名稱不同時的個別名稱（例：1 簡介 → 曳引機簡介／汽車簡介）。步驟序號固定不變（新節加在 STEPS 最後），所以舊網址 machinery:k／car:k 仍指向同一節；顯示順序依本表（order()）。
  const CH = [
    { n: '1', name: '簡介', names: { tractor: '曳引機簡介', car: '汽車簡介' }, subs: [
      { n: '1.1', name: '認識', names: { tractor: '認識曳引機', car: '認識 Countach' }, tractor: 13, car: 15 },
      // 舊 1.2「尺寸、座標與規格」（曳引機步驟 14、汽車步驟 16）已刪除（使用者 12/02）；舊連結 machinery:14／car:16 由各頁 go() 轉到 1.1
      { n: '1.2', name: '本機', names: { tractor: '本機與操作方式', car: '整車與動力流' }, tractor: 0, car: 0 },   // 12/10：曳引機 1.2 改為介紹教具 Fiat 311R 與頁面操作
      { n: '1.3', name: '出車前檢查', tractor: 20, car: null },   // 12/24：五油三水
    ] },
    { n: '2', name: '引擎', subs: [
      { n: '2.1', name: '引擎本體', names: { car: 'V12 引擎本體' }, tractor: 1, car: 1, c: 'four-stroke' },
      { n: '2.2', name: '配氣機構', names: { car: 'DOHC 配氣' }, tractor: 2, car: 2, c: 'valvetrain' },
      { n: '2.3', name: '燃油與進氣', names: { car: '化油器與進氣' }, tractor: 3, car: 3 },                  // 曳引機：柴油直接噴射；汽車：化油器
      { n: '2.4', name: '冷卻', tractor: 4, car: 4, c: 'cooling' },
      { n: '2.5', name: '啟動與電瓶', tractor: 5, car: 5, c: 'starter' },
      { n: '2.6', name: '點火系統', tractor: null, car: 6 },
    ] },
    { n: '3', name: '傳動', subs: [
      { n: '3.1', name: '離合器', tractor: 6, car: 7, c: 'clutch' },
      { n: '3.2', name: '變速箱與同步器', names: { tractor: '變速箱', car: '五速變速箱與同步器' }, tractor: 7, car: 8, c: 'gearbox' },
      { n: '3.3', name: '差速器', tractor: 8, car: 9, c: 'differential' },
      { n: '3.4', name: '最終減速與煞車', tractor: 9, car: null, c: 'brake' },
      { n: '3.5', name: '縱置中置：變速箱在前', tractor: null, car: 10 },
      { n: '3.6', name: 'PTO 動力輸出', tractor: 15, car: null },
    ] },
    { n: '4', name: '液壓舉升與三點懸吊', subs: [
      { n: '4.1', name: '液壓泵與控制閥', tractor: 16, car: null, c: 'hydraulic' },
      { n: '4.2', name: '油缸與舉升臂', tractor: 10, car: null, c: 'hydraulic' },
      { n: '4.3', name: '三點懸吊與農具', tractor: 17, car: null, c: 'hydraulic' },
    ] },
    { n: '5', name: '轉向與操縱', subs: [
      { n: '5.1', name: '轉向機構', tractor: 11, car: 11, c: 'steering' },
      { n: '5.2', name: '踏板、煞車與差速鎖', tractor: 12, car: null },
    ] },
    { n: '6', name: '行走與底盤', subs: [
      { n: '6.1', name: '車輪與輪胎', names: { car: '輪胎與性能' }, tractor: 18, car: 14, c: 'tyre' },
      { n: '6.2', name: '懸吊', names: { tractor: '輪距與斜坡' }, tractor: 19, car: 12 },
      { n: '6.3', name: '煞車：四輪碟煞', tractor: null, car: 13, c: 'brake' },
    ] },
  ];
  const MODELS = {
    tractor: { name: '曳引機', full: '曳引機（Fiat 311R 教具）', hash: '#machinery' },
    car: { name: '汽車', full: '汽車（Lamborghini Countach）', hash: '#car' },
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
  window.MACH_CH = { CH, MODELS, state, TAG, nm, rows, order, numOf, nameOf, chapOf, tocRows };
})();
