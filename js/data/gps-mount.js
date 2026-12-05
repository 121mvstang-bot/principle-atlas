// 原理圖鑑｜GPS 安裝方向（無人機頁與首頁共用）
// 模型原本的機頭在 GPS 那一端；實機的機頭在另一端。載入後先在模型座標裡：
//   1. GPS 頭（外殼、M10 字樣、箭頭、LED、接頭）繞桅桿轉 180°；頂面圖案再轉 90°，箭頭才會朝機頭
//   2. GPS 線重畫成從 GPS 後方接入（沿用原線靠飛控那一段，再繞到桅桿外側）
// 之後呼叫端再把整台模型轉 180°，GPS 箭頭就指向機頭、線從後方接上。
window.reorientGPS = function (model, THREE) {
  model.updateMatrixWorld(true);
  const mast = model.getObjectByName('GPS_carbon_mast');
  const head = ['GPS_M10', 'GPS_red_status_LED', 'M10_forward_arrow', 'MOVE_R02_14_GPS_RIGHT_FORWARD'].map(n => model.getObjectByName(n)).filter(Boolean);
  if (!mast || !head.length) return;
  const c = new THREE.Box3().setFromObject(mast).getCenter(new THREE.Vector3());
  const pv = new THREE.Group(); pv.position.set(c.x, 0, c.z); model.add(pv); pv.updateMatrixWorld(true);
  const back = head.map(o => [o, o.parent]); head.forEach(o => pv.attach(o));
  pv.rotation.y = Math.PI; pv.updateMatrixWorld(true); back.forEach(([o, par]) => par.attach(o)); model.remove(pv);
  model.updateMatrixWorld(true);
  // 頂面圖案（箭頭、M10、LED）在模型裡是朝側面；再轉 90°，讓箭頭指向機頭
  const deco = ['GPS_M10', 'M10_forward_arrow', 'GPS_red_status_LED'].map(n => model.getObjectByName(n)).filter(Boolean);
  const pd = new THREE.Group(); pd.position.set(c.x, 0, c.z); model.add(pd); pd.updateMatrixWorld(true);
  const backD = deco.map(o => [o, o.parent]); deco.forEach(o => pd.attach(o));
  pd.rotation.y = -Math.PI / 2; pd.updateMatrixWorld(true); backD.forEach(([o, par]) => par.attach(o)); model.remove(pd);
  model.updateMatrixWorld(true);

  // 線從 GPS 底板凸出的接線片（PCB-005 的尾端）出來；轉完後那一端朝外（背向飛控）
  const cable = model.getObjectByName('GPS_to_GPS1'), tab = model.getObjectByName('14_GPS_RIGHT_FORWARD_PCB-005-F3_37'), gland = model.getObjectByName('14_GPS_RIGHT_FORWARD_TAO-XIAN-RTK-F3_3_1');
  if (!cable || !tab || !gland) return;
  const tb = new THREE.Box3().setFromObject(tab), gb = new THREE.Box3().setFromObject(gland), gc = gb.getCenter(new THREE.Vector3());
  const out = Math.sign(gc.z - c.z) || -1;                      // 出線方向：+1 / −1（沿 z）
  const tip = out < 0 ? tb.min.z : tb.max.z, y0 = gc.y, P = (x, y, z) => new THREE.Vector3(x, y, z);
  // 由飛控 GPS1 插頭往上（前段沿用原線，避開上板），貼著桅桿側邊往上，到 GPS 後方繞一個大彎，水平接上凸片尖端
  const d = k => tip + out * k, mz = k => c.z + out * k;           // 沿出線方向的距離（m）
  const pts = [P(-0.006, 0.1445, -0.035), P(0.0005, 0.1471, -0.0409), P(0.0069, 0.1529, -0.0495), P(0.0102, 0.164, -0.062),
    P(0.0128, 0.176, mz(-0.006)), P(0.0138, 0.190, mz(0.010)), P(0.0135, 0.205, mz(0.024)), P(0.0115, 0.220, d(-0.002)),
    P(0.008, 0.234, d(0.009)), P(0.0045, 0.246, d(0.0135)), P(0.0015, 0.2555, d(0.011)), P(gc.x, y0, d(0.005)), P(gc.x, y0, d(-0.003))];
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 120, 0.0017, 10, false);
  const m = new THREE.Mesh(geo, cable.material); m.name = cable.name; m.userData = { ...cable.userData };
  model.add(m); m.updateMatrixWorld(true); cable.parent.attach(m); cable.parent.remove(cable);
  model.updateMatrixWorld(true);
};
