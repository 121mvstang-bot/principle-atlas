// 原理圖鑑｜無人機頁：1 無人機簡介：座標與姿態
'use strict';
// ---- 1 無人機簡介：構造、座標系、姿態角、移動方式 ----
Object.assign(PART_NUM, { intro: '1' }); Object.assign(PART_NAME, { intro: '無人機簡介' });
const deg = r => r * 180 / Math.PI;
// 模擬量 → 航太慣例：機體 FRD、世界 NED；φ 右翼下為正、θ 機頭上為正、ψ 順時針（俯視）為正
const attNow = () => ({ phi: sim.ph, theta: -sim.th, psi: ((sim.psi % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI, N: -sim.z, E: sim.x, D: -sim.alt });
function frameSVG() {
  const ink = 'var(--ink)', ax = (x1, y1, x2, y2, c, t, tx, ty) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="2.4" marker-end="url(#ah-${c.slice(1)})"/><text x="${tx}" y="${ty}" fill="${c}" font-size="12" font-style="italic" font-family="serif" font-weight="700">${t}</text>`;
  const mk = c => `<marker id="ah-${c.slice(1)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
  const quad = (cx, cy) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => `<circle cx="${cx + a * 26}" cy="${cy + b * 26}" r="13" fill="rgba(226,85,27,.10)" stroke="#e2551b"/>`).join('') +
    `<line x1="${cx - 26}" y1="${cy - 26}" x2="${cx + 26}" y2="${cy + 26}" stroke="#aeb4bb" stroke-width="5"/><line x1="${cx + 26}" y1="${cy - 26}" x2="${cx - 26}" y2="${cy + 26}" stroke="#aeb4bb" stroke-width="5"/><rect x="${cx - 9}" y="${cy - 12}" width="18" height="24" rx="3" fill="#3f63c9" stroke="#1c2a3a"/>`;
  return `<svg viewBox="0 0 340 170" width="100%" role="img" aria-label="機體座標 FRD：俯視與側視">
    <defs>${mk('#e03131')}${mk('#2f9e44')}${mk('#1971c2')}</defs>
    <text x="70" y="14" font-size="10" fill="var(--muted)" text-anchor="middle">俯視</text>${quad(70, 92)}
    ${ax(70, 92, 70, 28, '#e03131', 'x 前', 76, 34)}${ax(70, 92, 134, 92, '#2f9e44', 'y 右', 112, 110)}
    <circle cx="70" cy="92" r="4.5" fill="#fff" stroke="#1971c2" stroke-width="1.6"/><path d="M66.8 88.8 L73.2 95.2 M73.2 88.8 L66.8 95.2" stroke="#1971c2" stroke-width="1.4"/><text x="78" y="134" font-size="10" fill="#1971c2">z 下（⊗ 指進紙面）</text>
    <text x="250" y="14" font-size="10" fill="var(--muted)" text-anchor="middle">側視</text>
    <line x1="200" y1="70" x2="300" y2="70" stroke="#aeb4bb" stroke-width="5"/><rect x="236" y="58" width="28" height="22" rx="3" fill="#3f63c9" stroke="#1c2a3a"/>
    <rect x="196" y="62" width="30" height="4" fill="#e2551b"/><rect x="274" y="62" width="30" height="4" fill="#e2551b"/>
    ${ax(250, 70, 318, 70, '#e03131', 'x 前', 300, 62)}${ax(250, 70, 250, 140, '#1971c2', 'z 下', 256, 140)}
    <text x="250" y="162" font-size="10" fill="var(--muted)" text-anchor="middle">重力在 +z 方向</text>
  </svg>`;
}
const UAV_KINDS = [
  ['多旋翼', '能原地懸停，最常見', '<circle cx="22" cy="12" r="9"/><circle cx="58" cy="12" r="9"/><circle cx="22" cy="38" r="9"/><circle cx="58" cy="38" r="9"/><path d="M22 12 L58 38 M58 12 L22 38"/><rect x="34" y="19" width="12" height="12" rx="2"/>'],
  // 四個圖示都是俯視、同一套線條：機身、主翼、尾翼、旋翼（圓）
  ['固定翼', '像飛機，省電、飛得遠', '<path d="M40 3 C43 3 44 8 44 13 L43 44 L37 44 L36 13 C36 8 37 3 40 3 Z M36 18 L6 25 L6 29 L36 27 M44 18 L74 25 L74 29 L44 27 M37 40 L29 44 L29 46 L37 45 M43 40 L51 44 L51 46 L43 45"/>'],
  ['直升機', '一個大旋翼加尾槳', '<circle cx="40" cy="20" r="19" stroke-dasharray="3 3"/><path d="M26 6 L54 34 M40 31 L40 47 M33 47 L47 47"/><ellipse cx="40" cy="20" rx="7" ry="11"/>'],
  // 垂直起降（複合翼）：固定翼機身＋兩根尾撐各掛兩顆升力旋翼，機尾一顆推進槳
  ['垂直起降', '多旋翼起飛、固定翼巡航', '<path d="M40 3 C43 3 44 8 44 13 L43 44 L37 44 L36 13 C36 8 37 3 40 3 Z M36 18 L6 25 L6 29 L36 27 M44 18 L74 25 L74 29 L44 27 M37 40 L31 43 L31 45 L37 45 M43 40 L49 43 L49 45 L43 45 M22 9 L22 37 M58 9 L58 37 M35 47.5 L45 47.5"/><circle cx="22" cy="9" r="6"/><circle cx="58" cy="9" r="6"/><circle cx="22" cy="37" r="6"/><circle cx="58" cy="37" r="6"/>'],
];
// ---- 移動方式：點一列，模型做一次示範（只在上鎖時；解鎖後由遙控器控制） ----
// u：各馬達相對轉速（懸停 = 0.7）。機頭 -Z、右 +X；φ 右翼下為正、θ 機頭上為正、ψ 俯視順時針為正
const MOVES = {
  up:   { name: '上升', txt: '四顆一起加速', u: { M1: 1, M2: 1, M3: 1, M4: 1 }, dy: 0.2 },
  roll: { name: '往右滾轉', txt: '左邊加速、右邊減速', u: { M1: 0.45, M4: 0.45, M2: 1, M3: 1 }, phi: 16, dx: 0.25 },
  fwd:  { name: '前進', txt: '後面加速、前面減速', u: { M1: 0.45, M3: 0.45, M2: 1, M4: 1 }, theta: -14, dz: -0.3 },
  yaw:  { name: '右轉（偏航）', txt: '逆時針轉的兩顆加速：槳轉得越快，對機身的反扭矩越大，機身往反方向（順時針，向右）轉', u: { M1: 1, M2: 1, M3: 0.45, M4: 0.45 }, psi: 90 },
};
const HOVER_U = 0.7;   // 只是簡介「移動方式」示意圖的圓圈大小基準，不是實機懸停油門（實機約 30%）
let moveDemo = null;
function moveSVG(k) {
  const m = k && MOVES[k], pos = { M3: [-1, -1], M1: [1, -1], M2: [-1, 1], M4: [1, 1] }, c = 110, a = 52;
  let g = `<line x1="${c - a}" y1="${80 - a}" x2="${c + a}" y2="${80 + a}" stroke="#aeb4bb" stroke-width="5"/><line x1="${c + a}" y1="${80 - a}" x2="${c - a}" y2="${80 + a}" stroke="#aeb4bb" stroke-width="5"/>
    <rect x="${c - 10}" y="66" width="20" height="28" rx="3" fill="#3f63c9" stroke="#1c2a3a"/><path d="M${c - 7} 16 L${c} 4 L${c + 7} 16 Z" fill="var(--ink)"/><text x="${c + 12}" y="14" font-size="10" fill="var(--muted)">機頭</text>`;
  for (const [id, [x, y]] of Object.entries(pos)) {
    const u = m ? m.u[id] : HOVER_U, cx = c + x * a, cy = 80 + y * a, r = 10 + 16 * u, up = m && u > HOVER_U, dn = m && u < HOVER_U, ccw = MOTORS[id].dir === 'ccw';
    g += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${up ? 'rgba(226,85,27,.35)' : dn ? 'rgba(154,166,180,.18)' : 'rgba(226,85,27,.12)'}" stroke="${up ? '#e2551b' : '#9aa6b4'}" stroke-width="${up ? 2 : 1.2}"/>
      <text x="${cx}" y="${cy + 4}" font-size="11" text-anchor="middle" font-family="IBM Plex Mono, monospace" fill="var(--ink)">${id}</text>
      <text x="${cx}" y="${cy + (y < 0 ? -r - 5 : r + 13)}" font-size="10" text-anchor="middle" fill="${up ? '#e2551b' : 'var(--muted)'}">${ccw ? '↺' : '↻'} ${up ? '加速' : dn ? '減速' : ''}</text>`;
  }
  return `<svg viewBox="0 0 220 170" width="100%" style="max-width:260px" role="img" aria-label="俯視：各馬達轉速">${g}</svg>`;
}
function startMove(k) {
  if (sim.armed) return;
  poseDemo = null; moveDemo = { k, t: 0 };
  info.querySelectorAll('[data-move]').forEach(r => r.classList.toggle('on', r.dataset.move === k));
  const f = info.querySelector('#move-fig'); if (f) f.innerHTML = moveSVG(k);
  markDirty();
}
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function moveTick(dt) {   // 由 main.js 每幀呼叫
  if (!moveDemo) return;
  if (sim.armed) { moveDemo = null; return; }
  const m = MOVES[moveDemo.k], T = 3.4, t = (moveDemo.t += dt);
  const e = t < 0.7 ? ease(t / 0.7) : t > T - 0.9 ? ease((T - t) / 0.9) : 1, lift = ease(Math.min(t, T - t) / 0.4);
  const D = Math.PI / 180;
  craft.rotation.set((m.theta || 0) * D * e, -(m.psi || 0) * D * e - sim.psi, -(m.phi || 0) * D * e);
  craft.position.set(craftBase.x + sim.x + (m.dx || 0) * e, craftBase.y + sim.alt + 0.1 * lift + (m.dy || 0) * e, craftBase.z + sim.z + (m.dz || 0) * e);
  moveDemo.e = e;
  if (t >= T) { moveDemo = null; showPose(); craft.position.x = craftBase.x + sim.x; craft.position.z = craftBase.z + sim.z;
    info.querySelectorAll('[data-move]').forEach(r => r.classList.remove('on')); const f = info.querySelector('#move-fig'); if (f) f.innerHTML = moveSVG(null); }
  markDirty();
}
const moveU = id => moveDemo ? HOVER_U + (MOVES[moveDemo.k].u[id] - HOVER_U) * (moveDemo.e || 0) : 0;
function renderIntro() {
  const o = window.droneMotorOps ? window.droneMotorOps() : null, pf = sim.perf || propPerf();
  info.innerHTML = headerX('intro', '無人機簡介', 'UAV · Unmanned Aerial Vehicle', [['overview', '認識無人機'], ['frame', '座標與姿態'], ['move', '移動方式']]) + `
  <div class="pages">
    <section class="page" data-page="overview">
      <div class="step-kr"><span class="lvl b">基礎</span>${window.ADV ? window.ADV.toggle() : ''}</div>
      <p class="easy">無人機靠四顆槳把空氣往下推而飛起來；只要改變四顆槳的轉速差，就能上升、傾斜、前進和轉向。這一節先建立整體印象，後面各節再一個零件一個零件拆開看。</p>
      <p class="lead"><b>無人機</b>（UAV，Unmanned Aerial Vehicle）就是上面沒有人、由遙控器或電腦程式來飛的飛行器。從玩具、空拍機到農業噴藥機，都算無人機。</p>
      <h3 class="refs-h">常見的四種</h3>
      <div class="kinds">${UAV_KINDS.map(([n, d, svg], i) => { const k = ['uav-multirotor', 'uav-fixedwing', 'uav-heli', 'uav-vtol'][i];
        return `<button type="button" data-photo="${k}" aria-label="${n}：看實例照片"><svg viewBox="0 0 80 50" aria-hidden="true">${svg}</svg><b>${n}</b><span>${d}</span><img src="img/photos/${k}.jpg" alt="" loading="lazy">${window.photoCount && window.photoCount(k) > 1 ? `<i class="ph-n">${window.photoCount(k)} 張</i>` : ''}</button>`; }).join('')}</div>
      <p class="small hint-photo">點各類型可看實例照片，放大後可左右切換。</p>
      <h3 class="refs-h">多旋翼的飛行原理</h3>
      <ol class="simple">
        <li>螺旋槳轉動，把空氣往下推；空氣同時把槳往上推，這就是<b>推力</b>。</li>
        <li>四顆槳的推力加起來比飛機重，就會上升；剛好一樣重，就停在空中。</li>
        <li>四顆槳兩兩反方向轉，機身才不會跟著打轉。</li>
        <li>讓某幾顆轉快、某幾顆轉慢，飛機就會傾斜、轉向或前後左右移動。</li>
      </ol>
      <h3 class="refs-h">應用</h3>
      <div class="uses">${['空拍攝影', '農業噴灑', '測繪建模', '巡檢（電塔、橋樑）', '搜救', '物流配送', '競速與娛樂', '科學研究'].map(t => `<span>${t}</span>`).join('')}</div>
      <h3 class="refs-h">多旋翼的組成</h3>
      <table class="steps parts">${[['螺旋槳', '旋轉時推動空氣，產生推力。', 'prop:M1'], ['馬達', '無刷馬達，將電能轉為帶動螺旋槳的機械功率。', 'motor:M1'], ['電子調速器（ESC）', '接收飛控的油門訊號，將電池的直流電切換成三相交流電驅動無刷馬達。', 'esc:M1'], ['電池', '提供全機的直流電源。', 'battery:main'], ['飛控', '讀取感測器估測姿態與位置，計算各馬達的輸出。', 'fc:main'], ['接收機與遙控器', '遙控器發送操控指令，接收機解碼後傳給飛控。', 'rx:main'], ['GPS', '接收衛星訊號，提供位置與速度；模組內的磁力計提供航向。', 'gps:main'], ['機架', '承載並固定所有元件，承受飛行時的力與振動。', 'frame:main']]
        .map(([n, d, k]) => `<tr><td><button type="button" class="linkish" data-open="${k}">${n}</button></td><td>${d}</td></tr>`).join('')}</table>
    </section>
    <section class="page" data-page="frame">
      <p>機體座標跟著飛機轉：<b class="ax-x">x 往前</b>、<b class="ax-y">y 往右</b>、<b class="ax-z">z 往下</b>。拉滑桿看三種姿態。</p>
      ${ctl('p-phi', '<i>φ</i> 滾轉（繞 x）', -45, 45, 1)}${ctl('p-theta', '<i>θ</i> 俯仰（繞 y）', -45, 45, 1)}${ctl('p-psi', '<i>ψ</i> 偏航（繞 z）', -180, 180, 1)}
      <div class="ctl-row"><button type="button" class="tool-btn" id="p-zero">歸零</button><span class="small" id="p-note"></span></div>
      <div class="svgbox">${frameSVG()}</div>
      <ul class="simple small"><li>機體座標：前、右、下（FRD，forward-right-down）。</li><li>圖中 ⊗ 表示箭頭垂直指進螢幕（遠離你），像從後面看到箭尾；⊙ 則是指出螢幕。</li><li>地面座標：北、東、地（NED，north-east-down）。</li><li>z 朝下：PX4、ArduPilot 的慣例。數學課的 z 軸通常朝上，這裡反過來不是飛機倒著飛：x 朝前、y 朝右時，照右手定則 z 就會朝下；好處是機頭往右轉時偏航角為正，和羅盤方位（往東是 90°）一致。</li></ul>
      <details class="small"><summary>進階：ROS 的座標慣例</summary><p>ROS：地面座標用 ENU（east-north-up），機體座標用 FLU（forward-left-up）。NED → ENU：x、y 對調，z 取負；FRD → FLU：y、z 取負。</p></details>
    </section>
    <section class="page" data-page="move">
      <p>四顆馬達轉速一變，飛機就動：</p>
      <table class="steps moves"><tr><th>動作</th><th>馬達</th></tr>
        ${Object.entries(MOVES).map(([k, m]) => `<tr data-move="${k}" tabindex="0" role="button"><td>▶ ${m.name}</td><td>${m.txt}</td></tr>`).join('')}</table>
      <div class="svgbox" id="move-fig">${moveSVG(null)}</div>
      <p class="small">水平移動要先傾斜，讓推力有一部分往前推。詳細分配見 <button type="button" class="linkish" data-goto="control:6">8 飛行控制 → 第 7 步 混控</button>。</p>
    </section>
  </div>
  <div class="step-nav"><span></span><button type="button" class="tool-btn primary" data-goto="prop:0">下一節：2 螺旋槳原理 →</button></div>`;
  const sl = info.querySelector('.spec-line'); if (sl) sl.remove();
  const pose = { phi: 0, theta: 0, psi: 0 };
  const applyPose = () => { if (!sim.armed) poseDemo = { phi: pose.phi * Math.PI / 180, theta: pose.theta * Math.PI / 180, psi: pose.psi * Math.PI / 180 }; showPose(); updateIntro(); };
  [['p-phi', 'phi'], ['p-theta', 'theta'], ['p-psi', 'psi']].forEach(([id, k]) => { const el = $i(id); el.value = 0; el.addEventListener('input', () => { pose[k] = +el.value; applyPose(); }); });
  $i('p-zero').addEventListener('click', () => { Object.assign(pose, { phi: 0, theta: 0, psi: 0 }); ['p-phi', 'p-theta', 'p-psi'].forEach(id => { $i(id).value = 0; }); applyPose(); });
  introPose = () => { if (activeTabs.intro === 'frame') applyPose(); else { poseDemo = null; showPose(); } };
  info.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openPanel(b.dataset.open)));
  info.querySelectorAll('[data-move]').forEach(r => { const go = () => startMove(r.dataset.move);
    r.addEventListener('click', go); r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); });
  bindTabs('intro'); updateIntro();
}
let introPose = () => {};
function updateIntro() {
  if (!info.querySelector('#p-phi')) return;
  const a = attNow(), d = v => deg(v).toFixed(0) + '°';
  const ph = sim.armed ? a.phi : poseDemo ? poseDemo.phi : 0, th = sim.armed ? a.theta : poseDemo ? poseDemo.theta : 0, ps = sim.armed ? a.psi : poseDemo ? poseDemo.psi : 0;
  setT('o-p-phi', d(ph)); setT('o-p-theta', d(th)); setT('o-p-psi', d(ps));
  if (sim.armed) { $i('p-phi').value = deg(ph); $i('p-theta').value = deg(th); $i('p-psi').value = deg(ps); }
  setT('p-note', sim.armed ? '飛行中：數值跟著遙控器' : '');
}

function renderFrame() {
  info.innerHTML = headerX('frame', '機架', 'MARK4 8″ · 367 mm · T700', [['size', '尺寸'], ['weight', '重量'], ['vib', '振動']]) + `
  <div class="pages">
    <section class="page" data-page="size">
      ${fxBlock('D<sub>max</sub> = <span class="term" data-term="#s-wb">L</span> · sin 45°', 'c-wb')}
      <table class="gloss">
        <tr><th>L</th><td>軸距：對角兩顆馬達的中心距。<span class="gv" id="g-wb"></span></td></tr>
        <tr><th>D<sub>max</sub></th><td>相鄰馬達距離 = 槳的理論最大直徑（槳尖剛好碰到）。<span class="gv" id="g-dmax"></span></td></tr>
      </table>
      ${ctl('s-wb', '軸距 L', 200, 500, 1)}
      <div class="viz"><div id="svg-wb"></div><div><p id="note-wb"></p></div></div>
    </section>
    <section class="page" data-page="weight">
      ${fxBlock('推重比 = T<sub>上限</sub> / W', 'c-twr2')}
      <canvas id="cv-wt" class="anim" style="height:290px" aria-label="重量分配"></canvas>
      ${resBox([['r-wsum', '材料清單合計'], ['r-wmeas', '起飛重量（估計值）'], ['r-wother', '線材、螺絲、束帶等'], ['r-wtwr', '推重比（設計值）']])}
    </section>
    <section class="page" data-page="vib">
      ${fxBlock('f<sub>槳</sub> = n / 60 · B', 'c-fb')}
      ${fxBlock('|H| = 1 / √(1 + (f / <span class="term" data-term="#s-fc">f<sub>c</sub></span>)⁴)，φ = atan2(√2 x, 1 − x²)', 'c-lpf')}
      <table class="gloss">
        <tr><th>f<sub>槳</sub></th><td>槳葉通過頻率（blade-pass frequency，Hz）：機身主要的振動來源。<span class="gv" id="g-fb"></span></td></tr>
        <tr><th>f<sub>c</sub></th><td>陀螺儀二階低通濾波截止頻率（cutoff frequency，Hz）：PX4 參數 IMU_GYRO_CUTOFF，預設 40 Hz。</td></tr>
        <tr><th>x</th><td>f ÷ f<sub>c</sub>（無因次）。</td></tr>
      </table>
      ${ctl('s-fc', '截止頻率 f<sub>c</sub>', 20, 200, 1)}
      <canvas id="cv-vib" class="anim" style="height:150px" aria-label="濾波器響應"></canvas>
      ${resBox([['r-frot', '馬達轉頻（懸停）'], ['r-fbl', '槳葉通過頻率'], ['r-att', '振動衰減'], ['r-lag', '相位延遲（10 Hz）']])}
      <p class="small">截止越低越能擋振動，但控制延遲越大。與第 7 節感測器步驟 8 相同的二階巴特沃斯模型；陷波與減震見該頁。</p>
    </section>
  </div>`;
  bindSliders([['s-wb', 'wb'], ['s-fc', 'fc']], frameSpec, updateFrame);
  bindTerms(); bindTabs('frame'); updateFrame();
}
function updateFrame() {
  if (!$i('v-code')) return;
  const o = (id, t) => { const e = $i('o-' + id); if (e) e.textContent = t; };
  o('s-wb', frameSpec.wb + ' mm'); o('s-fc', frameSpec.fc + ' Hz');
  const dmax = frameSpec.wb * Math.SQRT1_2, dIn = dmax / 25.4, Dp = spec.D * 25.4;
  const c1 = $i('c-wb'); if (c1) c1.innerHTML = `= ${frameSpec.wb} · 0.707 = <b>${fmt(dmax)} mm（${dIn.toFixed(1)}″）</b>`;
  setT('g-wb', frameSpec.wb + ' mm'); setT('g-dmax', fmt(dmax) + ' mm');
  const nw = $i('note-wb'); if (nw) nw.innerHTML = Dp > dmax ? `<b class="warn">${spec.D.toFixed(1)}″ 槳互打</b>` : `${spec.D.toFixed(1)}″ 槳尖間隙 ${fmt(dmax - Dp)} mm`;
  const sw = $i('svg-wb');
  if (sw) { const S = 150, c = S / 2, sc = (S / 2 - 6) / (Math.max(frameSpec.wb / 2, frameSpec.wb * 0.3536 + Dp / 2) );
    const a = frameSpec.wb / 2 * Math.SQRT1_2 * sc, r = Dp / 2 * sc, over = Dp > dmax;
    let g = `<line x1="${c - a}" y1="${c - a}" x2="${c + a}" y2="${c + a}" stroke="#3b8fd6" stroke-width="6" stroke-linecap="round"/><line x1="${c + a}" y1="${c - a}" x2="${c - a}" y2="${c + a}" stroke="#3b8fd6" stroke-width="6" stroke-linecap="round"/>`;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, y]) => g += `<circle cx="${c + x * a}" cy="${c + y * a}" r="${r}" fill="${over ? 'rgba(229,72,77,.2)' : 'rgba(246,196,69,.25)'}" stroke="${over ? '#e5484d' : '#d9a21b'}"/><circle cx="${c + x * a}" cy="${c + y * a}" r="5" fill="#e5484d" stroke="#1c2a3a"/>`);
    sw.innerHTML = `<svg viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="機架俯視">${g}<rect x="${c - 12}" y="${c - 16}" width="24" height="32" rx="3" fill="#3b8fd6" stroke="#1c2a3a"/></svg>`; }
  // 重量
  const sum = BOM_W.reduce((a, b) => a + b[1], 0), meas = spec.mass, pf = propPerf();
  const tw40 = pf.T40G * 4 / meas;
  const c2 = $i('c-twr2'); if (c2) c2.innerHTML = `電池 ${BAT().Icont} A 上限：${fmt(pf.T40G * 4)} / ${fmt(meas)} = <b>${tw40.toFixed(2)}</b>（設計值）；瞬間滿油門 ${(pf.TmaxG * 4 / meas).toFixed(2)}（超過電池上限）；不計電池壓降 ${(pf.TmaxIdealG * 4 / meas).toFixed(2)}（理想值）。皆為估計值。`;
  setT('r-wsum', fmt(sum, 1) + ' g'); setT('r-wmeas', fmt(meas) + ' g'); setT('r-wother', fmt(Math.max(0, meas - sum)) + ' g'); setT('r-wtwr', tw40.toFixed(2), tw40 < 2);
  const cw = $i('cv-wt');
  if (cw && cw.offsetParent) { const c = cvPrep(cw), { g, w, h, ink, muted, line } = c;
    const rows = [...BOM_W, ['其他', Math.max(0, meas - sum)]], max = Math.max(...rows.map(r => r[1])), rh = (h - 8) / rows.length, L = 138;
    rows.forEach(([n, v], i) => { const y = 4 + i * rh;
      g.fillStyle = ink; g.font = '11px Noto Sans TC, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(n, 0, y + rh / 2);
      g.fillStyle = line; g.fillRect(L, y + 4, w - L - 48, rh - 8);
      g.fillStyle = i === rows.length - 1 ? '#a7b0ba' : '#3b8fd6'; g.fillRect(L, y + 4, (w - L - 48) * v / max, rh - 8);
      g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.fillText(fmt(v) + ' g', w - 44, y + rh / 2); }); }
  // 振動
  const L2 = motorLoads(), fr = L2.nH, fb = fr * spec.B, H = f => 1 / Math.sqrt(1 + (f / frameSpec.fc) ** 4), ph = f => { const x = f / frameSpec.fc; return Math.atan2(Math.SQRT2 * x, 1 - x * x) * 180 / Math.PI; };
  const c3 = $i('c-fb'); if (c3) c3.innerHTML = `懸停 ${fmt(fr * 60)} rpm：${fr.toFixed(0)} · ${spec.B} = <b>${fmt(fb)} Hz</b>`;
  const c4 = $i('c-lpf'); if (c4) c4.innerHTML = `f = ${fmt(fb)} Hz → |H| = <b>${H(fb).toFixed(3)}</b>`;
  setT('g-fb', fmt(fb) + ' Hz'); setT('r-frot', fmt(fr) + ' Hz'); setT('r-fbl', fmt(fb) + ' Hz');
  setT('r-att', (20 * Math.log10(H(fb))).toFixed(1) + ' dB'); setT('r-lag', `${ph(10).toFixed(1)}°（${(ph(10) / 360 / 10 * 1000).toFixed(1)} ms）`, ph(10) > 30);
  const cv = $i('cv-vib');
  if (cv && cv.offsetParent) { const pts = []; for (let f = 1; f <= 500; f += 2) pts.push([f, 20 * Math.log10(H(f))]);
    plot(cv, [{ pts, c: '#3b8fd6' }, { pts: [[fb, -60], [fb, 0]], c: '#d9480f', dash: [3, 3], w: 1.5 }, { pts: [[frameSpec.fc, -60], [frameSpec.fc, 0]], c: '#9aa6b4', dash: [2, 3], w: 1 }],
      { x0: 0, x1: 500, y0: -60, y1: 0, xl: '0 – 500 Hz · 橘線 = 槳葉通過頻率', fy: v => v.toFixed(0) + ' dB', L: 44 }); }
}
function renderPM() {
  info.innerHTML = headerX('pm', '分電板', 'Holybro PM06 V2 · 120 A · 24 g', [['dist', '配電'], ['sense', '量測']]) + `
  <div class="pages">
    <section class="page" data-page="dist">
      <div class="pdb" id="pdb"></div>
      ${fxBlock('P<sub>loss</sub> = I² · <span class="term" data-term="#s-pr">R</span>', 'c-loss')}
      <table class="gloss"><tr><th>R</th><td>電池到電變的總線阻（線材 + 焊點 + 接頭）。</td></tr></table>
      ${ctl('s-pr', '線阻 R', 0.5, 10, 0.1)}
      <canvas id="cv-ploss" class="anim" style="height:150px" aria-label="電流與線阻發熱"></canvas>
      <div class="legend-row"><span style="--c:#d9480f">目前線阻的發熱</span><span style="--c:#c3cad3">0.5、10 mΩ 參考</span></div>
      ${resBox([['r-pih', '懸停總電流'], ['r-pim', '滿油門總電流'], ['r-plh', '懸停損耗'], ['r-plm', '滿油門損耗']])}
      <p class="small">5.2 V 穩壓供飛控；電變直接吃電池電壓。</p>
    </section>
    <section class="page" data-page="sense">
      ${fxBlock('V<sub>bat</sub> = V<sub>adc</sub> · BAT1_V_DIV', 'c-vs')}
      ${fxBlock('I = V<sub>adc</sub> · BAT1_A_PER_V', 'c-is')}
      <table class="gloss">
        <tr><th>V<sub>adc</sub></th><td>分電板送給飛控的類比電壓（0–3.3 V）。</td></tr>
        <tr><th>BAT1_*</th><td>PX4 參數，在 QGC 電源設定裡校正。</td></tr>
      </table>
      ${resBox([['r-vadc', '電壓腳 V<sub>adc</sub>'], ['r-iadc', '電流腳 V<sub>adc</sub>'], ['r-vb', '電池電壓'], ['r-ib', '目前電流']])}
      <p class="small">係數以 V_DIV 18.18、A_PER_V 36.36 示意，實際請用 QGC 量電池電壓與電流後校正。</p>
    </section>
  </div>`;
  bindSliders([['s-pr', 'r']], pmSpec, updatePM);
  bindTerms(); bindTabs('pm'); updatePM();
}
function updatePM() {
  if (!$i('v-code')) return;
  const L = motorLoads(), V = vNom(), IH = hoverOps().Ibat, IM = propPerf().Ibat, R = pmSpec.r / 1000;
  const e = $i('o-s-pr'); if (e) e.textContent = pmSpec.r.toFixed(1) + ' mΩ';
  const c = $i('c-loss'); if (c) c.innerHTML = `滿油門：${fmt(IM, 1)}² · ${pmSpec.r.toFixed(1)} mΩ = <b>${fmt(IM * IM * R, 1)} W</b>`;
  setT('r-pih', fmt(IH, 1) + ' A'); setT('r-pim', fmt(IM, 1) + ' A', IM > 120); setT('r-plh', fmt(IH * IH * R, 2) + ' W'); setT('r-plm', fmt(IM * IM * R, 1) + ' W');
  const cl = $i('cv-ploss'); if (cl) drawLossCurve(cl, IH, IM);
  const pd = $i('pdb');
  if (pd) pd.innerHTML = `<div class="pnode bat">電池 ${V.toFixed(1)} V</div><i>↓ ${fmt(sim.armed ? Object.values(sim.u).reduce((a, u) => a + u * u, 0) / 4 * IM : IH, 1)} A</i>
    <div class="pnode pm">PM06 V2 · 120 A</div>
    <div class="prow">${['M1', 'M2', 'M3', 'M4'].map(id => `<div class="pnode esc">ESC ${id}<b>${fmt((sim.armed ? sim.u[id] ** 2 : (IH / 4) / L.IM) * L.IM, 1)} A</b></div>`).join('')}<div class="pnode fc">飛控<b>5.2 V</b></div></div>`;
  const KV = 18.18, KA = 36.36, Inow = sim.armed ? Object.values(sim.u).reduce((a, u) => a + u * u, 0) / 4 * IM : 0.4, Vnow = spec.cells * 4.0;
  const c1 = $i('c-vs'); if (c1) c1.innerHTML = `= ${(Vnow / KV).toFixed(3)} · ${KV} = <b>${Vnow.toFixed(1)} V</b>`;
  const c2 = $i('c-is'); if (c2) c2.innerHTML = `= ${(Inow / KA).toFixed(3)} · ${KA} = <b>${fmt(Inow, 1)} A</b>`;
  setT('r-vadc', (Vnow / KV).toFixed(3) + ' V'); setT('r-iadc', (Inow / KA).toFixed(3) + ' V'); setT('r-vb', Vnow.toFixed(1) + ' V'); setT('r-ib', fmt(Inow, 1) + ' A');
}
// 12/11：配電頁的線阻滑桿 → 發熱曲線（電流平方乘線阻），縱軸固定在 10 mΩ 的範圍，拉大線阻時曲線明顯變陡；藍點懸停、橘點滿油門
function drawLossCurve(cv, IH, IM) {
  const c = cvPrep(cv); if (!c) return; const { g, w, h, ink, muted, line } = c;
  const L = 46, B = 18, R = 12, xMax = Math.max(20, Math.ceil(IM * 1.1 / 10) * 10), yMax = Math.max(1, Math.ceil(xMax * xMax * 0.010 / 10) * 10), r = pmSpec.r / 1000;
  const X = I => L + I / xMax * (w - L - R), Y = P => h - B - Math.min(P, yMax) / yMax * (h - B - 10);
  g.strokeStyle = line; g.lineWidth = 1; [0, 0.5, 1].forEach(f => { g.beginPath(); g.moveTo(L, Y(yMax * f)); g.lineTo(w - R, Y(yMax * f)); g.stroke(); });
  g.fillStyle = muted; g.font = '10px IBM Plex Mono, monospace'; g.textAlign = 'right'; g.fillText(fmt(yMax) + ' W', L - 4, Y(yMax) + 3); g.fillText('0', L - 4, Y(0) + 3);
  g.textAlign = 'left'; g.fillText('0', X(0), h - 4); g.textAlign = 'right'; g.fillText(fmt(xMax) + ' A', X(xMax), h - 4);
  const curve = (rr, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 60; i++) { const I = xMax * i / 60; i ? g.lineTo(X(I), Y(I * I * rr)) : g.moveTo(X(I), Y(I * I * rr)); } g.stroke(); };
  curve(0.0005, '#c3cad3', 1.2); curve(0.010, '#c3cad3', 1.2); curve(r, '#d9480f', 2.6);
  [[IH, '#3b8fd6', '懸停'], [IM, '#ff7a1a', '滿油門']].forEach(([I, col, lab]) => { if (!(I > 0) || !isFinite(I)) return; const x = X(I), y = Y(I * I * r);
    g.fillStyle = col; g.strokeStyle = '#1c2a3a'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = ink; g.font = 'bold 10px IBM Plex Mono, monospace'; g.textAlign = x > w * 0.6 ? 'right' : 'left'; g.fillText(`${lab} ${fmt(I * I * r, I * I * r < 10 ? 1 : 0)} W`, x + (x > w * 0.6 ? -8 : 8), Math.max(12, y - 8)); });
}

function bindTerms() {
  info.querySelectorAll('[data-term]').forEach(t => {
    const tgt = info.querySelector(t.dataset.term);
    t.addEventListener('click', () => { if (!tgt) return; const pg = tgt.closest('.page'); if (pg && pg.hidden) showTab(pg.dataset.page);
      tgt.scrollIntoView({ block: 'center', behavior: 'smooth' }); const c = tgt.closest('.ctl'); if (c) { c.classList.add('hl'); setTimeout(() => c.classList.remove('hl'), 3000); } });
  });
}

