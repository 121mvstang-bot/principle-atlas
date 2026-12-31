// 原理圖鑑｜汽車頁（AE86）：座標、系統、群組名稱、錨點、狀態
// 1 單位 = 100 mm。原點 = 前軸中心在地面的投影；+x 車尾、+y 上、+z 車子左側。日規右駕：方向盤與踏板在 −z
export const CAR = { wb: 23.95, hub: 3.114, z: 7.1, cg: [11.3, 5, 0], m: 950 };                      // 車殼模型的輪胎半徑 311 mm，比 185/60R14 的 289 mm 大一點，機構跟著車殼排
export const GEAR = [3.587, 2.022, 1.384, 1, 0.861], REV = 3.484, FINAL = 4.3;
export const TE = { c: [23, 33], 1: [35, 14], 2: [31, 22], 3: [27, 28], 5: [21, 35], f: [10, 43] };      // T50 齒數：常嚙合（主動、從動），各檔（主軸、副軸）
export const SYS = {
  engine: { c: '#3f63c9', t: '引擎' }, fuel: { c: '#d08a1d', t: '供油與進氣' }, exhaust: { c: '#a0714d', t: '排氣' }, cool: { c: '#1c9fb3', t: '冷卻' }, trans: { c: '#3d9a5f', t: '傳動' }, elec: { c: '#e0b04a', t: '電' },
  steer: { c: '#b18be0', t: '轉向' }, brake: { c: '#d6453d', t: '煞車' }, susp: { c: '#7a9a3c', t: '懸吊' }, wheel: { c: '#5a626c', t: '車輪' }, body: { c: '#c3c9d1', t: '車身' },
};
export const GROUPS = {
  'eng.block': ['engine', '汽缸體', 'Cylinder Block', '鑄鐵，四個汽缸前後排成一列。'], 'eng.head': ['engine', '汽缸頭', 'Cylinder Head', '鋁製，每缸四個氣門。'], 'eng.cover': ['engine', '汽門蓋', 'Cam Cover', '蓋住兩根凸輪軸，加機油的蓋子也在上面。'],
  'eng.crank': ['engine', '曲軸', 'Crankshaft', '把活塞的上下變成轉動，從後端送進離合器。'], 'eng.pistons': ['engine', '活塞與連桿', 'Pistons & Rods', '被燃燒的氣體往下推。'], 'eng.valves': ['engine', '氣門與凸輪軸', 'Valves & Camshafts', '進氣、排氣各一根凸輪軸。'], 'eng.belt': ['engine', '正時皮帶', 'Timing Belt', '讓凸輪軸跟著曲軸轉，轉速是一半。'], 'eng.sump': ['engine', '油底殼', 'Oil Pan', '機油平常待在這裡。'], 'eng.ign': ['elec', '分電盤與火星塞', 'Distributor & Spark Plugs', '照順序把高壓電送到四個火星塞。'],
  'fuel.intake': ['fuel', '進氣系統', 'Intake', '空氣濾清器、節氣門和進氣歧管。'], 'fuel.inj': ['fuel', '噴油嘴', 'Fuel Injectors', '每缸一支，把汽油噴在進氣門前面。'], 'fuel.tank': ['fuel', '油箱', 'Fuel Tank', '在後軸後面，靠近車尾（位置是推測）。'],
  'exh.front': ['exhaust', '排氣歧管', 'Exhaust Manifold', '四缸的廢氣先在這裡合起來。'], 'exh.rear': ['exhaust', '排氣管與消音器', 'Exhaust & Muffler', '從車底一路接到車尾，經過後軸時要往上繞。'], 'cool.eng': ['cool', '引擎水路', 'Coolant Passages', '水在引擎裡吸熱，再送去水箱。'], 'cool.rad': ['cool', '水箱與風扇', 'Radiator & Fan', '在車頭最前面，靠迎面來的風散熱。'], 'elec.batt': ['elec', '電瓶', 'Battery', '12 V，啟動馬達和車燈都靠它（位置是推測）。'],
  'tr.clutch': ['trans', '離合器', 'Clutch', '踩下踏板，引擎和變速箱就分開。'], 'tr.case': ['trans', '變速箱外殼', 'Gearbox Case', '鋁殼，前端的喇叭口罩住飛輪和離合器。'], 'tr.gears': ['trans', '五速齒輪組', 'Five-Speed Gears', '兩根軸上的齒輪一直咬著，換檔是選哪一對出力。'], 'tr.shift': ['trans', '排檔桿', 'Shift Lever', '直接插在變速箱後段上面。'],
  'tr.prop': ['trans', '傳動軸', 'Propeller Shaft', '把轉動從車頭送到車尾，分成兩截，中間有軸承吊著（推測）。'], 'tr.axle': ['trans', '後軸殼', 'Rear Axle Housing', '差速器和左右半軸都包在這一整根裡面。'], 'tr.diff': ['trans', '差速器', 'Differential', '小齒輪帶大齒輪，再分給左右後輪。'],
  'susp.front': ['susp', '前懸吊', 'MacPherson Strut', '麥花臣支柱、下臂和防傾桿。'], 'susp.rear': ['susp', '後懸吊', 'Four-Link Live Axle', '四支連桿拉前後，一支橫拉桿管左右，彈簧撐著車身。'], 'steer.col': ['steer', '轉向柱', 'Steering Column', '從方向盤往前下方伸到齒條。'], 'steer.rack': ['steer', '齒條轉向機', 'Steering Rack', '小齒輪推齒條，拉桿再扳動前輪（推測）。'],
  'brake.front': ['brake', '前煞車', 'Front Brakes', '碟盤和卡鉗，前面出的力比較多。'], 'brake.rear': ['brake', '後煞車', 'Rear Brakes', '後面也是碟煞，手煞車拉的是這兩個。'], 'brake.master': ['brake', '踏板與主缸', 'Pedals & Master Cylinder', '右腳踩的力在這裡變成油壓。'], 'brake.lines': ['brake', '煞車油管', 'Brake Lines', '從主缸分到四個車輪。'],
  'wheel.fl': ['wheel', '左前輪', 'Front Left Wheel', '管轉向，也出大部分煞車力。'], 'wheel.fr': ['wheel', '右前輪', 'Front Right Wheel', '管轉向，也出大部分煞車力。'], 'wheel.rl': ['wheel', '左後輪', 'Rear Left Wheel', '後輪負責往前推。'], 'wheel.rr': ['wheel', '右後輪', 'Rear Right Wheel', '後輪負責往前推。'],
  chk: ['body', '檢查點', 'Check Points', '五油三水要看的地方。'], 'body.frame': ['body', '骨架', 'Body Structure', '大樑、門檻和避震器座。示意的通用結構，實車是整片鋼板焊成的車殼。'], 'body.pan': ['body', '地板與中央通道', 'Floor Pan & Tunnel', '壓出凹凸的鋼板，中間的通道讓變速箱和傳動軸通過。'], 'body.fire': ['body', '防火牆', 'Firewall', '隔開引擎室和車室的鋼板，踏板和煞車主缸都鎖在上面。'],
  'body.shell': ['body', '車殼', 'Body Shell', '車門、引擎蓋和尾門都可以打開。'],
};
export const ANCHOR = { 'rad.in': [-4.85, 6.0, -1.9], 'rad.out': [-4.85, 3.2, 1.9], 'eng.top': [0.2, 7.3, 0] };
export const newState = () => ({ k: 0, sec: '1.1', t: 0, on: true, thr: 0, brake: 0, clutch: 1, gear: 1, v: 0, steer: 0, rpm: { e: 0, in: 0, prop: 0, rl: 0, rr: 0, fl: 0, fr: 0 }, ang: { e: 0, in: 0, main: 0, prop: 0, ring: 0, fl: 0, fr: 0, rl: 0, rr: 0 }, susp: { fl: 0, fr: 0, rl: 0, rr: 0 }, lat: 0, park: 0, hyd: 0, lv: { oil: 0.8, cool: 0.75, brake: 0.8 }, flags: {} });
