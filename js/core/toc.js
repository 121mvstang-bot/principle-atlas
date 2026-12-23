// 全書目錄：依三層分區——系統（每台機器一欄、獨立編號）、元件（各頁＋「在系統頁裡說明」的元件）、理論
// 系統的章節：無人機在下面的 drone，曳引機與汽車由 js/core/chapters.js 產生；元件與理論由 js/core/concepts.js 產生，細項在 SUB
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
  // 一列：{ n, t, to: [網址, payload], deep, tag }；沒有 to = 灰色
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const li = r => `<li${r.deep ? ' class="deep"' : ''}><button type="button" ${r.to ? `data-to="${esc(JSON.stringify(r.to))}"` : 'class="dis" disabled'}><span class="n">${r.n || ''}</span>${r.t}${r.tag ? `<span class="st">${r.tag}</span>` : ''}</button></li>`;
  const ul = rows => rows.length ? `<ul>${rows.map(li).join('')}</ul>` : '';
  const chap = c => `<div class="toc-sec"><b${c.dis ? ' class="dis"' : ''}><span class="n">${c.n}</span>${c.t}${c.dis ? `<span class="st">${c.tag}</span>` : ''}</b>${ul(c.items)}</div>`;
  const sys = (v, name, chaps) => `<section class="toc-sys" data-sys="${v}"><h4><button type="button" data-to='["${v}",null]'>${name}</button></h4>${chaps.map(chap).join('')}</section>`;
  const partRows = ([n, k, t, sub, tab, ps, pk]) => [
    { n, t, to: k[0] === '#' ? [k.slice(1), { step: 0 }] : ['drone', { open: k, tab: tab || undefined }] },   // # = 沒有對應零件的原理頁
    ...(ps || []).map((x, j) => ({ n: String(j + 1), t: x, to: [pk || 'prop', { step: j }], deep: 1 })),
    ...(sub ? [...sub.map(([ty, x], j) => ({ n: n + '.' + (j + 1), t: x, to: ['motor', { type: ty }], deep: 1 })), { t: '四種馬達比較', to: ['motor', { type: 'compare' }], deep: 1 }] : [])];
  // 元件頁、理論頁底下的細項（步驟序號 = 陣列索引）
  const SUB = {
    engine: [[1.1, '爆炸與轉動'], [2.1, '四個行程'], [3.1, '燃燒與燃料'], [4.1, '平順與耐用'], [5.1, '引擎種類']],   // [步驟, 名稱]：第 N 章第 1 步
    clutch: ['用摩擦連接兩根軸', '摩擦面數與半徑', '乾式單片離合器', '踏板與分離', '起步時的打滑', '離合器的型式'],
    gearbox: ['選一對齒輪', '三種接合方式', '同步器的換檔過程', '撥叉與互鎖', '倒檔與惰輪', '副變速與五速變速箱'],
    brake: ['領蹄與從蹄', '間隙與調整', '碟煞與熱衰退', '拉桿與油壓'],
    tyre: ['接地面積與胎壓', '斜交胎與輻射胎', '胎紋推土與滑轉率', '下陷與滾動阻力', '曳引機胎與汽車胎'],
    diff: ['轉彎時的內輪與外輪', '齒條與小齒輪', '錐齒輪差速器', '兩輪與殼的轉速', '一輪打滑與差速鎖', '差速器的型式'],
    hydraulic: ['單向閥與手壓千斤頂', '齒輪泵', '滑閥', '釋壓閥', '油缸與液壓馬達'],
    steering: ['前輪的轉角', '梯形連桿', '蝸桿與扇形齒', '方向盤到前輪的連桿', '齒條齒輪', '後傾、內傾與前束', '其他轉向方式'],
    torque: ['力臂與力矩', '齒數比', '扭矩與轉速的交換', '多級減速'],
    energy: ['功：力乘上距離', '動能與速度的平方', '功率：做得多快', '效率與跑掉的能量', '溫度與散熱'],
    pressure: ['水的深度與壓力', '兩個活塞', '粗管與細管的流速', '負載、壓力與速度', '壓力、流量與發熱'],
    friction: ['靜摩擦與動摩擦', '重量與接觸面積', '斜面與摩擦角', '滾動與滑動', '繞在圓柱上的繩子', '摩擦生熱與磨耗', '潤滑與油膜'],
  };
  const REG = window.TOPIC_REG, C = window.CONCEPTS.list, viewOf = c => c.page.split(':')[0];
  const occ = c => `<span class="occ">${c.出現處.map(o => `<button type="button" data-to="${esc(JSON.stringify([o.goto.split(':')[0], { step: +o.goto.split(':')[1] }]))}" title="${esc(o.label)}">${window.CONCEPTS.topicName(o.topic)} ${o.num}</button>`).join('')}</span>`;
  // 有獨立頁的（同一頁的多個條目只列一次），再列只在系統頁說明的
  const pages = n => [...new Set(C.filter(c => c.layer === n && c.page).map(viewOf))];
  const pageRow = v => ({ t: REG.VIEWS[v].name, to: [v, null] });
  const pageBlock = v => `<div class="toc-pg"><h4><button type="button" data-to='["${v}",null]'>${REG.VIEWS[v].name}</button></h4>${ul(SUB[v].map((t, i) => ({ n: String(i + 1), t: Array.isArray(t) ? t[1] : t, to: [v, { step: Array.isArray(t) ? t[0] : i }] })))}</div>`;
  const layer = (n, html) => { const L = REG.layer(n); return `<div class="toc-layer" id="toc-l${n}"><h3>${L.name}<small>${L.desc}</small></h3>${html}</div>`; };
  const own = pages(2).filter(v => SUB[v]), drones = pages(2).filter(v => !SUB[v]);
  document.getElementById('toc-cols').innerHTML = `
    ${layer(1, `<div class="toc-syss">${sys('machinery', '曳引機', window.MACH_CH.tocRows('tractor', 'machinery'))}${sys('car', '汽車', window.MACH_CH.tocRows('car', 'car'))}${sys('drone', '無人機', drone.map(([n, t, parts]) => ({ n, t, items: parts.flatMap(partRows) })))}</div>`)}
    <div class="toc-side">${layer(2, `${own.map(pageBlock).join('')}
      <div class="toc-pg"><h4>無人機元件</h4><ul class="two">${drones.map(v => li(pageRow(v))).join('')}</ul></div>
      <div class="toc-pg"><h4>在系統頁裡說明</h4><ul class="toc-in-sys">${C.filter(c => c.layer === 2 && !c.page).map(c => `<li><span>${c.name}</span>${occ(c)}</li>`).join('')}</ul></div>`)}
    ${layer(3, pages(3).map(pageBlock).join(''))}</div>`;
  const toc = document.getElementById('toc');
  let lastFocus = null;
  // 開啟目錄的按鈕：aria-expanded 跟著目錄開關同步（頂欄「目錄」與首頁「全書目錄」）
  const tocBtns = () => document.querySelectorAll('[data-toc]');
  tocBtns().forEach(b => { b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'toc'); });
  // 打開時捲到目前所在的主題（手機是單欄，否則要先滑過前面的系統）；層級跳轉鈕在目錄頁首
  const open = trigger => { lastFocus = trigger || document.activeElement; toc.hidden = false; if (trigger) trigger.setAttribute('aria-expanded', 'true'); toc.querySelector('[data-toc-close]').focus(); toc.scrollTop = 0;
    const h = (location.hash || '#home').slice(1).split(':')[0], V = REG.VIEWS[h] || {}, sec = toc.querySelector(`[data-sys="${h}"]`) || (V.layer > 1 ? document.getElementById('toc-l' + V.layer) : null);
    if (sec && sec.getBoundingClientRect().top > innerHeight * 0.6) sec.scrollIntoView({ block: 'start' }); };
  const close = () => { toc.hidden = true; tocBtns().forEach(b => b.setAttribute('aria-expanded', 'false')); if (lastFocus && typeof lastFocus.focus === 'function') setTimeout(() => lastFocus.focus(), 0); };
  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-toc]');
    if (trigger) { open(trigger); return; }
    if (e.target.closest('[data-toc-close]') || e.target === toc) { close(); return; }
    const j = e.target.closest('#toc [data-jump]'); if (j) { document.getElementById('toc-l' + j.dataset.jump).scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    const b = e.target.closest('#toc [data-to]'); if (!b) return;
    close(); const [v, p] = JSON.parse(b.dataset.to);
    if (p) window.LINK.go(v, p); else location.hash = v;
  });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !toc.hidden) { e.preventDefault(); close(); } });
})();
