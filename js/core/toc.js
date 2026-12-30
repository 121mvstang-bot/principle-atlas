// 全書目錄：依三層分區——系統（每台機器一欄、獨立編號）、元件（各頁＋「在系統頁裡說明」的元件）、理論
// 系統的章節：無人機在下面的 drone，曳引機與汽車由 js/core/chapters.js 產生；元件與理論由 js/core/concepts.js 產生，細項在 SUB
(() => {
  const motSteps = ['一圈線圈只會轉半圈', '換向器與碳刷', '負載、轉速與電流', '無刷馬達的構造', '12 個齒與 14 顆磁鐵', '六步換相', '用正弦電流磨掉抖動', 'KV 與扭力', '銅線與鐵芯的熱', '選一顆馬達', '伺服馬達：轉到指定的角度', '步進馬達：數步數定位'];
  const propSteps = ['推空氣的圓盤', '切下一小段槳葉', '翼型與失速', '螺距與葉片數', '槳尖速度與噪音', '貼近地面'];
  const batSteps = ['一包六片', '電芯裡的疊層', '放電', '充電', '電壓與剩餘電量', '內阻與壓降', '正極材料', '軟包、圓柱與方形'];
  const pmSteps = ['一條電源分四路', '銅箔要多厚', '量電壓', '量電流', '降到 5 V', '還剩多少電'];
  const sensSteps = ['板子上的感測器', '加速度計', '陀螺儀', '漂移', '合起來猜角度', '用氣壓猜高度', '指北的敵人', '振動與濾波'];
  const ctlSteps = ['一層管一層', '推力差讓機身轉', '差多少，修多少', '加上 I 和 D', '要角度，不要轉速', '慢半拍的後果', '分配給四顆馬達', '估計高度'];
  const comSteps = ['三條看不見的線', '用時間量距離', '衛星要散開', '傳得到多遠', '慢一點，傳遠一點', '搖桿變成數字', '回報要排隊', '斷線之後'];
  const frSteps = ['一副骨架', '馬達怎麼排', '槳能裝多大', '用什麼材料', '機臂會抖', '重心', '風被機臂擋住', '推力夠不夠'];
  const escSteps = ['電池與馬達之間', '六個電子開關', '佔空比', '換相的時機', '油門訊號', '韌體', '單顆與四合一', '發熱與選型'];
  // 無人機：[系統名稱旁的編號, 系統名稱, 零件列]；零件列 = [節號, 開啟的零件 key, 名稱, （保留）, 分頁, 原理頁步驟, 原理頁 key]
  // 原理頁的步驟只標序號（步驟 1、2…），不再往下編小數，避免和 9.1–9.3 這類零件節號混淆
  const drone = [['1', '無人機簡介', [['1.1', 'intro:main', '認識無人機', null, 'overview'], ['1.2', 'intro:main', '座標與姿態', null, 'frame'], ['1.3', 'intro:main', '移動方式', null, 'move']]],
    ['2–4', '動力系統', [['2', 'prop:M1', '螺旋槳', null, null, propSteps], ['3', 'motor:M1', '馬達', null, null, motSteps, 'motor'], ['4', 'esc:M1', '電子調速器', null, null, escSteps, 'esc']]],
    ['5–6', '電源', [['5', 'battery:main', '電池', null, null, batSteps, 'battery'], ['6', 'pm:main', '分電板', null, null, pmSteps, 'pm']]],
    ['7–8', '飛控', [['7', 'fc:main', '感測器', null, null, sensSteps, 'sensor'], ['8', 'fc:main', '飛行控制', null, 'pid', ctlSteps, 'control']]],
    ['9', '通訊與定位', [['9', 'gps:main', '通訊與定位原理', null, null, comSteps, 'comms'], ['9.1', 'gps:main', 'GPS'], ['9.2', 'rx:main', '接收機'], ['9.3', 'telem:main', '數傳'], ['9.4', '#vtx', '圖傳原理', null, null, ['類比與數位', '頻道別擠在一起', '天線的形狀', '眼鏡慢了多久'], 'vtx']]],
    ['10', '機架', [['10', 'frame:main', '機架', null, null, frSteps, 'frame']]],
    ['11', '相機與雲台', [['11', '#camera', '相機與雲台原理', null, null, ['看得多寬', '果凍效應', '亮度三兄弟', '雲台', 'FPV 與空拍'], 'camera']]]];
  // 一列：{ n, t, to: [網址, payload], deep, tag }；沒有 to = 灰色
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const li = r => `<li${r.deep ? ' class="deep"' : ''}><button type="button" ${r.to ? `data-to="${esc(JSON.stringify(r.to))}"` : 'class="dis" disabled'}><span class="n">${r.n || ''}</span>${r.t}${r.tag ? `<span class="st">${r.tag}</span>` : ''}</button></li>`;
  const ul = rows => rows.length ? `<ul>${rows.map(li).join('')}</ul>` : '';
  const chap = c => `<div class="toc-sec"><b${c.dis ? ' class="dis"' : ''}><span class="n">${c.n}</span>${c.t}${c.dis ? `<span class="st">${c.tag}</span>` : ''}</b>${ul(c.items)}</div>`;
  const sys = (v, name, chaps) => `<section class="toc-sys" data-sys="${v}"><h4><button type="button" data-to='["${v}",null]'>${name}</button></h4>${chaps.map(chap).join('')}</section>`;
  const partRows = ([n, k, t, sub, tab, ps, pk]) => [
    { n, t, to: k[0] === '#' ? [k.slice(1), { step: 0 }] : ['drone', { open: k, tab: tab || undefined }] },   // # = 沒有對應零件的原理頁
    ...(ps || []).map((x, j) => ({ n: String(j + 1), t: x, to: [pk || 'prop', { step: j }], deep: 1 }))];
  // 元件頁、理論頁底下的細項（步驟序號 = 陣列索引）
  const carCh = [['簡介', ['認識這台車', '動力怎麼走', '五油三水']], ['引擎', ['四缸引擎本體', '正時皮帶與雙凸輪軸', '進氣與供油', '點火與冷卻']], ['傳動', ['離合器與五速手排', '傳動軸與萬向節', '差速器與限滑']], ['底盤', ['前輪的麥花臣支柱', '整根的後軸', '轉向', '煞車', '甩尾']]];   // 同 car86-text.js、car86-eng-text.js
  const crossCh = [['簡介', ['認識這台車', '動力怎麼走', '行車前檢查']], ['引擎', ['橫著放的四缸引擎', '進氣門晚一點關', '供油與排氣', '兩套冷卻水']], ['油電傳動', ['變速驅動裡的四根軸', '引擎的力分兩路', '驅動馬達與減速', '差速器與半軸']], ['高壓電系統', ['後座下的高壓電池', '變頻器與升壓', '12 V 電瓶與安全']], ['轉向與煞車', ['電動助力轉向', '煞車：先用電，再用油', 'ABS 與電子手煞車']], ['底盤', ['前輪的麥花臣懸吊', '後輪的扭力樑', '輪胎與胎壓']]];   // 油電車：[章名, 各節標題]，順序同 js/topics/cross-text.js 的 STEPS
  const SUB = {
    engine: [[1.1, '爆炸與轉動'], [2.1, '四個行程'], [3.1, '燃燒與燃料'], [4.1, '平順與耐用'], [5.1, '引擎種類']],   // [步驟, 名稱]：第 N 章第 1 步
    clutch: ['用摩擦連接兩根軸', '摩擦面數與半徑', '乾式單片離合器', '踏板與分離', '起步時的打滑', '離合器的型式'],
    gearbox: ['選一對齒輪', '三種接合方式', '同步器的換檔過程', '撥叉與互鎖', '倒檔與惰輪', '副變速與五速變速箱'],
    brake: ['領蹄與從蹄', '間隙與調整', '碟煞與熱衰退', '拉桿與油壓'],
    tyre: ['接地面積與胎壓', '斜交胎與輻射胎', '胎紋推土與滑轉率', '下陷與滾動阻力', '曳引機胎與汽車胎'],
    diff: ['轉彎時的內輪與外輪', '齒條與小齒輪', '錐齒輪差速器', '兩輪與殼的轉速', '一輪打滑與差速鎖', '差速器的型式'],
    hydraulic: ['單向閥與手壓千斤頂', '齒輪泵', '滑閥', '釋壓閥', '油缸與液壓馬達'],
    ecvt: ['行星齒輪組', '三個轉速連成一條線', '引擎的力分成兩路', '沒有段數的變速', 'MG1 的工作與極限'],
    steering: ['前輪的轉角', '梯形連桿', '蝸桿與扇形齒', '方向盤到前輪的連桿', '齒條齒輪', '後傾、內傾與前束', '其他轉向方式'],
    torque: ['力臂與力矩', '齒數比', '扭矩與轉速的交換', '多級減速'],
    energy: ['功：力乘上距離', '動能與速度的平方', '功率：做得多快', '效率與跑掉的能量', '溫度與散熱'],
    magnet: ['磁鐵與磁力線', '電流也會生出磁場', '通電的導線會被推開', '磁鐵掃過線圈會發電', '跑起來以後的反向電壓'],
    pressure: ['水的深度與壓力', '兩個活塞', '粗管與細管的流速', '負載、壓力與速度', '壓力、流量與發熱'],
    friction: ['靜摩擦與動摩擦', '重量與接觸面積', '斜面與摩擦角', '滾動與滑動', '繞在圓柱上的繩子', '摩擦生熱與磨耗', '潤滑與油膜'],
  };
  const REG = window.TOPIC_REG, C = window.CONCEPTS.list, viewOf = c => c.page.split(':')[0];
  const occ = c => `<span class="occ">${c.出現處.map(o => `<button type="button" data-to="${esc(JSON.stringify(/^drone:/.test(o.goto) ? ['drone', { open: o.goto.slice(6).replace('-', ':') }] : [window.LINK.at(o.goto)[0], { step: +window.LINK.at(o.goto)[1] }]))}" title="${esc(o.label)}">${window.CONCEPTS.topicName(o.topic)} ${o.num}</button>`).join('')}</span>`;
  // 有獨立頁的（同一頁的多個條目只列一次），再列只在系統頁說明的
  const pages = n => [...new Set(C.filter(c => c.layer === n && c.page).map(viewOf))];
  const pageRow = v => ({ t: REG.VIEWS[v].name, to: [v, null] });
  const pageBlock = v => `<div class="toc-pg"><h4><button type="button" data-to='["${v}",null]'>${REG.VIEWS[v].name}</button></h4>${ul(SUB[v].map((t, i) => ({ n: String(i + 1), t: Array.isArray(t) ? t[1] : t, to: [v, { step: Array.isArray(t) ? t[0] : i }] })))}</div>`;
  const layer = (n, html) => { const L = REG.layer(n); return `<div class="toc-layer" id="toc-l${n}"><h3>${L.name}<small>${L.desc}</small></h3>${html}</div>`; };
  const own = pages(2).filter(v => SUB[v]), drones = pages(2).filter(v => !SUB[v]);
  const oldRows = [{ n: '', t: '同一個動作，兩台一起做', items: ['供油：化油器與電子噴射', '點火與氣門', '煞車：有沒有 ABS', '車身穩定系統', '轉向：手有多重', '撞擊：車頭會塌'].map((t, i) => ({ n: String(i + 1), t, to: ['carold', { step: i }] })) }];
  const chRows = (v, CH) => CH.map(([t, L], c) => ({ n: String(c + 1), t, items: L.map((x, i) => ({ n: `${c + 1}.${i + 1}`, t: x, to: [v, { step: CH.slice(0, c).reduce((a, q) => a + q[1].length, 0) + i }] })) }));
  document.getElementById('toc-cols').innerHTML = `
    ${layer(1, `<div class="toc-syss">${sys('machinery', '曳引機', window.MACH_CH.tocRows('tractor', 'machinery'))}${sys('car', '汽車', chRows('car', carCh))}${sys('carold', '舊車與新車', oldRows)}${sys('cross', '油電車', chRows('cross', crossCh))}${sys('drone', '無人機', drone.map(([n, t, parts]) => ({ n, t, items: parts.flatMap(partRows) })))}</div>`)}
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
