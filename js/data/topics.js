// 原理圖鑑｜主題登錄表：網址、層級、首頁卡片、麵包屑都從這裡產生（最先載入；目錄的細項在 js/core/toc.js，元件與理論的關聯在 js/core/concepts.js）
// 新增頁面：VIEWS 加一筆網址（必要）；要在首頁有卡片，TOPICS 也加一筆。步驟見 docs/NEW_PAGE.md
//
// LAYERS  最多三層：1 系統（整台機器）、2 元件（跨系統共用的構造）、3 理論（反覆用到的物理）
// VIEWS   { 網址: { name, layer, parent（上一層頁面的網址，麵包屑用）, section（實際的 data-view，省略＝同網址）, model } }
// TOPICS  首頁卡片：
//   id      主題 key（和 js/core/concepts.js 的 topic 相同）
//   layer   1｜2｜3
//   domain  所屬領域，對應 DOMAINS 的 id
//   status  'ok' 可用｜'plan' 規劃中（灰色、不可點）
//   hash    進入的網址（可用的主題才需要）
//   meta    卡片右下的章節數等簡短資訊
//   thumb   卡片的縮圖（透明背景線稿，640×360）
//   feat    有首頁即時 3D 封面的主題：對應 index.html 裡 .hsec[data-topic] 的區塊
//   keys    搜尋用的額外關鍵字（英文名、別名、主要原理）
//   own     只在這個主題出現的原理（搜尋用）：[名稱, 節號, data-goto]
(() => {
  const LAYERS = [
    { id: 1, name: '系統', desc: '整台機器怎麼運作' },
    { id: 2, name: '元件', desc: '構造與型式，多個系統共用' },
    { id: 3, name: '理論', desc: '反覆用到的物理' },
  ];
  const VIEWS = {
    home: { name: '首頁' },
    drone: { name: '無人機', layer: 1 },
    machinery: { name: '曳引機', layer: 1, model: 'tractor' },
    car: { name: '汽車', layer: 1, section: 'machinery', model: 'car' },   // 同一個 section，router.js 切換 body[data-model]
    motor: { name: '馬達', layer: 2, parent: 'drone' }, prop: { name: '螺旋槳', layer: 2, parent: 'drone' }, esc: { name: '電子調速器', layer: 2, parent: 'drone' },
    battery: { name: '鋰電池', layer: 2, parent: 'drone' }, pm: { name: '分電板', layer: 2, parent: 'drone' }, sensor: { name: '感測器', layer: 2, parent: 'drone' },
    control: { name: '飛行控制', layer: 2, parent: 'drone' }, comms: { name: '通訊與定位', layer: 2, parent: 'drone' }, vtx: { name: '圖傳', layer: 2, parent: 'drone' },
    frame: { name: '機架', layer: 2, parent: 'drone' }, camera: { name: '相機與雲台', layer: 2, parent: 'drone' },
    engines: { name: '引擎種類', layer: 2 },
    torque: { name: '力矩與傳動比', layer: 3 },
  };
  // 別名與舊網址：自動導向（#pdb → 分電板 #pm、#fc → 飛行控制 #control …）
  const REDIRECT = { pdb: 'pm', fc: 'control', flight: 'control', propeller: 'prop', tractor: 'machinery', engine: 'engines', uav: 'drone', moment: 'torque', gear: 'torque', index: 'home', '': 'home' };
  const DOMAINS = [
    { id: 'vehicle', name: '載具與機械' }, { id: 'computing', name: '電子與計算' }, { id: 'optics', name: '光學與影像' }, { id: 'physics', name: '物理' }, { id: 'energy', name: '能源' },
  ];
  const TOPICS = [
    { id: 'drone', layer: 1, name: '無人機', en: 'Multirotor Drone', domain: 'vehicle', status: 'ok', hash: '#drone', feat: 'drone', thumb: 'img/topics/drone.webp',
      blurb: '推力產生、姿態量測與閉迴路控制：從螺旋槳、無刷馬達到飛行控制器。', meta: '11 章',
      keys: 'drone uav multirotor 四旋翼 螺旋槳 馬達 電調 esc 電池 飛控 gps camera gimbal 相機 雲台 果凍效應 fpv vtx 圖傳 video transmission' },
    { id: 'tractor', layer: 1, name: '曳引機', en: 'Tractor', domain: 'vehicle', status: 'ok', hash: '#machinery', feat: 'tractor', thumb: 'img/topics/tractor.webp',
      blurb: '以實驗室的 Fiat 311R 剖切教具為本：柴油引擎、傳動、液壓舉升與三點懸吊。', meta: '6 章 18 節',
      keys: 'tractor fiat someca 柴油 引擎 離合器 變速箱 差速器 液壓 pto 三點懸吊',
      own: [['PTO 動力輸出', '3.6', 'machinery:15'], ['液壓泵與控制閥', '4.1', 'machinery:16'], ['三點懸吊', '4.3', 'machinery:17']] },
    { id: 'car', layer: 1, name: '汽車', en: 'Car', domain: 'vehicle', status: 'ok', hash: '#car', feat: 'car', thumb: 'img/topics/car.webp',
      blurb: '以 Countach LP400 為例：V12 DOHC 引擎、縱置中置佈局與五速手排傳動。', meta: '6 章 16 節',
      keys: 'car lamborghini countach v12 dohc 化油器 點火 懸吊 碟煞',
      own: [['點火系統', '2.6', 'car:6'], ['縱置中置佈局', '3.5', 'car:10'], ['懸吊', '6.2', 'car:12']] },
    { id: 'engines', layer: 2, name: '引擎種類', en: 'Engine Types', domain: 'vehicle', status: 'ok', hash: '#engines', thumb: 'img/topics/engines.webp',
      blurb: '外燃與內燃、四行程與二行程、直列、V 型、水平對臥與轉子引擎：以剖切 3D 比較曲柄排列與點火時序。', meta: '9 種型式',
      keys: 'engine types steam two-stroke four-stroke inline v8 v12 boxer wankel rotary 蒸汽機 外燃機 內燃機 二行程 四行程 直列 對臥 轉子 點火順序',
      own: [['蒸汽機（外燃機）', '1', 'engines:0'], ['二行程', '2', 'engines:2'], ['曲柄排列與點火順序', '3', 'engines:3'], ['轉子引擎', '4', 'engines:8']] },
    { id: 'torque', layer: 3, name: '力矩與傳動比', en: 'Torque & Gear Ratio', domain: 'physics', status: 'ok', hash: '#torque', thumb: 'img/topics/torque.webp',
      blurb: '從一支扳手的力臂，到兩個齒輪的扭矩與轉速交換，再到曳引機 1 檔的四級減速。', meta: '5 小步',
      keys: 'torque moment lever arm gear ratio reduction power involute 力臂 槓桿 扭矩 扭力 齒輪比 減速比 功率 效率 漸開線' },
    { id: 'computer', layer: 1, name: '電腦', en: 'Computer', domain: 'computing', status: 'plan', keys: 'computer cpu' },
    { id: 'camera', layer: 1, name: '相機', en: 'Camera', domain: 'optics', status: 'plan', keys: 'camera lens 鏡頭 感光元件' },
    { id: 'nuclear', layer: 1, name: '核能', en: 'Nuclear Energy', domain: 'energy', status: 'plan', keys: 'nuclear fission 核分裂 反應爐' },
    { id: 'semiconductor', layer: 2, name: '半導體', en: 'Semiconductor', domain: 'computing', status: 'plan', keys: 'semiconductor transistor 電晶體 晶片' },
    { id: 'relativity', layer: 3, name: '相對論', en: 'Relativity', domain: 'physics', status: 'plan', keys: 'relativity einstein' },
  ];
  window.TOPIC_REG = { LAYERS, VIEWS, REDIRECT, DOMAINS, TOPICS, get: id => TOPICS.find(t => t.id === id), layer: n => LAYERS[n - 1], byView: v => TOPICS.find(t => t.hash === '#' + v) };
})();
