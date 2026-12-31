// 原理圖鑑｜元件與理論登錄表（第 2、3 層）：同一個元件或原理在不同主題出現時只登錄一次，各處互相連結
// 格式：{ id, layer, name, en, page, theory: [理論 id…], 出現處: [{ topic, num, label, goto, short }] }
//   layer：2 元件、3 理論；page：獨立頁的跳轉 key（例 'torque:0'），還沒有獨立頁就省略
//   theory：這個元件用到的理論（理論頁的「出現在」會自動包含它的出現處）
//   topic：主題 key（tractor、car…），對應 js/data/topics.js 的 id
//   num、label：該主題內的節號與標題；short：「出現在」膠囊的短名（省略＝元件名稱）
//   goto：跳轉 key（'machinery:7' = 曳引機頁步驟序號 7；步驟序號固定、新節加在最後，顯示順序與節號見 js/core/chapters.js）
// 新增出現處只要在「出現處」加一筆。
(() => {
  const SAME_PAGE = new Set();   // 同一頁、切換模型的主題（目前沒有）
  const CONCEPTS = [
    { id: 'four-stroke', layer: 2, name: '四行程引擎', en: 'Four-Stroke Cycle', page: 'engine:2.2', theory: ['energy'], 出現處: [
      { topic: 'tractor', num: '2.1', label: '引擎本體：曲柄連桿與四行程', goto: 'machinery:1' },
      { topic: 'car', num: '2.1', label: '四缸引擎本體：4A-GE，1-3-4-2', goto: 'car:2.1' },
      { topic: 'cross', num: '2.1', label: '橫置四缸 2ZR-FXE', goto: 'cross:2.1' },
    ] },
    // 配氣：原理在曳引機 2.2（OHV 推桿）說明；汽車 2.2 講皮帶與雙凸輪
    { id: 'valvetrain', layer: 2, name: '配氣機構', en: 'Valvetrain', page: 'engine:2.3', 出現處: [
      { topic: 'tractor', num: '2.2', label: '配氣機構：凸輪、推桿與氣門（OHV）', goto: 'machinery:2' },
      { topic: 'car', num: '2.2', label: '正時皮帶與雙凸輪軸', goto: 'car:2.2' },
      { topic: 'car', num: '5.2', label: '舊車固定正時、新車可變正時', goto: 'car:5.2' },
      { topic: 'cross', num: '2.2', label: '進氣門晚一點關（阿特金森循環）', goto: 'cross:2.2' },
    ] },
    { id: 'diesel', layer: 2, name: '柴油與壓燃', en: 'Compression Ignition', page: 'engine:diesel', 出現處: [
      { topic: 'tractor', num: '2.3', label: '燃油與進氣：噴油與壓縮點火（預燃室柴油）', goto: 'machinery:3' },
    ] },
    { id: 'fuel-feed', layer: 2, name: '化油器與噴射', en: 'Carburettor & Fuel Injection', page: 'engine:carb', theory: ['pressure', 'magnet'], 出現處: [
      { topic: 'car', num: '2.3', label: '進氣與供油：歧管噴射', goto: 'car:2.3', short: '燃油' },
      { topic: 'car', num: '5.1', label: '冷車、猛踩、上山：化油器和噴射的差別', goto: 'car:5.1' },
      { topic: 'cross', num: '2.3', label: '歧管噴射、EGR 與觸媒', goto: 'cross:2.3' },
    ] },
    { id: 'cooling', layer: 2, name: '水冷', en: 'Liquid Cooling', page: 'engine:4.4', theory: ['energy'], 出現處: [
      { topic: 'tractor', num: '2.4', label: '冷卻：散熱器、水泵與風扇', goto: 'machinery:4' },
      { topic: 'car', num: '2.4', label: '點火與冷卻', goto: 'car:2.4' },
      { topic: 'cross', num: '2.4', label: '兩套互不相通的冷卻水', goto: 'cross:2.4' },
    ] },
    { id: 'starter', layer: 2, name: '電動起動', en: 'Electric Starting', theory: ['torque'], 出現處: [
      { topic: 'tractor', num: '2.5', label: '啟動與電瓶：起動馬達與飛輪齒圈', goto: 'machinery:5' },
    ] },
    { id: 'clutch', layer: 2, name: '離合器', en: 'Friction Clutch', page: 'clutch:0', theory: ['friction', 'torque', 'energy'], 出現處: [
      { topic: 'tractor', num: '3.1', label: '離合器', goto: 'machinery:6' },
      { topic: 'car', num: '3.1', label: '離合器與五速手排', goto: 'car:3.1' },
    ] },
    { id: 'gearbox', layer: 2, name: '手排變速箱與同步器', en: 'Manual Gearbox & Synchronizer', page: 'gearbox:0', theory: ['torque', 'friction'], 出現處: [
      { topic: 'tractor', num: '3.2', label: '變速箱與整串減速', goto: 'machinery:7' },
      { topic: 'car', num: '3.1', label: '離合器與五速手排', goto: 'car:3.1' },
    ] },
    { id: 'differential', layer: 2, name: '差速器', en: 'Differential', page: 'diff:0', theory: ['torque'], 出現處: [
      { topic: 'tractor', num: '3.3', label: '差速器', goto: 'machinery:8' },
      { topic: 'tractor', num: '5.2', label: '差速鎖', goto: 'machinery:12', short: '差速鎖' },
      { topic: 'car', num: '3.3', label: '差速器與限滑', goto: 'car:3.3' },
      { topic: 'cross', num: '3.4', label: '差速器與半軸（前輪驅動）', goto: 'cross:3.4' },
    ] },
    { id: 'hydraulic', layer: 2, name: '液壓元件', en: 'Hydraulic Components', page: 'hydraulic:1', theory: ['pressure'], 出現處: [
      { topic: 'tractor', num: '4.1', label: '液壓泵與控制閥', goto: 'machinery:16', short: '泵與控制閥' },
      { topic: 'tractor', num: '4.2', label: '油缸與舉升臂', goto: 'machinery:10', short: '油缸' },
      { topic: 'tractor', num: '4.3', label: '三點懸吊與農具', goto: 'machinery:17', short: '三點懸吊' },
      { topic: 'car', num: '4.4', label: '前後碟煞，沒有 ABS', goto: 'car:4.4' },
    ] },
    { id: 'steering', layer: 2, name: '轉向與阿克曼幾何', en: 'Steering & Ackermann Geometry', page: 'steering:0', theory: ['torque', 'friction'], 出現處: [
      { topic: 'tractor', num: '5.1', label: '轉向機構', goto: 'machinery:11' },
      { topic: 'car', num: '4.3', label: '轉向：齒條與拉桿', goto: 'car:4.3' },
      { topic: 'car', num: '5.5', label: '沒有助力、油壓、電動輔助', goto: 'car:5.5' },
      { topic: 'cross', num: '5.1', label: '電動助力齒條轉向', goto: 'cross:5.1' },
    ] },
    { id: 'ecvt', layer: 2, name: '油電變速', en: 'e-CVT Power Split', page: 'ecvt:0', theory: ['torque', 'magnet', 'energy'], 出現處: [
      { topic: 'cross', num: '3.2', label: '動力分配：引擎的力分兩路', goto: 'cross:3.2', short: '油電傳動' },
    ] },
    { id: 'brake', layer: 2, name: '煞車', en: 'Brakes', page: 'brake:2', theory: ['friction', 'energy', 'pressure', 'torque'], 出現處: [
      { topic: 'tractor', num: '3.4', label: '最終減速與煞車', goto: 'machinery:9' },
      { topic: 'tractor', num: '5.2', label: '左右煞車踏板與單邊煞車', goto: 'machinery:12', short: '踏板' },
      { topic: 'car', num: '4.4', label: '前後碟煞，沒有 ABS', goto: 'car:4.4' },
      { topic: 'car', num: '5.3', label: '濕地急煞：有沒有 ABS', goto: 'car:5.3' },
      { topic: 'cross', num: '5.2', label: '回充與油壓碟煞怎麼分工', goto: 'cross:5.2' },
    ] },
    { id: 'tyre', layer: 2, name: '輪胎與附著', en: 'Tyres & Traction', page: 'tyre:0', theory: ['friction', 'pressure'], 出現處: [
      { topic: 'tractor', num: '6.1', label: '車輪、輪胎與配重', goto: 'machinery:18' },
      { topic: 'car', num: '4.5', label: '甩尾：輪胎的抓地力上限', goto: 'car:4.5' },
      { topic: 'car', num: '5.4', label: '彎中太快：抓地力與車身穩定', goto: 'car:5.4' },
      { topic: 'cross', num: '6.3', label: '225/50 R18 輪胎與胎壓', goto: 'cross:6.3' },
    ] },
    // 無人機的元件頁：出現處的 goto 用 'drone:零件-編號'，直接打開整機頁那個零件的說明欄
    { id: 'prop', layer: 2, name: '螺旋槳', en: 'Propeller', page: 'prop:0', 出現處: [{ topic: 'drone', num: '2', label: '螺旋槳', goto: 'drone:prop-M1' }] },
    { id: 'motor', layer: 2, name: '馬達', en: 'Motor', page: 'motor:7', 出現處: [{ topic: 'drone', num: '3', label: '馬達', goto: 'drone:motor-M1' },
      { topic: 'cross', num: '3.3', label: '驅動馬達 MG2 與減速', goto: 'cross:3.3' },
    ] },
    { id: 'esc', layer: 2, name: '電子調速器', en: 'ESC', page: 'esc:0', theory: ['energy'], 出現處: [{ topic: 'drone', num: '4', label: '電子調速器', goto: 'drone:esc-M1' },
      { topic: 'cross', num: '4.2', label: '變頻器：直流切成三相交流', goto: 'cross:4.2', short: '變頻器' },
    ] },
    { id: 'battery', layer: 2, name: '鋰電池', en: 'Li-ion Battery', page: 'battery:0', theory: ['energy'], 出現處: [{ topic: 'drone', num: '5', label: '鋰電池', goto: 'drone:battery-main' },
      { topic: 'cross', num: '4.1', label: '後座下的高壓電池', goto: 'cross:4.1' },
    ] },
    { id: 'pm', layer: 2, name: '分電板', en: 'Power Module', page: 'pm:0', 出現處: [{ topic: 'drone', num: '6', label: '分電板', goto: 'drone:pm-main' }] },
    { id: 'sensor', layer: 2, name: '感測器', en: 'Sensors', page: 'sensor:0', 出現處: [{ topic: 'drone', num: '7', label: '感測器', goto: 'drone:fc-main' }] },
    { id: 'control', layer: 2, name: '飛行控制', en: 'Flight Control', page: 'control:0', 出現處: [{ topic: 'drone', num: '8', label: '飛行控制', goto: 'drone:fc-main' }] },
    { id: 'comms', layer: 2, name: '通訊與定位', en: 'Communication & GNSS', page: 'comms:0', 出現處: [{ topic: 'drone', num: '9', label: '通訊與定位', goto: 'drone:gps-main' }] },
    { id: 'vtx', layer: 2, name: '圖傳', en: 'Video Transmission', page: 'vtx:0', 出現處: [{ topic: 'drone', num: '9.4', label: '圖傳', goto: 'drone:vtx-main' }] },
    { id: 'frame', layer: 2, name: '機架', en: 'Frame', page: 'frame:0', 出現處: [{ topic: 'drone', num: '10', label: '機架', goto: 'drone:frame-main' }] },
    { id: 'camera', layer: 2, name: '相機與雲台', en: 'Camera & Gimbal', page: 'camera:0', 出現處: [{ topic: 'drone', num: '11', label: '相機與雲台', goto: 'drone:cam-main' }] },
    // ---------- 第 3 層 ----------
    { id: 'friction', layer: 3, name: '摩擦', en: 'Friction', page: 'friction:0', 出現處: [
      { topic: 'engine', num: '4.5', label: '潤滑：用油膜隔開軸承與軸', goto: 'engine:4.5', short: '潤滑' },
    ] },
    { id: 'energy', layer: 3, name: '能量與熱', en: 'Energy & Heat', page: 'energy:0', 出現處: [
      { topic: 'tractor', num: '2.4', label: '冷卻：散熱器、水泵與風扇', goto: 'machinery:4', short: '冷卻' },
      { topic: 'car', num: '2.4', label: '點火與冷卻', goto: 'car:2.4', short: '冷卻' },
    ] },
    { id: 'magnet', layer: 3, name: '電磁力', en: 'Electromagnetism', page: 'magnet:0', 出現處: [] },
    { id: 'pressure', layer: 3, name: '流體壓力', en: 'Fluid Pressure', page: 'pressure:0', 出現處: [] },
    { id: 'torque', layer: 3, name: '力矩與傳動比', en: 'Torque & Gear Ratio', page: 'torque:0', 出現處: [
      { topic: 'tractor', num: '3.4', label: '最終減速與煞車：9 齒帶 54 齒', goto: 'machinery:9', short: '最終減速' },
      { topic: 'tractor', num: '3.6', label: 'PTO 動力輸出：引擎轉速降到 540 rpm', goto: 'machinery:15', short: 'PTO' },
      { topic: 'tractor', num: '4.3', label: '農具與前軸荷重', goto: 'machinery:17', short: '三點懸吊' },
      { topic: 'tractor', num: '6.2', label: '輪距與斜坡', goto: 'machinery:19', short: '斜坡' },
      { topic: 'car', num: '1.2', label: '動力流：油門與重量轉移', goto: 'car:1.2' },
    ] },
  ];
  const byId = Object.fromEntries(CONCEPTS.map(c => [c.id, c]));
  for (const id of ['motor', 'esc', 'sensor', 'comms']) (byId[id].theory = byId[id].theory || []).push('magnet');   // 用到電磁力的元件
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const topicOf = t => window.TOPIC_REG.get(t) || {}, topicName = t => topicOf(t).name || t;
  // 一個出現處的連結：沿用全站的 data-goto 點擊處理（js/core/links.js）
  const link = o => `<a href="${topicOf(o.topic).hash || '#home'}" data-goto="${esc(o.goto)}" title="${esc(o.label)}">${esc(topicName(o.topic))} ${esc(o.num)}</a>`;

  // 節標題旁的「共用原理」標記，後面接元件頁、理論頁的膠囊；除了目前主題之外還有其他出現處時，加一行「同一原理也出現在：…」
  function sharedBadge(id, currentTopic) {
    const c = byId[id]; if (!c) return '';
    const others = c.出現處.filter(o => o.topic !== currentTopic);
    // 同一頁切換模型的：寫成「切換到汽車看這一節」；其他主題才寫「也出現在」
    const sw = others.filter(o => SAME_PAGE.has(o.topic) && SAME_PAGE.has(currentTopic)), far = others.filter(o => !sw.includes(o));
    const swLink = o => `<a href="${topicOf(o.topic).hash}" data-goto="${esc(o.goto)}" title="切換到${esc(topicName(o.topic))}：${esc(o.label)}">對照${esc(topicName(o.topic))} ${esc(o.num)} →</a>`;
    const also = (sw.length ? `<span class="shared-also">${sw.map(swLink).join('、')}</span>` : '')
      + (far.length ? `<span class="shared-also">同一原理也出現在：${far.map(link).join('、')}</span>` : '');
    return `<div class="shared-badge" data-concept="${esc(id)}"><span class="shared-tag" title="這個原理在不同主題共用，原理說明只寫一次">共用原理</span><span class="shared-name">${esc(c.name)}</span>${also}${window.LINK.pills([...(c.page ? [id] : []), ...(c.theory || [])])}</div>`;
  }

  window.CONCEPTS = { list: CONCEPTS, get: id => byId[id], sharedBadge, link, topicName };
  window.sharedBadge = sharedBadge;
})();
