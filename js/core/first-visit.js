// 原理圖鑑｜第一次進到某頁才建立該頁的 3D（瀏覽器同時只允許約 16 個 WebGL context，全部頁面一載入就建立會把最早的擠掉）
// 用法：onFirstVisit('engine', init)：目前就在該頁 → 立刻執行；否則等 router.js 切到該頁時執行一次。
export function onFirstVisit(view, init) {
  let done = false; const views = [].concat(view);
  const go = () => { if (done || !views.includes(document.body.dataset.view)) return; done = true; mo.disconnect(); init(); };
  const mo = new MutationObserver(go); mo.observe(document.body, { attributes: true, attributeFilter: ['data-view'] }); go();
}
