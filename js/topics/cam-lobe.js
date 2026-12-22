// 原理圖鑑｜曳引機精細引擎的凸輪輪廓（配合 CAD 挺桿的圓弧底，半徑 RF 場景單位；推測）
// 作法：凸輪轉到每個角度 t，挺桿底圓弧都要在升程 LIFT_P·cos²(2πt/D) 的位置；這些圓弧掃過的範圍都切掉，剩下的就是凸輪，
// 所以挺桿剛好貼著凸輪、不會陷進去。2.2 的正時滑桿改變開啟期 D 時即時重算（同一個 D 的輪廓只算一次）。
const RF = 0.17;
// D：開啟期（曲軸角，度）。回傳 [[半徑, 角度 rad]…]，角度 0 = 凸輪鼻，繞一圈
function lobeProfile(D, { CAM_RB, LIFT_P, rf = RF, nose = 72, base = 24 }) {
  const half = D * Math.PI / 720, k = 2 * Math.PI / (D * Math.PI / 180), M = 180, foot = [];
  for (let i = -M; i <= M; i++) { const t = half * i / M; foot.push([t, CAM_RB + rf + LIFT_P * Math.cos(k * t) ** 2]); }
  const radius = a => {
    let r = Infinity;
    for (const [t, c] of foot) { const s = c * Math.sin(a - t); if (Math.abs(s) < rf && Math.cos(a - t) > 0) r = Math.min(r, c * Math.cos(a - t) - Math.sqrt(rf * rf - s * s)); }
    return Math.max(CAM_RB, r);
  };
  const out = [];
  for (let i = 0; i < nose; i++) { const a = -half + 2 * half * i / nose; out.push([radius(a), a]); }
  for (let i = 0; i < base; i++) out.push([CAM_RB, half + (2 * Math.PI - 2 * half) * i / base]);
  return out;
}
// 取代 engine-detail.js 的 lobeOne(D, beta)；beta：凸輪鼻角度（凸輪軸本機座標，度）
export function makeLobeOne({ THREE, extX, u, CAM_RB, LIFT_P }) {
  const seen = new Map();
  return (D, beta) => {
    let sh = seen.get(D);
    if (!sh) { sh = new THREE.Shape(); lobeProfile(D, { CAM_RB, LIFT_P }).forEach(([r, a], j) => sh[j ? 'lineTo' : 'moveTo'](-r * Math.sin(a), r * Math.cos(a))); sh.closePath(); if (seen.size > 60) seen.clear(); seen.set(D, sh); }
    return extX(sh, u(13), 1).rotateX(beta * Math.PI / 180);
  };
}
