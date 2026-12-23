// 共用零件資料與頁面連動
// 系統頁（無人機）與元件專題（馬達…）都從這裡讀同一份規格，避免兩邊各寫一套數字。
window.PARTS = {
  motor: {
    model: 'EMAX ECOII 2807', kv: 1300, slots: 12, poles: 14,
    stator: { d: 28, h: 7 },
    R: 0.058, I0: 1.3, Imax: 52, mass: 47.6,   // EMAX ECO II 2807 1300KV 原廠手冊：線間電阻 58 mΩ、空載電流 1.3 A（10 V）、峰值 52 A、47.6 g
    topic: 'bldc',
  },
  esc: { model: 'LANRC 45A', fw: 'BLHeli_S', A: 45, peak: 55, peakS: 10, count: 4 },   // 單顆電變 ×4，綁在機臂上
  // 電池：一般 FPV 用的 6S 3300 mAh 軟包鋰聚合物（LiPo）30C，135×44×44 mm、約 510 g（全部是同級電池的估計值，不是特定廠牌）。
  // vnom 為全站共用的標稱電壓；Rcell 含電芯、導線與接頭的直流內阻（估計值）。
  battery: { cells: 6, chem: 'LiPo', mah: 3300, vnom: 3.7, vmax: 4.2, vmin: 3.0, Rcell: 0.006, Icont: 99, g: 510, model: 'LiPo 6S 3300 mAh 30C', cell: '軟包' },
  mass: 1195,   // 起飛重量 g（估計值，明細見 js/drone/panels/frame-pm.js 的 BOM_W）
  prop: { d: 8, p: 3.8, blades: 2 },
};
// 頁面間跳轉（LINK）在 js/core/links.js
