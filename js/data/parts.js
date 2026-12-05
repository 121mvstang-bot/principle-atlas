// 共用零件資料與頁面連動
// 系統頁（無人機）與元件專題（馬達…）都從這裡讀同一份規格，避免兩邊各寫一套數字。
window.PARTS = {
  motor: {
    model: 'EMAX ECOII 2807', kv: 1300, slots: 12, poles: 14,
    stator: { d: 28, h: 7 },
    R: 0.058, I0: 1.3, Imax: 52, mass: 47.6,   // EMAX ECO II 2807 1300KV 原廠手冊：線間電阻 58 mΩ、空載電流 1.3 A（10 V）、峰值 52 A、47.6 g
    topic: 'bldc',
  },
  esc: { model: 'LANRC 45A', fw: 'BLHeli_S', A: 45, peak: 55, peakS: 10, count: 4 },   // 單顆電變 ×4，裝在機臂
  // 電池：AeroEgg 6S1P 4000 mAh（21700 Li-ion）原廠規格：標稱 22.2 V（3.7 V/芯）、最大電流 40 A（10C）、430 g、65×43×72 mm；電芯型號與內阻未公開。
  // vnom 為全站共用的標稱電壓；Rcell 含電芯與連接片的直流內阻（估計值），與第 5 節電池原理相同。
  battery: { cells: 6, chem: 'Li-ion 21700', mah: 4000, vnom: 3.7, vmax: 4.2, vmin: 3.0, Rcell: 0.018, Icont: 40, model: 'AeroEgg 6S1P 4000 mAh', cell: '21700（型號未公開）' },
  prop: { d: 8, p: 3.8, blades: 2 },
};

// 頁面間跳轉並帶參數：LINK.go('motor', {...})，目的頁用 LINK.take('motor') 取出（只取一次）
window.LINK = {
  go(view, payload) {
    try { sessionStorage.setItem('link:' + view, JSON.stringify(payload || {})); } catch (e) {}
    if (location.hash === '#' + view) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = view;
  },
  take(view) {
    try { const s = sessionStorage.getItem('link:' + view); if (s) { sessionStorage.removeItem('link:' + view); return JSON.parse(s); } } catch (e) {}
    return null;
  },
};
