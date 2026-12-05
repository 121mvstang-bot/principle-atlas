// 原理圖鑑｜曳引機的「流體」外觀：各流體的管路（車身座標，+x 車頭、+y 上、+z 右）與液體。通用的畫法、動畫、圖例見 mach-flow.js。
// 路線沿 3D 模型上看得到的零件走（12/03 v1.06 模型：油箱內出油管、輸油泵、雙聯柴油濾清器、降低並剖開的噴油泵、噴油嘴、加粗的油浴式空濾與進氣斗、
// 進氣管與歧管、排氣歧管與消音器、水泵、上水管、剖開的水箱、下水鋼管、油底殼、機油濾清器、液壓齒輪泵與兩支油管）；
// 看不到的內部通道（缸體水套、主油道、泵內油道、油箱 → 輸油泵、輸油泵 → 濾清器 → 噴油泵的低壓油管走法）依一般配置畫，位置為推測（mach-parts.js fl_* 註明）。
// 液壓油管直接沿 tractor-lab.js 建好的兩支油管的曲線（userData.curve），油管改走線時流體跟著走。
// 液體照容器內部形狀：油箱（圓角箱）、油底殼（同 tractor-lab SUMP 的側面輪廓）、水箱、空濾油杯（同 tractor-model airAndHoses 的油杯剖面）、
// 變速箱殼（向原模型殼體內壁打射線量出斷面）、左右最終減速殼（同 tractor-drive.js 的跑道形輪廓）。
// 座標的出處寫在各段；tractor-model.js／tractor-lab.js 改了幾何時要一起改。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createFlow, crankClock, valveFlow } from './mach-flow.js?v=1110';
import * as DT from './tractor-drive.js?v=1110';
import { LIFT as LIFT_M } from './tractor-model.js?v=1110';   // 輸油泵位置（同一份模組，曳引機頁已載入）；低壓油管實體點 FUEL_PIPES 只作參考（12/04 F3 改成示意路線）

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 流體顏色（12/03 F2 重整）：七種色相分開（黃、藍、紅→灰、青綠、棕、橘、紫），明度相近，淺色背景上都清楚。
// 進氣藍和 2.1 四行程圖例同色系；排氣從紅（排氣門出口，熱）漸變到灰（尾管，冷）；液壓油橘和 4.1／4.2 壓力管的油珠同色
export const FLUIDS = {
  fuel: { name: '燃油', en: 'Diesel', color: '#e9b100', pid: 'fl_fuel' },
  air: { name: '進氣', en: 'Intake air', color: '#3d93e6', pid: 'fl_air' },
  exh: { name: '排氣', en: 'Exhaust', color: '#e03131', color2: '#7f8893', pid: 'fl_exh' },
  cool: { name: '冷卻水', en: 'Coolant', color: '#12b886', pid: 'fl_cool' },
  oil: { name: '機油', en: 'Engine oil', color: '#9c5a1c', pid: 'fl_oil' },
  hyd: { name: '液壓油', en: 'Hydraulic oil', color: '#f08c00', pid: 'fl_hyd' },
  gear: { name: '齒輪油', en: 'Gear oil', color: '#9c36b5', pid: 'fl_gear' },
};
// 冷卻水的溫度色（12/04 F3）：冷（青綠，同 FLUIDS.cool）→ 中（黃綠）→ 熱（橘紅）；T2t：水溫 → 顏色位置 0–1
// 12/04 W1：加了暖機（冷車 ≈ 環境溫度 → 工作溫度 85–90 °C），色條改成 30–100 °C；60 °C 以下維持冷色，暖機的前段看得出「還是冷的」
export const COOL_T = { color3: '#9cc13a', color2: '#f0641e', scale: ['30', '100 °C'] };
export const T2t = T => Math.max(0, Math.min(1, (T - 30) / 70));
// 冷卻水顏色（tractor-flow、car-flow 共用）：c = { T：引擎水溫, Tr：水箱裡的水溫, o：節溫器開度 0–1 }, amb：環境溫度。
// 回傳 grad：{ cool：引擎內迴路（g 0 = 水泵入口 → 1 = 缸頭出水口）, coolR：節溫器之後（上水管 g 1 → 散熱管 → 下水管 g 0）}、出水／回水溫度
// 溫差放大為示意（實際約 5–10 °C）：節溫器開得小、流過水箱的水少，出水箱的水反而更冷；關著時水箱整個維持 Tr
export function coolGrad(c, amb) {
  const Th = c.T + 3, a = Math.min(1, c.o * 4), Tin = c.Tr + (Th - c.Tr) * a, Tout = Tin - Math.max(0, Tin - amb) * (0.15 + 0.25 * (1 - c.o)) * a;
  const Tp = c.T - 2 + (Tout - (c.T - 2)) * c.o;   // 水泵入口：旁通的熱水與水箱回來的冷水混合
  return { grad: { cool: [T2t(Tp), T2t(Th) - T2t(Tp)], coolR: [T2t(Tout), T2t(Tin) - T2t(Tout)] }, Th, Tout: c.o > 0 ? Tout : Tp };
}
const RATED = 2400, ENG_IDLE = 750;
// 額定轉速（2,400 rpm）時的光點速度（場景單位／秒，示意；實際流速見各節說明）
// 管徑（12/03 F2）：比照實際管徑（1 單位 = 0.1535 m）再取管內徑的約七成，內部通道更細：
// 低壓油管 Ø8 mm → r 0.024、高壓油管 r 0.016、回油 0.015；進氣管 Ø60 mm → 主管 r 0.085、進氣道 0.045；排氣主管 r 0.085、排氣道 0.045；
// 水管 Ø35 mm → r 0.06、水套 0.045、散熱管 0.028；機油主油道 0.03、分支 0.02；液壓油管 = 實體油管半徑 × 0.6
// 進氣、排氣、高壓油管不在這裡：跟著曲軸角與各缸氣門／噴油時機走（F.tick）
const SPEED = { fuel: 1.0, fuelRet: 0.35, cool: 2.0, coolR: 2.0, oil: 1.4, oilDrain: 0.5, hyd: 2.6, hydRet: 2.6, gear: 0 };

