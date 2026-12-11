// 全書目錄：每個主題獨立編號（無人機、曳引機、汽車），最後一欄是共用原理索引（資料在 js/core/concepts.js）；原理放在第一次出現的零件底下（例：無人機 3.1）
(() => {
  const motor = [['brushed', '有刷馬達'], ['bldc', '無刷馬達'], ['servo', '伺服馬達'], ['stepper', '步進馬達']];
  const propSteps = ['動量理論', '葉素理論', '翼型與失速', '效率與螺距', '槳尖速度與噪音', '地面效應'];
  const batSteps = ['角色與規格', '電芯構造', '放電：鋰離子遷移', '充電與 CC-CV', '開路電壓與放電曲線', '內阻、壓降與發熱', '鋰電池的種類', '外形與其他電池'];
  const pmSteps = ['角色與架構', '銅箔配電與發熱', '電壓量測：分壓器', '電流量測：分流電阻', '5 V 穩壓：降壓轉換器', '電量估計'];
  const sensSteps = ['角色與配置', 'MEMS 加速度計', 'MEMS 陀螺儀', '誤差：偏差與雜訊', '姿態估計：互補濾波', '氣壓計', '磁力計與干擾', '振動與濾波'];
  const ctlSteps = ['控制架構', '動力學模型', '比例控制', 'PID 與擾動', '串級：角度環', '延遲與穩定', '混控', '狀態估計：卡爾曼濾波'];
  const comSteps = ['角色與介面', 'GNSS 測距與定位', '幾何與誤差', '無線電鏈路預算', '資料率與展頻', 'SBUS 與 UART', 'MAVLink 與頻寬', '失控保護'];
  const frSteps = ['角色與規格', '機架構型', '軸距與槳尺寸', '材料選擇', '機臂剛性與共振', '重心', '下洗遮擋', '重量與推重比'];
  const escSteps = ['角色與架構', '三相橋式逆變器', 'PWM 與佔空比', '換相時機', '指令協定', '韌體', '單顆與多合一', '損耗、發熱與選型'];
  // 無人機：[系統名稱旁的編號, 系統名稱, 零件列]；零件列 = [節號, 開啟的零件 key, 名稱, 馬達種類, 分頁, 原理頁步驟, 原理頁 key]
  // 原理頁的步驟只標序號（步驟 1、2…），不再往下編小數，避免和 9.1–9.3 這類零件節號混淆
  const drone = [['1', '無人機簡介', [['1.1', 'intro:main', '認識無人機', null, 'overview'], ['1.2', 'intro:main', '座標與姿態', null, 'frame'], ['1.3', 'intro:main', '移動方式', null, 'move']]],
    ['2–4', '動力系統', [['2', 'prop:M1', '螺旋槳', null, null, propSteps], ['3', 'motor:M1', '馬達', motor], ['4', 'esc:M1', '電子調速器', null, null, escSteps, 'esc']]],
    ['5–6', '電源', [['5', 'battery:main', '電池', null, null, batSteps, 'battery'], ['6', 'pm:main', '分電板', null, null, pmSteps, 'pm']]],
    ['7–8', '飛控', [['7', 'fc:main', '感測器', null, null, sensSteps, 'sensor'], ['8', 'fc:main', '飛行控制', null, 'pid', ctlSteps, 'control']]],
    ['9', '通訊與定位', [['9', 'gps:main', '通訊與定位原理', null, null, comSteps, 'comms'], ['9.1', 'gps:main', 'GPS'], ['9.2', 'rx:main', '接收機'], ['9.3', 'telem:main', '數傳'], ['9.4', '#vtx', '圖傳原理', null, null, ['類比與數位圖傳', '頻段與頻道', '天線與極化', '發射功率與距離', '延遲鏈'], 'vtx']]],
    ['10', '機架', [['10', 'frame:main', '機架', null, null, frSteps, 'frame']]],
    ['11', '相機與雲台', [['11', '#camera', '相機與雲台原理', null, null, ['感光元件與鏡頭', '快門與果凍效應', '曝光三要素', '雲台', 'FPV 相機與空拍相機'], 'camera']]]];
  // 陸上動力頁（曳引機／汽車同一頁，章節編號共用）：列由 js/core/chapters.js 產生；不適用目前模型的章節灰色（標「不適用」或「製作中」）
  const MCH = window.MACH_CH;
  // 引擎種類（#engines）：[分組編號, 分組名稱, [[步驟序號（js/topics/engines-data.js 的 TYPES 索引）, 名稱]]]
  const eng = [['1', '外燃與內燃', [[0, '蒸汽機（外燃機）'], [1, '單缸四行程（內燃機）']]], ['2', '行程', [[2, '單缸二行程']]],
    ['3', '汽缸數與排列', [[3, '直列 4 缸'], [4, '直列 6 缸'], [5, 'V8'], [6, 'V12'], [7, '水平對臥 4 缸']]], ['4', '轉子', [[8, '轉子引擎']]]];
  // 和無人機欄同一種層級：章（系統）是粗體標題、底下列小節（零件）；整章不適用目前模型時只留灰色標題
  const liM = (m, attr) => ([n, t, k, deep, st, cid]) => `<li><button type="button" ${k == null ? 'class="dis" disabled' : `${attr}="${k}"`}><span class="n">${n}</span>${t}${cid && k != null ? shTag : ''}${k == null ? `<span class="st">${MCH.TAG[st]}</span>` : ''}</button></li>`;
  const secM = (m, attr) => { const R = MCH.rows(m), out = [];
    R.forEach((r, i) => { if (r[3]) return; const subs = []; for (let j = i + 1; j < R.length && R[j][3]; j++) subs.push(R[j]);
      const dis = r[2] == null;
      out.push(`<div class="toc-sec"><b${dis ? ' class="dis"' : ''}><span class="n">${r[0]}</span>${r[1]}${dis ? `<span class="st">${MCH.TAG[r[4]]}</span>` : ''}</b>${dis ? '' : `<ul>${(subs.length ? subs : [r]).map(liM(m, attr)).join('')}</ul>`}</div>`); });
    return out.join(''); };
  const li = (n, t, attrs, dis, cls = '') => `<li class="${cls}"><button type="button" ${attrs} ${dis ? 'class="dis" disabled' : ''}><span class="n">${n}</span>${t}${dis ? '<span class="st">待製作</span>' : ''}</button></li>`;
  const C = window.CONCEPTS || { list: [], topicName: t => t };
  const shTag = '<span class="st sh">共用原理</span>';
  // 共用原理索引：每個原理一列，列出所有出現處（按了直接跳到該節）
  const conceptCol = `<section class="toc-concepts"><div class="toc-k">跨主題</div><h3>共用原理索引</h3>
      <ul>${C.list.map(c => `<li><b>${c.name}</b><div class="occ">${c.出現處.map(o => `<button type="button" data-cgo="${o.goto}" title="${o.label}">${C.topicName(o.topic)} ${o.num}</button>`).join('')}</div></li>`).join('')}</ul>
      <p class="toc-note">同一個原理在不同主題出現時，原理只寫一次；各主題那一節保留自己的機型數據與 3D。</p></section>`;
  document.getElementById('toc-cols').innerHTML = `
    <section><div class="toc-k">飛行載具</div><h3><button type="button" data-go="#drone">無人機</button></h3>
      ${drone.map(([n, t, parts]) => `<div class="toc-sec"><b><span class="n">${n}</span>${t}</b><ul>${parts.map(([pn, k, nm, sub, tab, ps, pk]) => li(pn, nm, `data-open="${k}"${tab ? ` data-tab="${tab}"` : ''}`)
        + (ps ? ps.map((t, j) => li(String(j + 1), t, pk ? `data-${pk}="${j}"` : `data-prop="${j}"`, false, 'deep')).join('') : '')
        + (sub ? sub.map(([ty, sn], j) => li(pn + '.' + (j + 1), sn, `data-motor="${ty}"`, false, 'deep')).join('') + li('', '四種馬達比較', 'data-motor="compare"', false, 'deep') : '')).join('')}</ul></div>`).join('')}</section>
    <div class="toc-col"><section><div class="toc-k">陸上動力</div><h3><button type="button" data-go="#machinery">曳引機</button></h3>
      ${secM('tractor', 'data-mach')}</section>
    <section class="toc-car"><div class="toc-k">陸上動力</div><h3><button type="button" data-go="#car">汽車（Countach）</button></h3>
      ${secM('car', 'data-car')}</section>
    <section class="toc-eng"><div class="toc-k">陸上動力</div><h3><button type="button" data-go="#engines">引擎種類</button></h3>
      ${eng.map(([n, t, items]) => `<div class="toc-sec"><b><span class="n">${n}</span>${t}</b><ul>${items.map(([i, nm]) => li('', nm, `data-eng="${i}"`)).join('')}</ul></div>`).join('')}</section></div>
    ${conceptCol}`;
  const toc = document.getElementById('toc');
  let lastFocus = null;
  // 開啟目錄的按鈕：aria-expanded 跟著目錄開關同步（頂欄「目錄」與首頁「全書目錄」）
  const tocBtns = () => document.querySelectorAll('[data-toc]');
  tocBtns().forEach(b => { b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'toc'); });
  // 從曳引機／汽車頁打開時，捲到該主題的欄（手機是單欄，否則要先滑過整個無人機目錄）
  const open = trigger => { lastFocus = trigger || document.activeElement; toc.hidden = false; if (trigger) trigger.setAttribute('aria-expanded', 'true'); toc.querySelector('[data-toc-close]').focus();
    const B = document.body.dataset, sec = B.view === 'machinery' ? toc.querySelector(B.model === 'car' ? '.toc-car' : '.toc-col > section') : null;
    if (sec && sec.getBoundingClientRect().top > innerHeight * 0.6) sec.scrollIntoView({ block: 'start' }); };
  const close = () => { toc.hidden = true; tocBtns().forEach(b => b.setAttribute('aria-expanded', 'false')); if (lastFocus && typeof lastFocus.focus === 'function') setTimeout(() => lastFocus.focus(), 0); };
  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-toc]');
    if (trigger) { open(trigger); return; }
    if (e.target.closest('[data-toc-close]') || e.target === toc) { close(); return; }
    const b = e.target.closest('#toc [data-open], #toc [data-motor], #toc [data-go], #toc [data-prop], #toc [data-esc], #toc [data-battery], #toc [data-pm], #toc [data-sensor], #toc [data-control], #toc [data-comms], #toc [data-vtx], #toc [data-frame], #toc [data-camera], #toc [data-mach], #toc [data-car], #toc [data-eng], #toc [data-cgo]'); if (!b) return;
    close();
    if (b.dataset.cgo) { const [v, st] = b.dataset.cgo.split(':'); window.LINK.go(v, { step: +st || 0 }); }
    else if (b.dataset.mach != null) window.LINK.go('machinery', { step: +b.dataset.mach });
    else if (b.dataset.car != null) window.LINK.go('car', { step: +b.dataset.car });
    else if (b.dataset.eng != null) window.LINK.go('engines', { step: +b.dataset.eng });
    else if (b.dataset.open && b.dataset.open[0] === '#') window.LINK.go(b.dataset.open.slice(1), { step: 0 });   // 沒有對應零件的原理頁（#camera）
    else if (b.dataset.open) window.LINK.go('drone', { open: b.dataset.open, tab: b.dataset.tab });
    else if (b.dataset.motor) window.LINK.go('motor', { type: b.dataset.motor });
    else if (b.dataset.prop) window.LINK.go('prop', { step: +b.dataset.prop });
    else if (b.dataset.esc) window.LINK.go('esc', { step: +b.dataset.esc });
    else if (b.dataset.battery) window.LINK.go('battery', { step: +b.dataset.battery });
    else if (b.dataset.pm) window.LINK.go('pm', { step: +b.dataset.pm });
    else if (b.dataset.sensor) window.LINK.go('sensor', { step: +b.dataset.sensor });
    else if (b.dataset.control) window.LINK.go('control', { step: +b.dataset.control });
    else if (b.dataset.comms) window.LINK.go('comms', { step: +b.dataset.comms });
    else if (b.dataset.vtx) window.LINK.go('vtx', { step: +b.dataset.vtx });
    else if (b.dataset.frame) window.LINK.go('frame', { step: +b.dataset.frame });
    else if (b.dataset.camera) window.LINK.go('camera', { step: +b.dataset.camera });
    else location.hash = b.dataset.go;
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !toc.hidden) { e.preventDefault(); close(); } });
})();
