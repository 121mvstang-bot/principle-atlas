// 原理圖鑑｜無人機頁：10 機架、6 分電板
'use strict';
// ======== 09 機架、10 分電板 ========
Object.assign(PART_NUM, { frame: '10', pm: '6' });
Object.assign(PART_NAME, { frame: '機架', pm: '分電板' });
const frameSpec = { wb: 367, fc: 40, pay: 0 };   // fc = IMU_GYRO_CUTOFF 預設
const pmSpec = { r: 1.5, div: 18.18, I: 9 };
// 材料清單重量（g）：電池、GPS、相機、圖傳為估計值
const BOM_W = [['電池 LiPo 6S 3300', 510], ['機架 MARK4 8″', 215], ['馬達 ECOII 2807 ×4', 190.4], ['飛控 Pixhawk 6C Mini', 40], ['GPS M10', 12], ['圖傳與天線', 17], ['FPV 相機', 9],
  ['電變 LANRC 45A ×4', 26.4], ['分電板 PM06 V2', 24], ['螺旋槳 8038 ×4', 24], ['數傳 SiK V3', 23.5], ['接收機 R9DS', 14.5]];

