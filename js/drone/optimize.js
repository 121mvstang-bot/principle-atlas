// 原理圖鑑｜無人機頁：效能：合併靜態網格
'use strict';
// ---- 效能：把不會互動的零件按系統合併成少數幾個網格 ----
function cleanGeom(g, M) {
  const src = g.index ? g.toNonIndexed() : g.clone();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', src.attributes.position.clone());
  if (src.attributes.normal) out.setAttribute('normal', src.attributes.normal.clone()); else out.computeVertexNormals();
  out.applyMatrix4(M);
  // 鏡像變換要翻面
  if (M.determinant() < 0) {
    const p = out.attributes.position.array, n = out.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) for (let j = 0; j < 3; j++) {
      [p[i + 3 + j], p[i + 6 + j]] = [p[i + 6 + j], p[i + 3 + j]]; [n[i + 3 + j], n[i + 6 + j]] = [n[i + 6 + j], n[i + 3 + j]]; }
  }
  return out;
}
function mergeInto(meshes, parent, material) {
  parent.updateMatrixWorld(true);
  const inv = parent.matrixWorld.clone().invert();
  // 同一種實際材質先併在一起：每個零件的 draw call = 材質數；描邊只取有標 line 的零件
  const byMat = new Map(), outl = [];
  for (const m of meshes) { m.updateMatrixWorld(true); const q = cleanGeom(m.geometry, new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)), r = m.userData.real || realOf(null); if (!byMat.has(r)) byMat.set(r, []); byMat.get(r).push(q); if (m.userData.line) outl.push(q); }
  const lists = [...byMat.values()].map(l => (l.length > 1 ? mergeGeometries(l, false) : l[0])), g = mergeGeometries(lists, true), hg = outl.length ? mergeGeometries(outl, false) : null;
  [...byMat.values()].flat().concat(lists).forEach(x => x.dispose());
  meshes.forEach(m => { m.removeFromParent(); });
  const mesh = new THREE.Mesh(g, material);
  mesh.userData.sysMat = material; mesh.userData.realMats = [...byMat.keys()];
  if (hg) { const hull = new THREE.Mesh(hg, outlineMat); hull.raycast = () => {}; hull.visible = outlineMat.uniforms.px.value > 0; mesh.add(hull); }
  parent.add(mesh);
  return mesh;
}
const wireMeshes = [];
function setLook(v) {
  look = v; try { localStorage.setItem('drone.look', v); } catch (e) {}
  craft.traverse(o => { if (o.isMesh && o.userData.realMats) o.material = v === 'real' ? o.userData.realMats : o.userData.sysMat; });
  document.querySelectorAll('#look [data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
  document.getElementById('legend').classList.toggle('real', v === 'real');
  paint();
}
function optimizeScene(model) {
  craft.updateMatrixWorld(true);
  // 1) 互動零件：每組合併成一個網格
  for (const [k, g] of Object.entries(partGroups)) {
    const parent = partOfKey(k) === 'motor' ? motorPivots[idOfKey(k)].pivot : partOfKey(k) === 'cam' ? camRig.pivot : craft;
    const sys = g.meshes[0].userData.sysKey;
    const mat = g.mats[0];
    const m = mergeInto(g.meshes, parent, mat);
    m.userData.pk = k; m.userData.sysKey = sys;
    g.meshes = [m]; g.mats = [mat];
  }
  // 2) 其他零件：按系統合併
  const bySys = {};
  model.traverse(o => { if (o.isMesh && o.material !== outlineMat && !o.userData.pk) (bySys[(o.userData.sysKey || 'frame') + (isWire(o) ? '|w' : '')] ||= []).push(o); });
  for (const k of Object.keys(bySystem)) delete bySystem[k];
  wireMeshes.length = 0;
  for (const [key, list] of Object.entries(bySys)) {
    const [sys, w] = key.split('|');
    const col = SYSTEMS[sys] ? SYSTEMS[sys].color : SYSTEMS.frame.color;
    const mat = sys === 'frame' && !w ? toon(col).clone() : toon(col);
    const m = mergeInto(list, craft, mat);
    m.userData.sysKey = sys; (bySystem[sys] ||= []).push(m);
    if (w) { wireMeshes.push(m); continue; }
    if (sys === 'frame') { m.userData.pk = 'frame:main'; partGroups['frame:main'] = { meshes: [m], mats: [mat], color: col, merged: true }; }
  }
  for (const g of Object.values(partGroups)) if (!g.merged) (bySystem[g.meshes[0].userData.sysKey] ||= []).push(g.meshes[0]);
  for (const p of Object.values(props)) (bySystem.prop ||= []).push(...p.orig);
}