// ctx：{ stage, root（程序零件群組，車身座標）, markDirty, outlines, CYL_X, hydPipes() → [壓力管, 回油管]（網格，userData.curve）,
//        parts(key) → 原模型某組的網格（變速箱殼量內壁用）, hidden(), start()（圖例「起動引擎」）}
export function tractorFlow(ctx) {
  const X = ctx.CYL_X;   // 第 1 缸在前
  const inV = X.map(x => x + 0.16), exV = X.map(x => x - 0.16);   // 進氣門、排氣門（車身 x；量自配氣機構）
  const INJ = [-2.91, -3.46, -4.01, -4.56];                         // 噴油嘴（原模型，缸頭右側頂上 y 0.15、z 0.54）
  const PX = [-3.15, -3.38, -3.61, -3.84], PZ = 1.42;              // 噴油泵柱塞（tractor-model.js injCut：1–4 由前往後、z = INJ_WIN.z + 0.17）
  const PY0 = -1.1, PY1 = -0.66;                                     // 泵內低壓油道（柱塞下方）、出油閥（泵頂，INJ_WIN.y1 = −0.7 之上）
  const LIFT = V(LIFT_M.px, (LIFT_M.y0 + LIFT_M.y1) / 2, (LIFT_M.z0 + LIFT_M.z1) / 2);   // 輸油泵（12/03 T2：tractor-model.js LIFT，S1 依影片 walk2_t01–02 放在噴油泵剖窗前兩組下方）
  const defs = [];
  // ---- 燃油 ----
  // 12/04 F3（使用者：「燃油管線好複雜」）：改成一眼看得懂的示意路線，一圈不交叉：
  //   油箱 → 右後方往下 → 泵下方往前 → 輸油泵（後 → 前）→ 從泵下方往後 → 右後角往上 → 缸頭後端上方橫到左側 → 濾清器後杯 → 前杯（直通）→
  //   左前角往上 → 缸頭前端上方橫回右側 → 噴油泵前端 → 泵內油道（前 → 後）→ 4 支高壓油管（同一形狀、平行排開）→ 噴油嘴；
  //   噴油嘴回油管（細、只在聚焦燃油時顯示）直接往上回油箱。
  //   實體油管（FUEL_PIPES）從缸頭中段橫過、在輸油泵前後繞 U 形；流體線為了清楚，橫越改在缸頭前後兩端（避開 4 支高壓油管），
  //   油箱出口、濾清器內流向（後 → 前，同實體）、泵內油道流向為示意（推測，mach-parts.js fl_fuel 註明）
  const YM = (LIFT_M.y0 + LIFT_M.y1) / 2, ZB = LIFT_M.z1 - 0.06, XR = -5.0, XF = -2.62, YT = 0.6;   // XR、XF：缸頭上方在這兩處有空隙（避開後端吊耳、油箱托架）   // 輸油泵接頭高度／z；後、前橫越的 x；缸頭上方橫越高度
  defs.push({ id: 'fuel', ...FLUIDS.fuel, space: { hp0: 0.5, hp1: 0.5, hp2: 0.5, hp3: 0.5 }, paths: [
    { pts: [[-3.7, 0.76, 0.25], [-4.4, 0.76, 0.6], [-4.66, 0.72, 1.05], [-4.68, 0.4, 1.6], [-4.68, -0.6, 1.8], [-4.6, -1.3, 1.8], [-4.3, -1.36, ZB], [LIFT_M.x0 - 0.03, YM, ZB]], r: 0.024 },   // 油箱 → 輸油泵後端
    { pts: [[LIFT_M.x0 - 0.03, YM, ZB], [LIFT.x, YM, ZB], [LIFT_M.x1 + 0.03, YM, ZB]], r: 0.03, arrows: false },                                                            // 輸油泵內（後 → 前）
    { pts: [[LIFT_M.x1 + 0.03, YM, ZB], [-2.98, -1.5, ZB], [-3.1, -1.62, 1.8], [-3.6, -1.62, 1.8], [-4.6, -1.62, 1.8], [XR, -1.45, 1.72], [XR, -0.6, 1.6], [XR, 0.3, 1.35],
      [XR, YT, 0.7], [XR, YT, -0.7], [XR, 0.3, -1.4], [-4.8, -0.4, -1.6], [-4.72, -0.88, -1.6]], r: 0.024 },                                                                  // 輸油泵 → 右後角往上 → 缸頭後端上方 → 濾清器後杯
    { pts: [[-4.72, -0.88, -1.6], [-4.45, -1.05, -1.66], [-3.47, -1.05, -1.66], [-3.2, -0.88, -1.6]], r: 0.03 },                                                              // 雙聯濾清器（後杯 → 前杯）
    { pts: [[-3.2, -0.88, -1.6], [XF - 0.06, -0.4, -1.6], [XF, 0.3, -1.4], [XF, YT, -0.7], [XF, YT, 0.7], [XF, 0.3, 1.32], [XF - 0.06, -0.6, PZ], [-2.95, PY0 + 0.12, PZ], [-2.98, PY0, PZ]], r: 0.024 },   // 濾清器 → 缸頭前端上方 → 噴油泵前端
    { pts: [[-2.98, PY0, PZ], [-3.98, PY0, PZ]], r: 0.034 },                                                                                                                  // 泵內低壓油道（前 → 後，柱塞下方）
    ...PX.map((x, i) => ({ pts: [[x, PY0, PZ], [x, PY1, PZ], [x, -0.42, 1.36], [x + (INJ[i] - x) * 0.55, 0.3, 0.98], [INJ[i], 0.44, 0.72], [INJ[i], 0.16, 0.54]], r: 0.018, sp: 'hp' + i })),   // 柱塞 → 高壓油管 → 噴油嘴（每缸一段：噴油時才流）
    { pts: [[-2.91, 0.3, 0.5], [-4.3, 0.3, 0.5], [-4.3, 0.76, 0.45]], r: 0.012, sp: 'fuelRet', minor: true, arrows: false },                                                  // 回油管（細；只在聚焦燃油時顯示）
  ], fills: [
    // 油箱（tractor-model.js：RoundedBox 3.3 × 0.87 × 2.7、圓角 0.3、中心 (−3.85, 1.105, 0)），內面內縮 0.05，約六分滿
    { geo: new RoundedBoxGeometry(3.2, 0.77, 2.6, 4, 0.25).translate(-3.85, 1.105, 0), level: 1.2, opacity: 0.24 },
  ], st: [{ t: '油箱', at: [-2.6, 1.45, 1.1], main: true }, { t: '輸油泵', at: [LIFT.x, LIFT.y - 0.1, LIFT.z + 0.15] }, { t: '柴油濾清器', at: [-3.96, -1.75, -1.75] },
    { t: '噴油泵', at: [-3.4, -1.05, PZ + 0.1], main: true }, { t: '噴油嘴', at: [INJ[1], 0.3, 0.6] }, { t: '回油管', at: [-3.6, 0.42, 0.5] }] });
  // ---- 進氣：進氣斗 → 頂蓋 → 中央管往下衝到油面 → 轉向往上穿過濾網 → 出口 → 進氣管橫過引擎前端 → 左側進氣歧管 → 各缸進氣門 ----
  // 空濾（tractor-model.js airAndHoses）：中心 (−2.04, z 1.55)、筒半徑 0.38、整組抬高 OY 0.25；進氣斗朝 66°（+x 量起）、高 SY 1.12 + 0.25、口在中心外 0.58
  const OB = { x: -2.04, z: 1.55, kr: 0.38 / 0.26, oy: 0.25 }, SA = 66 * Math.PI / 180, sd = [Math.cos(SA), Math.sin(SA)];
  const IP = [[-2.06, 0.8, 1.2], [-2.1, 0.72, 1.0], [-1.9, 0.6, 0.8], [-1.76, 0.49, 0.58], [-1.75, 0.46, 0.25], [-1.75, 0.46, -0.3],
    [-1.84, 0.41, -0.62], [-2.02, 0.22, -0.79], [-2.18, 0.0, -0.84], [-2.33, -0.11, -0.86], [-2.42, -0.12, -0.95], [-2.52, -0.12, -1.0]];   // 同 tractor-model.js airAndHoses 的進氣管
  const sc = k => [OB.x + sd[0] * k, 1.37, OB.z + sd[1] * k];
  defs.push({ id: 'air', ...FLUIDS.air, space: { air: 0.9, in0: 0.5, in1: 0.5, in2: 0.5, in3: 0.5 }, paths: [
    { pts: [sc(0.62), sc(0.4), sc(0.18), [OB.x, 1.3, OB.z], [OB.x, 1.0, OB.z], [OB.x, 0.6, OB.z], [OB.x, 0.3, OB.z], [OB.x - 0.08, 0.25, OB.z - 0.17], [OB.x - 0.06, 0.55, OB.z - 0.26],
      [-2.08, 0.75, 1.24], ...IP.slice(1)], r: 0.065, sp: 'airC' },                                                    // 空濾 → 進氣管（12/04 F3：各缸吸氣的平均，略有起伏）
    { pts: [IP[IP.length - 1], [-3.0, -0.12, -1.0], [X[3] - 0.15, -0.12, -1.0]], r: 0.065 },                             // 進氣歧管（每次有一缸進氣門打開就一陣，兩圈 4 陣）
    ...inV.map((x, i) => ({ pts: [[x, -0.12, -1.0], [x + 0.09, -0.25, -0.68], [x + 0.05, -0.45, -0.3], [x, -0.75, -0.05]], r: 0.038, sp: 'in' + i })),   // 進氣道：繞過同 x 的推桿（z −0.63）；只在該缸進氣門打開時流
  ], st: [{ t: '油浴式空濾', at: [OB.x + 0.2, 1.1, OB.z + 0.45], main: true }, { t: '進氣管', at: [-1.75, 0.55, 0.0] }, { t: '進氣歧管', at: [-3.6, -0.05, -1.05], main: true }] });
  // ---- 排氣：各缸排氣門 → 排氣歧管 → 下行排氣管 → 車底往後 → 消音器 → 尾管（同 tractor-model.js buildLeftSide 的座標）----
  defs.push({ id: 'exh', ...FLUIDS.exh, space: { exh: 1.3, ex0: 0.5, ex1: 0.5, ex2: 0.5, ex3: 0.5 }, paths: [
    ...exV.map((x, i) => ({ pts: [[x, -0.75, -0.05], [x - 0.05, -0.5, -0.4], [x - 0.09, -0.52, -0.68], [x - 0.05, -0.7, -1.05], [x - 0.1, -0.86, -1.22]], r: 0.038, g: [0, 0.08], sp: 'ex' + i })),   // 排氣道：繞過推桿；只在該缸排氣門打開時流
    { pts: [[-2.95, -0.86, -1.22], [-5.37, -0.86, -1.22], [-5.5, -0.93, -1.33], [-5.55, -1.1, -1.6], [-5.55, -1.28, -1.72], [-5.55, -3.05, -1.72], [-5.55, -3.45, -1.72], [-5.85, -3.76, -1.73],
      [-6.35, -3.8, -1.74], [-8.15, -3.8, -1.74], [-8.4, -3.83, -1.77], [-8.5, -4.05, -1.86], [-8.58, -4.38, -2.02], [-8.66, -4.7, -2.2]], r: 0.075, g: [0.08, 1] },   // g：顏色由熱（紅）漸變到冷（灰）
  ], st: [{ t: '排氣歧管', at: [-4.2, -0.9, -1.3], main: true }, { t: '消音器', at: [-7.2, -3.7, -1.8], main: true }, { t: '尾管', at: [-8.66, -4.6, -2.2] }] });
  // ---- 冷卻水：水泵 → 缸體水套（缸套兩側）→ 往上進缸頭 → 缸頭前端出水口（節溫器）→ 上水管 → 水箱上水室 → 散熱管往下 → 下水室 → 下水鋼管 → 水泵 ----
  // 水箱（原模型 mesh_7；12/03 T2 往前移到 x −1.10～−0.40（tractor-model.js RAD），上水室 y 0.45～1.0）；右半剖開（tractor-model.js radcut：z > 0.42、y > −0.3），剖面裡看得到散熱管裡的水
  const UP = [[-2.19, 0.2, 0], [-2.13, 0.36, 0], [-2.13, 0.44, 0], [-2.11, 0.59, -0.02], [-2.02, 0.70, -0.04], [-1.86, 0.72, -0.05], [-1.62, 0.73, -0.05], [-1.45, 0.73, -0.05], [-1.07, 0.72, -0.05], [-0.76, 0.8, 0]];   // 同 coolhose
  const LP = [[-1.08, -1.78, -1.06], [-1.5, -1.78, -1.1], [-1.9, -1.76, -1.1], [-2.0, -1.72, -1.05], [-2.02, -1.55, -0.85], [-2.0, -1.2, -0.4], [-1.99, -1.06, -0.1]];   // 同 coolpipe（水箱左下角 → 水泵）
  // 12/04 F3（使用者：冷卻水要看得出溫度高低）：g = 沿迴路的水溫位置（0 = 最冷：水箱下水室出口；1 = 最熱：缸頭出水口、節溫器、上水管）。
  // 實際顏色 = gb + gk × g（F.tick 依引擎狀態算：熄火整圈同色、節溫器關著時溫差小、轉速／負載高時出水口較熱）。
  // sp 'coolR'：節溫器之後往水箱的那一側（上水管、散熱管、下水管）；節溫器關著（暖機）時幾乎不流，水只在水套裡循環（旁通）
  defs.push({ id: 'cool', ...FLUIDS.cool, ...COOL_T, paths: [
    ...[0.44, -0.44].map(z => ({ pts: [[-2.0, -0.75, 0], [-2.2, -0.95, z * 0.6], [-2.55, -1.08, z], [-5.15, -1.08, z], [-5.3, -0.8, z], [-5.3, -0.42, z * 0.7], [-2.6, -0.42, z * 0.5], [-2.3, -0.15, 0], ...UP.slice(0, 3)], r: 0.042, g: [0.12, 1] })),   // 水泵 → 缸體水套 → 缸頭 → 節溫器（越走越熱）
    { pts: UP.slice(2), r: 0.06, sp: 'coolR', g: [1, 1] },                                                                                                    // 上水管（最熱）
    ...[-0.85, -0.3, 0.3, 0.85].map(z => ({ pts: [[-0.76, 0.8, 0], [-0.75, 0.62, z], [-0.75, 0.3, z], [-0.75, -1.4, z], [-0.78, -1.6, z * 0.7], [-0.95, -1.72, -0.85], [LP[0][0], LP[0][1], LP[0][2]]], r: 0.026, sp: 'coolR', g: [1, 0] })),   // 散熱管（4 條代表）→ 下水室：由上往下變冷
    { pts: [...LP, [-2.0, -0.75, 0]], r: 0.05, sp: 'coolR', g: [0, 0.1] },   // 下水鋼管 → 水泵（最冷）
  ], fills: [{ box: [-1.02, -1.5, -1.2, -0.47, 0.97, 1.2], level: 0.88, opacity: 0.2 }],
    st: [{ t: '水泵', at: [-2.0, -0.62, 0.2], main: true }, { t: '水套', at: [-4.0, -1.0, 0.5] }, { t: '節溫器', at: [-2.13, 0.5, 0.1] }, { t: '水箱', at: [-0.75, 1.0, 0.9], main: true }, { t: '下水管', at: [-1.6, -1.78, -1.1] }] });   // 水箱（散熱芯＋上水室；水面在上水室裡）
  // ---- 機油：油底殼 → 濾網與吸油管（tractor-lab.js SUMP 的 PU）→ 機油泵（推測在前端）→ 左前方機油濾清器 → 主油道（缸體左側）→ 主軸承；往上到搖臂軸 → 推桿室流回油底殼 ----
  const MAIN = [-2.5, -3.22, -3.95, -4.68, -5.4], SU = { top: -2.92, bot: -3.82, x0: -5.75, x1: -0.88, zw: 1.08, t: 0.06 }, PU = [-3.75, SU.bot + SU.t + 0.13, 0.25];
  defs.push({ id: 'oil', ...FLUIDS.oil, paths: [
    // 泵出口在缸體前端內側（x −2.62，發電機內側）往上 → 從發電機頂上方往前左到濾清器座（缸體左前）→ 濾芯外圍往上 → 中心管往下 → 同一條路回缸體 → 主油道。
    // 模型的發電機擋在缸體與濾清器之間，進出濾清器的油道走法為推測
    { pts: [[PU[0], PU[1] + 0.05, PU[2]], [PU[0], PU[1] + 0.35, PU[2]], [PU[0] + 0.35, -3.1, 0.2], [PU[0] + 0.55, SU.top - 0.04, 0.15], [-2.62, -2.8, 0.0], [-2.62, -2.5, -0.4], [-2.62, -1.3, -0.55], [-2.62, -0.5, -0.56],
      [-2.55, -0.33, -0.68], [-2.3, -0.31, -1.05], [-2.08, -0.2, -1.32], [-2.04, 0.25, -1.3], [-2.0, 0.3, -1.2], [-1.98, -0.15, -1.17], [-2.2, -0.33, -0.95], [-2.5, -0.34, -0.62], [-2.52, -0.5, -0.5],
      [-2.52, -1.6, -0.5], [-2.62, -1.9, -0.72], [-2.9, -1.92, -0.75], [-5.4, -1.9, -0.75]], r: 0.03 },
    ...MAIN.map(x => ({ pts: [[Math.min(x, -2.9), -1.9, -0.75], [x, -2.15, -0.35], [x, -2.41, -0.02]], r: 0.02 })),                                                                 // 主軸承
    { pts: [[-5.4, -1.9, -0.75], [-5.42, -1.0, -0.55], [-5.4, -0.2, -0.4], [-5.35, -0.04, -0.375], [-2.55, -0.04, -0.375]], r: 0.02 },                               // 往上到搖臂軸
    { pts: [[-3.95, -0.06, -0.45], [-3.95, -0.7, -0.6], [-3.95, -1.6, -0.62], [-3.95, -2.7, -0.7], [-3.9, -3.3, -0.45]], r: 0.02, sp: 'oilDrain' },                  // 推桿室流回
    { pts: [[-4.3, -2.6, 0.32], [-4.3, -3.0, 0.35], [-4.3, -3.38, 0.35]], r: 0.02, sp: 'oilDrain', arrows: false },                                                                 // 曲軸甩下的油
  ], fills: [
    // 油底殼：側面輪廓同 tractor-lab.js SUMP（後下圓角 r 0.32、前端斜收），內縮壁厚 0.06；油面在開窗中段
    { prism: { pts: sumpIn(SU), axis: 'z', span: [-(SU.zw - SU.t) + 0.01, SU.zw - SU.t - 0.01] }, level: -3.3, opacity: 0.3 },
    // 油浴式空濾油杯（tractor-model.js airAndHoses 的油 oil：剖面 × KR、抬高 OY），油面 y −0.04 + OY
    { lathe: { pts: [[0, -0.26 + OB.oy], [0.12, -0.255 + OB.oy], [0.19, -0.215 + OB.oy], [0.232, -0.14 + OB.oy], [0.236, -0.04 + OB.oy], [0, -0.04 + OB.oy]], at: [OB.x, OB.z], kr: OB.kr }, opacity: 0.45 },
  ], st: [{ t: '油底殼', at: [-3.0, -3.25, 1.05], main: true }, { t: '機油泵', at: [PU[0] + 0.55, -2.9, 0.2] }, { t: '機油濾清器', at: [-2.04, 0.35, -1.35], main: true },
    { t: '主油道', at: [-4.4, -1.85, -0.8] }, { t: '搖臂軸', at: [-4.0, 0.02, -0.4] }] });
  // ---- 液壓油：舉升器殼（和傳動共用油）→ 回油（吸油）管往前 → 齒輪泵（tractor-model.js HYDP，引擎右前方；底部吸油口 → 泵內 → 底部出油口）→
  //      壓力管往後 → 控制閥 → 油缸；中立時經開中心閥流回殼內 ----
  const hp = ctx.hydPipes ? ctx.hydPipes() : [];
  const crv = m => m && (m.userData.curve || (m.geometry.parameters && m.geometry.parameters.path));
  const rad = m => Math.max(0.022, ((m.geometry.parameters && m.geometry.parameters.radius) || 0.045) * 0.62);
  const rev = cv => new THREE.CatmullRomCurve3(cv.getSpacedPoints(160).reverse(), false, 'centripetal');
  const hydPaths = [];
  // 顏色：壓力側深橘（g 0）、吸油／回油側淡橘（g 1，低壓）
  const hst = [];
  if (crv(hp[1])) hydPaths.push({ curve: rev(crv(hp[1])), r: rad(hp[1]), sp: 'hydRet', g: [1, 1] });       // 吸油管：舉升器殼 → 泵吸油口（曲線由前往後建，流向反過來）
  if (crv(hp[1]) && crv(hp[0])) {                                                                // 泵內：吸油口 → 齒輪 → 出油口（HYDP：y −1.32～−0.92、z 1.71～2.06）
    const a = crv(hp[1]).getPointAt(0), b = crv(hp[0]).getPointAt(0);
    hydPaths.push({ pts: [a, V(a.x, -1.2, 1.9), V((a.x + b.x) / 2, -1.08, 1.88), V(b.x, -1.2, 1.9), b], r: 0.026, sp: 'hyd', g: [1, 0], arrows: false });
    hst.push({ t: '液壓泵', at: [(a.x + b.x) / 2, -0.95, 2.0], main: true });
  }
  if (crv(hp[0])) { hydPaths.push({ curve: crv(hp[0]), r: rad(hp[0]), sp: 'hyd' });                 // 壓力管：泵出油口 → 控制閥與油缸
    const e = crv(hp[0]).getPointAt(1), m = crv(hp[0]).getPointAt(0.5); hst.push({ t: '控制閥／舉升器', at: [e.x, e.y + 0.2, e.z], main: true }, { t: '壓力管', at: [m.x, m.y + 0.1, m.z + 0.1] }); }
  if (crv(hp[1])) { const m = crv(hp[1]).getPointAt(0.4); hst.push({ t: '回油（吸油）管', at: [m.x, m.y - 0.1, m.z + 0.1] }); }
  defs.push({ id: 'hyd', ...FLUIDS.hyd, color2: '#ffc675', paths: hydPaths, st: hst });
  // ---- 齒輪油：變速箱與差速器（向原模型殼體內壁打射線量斷面）、左右最終減速殼（跑道形輪廓）的油（不流動；液壓泵也從這裡吸油）----
  const parts = k => (ctx.parts ? ctx.parts(k) : []) || [];
  const fd = [-1, 1].map(s => ({ prism: { pts: finalIn(), axis: 'z', span: [s * zHub() - 0.24, s * zHub() + 0.24] }, level: DT.AX_Y + 0.05, opacity: 0.32 }));
  defs.push({ id: 'gear', ...FLUIDS.gear, paths: [], fills: [
    // 變速箱＋差速器：x −6.8 → −13.5 每 0.28 一個斷面，中心在副軸高度；油面約到主軸（DT.Y0）下方
    { probe: { meshes: () => parts('cut_gear'), axis: 'x', a: -6.8, b: -13.45, c: [DT.YC + 0.1, 0], n: 28, k: 40, rmax: 1.15, inset: 0.05 }, level: DT.Y0 - 0.05, opacity: 0.3,
      fallback: [-13.4, -3.5, -0.92, -6.85, -2.72, 0.92] },
    ...fd,
  ], st: [{ t: '變速箱', at: [-9.6, DT.Y0 + 0.2, 1.0], main: true }, { t: '差速器', at: [DT.DIFF_X, DT.Y0, 1.0] }, { t: '最終減速', at: [DT.AX_X, DT.AX_Y + 0.6, zHub() + 0.3], main: true }] });

  const F = createFlow({ stage: ctx.stage, root: ctx.root, id: 'trflow', defs, markDirty: ctx.markDirty, outlines: ctx.outlines, hidden: ctx.hidden,
    start: ctx.start, go: 'machinery:5', goName: '2.5', rated: RATED, camera: ctx.camera, picker: ctx.picker, quiet: ctx.quiet });
  // st：{ run（引擎運轉）, crank（起動中）, rpm, paused（播放暫停或減少動態效果）, th（曲軸角，°）}
  // ctx.eng：{ OFF（各缸壓縮上死點曲軸角，點火順序 1-3-4-2）, lift(ψ, 'in'|'ex')（同 2.2 配氣機構，含 IVC、EVO 滑桿）, inj()（噴油提前角 start、噴油期 dur）}
  // ctx.tw(rpm)：2.4 熱平衡算出的水溫（°C）
  const clk = crankClock(), E = ctx.eng;
  F.tick = (dt, st) => {
    // 12/04 W1：sf＝播放速度（暫停 0、慢動作 1/50…、實速 1）。進排氣、高壓油管本來就跟著曲軸角；其他流體（低壓燃油、冷卻水、機油、液壓油）也乘上 sf，一起放慢
    const sf = st.sf ?? 1, k = st.run ? Math.max(0.2, st.rpm / RATED) * sf : 0, f = {}, gate = {};
    for (const [id, v] of Object.entries(SPEED)) f[id] = v * k;
    // 液壓：泵在轉就一直送油（中立時經開中心控制閥流回殼內，舉升時送進油缸），兩支管都在流，和 4.1 的油珠相同
    // ---- 進氣、排氣、高壓油管：跟著曲軸角（12/04 F3）。曲軸在轉（運轉或起動中）才流；各缸氣門開著才亮、光點才走 ----
    const c = clk(st.th || 0, dt), turning = (st.run || st.crank) && E;
    let extra = '';
    if (turning) {
      const ψs = E.OFF.map(o => (((st.th - o) % 720) + 720) % 720);
      const A = valveFlow(ψs, E.lift, 'in', c, { S: 0.5, SM: 0.9, cap: 2.2, capM: 4.5 }), X_ = valveFlow(ψs, E.lift, 'ex', c, { S: 0.5, SM: 1.3, cap: 2.6, capM: 5.5 });
      A.each.forEach((e, i) => { f['in' + i] = e.v; gate['in' + i] = e.g; });
      X_.each.forEach((e, i) => { f['ex' + i] = e.v; gate['ex' + i] = e.g; });
      f.air = A.v; gate.air = A.g; f.airC = (0.6 * A.vAvg + 0.4 * A.v) * 1.15 / 0.9;   // 空濾、進氣管：平均流量，跟著各缸吸氣稍有起伏
      f.exh = X_.v; gate.exh = X_.g;
      // 高壓油管：只在該缸噴油時（壓縮上死點前 start°、持續 dur°）推一下，之後慢慢暗下來
      const J = E.inj(), s0 = 720 - J.start, du = Math.max(1, J.dur), m = du / 720;
      const sc = Math.min(1, 1.6 / Math.max(1e-6, 0.5 * c.rate * m / du));
      ψs.forEach((ψ, i) => { const u = (((ψ - s0) % 720) + 720) % 720, on = u < du ? 1 : 0, g = on ? 1 : u < du + 120 ? 1 - (u - du) / 120 : 0;
        f['hp' + i] = st.run ? 0.5 * c.rate * ((1 - c.w) * on + c.w * m) / du * sc : 0; gate['hp' + i] = st.run ? (1 - c.w) * g + c.w * 0.8 : 0.15; });
      extra = c.w < 0.5 ? '進氣、排氣跟著各缸氣門開閉一陣一陣地流（點火順序 1-3-4-2），高壓油管在噴油時亮一下。' : '實速太快，進氣、排氣改顯示平均流量；選 1/50 慢動作看各缸氣門的節奏。';
      if (sf > 0 && sf < 1 && st.run) extra += '慢動作：所有流體一起放慢。';
    } else for (const id of ['air', 'airC', 'exh', 'in0', 'in1', 'in2', 'in3', 'ex0', 'ex1', 'ex2', 'ex3', 'hp0', 'hp1', 'hp2', 'hp3']) f[id] = 0;
    // ---- 冷卻水溫度（12/04 W1）：照 2.4 的暖機模擬（ctx.cool()：引擎水溫 T、水箱水溫 Tr、節溫器開度 o）上色；節溫器關著時水箱那一側不流 ----
    const cw = ctx.cool ? ctx.cool() : { T: 88, Tr: 85, o: 1, txt: '' }, amb = ctx.amb ? ctx.amb() : 30, G = coolGrad(cw, amb);
    f.coolR *= cw.o;
    const scaleTxt = `水溫 ${Math.round(cw.T)} °C（估計值）${cw.o > 0 ? `：出水 ${Math.round(G.Th)}、回水 ${Math.round(G.Tout)} °C` : ''}${cw.txt ? '；' + cw.txt : ''}`;
    return F.update(dt, { moving: (st.run || !!st.crank) && !st.paused, f, gate, grad: G.grad, fillT: { cool: T2t(cw.Tr) }, extra, scaleTxt, run: st.run, crank: !!st.crank, rpm: st.rpm, paused: st.paused });
  };
  return F;
}
// 油底殼內面的側面輪廓（x, y）：同 tractor-lab.js SUMP 的周邊（後上 → 後下圓角 → 底 → 前端斜收 → 前上），內縮 t
function sumpIn(S) {
  const t = S.t, r = 0.32 - t, pts = [[S.x0 + t, S.top]];
  for (let k = 0; k <= 8; k++) { const a = Math.PI + k / 8 * Math.PI / 2; pts.push([S.x0 + 0.32 + r * Math.cos(a), S.bot + 0.32 + r * Math.sin(a)]); }
  pts.push([S.x1 - 1.05 - t * 0.4, S.bot + t], [S.x1 - 0.3 - t * 0.3, S.bot + 0.3 + t * 0.9], [S.x1 - t, S.bot + 0.42 + t * 0.5], [S.x1 - t, S.top]);
  return pts;
}
// 最終減速殼內面輪廓（x, y）：tractor-drive.js 的跑道形（大齒圈端半徑 Rb 0.95、小齒輪端 Rp = R_FP + 0.3，轉到前上方 th）內縮 0.05
function finalIn() {
  const HD = DT.DIFF_X - DT.AX_X, Rb = 0.95 - 0.05, Rp = DT.R_FP + 0.3 - 0.05, d = DT.R_FP + DT.R_BULL, th = Math.atan2(DT.DROP, HD), px = d * Math.cos(th), py = d * Math.sin(th), t = Math.asin((Rb - Rp) / d);
  const sh = new THREE.Shape(); sh.absarc(0, 0, Rb, Math.PI / 2 - t + th, 3 * Math.PI / 2 + t + th, false); sh.absarc(px, py, Rp, -Math.PI / 2 + t + th, Math.PI / 2 - t + th, false);
  return sh.getPoints(24).map(p => [DT.AX_X + p.x, DT.AX_Y + p.y]);
}
const zHub = () => DT.DROP / Math.sin(DT.TILT);   // 最終減速殼中心 |z|（tractor-drive.js Z_HUB）
