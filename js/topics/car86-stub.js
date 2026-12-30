// 原理圖鑑｜AE86 引擎的簡單替身：car86-engine.js 讀不到時才用，讓其他章節照常運作
import * as THREE from 'three';
export const ENG_STEPS = [];
export function createCar86Engine(kit) { const g = kit.group('eng.block'), c = kit.group('eng.crank'), M = (q, k) => kit.M(q, k); g.add(M(new THREE.BoxGeometry(4.6, 3.4, 1.7).translate(0.3, 5.1, 0), '#8b95a1')); const f = M(new THREE.CylinderGeometry(1.3, 1.3, 0.3, 40).rotateZ(Math.PI / 2), '#3a4049'); f.position.set(2.85, 3.55, 0); c.add(f);
  return { parts: {}, grabs: [], drive: null, connect() {}, anchors: { 'eng.bell': [2.65, 3.55, 0] }, update(s) { f.rotation.x = s.ang.e; } }; }
