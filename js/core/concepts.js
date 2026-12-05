// 原理圖鑑｜共用原理登錄表：同一個原理在不同主題出現時，原理只登錄一次，各主題的那一節用 sharedBadge() 互相連結
// 格式：{ id, name, en, 出現處: [{ topic, num, label, goto }] }
//   topic：主題 key（tractor、car…），對應 TOPICS 的顯示名稱
//   num：該主題內的節號（顯示用，例：'3.2'）
//   label：該節在該主題裡的標題
//   goto：跳轉 key，格式同首頁 data-goto（'machinery:7' = 曳引機頁步驟序號 7；步驟序號固定、新節加在最後，顯示順序與節號見 js/core/chapters.js）
// 新增出現處時，只要在下面各原理的「出現處」加一筆；曳引機與汽車在同一頁（#machinery／#car），標記會寫成「切換到汽車看這一節」。
(() => {
  // 主題顯示名稱與 hash；新增主題時在這裡加一筆
  const TOPICS = {
    drone: { name: '無人機', hash: '#drone' },
    tractor: { name: '曳引機', hash: '#machinery' },
    car: { name: '汽車', hash: '#car' },
  };
  const SAME_PAGE = new Set(['tractor', 'car']);   // 同一頁、用下拉選單切換的模型
  const CONCEPTS = [
    { id: 'four-stroke', name: '四行程引擎', en: 'Four-Stroke Cycle', 出現處: [
      { topic: 'tractor', num: '2.1', label: '引擎本體：曲柄連桿與四行程', goto: 'machinery:1' },
      { topic: 'car', num: '2.1', label: 'V12 引擎本體：60° V 型 12 缸（Countach，汽油、火星塞點火、8,000 rpm）', goto: 'car:1' },
    ] },
    // 配氣：原理在曳引機 2.2（OHV 推桿）說明；汽車 2.2 只講 DOHC 的差別
    { id: 'valvetrain', name: '配氣機構', en: 'Valvetrain', 出現處: [
      { topic: 'tractor', num: '2.2', label: '配氣機構：凸輪、推桿與氣門（OHV）', goto: 'machinery:2' },
      { topic: 'car', num: '2.2', label: '配氣：雙頂置凸輪軸 DOHC', goto: 'car:2' },
    ] },
    { id: 'cooling', name: '水冷', en: 'Liquid Cooling', 出現處: [
      { topic: 'tractor', num: '2.4', label: '冷卻：散熱器、水泵與風扇', goto: 'machinery:4' },
      { topic: 'car', num: '2.4', label: '冷卻：引擎兩側水箱與電動風扇', goto: 'car:4' },
    ] },
    { id: 'starter', name: '電動起動', en: 'Electric Starting', 出現處: [
      { topic: 'tractor', num: '2.5', label: '啟動與電瓶：起動馬達與飛輪齒圈', goto: 'machinery:5' },
      { topic: 'car', num: '2.5', label: '啟動：起動馬達', goto: 'car:5' },
    ] },
    { id: 'clutch', name: '離合器', en: 'Friction Clutch', 出現處: [
      { topic: 'tractor', num: '3.1', label: '離合器：摩擦傳遞扭矩', goto: 'machinery:6' },
      { topic: 'car', num: '3.1', label: '離合器：乾式單片、液壓操作', goto: 'car:7' },
    ] },
    { id: 'gearbox', name: '手排變速箱與同步器', en: 'Manual Gearbox & Synchronizer', 出現處: [
      { topic: 'tractor', num: '3.2', label: '變速箱與同步器', goto: 'machinery:7' },
      { topic: 'car', num: '3.2', label: '五速變速箱與同步器（5 速全同步）', goto: 'car:8' },
    ] },
    { id: 'differential', name: '差速器', en: 'Differential', 出現處: [
      { topic: 'tractor', num: '3.3', label: '差速器：轉彎時左右輪不同速', goto: 'machinery:8' },
      { topic: 'car', num: '3.3', label: '差速器：轉彎時左右輪不同速', goto: 'car:9' },
    ] },
    { id: 'steering', name: '轉向與阿克曼幾何', en: 'Steering & Ackermann Geometry', 出現處: [
      { topic: 'tractor', num: '5.1', label: '轉向機構：中央轉向臂與阿克曼', goto: 'machinery:11' },
      { topic: 'car', num: '5.1', label: '轉向機構：齒條齒輪與阿克曼', goto: 'car:11' },
    ] },
    { id: 'brake', name: '煞車', en: 'Brakes', 出現處: [
      { topic: 'tractor', num: '3.4', label: '最終減速與煞車', goto: 'machinery:9' },
      { topic: 'car', num: '6.3', label: '四輪碟煞', goto: 'car:13' },
    ] },
    { id: 'tyre', name: '輪胎與附著', en: 'Tyres & Traction', 出現處: [
      { topic: 'tractor', num: '6.1', label: '車輪與輪胎：滑轉率與牽引力', goto: 'machinery:18' },
      { topic: 'car', num: '6.1', label: '輪胎與性能', goto: 'car:14' },
    ] },
  ];
  const byId = Object.fromEntries(CONCEPTS.map(c => [c.id, c]));
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const topicName = t => (TOPICS[t] && TOPICS[t].name) || t;
  // 一個出現處的連結：沿用全站的 data-goto 點擊處理（js/drone/panels/common.js）
  const link = o => `<a href="${(TOPICS[o.topic] || {}).hash || '#home'}" data-goto="${esc(o.goto)}" title="${esc(o.label)}">${esc(topicName(o.topic))} ${esc(o.num)}</a>`;

  // 節標題旁的「共用原理」標記；除了目前主題之外還有其他出現處時，加一行「同一原理也出現在：…」
  function sharedBadge(id, currentTopic) {
    const c = byId[id]; if (!c) return '';
    const others = c.出現處.filter(o => o.topic !== currentTopic);
    // 曳引機與汽車在同一頁（只是切換模型）：寫成「切換到汽車看這一節」；其他主題才寫「也出現在」
    const sw = others.filter(o => SAME_PAGE.has(o.topic) && SAME_PAGE.has(currentTopic)), far = others.filter(o => !sw.includes(o));
    const swLink = o => `<a href="${TOPICS[o.topic].hash}" data-goto="${esc(o.goto)}" title="切換到${esc(topicName(o.topic))}：${esc(o.label)}">對照${esc(topicName(o.topic))} ${esc(o.num)} →</a>`;
    const also = (sw.length ? `<span class="shared-also">${sw.map(swLink).join('、')}</span>` : '')
      + (far.length ? `<span class="shared-also">同一原理也出現在：${far.map(link).join('、')}</span>` : '');
    return `<div class="shared-badge" data-concept="${esc(id)}"><span class="shared-tag" title="這個原理在不同主題共用，原理說明只寫一次">共用原理</span><span class="shared-name">${esc(c.name)}</span>${also}</div>`;
  }

  window.CONCEPTS = { TOPICS, list: CONCEPTS, get: id => byId[id], sharedBadge, link, topicName };
  window.sharedBadge = sharedBadge;
})();
