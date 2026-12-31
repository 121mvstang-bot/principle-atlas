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
//   thumb   卡片的縮圖（透明背景、3D 實際材質，640×360）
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
    car: { name: '汽車', layer: 1 },   // AE86（js/topics/car86-lab.js）
    carold: { name: '汽車', layer: 1, of: 'car' },   // 汽車第 5 章「舊車與新車」：場景不同所以另開一個 view，讀者看到的仍是同一頁（目錄在 js/topics/car-menu.js）
    cross: { name: '油電車', layer: 1 },
    motor: { name: '馬達', layer: 2, parent: 'drone' }, prop: { name: '螺旋槳', layer: 2, parent: 'drone' }, esc: { name: '電子調速器', layer: 2, parent: 'drone' },
    battery: { name: '鋰電池', layer: 2, parent: 'drone' }, pm: { name: '分電板', layer: 2, parent: 'drone' }, sensor: { name: '感測器', layer: 2, parent: 'drone' },
    control: { name: '飛行控制', layer: 2, parent: 'drone' }, comms: { name: '通訊與定位', layer: 2, parent: 'drone' }, vtx: { name: '圖傳', layer: 2, parent: 'drone' },
    frame: { name: '機架', layer: 2, parent: 'drone' }, camera: { name: '相機與雲台', layer: 2, parent: 'drone' },
    engine: { name: '引擎', layer: 2 },
    clutch: { name: '離合器', layer: 2 },
    gearbox: { name: '變速箱', layer: 2 },
    brake: { name: '煞車', layer: 2 },
    tyre: { name: '輪胎', layer: 2 },
    diff: { name: '差速器', layer: 2 },
    hydraulic: { name: '液壓元件', layer: 2 },
    steering: { name: '轉向', layer: 2 },
    ecvt: { name: '油電變速', layer: 2 },
    torque: { name: '力矩與傳動比', layer: 3 },
    friction: { name: '摩擦', layer: 3 },
    energy: { name: '能量與熱', layer: 3 },
    pressure: { name: '流體壓力', layer: 3 },
    magnet: { name: '電磁力', layer: 3 },
  };
  // 別名與舊網址：自動導向（#pdb → 分電板 #pm、#fc → 飛行控制 #control …）
  const REDIRECT = { pdb: 'pm', fc: 'control', flight: 'control', propeller: 'prop', tractor: 'machinery', engines: 'engine', uav: 'drone', moment: 'torque', gear: 'torque', index: 'home', '': 'home' };
  // 固定網址：外部連結與 data-goto 的步驟序號（#tyre:3、'brake:2'）不隨改版變動。
  //   頁面增刪、調換小步後，把「舊序號 → 現在的步驟」寫在這裡；內容搬到別頁時寫 '網址:序號'。沒列的頁面序號＝步驟。
  const STEPS = {
    tyre: [0, 1, 2, 3, 'machinery:18', 4],   // 4 配重與輪距 → 曳引機 6.1
    hydraulic: ['pressure:1', 0, 1, 2, 3, 4, 'machinery:10'],   // 0 兩個活塞 → 流體壓力；6 整機舉升 → 曳引機 4.2
    torque: [0, 1, 2, 3, 'machinery:7'],     // 4 曳引機 1 檔 → 曳引機 3.2
    motor: [3, 4, 5, 5, 6, 7, 9, 0, 1, 2, 10, 11, 8],   // 0–6 原本是無刷的七步；7 有刷第一步（連到整頁用 motor:7）、8 換向器、9 負載、10 伺服、11 步進、12 發熱
    engine: { 3.3: 3.6, 3.4: 3.7, 3.5: 3.8, 3.6: 3.9, atkinson: 3.1, carb: 3.3, inject: 3.4, efi: 3.5, spark: 3.6, knock: 3.7, octane: 3.8, diesel: 3.9 },   // 第 3 章插進化油器、噴射三步：舊網址 3.3–3.6 往後移；站內連結用名稱
    brake: ['energy:1', 'friction:0', 0, 1, 2, 3],   // 0 動能 → 能量與熱；1 木塊 → 摩擦；連到整頁用 brake:2
    cross: { 0: 0, 1: 1, 2: 19, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9, 11: 10, 12: 11, 13: 12, 14: 13, 15: 14, 16: 15, 17: 16, 18: 17, 19: 18, 1.1: 0, 1.2: 1, 1.3: 19, 2.1: 2, 2.2: 3, 2.3: 4, 2.4: 5, 3.1: 6, 3.2: 7, 3.3: 8, 3.4: 9, 4.1: 10, 4.2: 11, 4.3: 12, 5.1: 13, 5.2: 14, 5.3: 15, 6.1: 16, 6.2: 17, 6.3: 18, 7.1: 19 },   // 站內連結用節號（#cross:3.2）；五油三水從 1.3 搬到 7.1（12/31），舊的整數與 1.3 照舊找得到
    // 汽車改成 AE86（12/31）：前面 0–16 是 Countach 時的步驟，對到內容相近的節；站內連結用節號。1.3 五油三水搬到 6.1；第 5 章在 carold
    car: { 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 14, 6: 5, 7: 6, 8: 6, 9: 8, 10: 1, 11: 11, 12: 10, 13: 12, 14: 13, 15: 0, 16: 0, 1.1: 0, 1.2: 1, 1.3: 14, 2.1: 2, 2.2: 3, 2.3: 4, 2.4: 5, 3.1: 6, 3.2: 7, 3.3: 8, 4.1: 9, 4.2: 10, 4.3: 11, 4.4: 12, 4.5: 13, 5.1: 'carold:0', 5.2: 'carold:1', 5.3: 'carold:2', 5.4: 'carold:3', 5.5: 'carold:4', 5.6: 'carold:5', 6.1: 14 },
    vtx: [0, 1, 2, 'comms:3', 3],           // 3 發射功率與距離 → 通訊與定位「傳得到多遠」
  };
  // 首頁「系統」區：同一類的幾頁放在一張寬卡裡（要加電動車：在 pages 多一列）。[主題 id, 卡片上的名稱, 一句話]
  const FAMILY = [
    { id: 'car', name: '汽車', blurb: '先看一台老車怎麼動，再看四十年來改了什麼。', pages: [['car', '汽車', '拆開 1983 年的 AE86，再和現在的車比一比。'], ['cross', '油電車', '引擎和兩顆馬達怎麼分工，零件可以抓著轉。']] },
  ];
  // 汽車的章節：[章名, [[節號, 短名, 標題]…]]。頁面右上的目錄、全書目錄、上一步下一步都從這裡來
  const CAR = [
    ['簡介', [['1.1', '認識', '認識這台車'], ['1.2', '動力流', '動力怎麼走']]],
    ['引擎', [['2.1', '引擎本體', '四缸引擎本體'], ['2.2', '正時與氣門', '正時皮帶與雙凸輪軸'], ['2.3', '進氣與供油', '進氣與供油'], ['2.4', '點火與冷卻', '點火與冷卻']]],
    ['傳動', [['3.1', '離合器與手排', '離合器與五速手排'], ['3.2', '傳動軸', '傳動軸與萬向節'], ['3.3', '差速器', '差速器與限滑']]],
    ['底盤', [['4.1', '前懸吊', '前輪的麥花臣支柱'], ['4.2', '後軸懸吊', '整根的後軸'], ['4.3', '轉向', '轉向'], ['4.4', '煞車', '煞車'], ['4.5', '甩尾', '甩尾']]],
    ['舊車與新車', [['5.1', '供油', '供油：化油器與電子噴射'], ['5.2', '點火與氣門', '點火與氣門'], ['5.3', '煞車', '煞車：有沒有 ABS'], ['5.4', '穩定', '穩定：車身穩定系統'], ['5.5', '轉向', '轉向：助力怎麼變'], ['5.6', '撞擊', '撞擊：潰縮區與氣囊']]],
    ['保養', [['6.1', '五油三水', '五油三水']]],
  ];
  const DOMAINS = [
    { id: 'vehicle', name: '載具與機械' }, { id: 'computing', name: '電子與計算' }, { id: 'optics', name: '光學與影像' }, { id: 'physics', name: '物理' }, { id: 'energy', name: '能源' },
  ];
  const TOPICS = [
    { id: 'drone', layer: 1, name: '無人機', en: 'Multirotor Drone', domain: 'vehicle', status: 'ok', hash: '#drone', feat: 'drone', thumb: 'img/topics/drone.webp',
      blurb: '推力產生、姿態量測與閉迴路控制：從螺旋槳、無刷馬達到飛行控制器。', meta: '11 章',
      keys: 'drone uav multirotor 四旋翼 螺旋槳 馬達 電調 esc 電池 飛控 gps camera gimbal 相機 雲台 果凍效應 fpv vtx 圖傳 video transmission' },
    { id: 'tractor', layer: 1, name: '曳引機', en: 'Tractor', domain: 'vehicle', status: 'ok', hash: '#machinery', feat: 'tractor', thumb: 'img/topics/tractor.webp',
      blurb: '以實驗室的 Fiat 311R 剖切教具為本：柴油引擎、傳動、液壓舉升與三點懸吊。', meta: '7 章 20 節',
      keys: 'tractor fiat someca 柴油 引擎 離合器 變速箱 差速器 液壓 pto 三點懸吊 保養 五油三水 機油尺',
      own: [['PTO 動力輸出', '3.6', 'machinery:15'], ['液壓泵與控制閥', '4.1', 'machinery:16'], ['三點懸吊', '4.3', 'machinery:17'], ['五油三水', '7.1', 'machinery:20']] },
    { id: 'car', layer: 1, name: '汽車', en: 'Car', domain: 'vehicle', status: 'ok', hash: '#car', feat: 'car', thumb: 'img/topics/car.webp',
      blurb: '把 1983 年的 AE86 拆開來看：直列四缸、五速手排、傳動軸、整根的後軸，每一節都能動手，和現在的車放在一起比。', meta: '6 章 21 節',
      keys: 'car toyota ae86 trueno corolla levin 4a-ge dohc t-vis 分電盤 正時皮帶 後輪驅動 後驅 fr 手排 傳動軸 萬向節 限滑 lsd 麥花臣 整體式後軸 橫拉桿 齒條 碟煞 鎖死 甩尾 drift 反打 摩擦圓 五油三水 old new car ae86 carburettor injection distributor coil vvt abs esc vsc stability eps power steering crumple zone airbag seat belt crash 舊車 新車 化油器 電子噴射 分電盤 可變正時 防鎖死 車身穩定 電動輔助轉向 油壓轉向 潰縮區 氣囊 安全帶 撞擊',
      own: [['五油三水', '6.1', 'car:6.1'], ['ABS', '5.3', 'car:5.3'], ['車身穩定系統', '5.4', 'car:5.4'], ['轉向助力', '5.5', 'car:5.5'], ['潰縮區與氣囊', '5.6', 'car:5.6'], ['傳動軸與萬向節', '3.2', 'car:3.2'], ['整體式後軸', '4.2', 'car:4.2'], ['甩尾', '4.5', 'car:4.5']] },
    { id: 'cross', layer: 1, name: '油電車', en: 'Hybrid Car', domain: 'vehicle', status: 'ok', hash: '#cross', thumb: 'img/topics/cross.webp',
      blurb: '以台灣路上的 Corolla Cross 1.8 油電版為例：引擎、兩顆馬達和一組行星齒輪怎麼分工，零件可以直接抓著轉。', meta: '7 章 20 節',
      keys: 'hybrid car corolla cross toyota 2zr-fxe p610 mg1 mg2 inverter ev thsd 油電 混合動力 電動 回充 高壓電池 變頻器 阿特金森 五油三水 行車前檢查 機油 abs 麥花臣 扭力樑 胎壓',
      own: [['五油三水', '7.1', 'cross:7.1'], ['高壓電池', '4.1', 'cross:4.1'], ['變頻器與升壓', '4.2', 'cross:4.2'], ['ABS', '5.3', 'cross:5.3'], ['麥花臣懸吊', '6.1', 'cross:6.1'], ['扭力樑', '6.2', 'cross:6.2']] },
    { id: 'engine', layer: 2, name: '引擎', en: 'Engine', domain: 'vehicle', status: 'ok', hash: '#engine', thumb: 'img/topics/engines.webp',
      blurb: '從一次燃燒開始，一件一件組出單缸引擎：四行程、壓縮比、爆震、辛烷值與柴油，最後比較九種引擎。', meta: '5 章 27 小步',
      keys: 'atkinson 阿特金森 晚關 engine types steam two-stroke four-stroke inline v8 v12 boxer wankel rotary diesel octane knock piston crankshaft flywheel cam valve 蒸汽機 外燃機 內燃機 二行程 四行程 直列 對臥 轉子 點火順序 活塞 曲軸 飛輪 凸輪軸 辛烷值 爆震 壓縮比 混合比 化油器 噴油嘴 噴射 直噴 歧管噴射 氧感知器 carburettor carburetor injection injector efi 柴油 十六烷值 預燃室 潤滑 平衡重',
      own: [['化油器', '3.3', 'engine:carb'], ['汽油噴射', '3.4', 'engine:inject'], ['爆震', '3.7', 'engine:knock'], ['辛烷值', '3.8', 'engine:octane'], ['二行程', '2.5', 'engine:2.5'], ['點火順序', '4.3', 'engine:4.3'], ['轉子引擎', '5.4', 'engine:5.4'], ['蒸汽機（外燃機）', '5.5', 'engine:5.5']] },
    { id: 'clutch', layer: 2, name: '離合器', en: 'Clutch', domain: 'vehicle', status: 'ok', hash: '#clutch', thumb: 'img/topics/clutch.webp',
      blurb: '從兩片壓緊的圓盤開始，一件一件組成乾式單片離合器，再看起步打滑與四種型式。', meta: '6 小步',
      keys: 'clutch friction disc pressure plate diaphragm spring dual two-stage wet multi-plate slip 摩擦片 壓板 來令片 膜片彈簧 半離合 打滑 濕式 踏板 分離軸承' },
    { id: 'gearbox', layer: 2, name: '變速箱', en: 'Gearbox', domain: 'vehicle', status: 'ok', hash: '#gearbox', thumb: 'img/topics/gearbox.webp',
      blurb: '從兩根軸上的三對齒輪開始，看套筒、同步器、撥叉與互鎖怎麼換檔，再比較曳引機與汽車的檔位。', meta: '6 小步',
      keys: 'gearbox transmission manual synchronizer dog clutch fork interlock idler reverse range overdrive 手排 同步器 套筒 撥爪 撥叉 互鎖 惰輪 倒檔 副變速 換檔 打齒 常嚙合' },
    { id: 'brake', layer: 2, name: '煞車', en: 'Brake', domain: 'vehicle', status: 'ok', hash: '#brake', thumb: 'img/topics/brake.webp',
      blurb: '打開煞車鼓看領蹄與從蹄、磨耗怎麼調整、碟煞為什麼耐熱，以及腳力怎麼傳到車輪。', meta: '4 小步',
      keys: 'brake drum disc shoe caliper pad s-cam leading trailing self-energising fade master cylinder hydraulic 煞車鼓 蹄片 領蹄 從蹄 自增力 來令片 卡鉗 碟盤 熱衰退 主缸 煞車油 拉桿 回位彈簧' },
    { id: 'tyre', layer: 2, name: '輪胎', en: 'Tyre', domain: 'vehicle', status: 'ok', hash: '#tyre', thumb: 'img/topics/tyre.webp',
      blurb: '從鋼輪和充氣胎的接地面積開始，看簾布層、胎紋推土、滑轉率與下陷，再比較曳引機胎和汽車胎。', meta: '5 小步',
      keys: 'tyre tire contact patch inflation pressure bias radial ply bead tread lug slip traction rolling resistance sinkage 接地面積 胎壓 斜交胎 輻射胎 簾布層 胎圈 帶束層 胎紋 人字紋 滑轉率 牽引力 滾動阻力 下陷 車轍 壓實' },
    { id: 'diff', layer: 2, name: '差速器', en: 'Differential', domain: 'vehicle', status: 'ok', hash: '#diff', thumb: 'img/topics/diff.webp',
      blurb: '從轉彎時內外輪的路徑差開始，用兩根齒條推出原理，再一件一件組成錐齒輪差速器，最後比較四種型式。', meta: '6 小步',
      keys: 'differential open locking limited slip lsd torque sensing worm spider gear side gear crown wheel pinion 差速 差速鎖 限滑 行星小齒輪 半軸齒輪 盤形齒輪 打滑 扭矩偏配比' },
    { id: 'hydraulic', layer: 2, name: '液壓元件', en: 'Hydraulic Components', domain: 'vehicle', status: 'ok', hash: '#hydraulic', thumb: 'img/topics/hydraulic.webp',
      blurb: '單向閥、齒輪泵、滑閥、釋壓閥、油缸與液壓馬達：裡面長什麼樣、怎麼動、用久了哪裡會壞。', meta: '5 小步',
      keys: 'hydraulic cylinder gear pump spool valve relief check valve jack telescopic motor 油壓 千斤頂 油缸 齒輪泵 控制閥 滑閥 釋壓閥 單向閥 流量 壓力 液壓馬達' },
    { id: 'steering', layer: 2, name: '轉向', en: 'Steering', domain: 'vehicle', status: 'ok', hash: '#steering', thumb: 'img/topics/steering.webp',
      blurb: '從四個輪子共用一個圓心開始，看梯形連桿、蝸桿轉向機與齒條齒輪怎麼做到，再看車輪為什麼會自己回正。', meta: '7 小步',
      keys: 'steering ackermann worm sector pitman arm drag link tie rod ball joint rack pinion castor kingpin toe crab articulated 阿克曼 方向盤 轉向機 蝸桿 扇形齒 搖臂 拉桿 球頭 齒條 後傾 內傾 前束 蟹行 鉸接 四輪轉向 轉彎半徑' },
    { id: 'torque', layer: 3, name: '力矩與傳動比', en: 'Torque & Gear Ratio', domain: 'physics', status: 'ok', hash: '#torque', thumb: 'img/topics/torque.webp',
      blurb: '從一支扳手的力臂，到兩個齒輪怎麼拿轉速換扭矩，再把幾對齒輪串起來。', meta: '4 小步',
      keys: 'torque moment lever arm gear ratio reduction power involute 力臂 槓桿 扭矩 扭力 齒輪比 減速比 功率 效率 漸開線' },
    { id: 'friction', layer: 3, name: '摩擦', en: 'Friction', domain: 'physics', status: 'ok', hash: '#friction', thumb: 'img/topics/friction.webp',
      blurb: '用彈簧拉一塊木頭開始，看靜摩擦與動摩擦、真實接觸面積、斜面、滾動、繞繩、發熱，最後用油把表面隔開。', meta: '7 小步',
      keys: 'friction static kinetic coefficient stick-slip asperity rolling resistance capstan belt wear lubrication stribeck 摩擦係數 靜摩擦 動摩擦 打滑 黏滑 滾動阻力 摩擦角 皮帶 絞盤 磨耗 潤滑 油膜' },
    { id: 'magnet', layer: 3, name: '電磁力', en: 'Electromagnetism', domain: 'physics', status: 'ok', hash: '#magnet', thumb: 'img/topics/magnet.webp',
      blurb: '用鐵粉看磁力線，讓電流生出磁場、推開一條銅線，再把磁鐵推過線圈發電，最後看反電動勢怎麼決定速度。', meta: '5 小步',
      keys: 'magnet magnetic field electromagnetism coil solenoid lorentz force induction back emf faraday compass 磁鐵 磁場 磁力線 電磁鐵 線圈 勞侖茲力 感應 反電動勢 指北針 地磁 發電 鐵粉' },
    { id: 'ecvt', layer: 2, name: '油電變速', en: 'e-CVT', domain: 'vehicle', status: 'ok', hash: '#ecvt', thumb: 'img/topics/ecvt.webp',
      blurb: '一組行星齒輪接著引擎、小馬達和車輪。拖三顆球看轉速怎麼連動，再看引擎的力怎麼分兩路、為什麼不用換檔。', meta: '5 小步',
      keys: 'ecvt e-cvt hybrid planetary gear power split mg1 mg2 sun ring carrier psd thsd 油電 混合動力 行星齒輪 太陽齒輪 環齒輪 行星架 動力分配 無段變速 發電 馬達' },
    { id: 'energy', layer: 3, name: '能量與熱', en: 'Energy & Heat', domain: 'physics', status: 'ok', hash: '#energy', thumb: 'img/topics/energy.webp',
      blurb: '把砝碼推上斜坡、讓小車滑到停、丟一顆會彈的球，看功、動能、功率與效率，再看一塊鐵怎麼變熱又散熱。', meta: '5 小步',
      keys: 'energy work kinetic potential power efficiency heat temperature cooling fin joule watt 能量 功 動能 位能 功率 效率 焦耳 瓦特 馬力 熱 溫度 比熱 散熱 鰭片 煞停距離' },
    { id: 'pressure', layer: 3, name: '流體壓力', en: 'Fluid Pressure', domain: 'physics', status: 'ok', hash: '#pressure', thumb: 'img/topics/pressure.webp',
      blurb: '用水、管子和活塞看壓力怎麼傳、面積怎麼把力放大、細管為什麼流得快，以及壓力乘上流量變成的功率與熱。', meta: '5 小步',
      keys: 'fluid pressure pascal depth hydrostatic piston area flow rate continuity bernoulli throttling power 水壓 深度 帕斯卡 流量 流速 截面積 白努利 節流 功率 發熱' },
    { id: 'computer', layer: 1, name: '電腦', en: 'Computer', domain: 'computing', status: 'plan', keys: 'computer cpu' },
    { id: 'camera', layer: 1, name: '相機', en: 'Camera', domain: 'optics', status: 'plan', keys: 'camera lens 鏡頭 感光元件' },
    { id: 'nuclear', layer: 1, name: '核能', en: 'Nuclear Energy', domain: 'energy', status: 'plan', keys: 'nuclear fission 核分裂 反應爐' },
    { id: 'semiconductor', layer: 2, name: '半導體', en: 'Semiconductor', domain: 'computing', status: 'plan', keys: 'semiconductor transistor 電晶體 晶片' },
    { id: 'relativity', layer: 3, name: '相對論', en: 'Relativity', domain: 'physics', status: 'plan', keys: 'relativity einstein' },
  ];
  window.TOPIC_REG = { CAR, FAMILY, LAYERS, VIEWS, REDIRECT, STEPS, DOMAINS, TOPICS, get: id => TOPICS.find(t => t.id === id), layer: n => LAYERS[n - 1], byView: v => TOPICS.find(t => t.hash === '#' + v) };
})();
