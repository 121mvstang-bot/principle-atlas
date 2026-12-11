// 原理圖鑑｜主題登錄表：首頁的精選分頁、主題目錄、搜尋都從這裡產生
// 新增主題：在 TOPICS 加一筆即可，首頁自動出現卡片（status 'plan' = 規劃中，灰色、不可點）
//   id      主題 key（和 js/core/concepts.js 的 topic 相同）
//   domain  所屬領域，對應 DOMAINS 的 id
//   status  'ok' 可用｜'plan' 規劃中
//   hash    進入的網址（可用的主題才需要）
//   meta    卡片右下的章節數等簡短資訊
//   thumb   目錄卡片的縮圖（透明背景線稿，640×360；由首頁 3D 封面截圖）
//   feat    有首頁即時 3D 封面的主題：對應 index.html 裡 .hsec[data-topic] 的區塊
//   keys    搜尋用的額外關鍵字（英文名、別名、主要原理）
//   own     只在這個主題出現的原理（首頁原理索引用）：[名稱, 節號, data-goto]；跨主題共用的原理登錄在 js/core/concepts.js
(() => {
  const DOMAINS = [
    { id: 'vehicle', name: '載具與機械', en: 'Vehicles & Machines', desc: '把能量變成運動：引擎、馬達、傳動與控制。' },
    { id: 'computing', name: '電子與計算', en: 'Electronics & Computing', desc: '從電晶體到處理器。' },
    { id: 'optics', name: '光學與影像', en: 'Optics & Imaging', desc: '光如何被聚焦、記錄與量測。' },
    { id: 'physics', name: '物理', en: 'Physics', desc: '支撐其他主題的基本定律。' },
    { id: 'energy', name: '能源', en: 'Energy', desc: '能量從哪裡來、如何轉換。' },
  ];
  const TOPICS = [
    { id: 'drone', name: '無人機', en: 'Multirotor Drone', domain: 'vehicle', status: 'ok', hash: '#drone', feat: 'drone', thumb: 'img/topics/drone.webp',
      blurb: '推力產生、姿態量測與閉迴路控制：從螺旋槳、無刷馬達到飛行控制器。', meta: '10 章',
      keys: 'drone uav multirotor 四旋翼 螺旋槳 馬達 電調 esc 電池 飛控 gps camera gimbal 相機 雲台 果凍效應 fpv vtx 圖傳 video transmission',
      own: [['螺旋槳與推力', '2', 'prop:0'], ['馬達', '3', 'motor:0'], ['電子調速器', '4', 'esc:0'], ['鋰電池', '5', 'battery:0'], ['分電板', '6', 'pm:0'],
        ['感測器', '7', 'sensor:0'], ['飛行控制', '8', 'control:0'], ['通訊與定位', '9', 'comms:0'], ['圖傳', '9.4', 'vtx:0'],['機架', '10', 'frame:0'], ['相機與雲台', '11', 'camera:0']] },
    { id: 'tractor', name: '曳引機', en: 'Tractor', domain: 'vehicle', status: 'ok', hash: '#machinery', feat: 'tractor', thumb: 'img/topics/tractor.webp',
      blurb: '以實驗室的 Fiat 311R 剖切教具為本：柴油引擎、傳動、液壓舉升與三點懸吊。', meta: '6 章 18 節',
      keys: 'tractor fiat someca 柴油 引擎 離合器 變速箱 差速器 液壓 pto 三點懸吊',
      own: [['PTO 動力輸出', '3.6', 'machinery:15'], ['液壓泵與控制閥', '4.1', 'machinery:16'], ['三點懸吊', '4.3', 'machinery:17']] },
    { id: 'car', name: '汽車', en: 'Car', domain: 'vehicle', status: 'ok', hash: '#car', feat: 'car', thumb: 'img/topics/car.webp',
      blurb: '以 Countach LP400 為例：V12 DOHC 引擎、縱置中置佈局與五速手排傳動。', meta: '6 章 16 節',
      keys: 'car lamborghini countach v12 dohc 化油器 點火 懸吊 碟煞',
      own: [['點火系統', '2.6', 'car:6'], ['縱置中置佈局', '3.5', 'car:10'], ['懸吊', '6.2', 'car:12']] },
    { id: 'engines', name: '引擎種類', en: 'Engine Types', domain: 'vehicle', status: 'ok', hash: '#engines', thumb: 'img/topics/engines.webp',
      blurb: '外燃與內燃、四行程與二行程、直列、V 型、水平對臥與轉子引擎：以剖切 3D 比較曲柄排列與點火時序。', meta: '9 種型式',
      keys: 'engine types steam two-stroke four-stroke inline v8 v12 boxer wankel rotary 蒸汽機 外燃機 內燃機 二行程 四行程 直列 對臥 轉子 點火順序',
      own: [['蒸汽機（外燃機）', '1', 'engines:0'], ['二行程', '2', 'engines:2'], ['曲柄排列與點火順序', '3', 'engines:3'], ['轉子引擎', '4', 'engines:8']] },
    { id: 'computer', name: '電腦', en: 'Computer', domain: 'computing', status: 'plan', blurb: '［一句話介紹］', keys: 'computer cpu' },
    { id: 'semiconductor', name: '半導體', en: 'Semiconductor', domain: 'computing', status: 'plan', blurb: '［一句話介紹］', keys: 'semiconductor transistor 電晶體 晶片' },
    { id: 'camera', name: '相機', en: 'Camera', domain: 'optics', status: 'plan', blurb: '［一句話介紹］', keys: 'camera lens 鏡頭 感光元件' },
    { id: 'relativity', name: '相對論', en: 'Relativity', domain: 'physics', status: 'plan', blurb: '［一句話介紹］', keys: 'relativity einstein' },
    { id: 'nuclear', name: '核能', en: 'Nuclear Energy', domain: 'energy', status: 'plan', blurb: '［一句話介紹］', keys: 'nuclear fission 核分裂 反應爐' },
  ];
  window.TOPIC_REG = { DOMAINS, TOPICS, get: id => TOPICS.find(t => t.id === id) };
})();
