// 原理圖鑑｜Corolla Cross 1.8 Hybrid 頁（#cross）全部模型共用的座標、齒數、系統色與狀態。介面說明：docs/CROSS_API.md
// 1 單位 = 100 mm。原點 = 前軸中心線在地面的投影、車寬中心。+x 往車尾、+y 往上。
// three.js 是右手座標，所以 +z = 車子左側（台灣的駕駛側）、−z = 右側（副駕側）。引擎在 −z、變速驅動在 +z。
export const TAU = Math.PI * 2;
export const CAR = { wb: 26.4, track: [15.6, 15.7], R: 3.41, Rl: 3.3, L: 44.6, W: 18.25, H: 16.2, front: -9.3, rear: 35.3, clear: 1.6 };   // R 無負載半徑、Rl 負載半徑；輪距、前後懸、離地高是估計值
export const WHEEL = { fl: [0, CAR.Rl, 7.8], fr: [0, CAR.Rl, -7.8], rl: [26.4, CAR.Rl, 7.85], rr: [26.4, CAR.Rl, -7.85] };
// 四根平行軸的位置（x, y；軸向都是 z）。中心距由齒數與端面模數算出（cross-gear.js）：65–53、17–53 用 2.0 mm（118、70 mm），21–73 用 2.5 mm（117.5 mm）；模數與角度是推測
export const AXIS = { input: [-2.0, 3.7], counter: [-0.8817, 4.0766], mg2: [-0.4802, 4.65], diff: [0, 3.3] };
export const TEETH = { sun: 30, planet: 23, ring: 78, ringOut: 65, counter: 53, mg2: 17, final: 21, diff: 73 };
export const RATIO = { ring: 53 / 65 * 73 / 21, mg2: 53 / 17 * 73 / 21 };   // 環齒輪、MG2 的轉速 ÷ 車輪轉速：2.834、10.838
// 引擎：曲軸在 input 軸上，第 1 缸在 −z 端（正時鏈側），缸距 80.5 + 7 = 87.5 mm
export const ENG = { bore: 0.805, stroke: 0.883, pitch: 0.875, z: [-4.05, -3.175, -2.3, -1.425], chainZ: -4.85, flyZ: -0.6, idle: 1000 };
// 每個模組可以用的空間 [[x0, y0, z0], [x1, y1, z1]]（推測；要超出請先說）
export const BOX = {
  engine: [[-4.6, 1.8, -5.3], [0.9, 8.6, -0.3]], trans: [[-3.3, 1.9, -0.3], [1.1, 6.3, 3.5]], inverter: [[-3.4, 6.4, 0.1], [0.4, 8.3, 3.4]],
  radiator: [[-8.0, 2.3, -3.6], [-6.4, 7.4, 3.6]], exhFront: [[0.2, 2.0, -4.6], [3.2, 7.4, -1.0]],
  battery: [[18.4, 3.2, -5.6], [22.6, 5.4, 5.6]], tank: [[17.8, 1.9, -5.2], [23.4, 3.1, 1.6]],
};
export const SYS = {   // 分色用的顏色、目錄名稱
  engine: { c: '#3f63c9', t: '引擎' }, fuel: { c: '#d08a1d', t: '供油與進氣' }, exhaust: { c: '#a0714d', t: '排氣' }, coolE: { c: '#1c9fb3', t: '引擎冷卻' }, coolI: { c: '#5cc9a7', t: '變頻器冷卻' },
  trans: { c: '#3d9a5f', t: '變速驅動' }, hv: { c: '#e8590c', t: '高壓電' }, lv: { c: '#e0b04a', t: '12 V 電' },
  steer: { c: '#b18be0', t: '轉向' }, brake: { c: '#d6453d', t: '煞車' }, susp: { c: '#7a9a3c', t: '懸吊' }, wheel: { c: '#5a626c', t: '車輪' }, body: { c: '#c3c9d1', t: '車身與副車架' },
};
// 五種行車情況（1.2、3.2；數值是估計值，MG1、MG2 由齒數算出）。flow：油→引擎→車輪、電池↔馬達的方向
export const MODES = {
  start: { t: '起步', v: 20, e: 0, thr: 0.25, brake: 0 }, cruise: { t: '巡航', v: 90, e: 1900, thr: 0.48, brake: 0 }, accel: { t: '急加速', v: 60, e: 3600, thr: 1, brake: 0 },
  regen: { t: '煞車回充', v: 50, e: 0, thr: 0, brake: 0.35 }, charge: { t: '停車充電', v: 0, e: 1300, thr: 0.2, brake: 0 },
};
export const wheelRpm = v => v / 3.6 / (CAR.Rl / 10) * 60 / TAU;
export function speeds(v, e) { const w = wheelRpm(v), r = w * RATIO.ring; return { wheel: w, ring: r, counter: r * TEETH.ringOut / TEETH.counter, mg2: w * RATIO.mg2, mg1: 3.6 * e - 2.6 * r }; }
export function newState() {
  return { k: 0, sub: 0, sec: '1.1', t: 0, look: 'real', mode: 'cruise', on: true, run: true, v: 0, thr: 0, load: 0,
    rpm: { e: 0, mg1: 0, mg2: 0, ring: 0, counter: 0, wheel: 0, wl: 0, wr: 0 }, ang: { e: 0, mg1: 0, mg2: 0, ring: 0, counter: 0, wheel: 0, wl: 0, wr: 0 },
    steer: 0, brake: 0, hyd: 0, regen: 0, park: 0, susp: { fl: 0, fr: 0, rl: 0, rr: 0 },
    lv: { oil: 1, coolE: 1, coolI: 1, brake: 1, fuel: 0.7, washer: 0.8, atf: 1 }, Tw: 85, Ti: 45, soc: 0.55, kwB: 0, ivcLate: 1, dip: 0, ex: 0, flags: {} };
}
