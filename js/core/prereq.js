// 原理圖鑑｜先備小教室與基礎／進階分層（全站共用）
// 用法：任何頁面放 <button class="pre" data-pre="integral">…</button>，點了就跳出白話說明卡。
//       進階內容包在 <details class="adv">；頁首的「進階」開關記在 localStorage，全站一致。
(function () {
  const PRE = {
    integral: { t: '積分與微分', s: '∫ · d/dt', b: [
      '微分 d/dt 是「變化有多快」：速度是位置的微分，角加速度是角速度的微分。',
      '積分 ∫ … dt 是「一路累加起來」：每一小段時間的速度乘上時間再加總，就是走了多遠。',
      '例：角速度一直比目標慢 2 °/s，持續 0.5 s，積分就是 2 × 0.5 = 1°，也就是總共少轉了 1°。誤差一直存在，積分就一直變大。'],
      use: '無人機 8 PID（積分項、微分項）、無人機 7 陀螺儀積分成角度' },
    torque: { t: '力矩與轉動慣量', s: 'τ = J α', b: [
      '力矩 τ（N·m）= 力 × 力臂。力臂是轉軸到「力的作用線」的垂直距離：力離轉軸越遠、方向越垂直，轉得越用力，就像門把裝在離門軸最遠的一側。',
      '轉動慣量 J（kg·m²）是「轉動版的質量」：質量離轉軸越遠，越難轉動，也越難停下來。',
      'τ = J α 對應直線運動的 F = m a；α 是角加速度。代入 τ = J α 計算時一定要用 rad/s²，頁面上為了好讀才寫 °/s²。',
      '注意：本站 τ 有時指力矩、有時指時間常數，看單位分辨（N·m 或 s）。'],
      use: '無人機 8 動力學、無人機 10 機架尺寸' },
    timeconst: { t: '時間常數與一階延遲', s: 'τ, 1/(τs+1)', b: [
      '很多東西不會瞬間到位：馬達加速、杯子裡的熱水降溫。它們先快後慢地接近目標。',
      '時間常數 τ 是「走完 63% 所需的時間」；過 3τ 約到 95%，5τ 約到 99%。',
      '1/(τs+1) 是工程上描述這種行為的寫法，s 可以先當成「這是一個會延遲的方塊」的記號。',
      '本站 τ 有時指時間常數、有時指力矩，看單位分辨（s 或 N·m）。'],
      use: '無人機 8 馬達延遲、角度環；無人機 7 低通濾波' },
    step: { t: '步階響應', s: '上升、超調、穩定', b: [
      '突然給一個新目標（例如「現在要轉到 20°」），看系統怎麼追上去，畫出來就是步階響應。',
      '上升時間：從 10% 到 90% 花多久，代表反應快慢。',
      '超調量：衝過頭多少；穩定時間：多久之後一直待在目標 ±5% 以內。好的控制是又快、又不太衝過頭。'],
      use: '無人機 8 比例控制、PID、角度環' },
    phase: { t: '頻率、相位與裕度', s: 'Hz · ° · PM', b: [
      '把擾動想成來回搖晃的波：頻率（Hz）是每秒搖幾次，相位（°）是「慢了多少拍」，一整圈是 360°。',
      '回饋控制靠「看到偏了再修」。在某個頻率，修正的力道剛好等於偏差（迴路增益 = 1）；如果這時修正又晚了半拍（180°），修正反而推著它越晃越大，就會震盪。',
      '相位裕度 PM 是在那個頻率上，離「晚半拍」還剩多少度。一般希望大於 45°；延遲越多，裕度越小。'],
      use: '無人機 8 延遲與穩定；無人機 7 濾波器的相位延遲' },
    matrix: { t: '向量與矩陣', s: 'x = [a, b], F x', b: [
      '向量是一組一起處理的數字，例如 [高度, 速度]。',
      '矩陣是一張「把一組數字換成另一組數字」的規則表。例如每過 Δt：新高度 = 高度 + 速度 × Δt、新速度 = 速度，可以寫成一個 2×2 矩陣 F。',
      'ᵀ 是轉置（行列互換），⁻¹ 是反矩陣（類似除法）。看不懂算式沒關係，先抓住「預測、再用量測修正」的想法。'],
      use: '無人機 8 卡爾曼濾波' },
    noise: { t: '雜訊、標準差與 RMS', s: 'σ · RMS', b: [
      '感測器讀值會在真值附近亂跳，這就是雜訊。',
      '標準差 σ 描述「通常跳多遠」：常態分布下約 68% 的讀值落在 ±1σ 以內，95% 落在 ±2σ 以內。',
      'RMS（均方根）是把誤差平方、平均、再開根號，代表平均起來誤差有多大；對平均為零的雜訊，RMS ≈ σ。'],
      use: '無人機 7 感測器雜訊、無人機 8 卡爾曼濾波、無人機 9 GPS 誤差' },
    db: { t: '對數與分貝', s: 'dB, dBm', b: [
      '分貝 dB 用來表示倍數：每 +10 dB 是功率 ×10，+3 dB 約 ×2，−3 dB 約一半。',
      '好處是倍數相乘變成相加：天線增益 +2 dB、線材損失 −1 dB，直接加減即可。',
      '電壓、振幅這類比值要用 20 log：振幅 ×10 是 +20 dB，−6 dB 約為一半振幅。濾波器的衰減（例如 −30 dB）就是振幅比。',
      'dBm 是「相對於 1 mW」的功率：0 dBm = 1 mW，20 dBm = 100 mW，−90 dBm 是極微弱的訊號。天線增益常寫成 dBi（相對於理想的全向天線）。'],
      use: '無人機 9 通訊（鏈路預算）、無人機 7 濾波器衰減' },
    cross: { t: '向量外積', s: 'r × F', b: [
      '外積 a × b 得到一個同時垂直 a 和 b 的向量，方向用右手定則：四指從 a 彎向 b，大拇指就是結果方向。',
      '力矩就是 r × F：r 是從轉軸指向施力點，F 是力。力和力臂垂直時力矩最大，平行時為零。'],
      use: '無人機 1 簡介（推力產生力矩）、無人機 3 馬達受力' },
    specforce: { t: '比力（加速度計量到什麼）', s: 'f = a − g', b: [
      '加速度計量的不是「加速度」本身，而是除了重力以外、推著它的力（每單位質量），稱為比力。',
      '電梯例子：靜止時你覺得被地板往上推 1 g；電梯向上加速時覺得更重；纜線斷了自由落體時覺得失重，加速度計讀 0。',
      '所以靜止在地面時，加速度計讀到的是地面撐住它的「向上 1 g」，方向和重力相反；飛控用這個方向反推哪邊是下方、算出傾角。'],
      use: '無人機 7 加速度計、傾角計算' },
    momentum: { t: '動量與作用力反作用力', s: 'F = ṁ Δv', b: [
      '牛頓第三定律：你推別人，別人也用一樣大的力推你。槳把空氣往下推，空氣就把槳往上推，這就是推力。',
      '每秒推下去的空氣質量（ṁ，kg/s）乘上空氣被加速了多少（Δv，m/s），就是推力（N）。',
      '同樣的推力，可以「推很多空氣、推得慢」，也可以「推少量空氣、推得快」；前者省力，所以大槳比較省電。'],
      use: '無人機 2 動量理論、地面效應' },
    sinewave: { t: '正弦波與相位差', s: 'sin(ωt + φ)', b: [
      '正弦波是平順地上下起伏的波形，像鞦韆的位置隨時間變化。',
      '三相電就是三個一樣的正弦波，彼此錯開 1/3 圈（120°）。三組線圈在定子上也彼此錯開 120°（電氣角）；時間和空間都錯開，合成的磁場才會旋轉。',
      '相位差就是「錯開多少」，用角度表示，一整圈是 360°。'],
      use: '無人機 3 三相繞組、FOC、步進馬達微步' },
    lorentz: { t: '電流在磁場中受力', s: 'F = B I L', b: [
      '通電的導線放在磁鐵之間會被推動：磁場越強（B）、電流越大（I）、導線越長（L），力越大。',
      '方向同時垂直於電流和磁場，可用右手定則判斷：四指指電流、彎向磁場，大拇指就是受力方向。',
      '馬達就是把很多這樣的導線繞在轉軸周圍，讓每一段的力都朝同一個旋轉方向推。'],
      use: '無人機 3 有刷馬達、無刷馬達' },
    rpm: { t: '轉速的單位', s: 'rpm ↔ rad/s', b: [
      'rpm 是每分鐘轉幾圈；rad/s 是每秒轉過的弧度，一圈 = 2π ≈ 6.28 rad。',
      '換算：rad/s = rpm × 2π ÷ 60，約為 rpm ÷ 9.55。例如 10,000 rpm ≈ 1,047 rad/s。',
      '物理公式（功率 = 扭力 × 角速度）裡要用 rad/s，數字才會對。'],
      use: '無人機 3 KV 值與扭力常數、無人機 2 槳尖速度' },
    energy: { t: '能量、功率與效率', s: 'P = V I, Wh', b: [
      '功率（W）是每秒用掉多少能量；電功率 = 電壓 × 電流。',
      '能量 = 功率 × 時間。電池常用 Wh：用 100 W 持續 1 小時就是 100 Wh。',
      '效率 = 有用的輸出 ÷ 輸入；沒變成有用功的部分幾乎都變成熱。電阻發熱 = I² R，電流加倍、發熱變四倍。'],
      use: '無人機 5 電池、無人機 4 電變損耗、無人機 3 馬達效率' },
    resonance: { t: '共振與自然頻率', s: 'f_n', b: [
      '每個有彈性的東西都有自己愛晃的頻率，稱為自然頻率；像吉他弦有固定的音高。',
      '外力如果剛好用這個頻率去推，晃動會變得很大，這就是共振，就像盪鞦韆時抓準節奏推。阻尼（能把晃動消耗掉的東西，例如摩擦、減震橡膠）越小，晃得越大。',
      '越硬、越輕的結構自然頻率越高。機架希望自然頻率遠離馬達與槳的振動頻率。'],
      use: '無人機 10 機臂剛性與共振、無人機 7 振動與濾波' },
    elecangle: { t: '電氣角與極對數', s: 'θ_e = p · θ_m', b: [
      '轉子上的磁鐵是 N、S 交錯排一圈。一對 N + S 叫一個極對；本機 EMAX 2807 有 14 顆磁鐵，也就是 7 個極對（p = 7）。',
      '線圈只在乎「眼前是 N 還是 S」。轉子每轉過一個極對，對線圈來說就像轉完一整圈，這一圈叫 360° 電氣角。',
      '所以機械角轉 1 圈 = 電氣角轉 7 圈。六步換相每 60° 電氣角換一次，轉子轉一圈要換 6 × 7 = 42 次。'],
      use: '無人機 3.2 無刷馬達換相、無人機 4 換相時機' },
    crate: { t: 'C 率與剩餘電量 SOC', s: 'C、SOC', b: [
      'C 率把電流和電池容量連起來：1C 是「一小時剛好放完」的電流。本機 4 Ah 電池，1C = 4 A、2C = 8 A、10C = 40 A。',
      'C 率越高，電池放得越快，也越熱；電池規格會標最大可用 C 率（或最大電流）。',
      'SOC（state of charge）是剩餘電量的百分比：100% 是充飽，0% 是用完。'],
      use: '無人機 5 電池放電與充電、無人機 6 電量估計' },
    binary: { t: '位元、位元組與二進位', s: 'bit · byte · 0b · 0x', b: [
      '電腦只用 0 和 1 記錄資料，一個 0 或 1 叫一個位元（bit）；8 個位元合成一個位元組（byte）。',
      '二進位每往左一位就乘 2：0b101 = 4 + 0 + 1 = 5。11 個位元最多能表示 0–2047。',
      '十六進位用 0–9、A–F 表示 0–15，剛好一個字代表 4 個位元，寫起來比較短：0xE0 = 0b11100000 = 224。'],
      use: '無人機 9 SBUS 與 MAVLink、無人機 4 DShot 協定' },
    lc: { t: '電感與電容', s: 'L · C', b: [
      '電感（L）是一圈圈的線圈，它「討厭電流突然改變」：電流不能瞬間變大或變小，像水管裡有一段很重的水在流動。',
      '電容（C）像一個小水桶，可以暫時存電；電壓忽高忽低時，它先吸收或補上，讓電壓變平穩。',
      '把開關快速切換的方波，經過電感和電容，就能「平均」成穩定的直流電，這就是降壓轉換器的原理。'],
      use: '無人機 4 PWM 與電流漣波、無人機 6 降壓轉換器' },
    stiffness: { t: '剛性、楊氏模數與密度', s: 'E · ρ', b: [
      '剛性是「多難被拉長或彎曲」，也就是抵抗彈性變形的能力。楊氏模數 E（GPa）是材料本身的剛性（彈性模數）：碳纖維板約 40–70 GPa（本站取 60）、鋁約 70 GPa、塑膠只有約 2–4 GPa（尼龍更低）。注意剛性不是硬度：硬度是材料表面抵抗刮傷、壓痕的能力。',
      '密度 ρ（kg/m³）是每立方公尺多重：碳纖維約 1,600、鋁約 2,700。',
      '比剛度 E/ρ 是「同樣重量下有多硬」；碳纖維和鋁差不多硬，但輕了四成，所以機架常用碳纖維。'],
      use: '無人機 10 材料選擇、機臂剛性與共振' },
    radian: { t: '弧度', s: 'π rad = 180°', b: [
      '除了「度」，角度也可以用弧度表示：繞一整圈是 2π 弧度，所以 π = 180°、π/2 = 90°。',
      '數學與物理公式裡的角度通常用弧度；看到 sin(π/4)，就是 sin 45°。',
      '換算：度數 × π ÷ 180 = 弧度。'],
      use: '無人機 10 軸距與槳尺寸、無人機 3 轉速單位' },
    coriolis: { t: '科氏力', s: 'F = 2 m Ω v', b: [
      '在旋轉的平台上，一個本來想走直線的東西，看起來會被一股「側向的甩力」推偏，這就是科氏力。在轉動的旋轉木馬上丟球，球看起來會轉彎，就是這個效果。',
      '東西動得越快、平台轉得越快，側向力越大；力的方向同時垂直於移動方向和旋轉軸。',
      'MEMS 陀螺儀讓一小塊質量一直來回振動；機體一轉，科氏力就把它往側邊推。量出側邊推了多少，就知道機體轉得多快。'],
      use: '無人機 7 陀螺儀' },
    compress: { t: '壓縮比', s: 'r_c = V_max ÷ V_min', b: [
      '壓縮比是汽缸「最大容積 ÷ 最小容積」：活塞在最下面時的空間，除以活塞在最上面時剩下的小空間。',
      '例：曳引機引擎壓縮比 17:1，就是把空氣擠到原來的 1/17。',
      '空氣被快速壓扁會變熱，壓得越多越熱。柴油引擎就是靠這個熱讓柴油自己燒起來；汽油引擎壓縮比較低（約 9–11），要用火星塞點火。'],
      use: '曳引機 2.1 引擎本體、2.2 配氣、2.3 燃油；汽車 2.1 V12' },
    gearratio: { t: '齒輪比', s: 'i = z₂ ÷ z₁', b: [
      '兩個齒輪咬在一起，齒數比就是齒輪比。小齒輪 10 齒帶大齒輪 40 齒，i = 4：大齒輪轉速變成 1/4，扭矩變成約 4 倍。',
      '轉速和扭矩是交換關係：功率（扭矩 × 轉速）不會變多，只會因摩擦少一點。',
      '好幾組齒輪串在一起，總齒輪比是每一組相乘。曳引機 1 檔總減速比約 190，所以引擎轉 190 圈，後輪才轉 1 圈。'],
      use: '曳引機 1、3.2 變速箱、3.3 差速器、3.4 最終減速；汽車 3.2' },
    pascal: { t: '帕斯卡原理與油壓', s: 'F = p A', b: [
      '密閉的液體裡，壓力會一樣大地傳到每個地方。',
      '力 = 壓力 × 面積。同樣的油壓推一個大活塞，就得到很大的力。例：150 bar（每平方公分約 150 公斤力）推 33 cm² 的活塞，約 50 kN。',
      '代價是行程：大活塞要被推動，需要很多油，所以舉升比較慢。泵每秒能送多少油，決定舉升多快。'],
      use: '曳引機 4 液壓舉升' },
    friction: { t: '摩擦力與摩擦係數', s: 'F = μ N', b: [
      '兩個面壓在一起、要互相滑動時，會有摩擦力擋著。摩擦力 = 摩擦係數 μ × 壓緊的力 N。',
      'μ 跟材料和表面有關：乾的來令片約 0.3、沾油會變小；輪胎在乾柏油上約 0.8，在爛泥裡可能只有 0.1–0.2。',
      '離合器、煞車都是靠摩擦傳力或吸收能量；輪胎能推車子多大的力，也被 μ N 限制住。'],
      use: '曳引機 3.1 離合器、3.4 煞車、5.2 差速鎖；汽車 3.1' },
  };
  window.PREREQ = PRE;
  const LS = 'yl-adv';
  const advOn = () => { try { return localStorage.getItem(LS) === '1'; } catch (e) { return false; } };
  window.ADV = {
    on: advOn,
    set(v) { try { localStorage.setItem(LS, v ? '1' : '0'); } catch (e) {} document.documentElement.classList.toggle('adv-on', !!v); document.querySelectorAll('details.adv').forEach(d => { d.open = v; }); document.querySelectorAll('[data-adv-toggle]').forEach(b => { b.setAttribute('aria-pressed', String(v)); }); },
    // 產生 HTML 片段（各頁可直接呼叫）
    box: (inner, label) => `<details class="adv"><summary><span class="adv-tag">進階</span>${(label || '進階：公式、符號與更多數字').replace(/^進階：/, '')}</summary><div class="adv-in">${inner}</div></details>`,
    toggle: () => '',   // 12/11：取消全站「進階內容」開關；進階內容一律收在標明內容的「進階」框裡
    level: lv => lv === 'a' ? '<span class="lvl a" title="可先跳過，之後再回來看">進階</span>' : '<span class="lvl b">基礎</span>',
    pre: keys => keys && keys.length ? `<div class="pre-row"><span class="pre-k">先備小教室</span>${keys.map(k => PRE[k] ? `<button type="button" class="pre" data-pre="${k}" aria-expanded="false">${PRE[k].t}</button>` : '').join('')}</div>` : '',
  };

  // ---------- 各頁每一步：等級（b 基礎／a 進階）、先備、白話重點 ----------
  const L = (lv, pre, easy, keep) => ({ lv, pre, easy, keep });
  const LAYERS = {
    prop: [
      L('b', ['momentum'], '槳把空氣往下推，空氣就把槳往上推。每秒推下去的空氣越多、推得越快，推力越大。'),
      L('a', [], '把槳葉切成很多小段，每一段都像一片小機翼，各自算出升力和阻力，再加起來就是整支槳的推力和扭力。'),
      L('b', [], '槳葉切過空氣的角度（攻角）越大，升力越大；但超過某個角度，氣流會從表面剝離，升力突然下降，這就是失速。'),
      L('a', [], '同樣的推力，花的功率越少越好。這一步比較不同螺距的槳：哪一種在懸停時最省電。'),
      L('b', ['rpm'], '槳越大、轉越快，槳尖就跑得越快。槳尖速度太接近音速，噪音和損耗都會急速上升。'),
      L('b', ['momentum'], '貼近地面時，往下吹的氣流被地面擋住，槳下方的壓力變高，同樣推力需要的功率變少。'),
    ],
    bldc: [
      L('b', [], '無刷馬達把線圈固定不動，改成讓外殼上的磁鐵轉；原本電刷負責的「換電流方向」交給電子調速器來做。'),
      L('b', ['sinewave'], '三組線圈繞在定子上、彼此錯開。輪流通電，就能讓磁場一格一格地轉動，帶著磁鐵轉。'),
      L('b', ['elecangle'], '每次只讓兩組線圈通電，依固定順序換六次，磁場就轉一圈電氣角。這是最簡單的無刷馬達驅動方式。'),
      L('b', ['elecangle'], '磁鐵轉過線圈時會反過來發電，這個電壓就是反電動勢。調速器量它來判斷轉子轉到哪裡、何時該換相。'),
      L('a', ['sinewave', 'elecangle'], '不再一格一格地跳，而是用三個平順的正弦電流，讓線圈的磁場一直比磁鐵的磁場超前 90°（電氣角）：同樣電流得到最大扭力，扭力也最平順。'),
      L('b', ['rpm'], 'KV 值告訴你每 1 V 能轉多快。KV 高的馬達線圈繞得比較少，每 1 A 產生的磁力弱、扭力小，但同樣電壓能轉得比較快；就像腳踏車換到輕的檔，踩得快但出力小。'),
      L('b', ['energy'], '電能不會全部變成轉動：線圈電阻發熱、鐵芯損耗、摩擦都會吃掉一部分。這一步看效率在什麼條件下最高。'),
    ],
    brushed: [
      L('b', [], '兩塊磁鐵之間有看不見的磁場，從 N 極出發進入 S 極。馬達就是靠這個磁場推動通電的導線。'),
      L('b', ['lorentz'], '導線通電後放進磁場，就會被推動。電流越大、磁場越強，推力越大。'),
      L('b', ['torque'], '線圈兩邊的導線一邊被往上推、一邊被往下推，合起來就讓線圈繞著轉軸轉。'),
      L('b', [], '線圈轉半圈後，力的方向會反過來把它推回去。換向器在這時把電流方向對調，讓它可以一直朝同一方向轉。'),
      L('b', [], '只有一組線圈時，扭力忽大忽小。多放幾組線圈、輪流接上電，扭力就變得平順。'),
      L('b', [], '馬達轉起來也會像發電機一樣產生反向電壓。轉越快，反向電壓越大，流進去的電流就越小。'),
    ],
    servo: [
      L('b', [], '伺服馬達 = 小直流馬達 + 減速齒輪 + 位置感測器 + 控制電路，全部裝在一個盒子裡，可以轉到指定角度並停住。'),
      L('b', [], '控制器用脈波的寬度告訴伺服要轉到哪個角度：常見是 1 ms 到 2 ms 對應整個轉動範圍。'),
      L('b', [], '伺服內部一直比較「目標角度」和「現在角度」，差越多就轉越用力，差為零就停下來。'),
      L('b', ['torque'], '齒輪把馬達的高轉速、小扭力，換成低轉速、大扭力。減速比越大，力氣越大但轉越慢。'),
    ],
    stepper: [
      L('b', [], '步進馬達的轉子和定子都有很多小齒，每次通電只讓轉子跳一小格，所以可以精準地數格數決定轉多少。'),
      L('b', [], '兩組線圈依固定順序通電，每換一次轉子就前進一步。照順序一直換，馬達就一步一步地轉。'),
      L('b', ['sinewave'], '在兩個整步之間，讓兩組線圈都通部分電流，轉子就會停在中間。切得越細越平順，但每一小步的扭力會變小。'),
      L('a', [], '轉速太快時，線圈電流來不及建立，扭力下降。負載超過扭力時轉子會跟不上，少走幾步卻沒人知道，這就是失步。'),
    ],
    esc: [
      L('b', [], '電子調速器（電變）收到飛控的油門指令，把電池的直流電切換成三相電送給無刷馬達，決定它轉多快；它還會「聽」馬達轉動時反過來發的電，判斷轉子轉到哪裡。', 4),
      L('b', [], '六個電子開關（MOSFET）分成三組，每組一上一下。MOSFET 是用電壓控制的開關，沒有會動的零件，一秒可以開關幾萬次。打開不同的組合，就能決定電流從哪條線進、哪條線出。'),
      L('b', ['lc'], '開關每秒切換數萬次。打開的時間佔比（佔空比）越高，馬達平均拿到的電壓越高，轉得越快。', 2),
      L('a', ['elecangle'], '換相要配合轉子位置。換得太早或太晚，都會讓扭力變小、發熱變多；轉速越高，換相要越提前。'),
      L('b', [], '飛控用什麼格式告訴電變油門大小：從傳統的脈波寬度，到現在常用的數位 DShot。'),
      L('a', [], '電變裡的晶片跑著韌體（例如 BLHeli_S、Bluejay），它決定換相方式、開關頻率，以及能不能回報轉速。'),
      L('b', [], '四顆電變可以各自獨立裝在機臂上，也可以合成一塊板子。合成一塊比較輕、好接線，但壞一顆就要整塊換。'),
      L('b', ['energy'], '電流流過開關和導線都會發熱。電流越大，發熱越多；選型時要留餘裕，並注意散熱。'),
    ],
    battery: [
      L('b', ['energy'], '電池是整台無人機唯一的能量來源。6S1P 表示 6 顆電芯串聯、每串 1 顆：串聯提高電壓，並聯才會增加容量。'),
      L('b', [], '一顆電芯裡有正極、負極、隔離膜和電解液，捲起來裝在圓筒裡。鋰離子在正負極之間來回移動，就是充放電。'),
      L('b', ['crate'], '放電時，鋰離子從負極穿過電解液跑到正極，電子則走外面的電線，這股電子流就是供給馬達的電流。'),
      L('b', ['crate'], '充電把鋰離子推回負極。先用固定電流充，電壓到 4.2 V 後改用固定電壓，電流慢慢變小，直到充滿。'),
      L('b', [], '電量越少，電芯電壓越低。看電壓可以大致推估剩多少電，但同一個電壓在不同電流下代表的電量不同。'),
      L('b', ['energy'], '電池內部也有電阻：電流越大，電壓掉得越多，也越熱。所以油門推滿時電壓會瞬間下降。'),
      L('b', [], '「鋰電池」其實有好幾種，差別主要在正極材料（鈦酸鋰則是換負極）：有的能量密度高，有的能大電流放電，有的比較耐用、安全。'),
      L('b', [], '電池有圓柱、方形、軟包等外形；也有其他種類，例如鉛酸、鎳氫，各自適合不同的用途。'),
    ],
    pm: [
      L('b', [], '分電板把電池的電分給四顆電變，同時量測電壓和電流，並把電壓降到約 5 V（5.2 V）給飛控使用。'),
      L('b', ['energy'], '大電流走過銅箔，因為銅也有一點電阻而發熱。銅越寬、越厚，電阻越小、越不容易燙。'),
      L('b', [], '飛控的類比輸入只能讀到 3.3 V，所以用兩顆電阻把 25 V 的電池電壓按比例縮小再讀。'),
      L('b', [], '讓電流流過一顆非常小的電阻，量它兩端的微小電壓，再用歐姆定律反推電流大小。'),
      L('a', ['lc'], '降壓轉換器用開關快速切換，再用電感和電容把電壓「平均」成穩定的 5 V，比直接用電阻降壓省電很多。'),
      L('b', ['integral'], '飛控用電池電壓推估還剩多少電，提醒你何時該降落。PX4 是在「空電」和「滿電」兩個電壓之間按比例換算；有電流量測時，還會扣掉內阻造成的壓降，並把電流隨時間累加（庫侖計數）來修正。'),
    ],
    sensor: [
      L('b', [], '飛控上有幾種感測器：加速度計、陀螺儀、氣壓計、磁力計，分別負責感覺傾斜、轉動、高度和方位。'),
      L('b', ['specforce'], '加速度計裡有一個用彈簧懸吊的小質量塊，受力時會偏移，晶片量它偏了多少，就知道受到多大的力（重力以外的力，見比力）。'),
      L('b', ['integral', 'coriolis'], '陀螺儀量的是「轉得多快」。把轉速一路累加起來，就能知道轉了多少角度。'),
      L('b', ['noise'], '感測器的讀值會有固定偏差，也會亂跳。陀螺儀的偏差一累加，角度就會越來越偏，這就是漂移。'),
      L('a', ['integral'], '陀螺儀短時間準但會漂，加速度計不會漂但很吵。把兩者按比例混合，就能得到又穩又準的姿態角。'),
      L('b', [], '越高的地方空氣越稀薄、氣壓越低。氣壓計量氣壓的變化，就能推算高度變化。'),
      L('b', [], '磁力計量地球磁場，像指南針一樣找出機頭朝哪個方向；但附近的大電流導線也會產生磁場干擾它。'),
      L('b', ['phase', 'db'], '馬達和槳的振動會混進感測器讀值。濾波器把高頻振動濾掉，但濾得越多（截止頻率越低），訊號延遲越大，控制就越容易震盪。這是 PX4 調參最核心的取捨，第 8 節飛行控制第 6 步會看到延遲的後果。'),
    ],
    comms: [
      L('b', [], '無人機和外界有幾條連線：遙控器、數傳電台、GPS，以及機上各元件之間的線路，各有不同的用途和格式。'),
      L('b', [], 'GPS 衛星不停廣播時間。接收機比較收到的時間差，算出到每顆衛星的距離，至少四顆就能定出位置。'),
      L('a', ['noise'], '衛星在天空分布越分散，定位越準；擠在同一邊時，小誤差會被放大。這一步算定位誤差有多大。'),
      L('b', ['db'], '訊號從天線出發，向四面八方擴散，越遠越分散（路徑損耗）。到接收端還剩多少？只要比接收機能聽到的最小訊號強，就收得到。'),
      L('a', ['db'], '傳得越快，每個位元越短，越容易被雜訊蓋過，所以距離會變近。展頻用更寬的頻帶換取抗干擾能力。'),
      L('b', ['binary'], '接收機用 SBUS 把遙控器的各個頻道（一包最多 16 個，R9DS 實際提供 10 個）送給飛控；GPS、數傳則用 UART 序列埠，一個位元接一個位元地傳。', 1),
      L('b', ['binary'], 'MAVLink 是飛控和地面站之間的共同語言。訊息種類多、更新率高時，就要注意數傳頻寬夠不夠。'),
      L('b', [], '遙控訊號斷掉時怎麼辦？失控保護會依設定讓無人機懸停、降落或自動返航。'),
    ],
    frame: [
      L('b', [], '機架是所有零件的骨架：要夠輕、夠硬，還要決定馬達之間的距離和槳的大小。'),
      L('b', [], '多旋翼有不同的形狀：X 型、H 型、六軸、同軸雙槳等，各有不同的優缺點。'),
      L('b', ['radian'], '軸距是對角兩顆馬達之間的距離。軸距決定能裝多大的槳，槳太大會互相碰到。'),
      L('b', ['stiffness'], '碳纖維又硬又輕，但會擋無線電訊號、也導電；鋁和塑膠比較便宜，但較重或較軟。'),
      L('a', ['resonance', 'stiffness'], '機臂像一根彈簧，有自己愛晃的頻率。如果剛好跟馬達的轉速對上，就會共振，讓感測器讀值變得很亂。'),
      L('b', ['torque'], '重心要盡量在四顆馬達的正中間。偏一邊，那一側的馬達就得一直多出力，浪費電、也少了控制餘裕。'),
      L('b', [], '槳往下吹的風如果打到機臂或電池，會被擋住，推力就會損失一部分。'),
      L('b', [], '把每個零件的重量加起來，跟四顆馬達的推力比較。推重比要用電池電流不超過上限時的「設計值」（本機約 2.5）來看，才有足夠的餘裕控制和抗風，又不會傷電池。'),
    ],
    // 曳引機（tractor-lab.js，19 步）：陣列依步驟序號排（序號固定，新節加在最後）；目錄順序與節號見 js/core/chapters.js
    // 序號 0 = 1.2、1–5 = 2.1–2.5、6–9 = 3.1–3.4、10 = 4.2、11 = 5.1、12 = 5.2、13 = 1.1、14 = （已刪除，舊 1.2）、15 = 3.6、16 = 4.1、17 = 4.3、18 = 6.1
    // 陸上動力頁不用白話重點（使用者 12/02：太口語）；第三欄留空，各節以專業的首段（p.lead）開頭。版面整理見下方 tidy()
    machinery: [
      L('b', ['torque', 'gearratio'], ''),
      L('b', ['compress', 'energy'], ''),
      L('a', ['compress'], ''),
      L('b', ['compress'], ''),
      L('b', ['energy'], ''),
      L('b', ['torque', 'energy'], ''),
      L('b', ['friction', 'torque'], ''),
      L('b', ['gearratio', 'rpm'], ''),
      L('b', ['gearratio'], ''),
      L('b', ['friction', 'gearratio'], ''),
      L('b', ['pascal'], ''),
      L('b', ['radian'], ''),
      L('b', ['friction'], ''),
      L('b', [], ''),
      L('b', [], ''),
      L('b', ['rpm', 'gearratio'], ''),
      L('b', ['pascal', 'energy'], ''),
      L('b', ['torque'], ''),
      L('b', ['friction'], ''),
    ],
    // 汽車 Countach（car-lab.js）：序號 0 = 1.2、1–6 = 2.1–2.6、7–9 = 3.1–3.3、10 = 3.5、11 = 5.1、12 = 6.2、13 = 6.3、14 = 6.1、15 = 1.1、16 = （已刪除，舊 1.2）
    car: [
      L('b', ['torque', 'gearratio'], ''),
      L('b', ['compress'], ''),
      L('a', [], ''),
      L('b', ['compress'], ''),
      L('b', ['energy'], ''),
      L('b', ['torque'], ''),
      L('b', [], ''),
      L('b', ['friction', 'torque'], ''),
      L('b', ['gearratio', 'rpm'], ''),
      L('b', ['gearratio'], ''),
      L('a', [], ''),
      L('b', [], ''),
      L('b', [], ''),
      L('b', ['friction', 'energy'], ''),
      L('a', ['energy'], ''),
      L('b', [], ''),
      L('b', [], ''),
    ],
  };
  window.LAYERS = LAYERS;
  // 每一步畫好之後呼叫：加上等級、白話與先備；把公式、符號表與第 keep 張以後的結果卡移進「進階」。
  const FORMULA = /[=·×÷√²³∫Σπ∠∝]|\^|<sub>|<sup>| \/ | \+ /;   // 12/11：加 ∝、^、半形「 + 」（例：「功率 ∝ 推力^1.5」、「IVO + EVC」）
  window.ADV.FORMULA = FORMULA;   // 無人機頁說明欄（js/drone/panel.js）共用同一規則
  window.ADV.layer = function (root, key, k) {
    const body = root && root.querySelector('.step-body'); if (!body) return;
    const sp = root.querySelector('.stepper'), cur = sp && sp.querySelector('[aria-selected="true"]'); if (sp && cur && sp.scrollWidth > sp.clientWidth) sp.scrollLeft = cur.offsetLeft - sp.clientWidth / 2 + cur.offsetWidth / 2;
    // 結果卡下的小字若是公式，基礎模式不顯示（html.adv-on 時才顯示）；「建議 ≥ 2」這類說明照常顯示
    body.querySelectorAll('.res .how').forEach(h => { if (FORMULA.test(h.innerHTML)) h.classList.add('how-f'); });
    if (body.querySelector('.step-kr')) return;
    const D = (LAYERS[key] || [])[k]; if (!D) return;
    const sk = body.querySelector('.step-k'), h3 = body.querySelector('h3');
    if (sk) { const kr = document.createElement('div'); kr.className = 'step-kr'; sk.replaceWith(kr); kr.appendChild(sk); kr.insertAdjacentHTML('beforeend', window.ADV.level(D.lv)); }   // 12/11：不再放「進階內容」開關（使用者：用開關表示進階很難看出差在哪）
    const last = cur ? !cur.nextElementSibling : !root.querySelector(`[data-s="${k + 1}"]`);   // 依節號列順序判斷（陸上動力頁的步驟序號不連續）
    const hAt = (h3 && h3.nextElementSibling && h3.nextElementSibling.classList.contains('shared-badge')) ? h3.nextElementSibling : h3;   // 共用原理標記緊接在標題下
    if (hAt) hAt.insertAdjacentHTML('afterend', `${D.easy ? `<p class="easy">${D.easy}${D.lv === 'a' ? `<br><small>這一步屬於進階，第一次讀可以先跳到${last ? '下一節' : '下一步'}。</small>` : ''}</p>` : ''}${window.ADV.pre(D.pre)}`);
    const tidy = TIDY.has(key);
    if (tidy) gearIntoLab(root, body);
    const after = tidy ? tidyTop(body) : null;
    // 手機（說明欄只有下半螢幕）：先備與共用原理標記移到操作框之後；「顯示設定」移到正文之後，首屏是標題 → 首段 → 本節操作
    if (tidy && MOB()) {
      if (after) [body.querySelector(':scope > .pre-row'), body.querySelector(':scope > .shared-badge')].forEach(e => { if (e) after.after(e); });
      const disp = root.querySelector(':scope > .tr-disp'), nav = root.querySelector(':scope > .step-nav'); if (disp && nav) nav.before(disp);
    }
    if (window.MSHEET) window.MSHEET.shown();   // 所有頁（含無人機原理頁）：收在 peek 時換步驟，拉回 half
    const move = [];
    // 沒有公式的步驟，符號表就是一般名詞解釋，留在基礎內容
    const sel = body.querySelector('.fx') ? ':scope .fx, :scope table.gloss, :scope .adv-only' : ':scope .adv-only';
    // 清單裡個別標 adv-only 的項目，集中成一個清單再移進進階
    const liAdv = [...body.querySelectorAll(':scope li.adv-only')]; if (liAdv.length) { const ul = document.createElement('ul'); ul.className = 'simple small'; liAdv.forEach(li => ul.appendChild(li)); body.appendChild(ul); ul.classList.add('adv-only'); }
    body.querySelectorAll('ul.simple').forEach(u => { if (!u.children.length) u.remove(); });
    body.querySelectorAll(sel).forEach(e => { if (!e.closest('details.adv') && !(e.parentElement && e.parentElement.closest('.adv-only'))) move.push(e); });
    const keep = D.keep == null ? (tidy ? 2 : 3) : D.keep, extra = [];   // 陸上動力頁：結果卡只留最重要的 2 張（一列），其餘在進階
    body.querySelectorAll(':scope .res').forEach(r => { if (r.closest('details.adv')) return; const c = [...r.children]; if (c.length > keep) { const g = document.createElement('div'); g.className = 'res'; c.slice(keep).forEach(x => g.appendChild(x)); extra.push(g); } });
    // 12/11：結果卡下的公式小字（how-f）不留在正文，集中到進階框的「計算方式」清單（標出是哪一個數字的算法）
    const how = [];
    body.querySelectorAll('.res .how-f').forEach(h => { if (h.closest('details.adv')) return; const card = h.parentElement, lab = card && card.querySelector('span'); how.push(`<li><b>${lab ? lab.textContent : ''}</b>：${h.innerHTML}</li>`); h.remove(); });
    if (move.length || extra.length || how.length) {
      // 進階框的標題直接列出裡面有什麼，不必展開或重讀正文才知道多了哪些
      const parts = [];
      if (how.length) parts.push('計算方式');
      if (move.some(e => e.classList && e.classList.contains('fx'))) parts.push('公式');
      if (move.some(e => e.matches && e.matches('table.gloss'))) parts.push('符號表');
      if (extra.length) parts.push('更多數字');
      if (move.some(e => e.classList && e.classList.contains('adv-only') && !e.classList.contains('fx'))) parts.push('補充');
      const tmp = document.createElement('div'); tmp.innerHTML = window.ADV.box('', '進階：' + (parts.join('、') || '更多內容')); const det = tmp.firstElementChild, inn = det.querySelector('.adv-in');
      if (how.length) inn.insertAdjacentHTML('beforeend', `<div class="adv-how"><div class="adv-h">計算方式</div><ul class="simple small">${how.join('')}</ul></div>`);
      move.forEach(e => inn.appendChild(e)); extra.forEach(g => inn.appendChild(g));
      const refs = body.querySelector('.refs-h'); if (refs && !tidy) body.insertBefore(det, refs); else body.appendChild(det);
    }
    if (tidy) tidyEnd(body);
  };
  // ---------- 陸上動力頁（曳引機、汽車）的說明欄版面：比照無人機各節的層次 ----------
  // 標題 → 先備 → 首段（p.lead，一兩句專業定義）→ 本節操作＋即時結果（最多 3 張卡）→ 正文 → 收合：補充說明、進階（公式、符號、更多數字）、來源
  const TIDY = new Set(['machinery', 'car']);
  const MOB = () => matchMedia('(max-width: 860px)').matches;
  function tidyTop(body) {
    const kids = () => [...body.children];
    const lead = kids().find(e => e.tagName === 'P' && !e.classList.contains('small') && !e.classList.contains('easy') && !e.classList.contains('tr-ctl-src'));
    if (lead) lead.classList.add('lead');
    const lab = body.querySelector(':scope > .tr-ctl-lab');
    // 操作提示小字：緊接在操作框前或後的 p.small
    const isTip = e => e && e.tagName === 'P' && e.classList.contains('small') && !e.classList.contains('tr-ctl-src') && e !== lead;
    const tip = lab && (isTip(lab.nextElementSibling) ? lab.nextElementSibling : isTip(lab.previousElementSibling) ? lab.previousElementSibling : null);
    const res = [...body.querySelectorAll(':scope > .res')];
    // 第一組結果卡跟著操作框；其他組移進進階
    // 首段以冒號結尾、緊接著表格或清單時，兩者是同一段：操作框放在表格之後
    let at = lead && /[：:]\s*$/.test(lead.textContent) && lead.nextElementSibling && /^(TABLE|OL|UL)$/.test(lead.nextElementSibling.tagName) ? lead.nextElementSibling : lead;
    at = at || body.querySelector(':scope > .pre-row') || body.querySelector(':scope > h3');
    // 順序：操作框 → 即時結果 → 操作提示小字
    if (lab && at) { at.after(lab); at = lab; if (res.length) { lab.after(res[0]); at = res[0]; } if (tip) { at.after(tip); at = tip; } }
    res.slice(1).forEach(r => r.classList.add('adv-only'));
    return lab ? at : null;   // 操作區塊（操作框、結果、提示）的最後一個元素
  }
  // 汽車台架節的檔位列（.tr-gearbar，原在說明欄頁首）移進「本節操作」框最上面；沒有操作框的節（1.2）建一個
  function gearIntoLab(root, body) {
    const gb = root.querySelector(':scope > .tr-gearbar'); if (!gb) return;
    let lab = body.querySelector(':scope > .tr-ctl-lab');
    if (!lab) { lab = document.createElement('div'); lab.className = 'tr-ctl-lab'; lab.innerHTML = '<div class="tr-ctl-h">本節操作<span>選檔位；後輪在台架上空轉，車子不會移動</span></div>'; body.appendChild(lab); }
    lab.querySelector('.tr-ctl-h').after(gb);
  }
  function tidyEnd(body) {
    const det = (cls, label, nodes) => { if (!nodes.length) return null; const d = document.createElement('details'); d.className = 'more ' + cls;
      d.innerHTML = `<summary>${label}</summary>`; const box = document.createElement('div'); box.className = 'more-in'; nodes.forEach(n => box.appendChild(n)); d.appendChild(box); return d; };
    const notes = [...body.querySelectorAll(':scope > ul.simple.small, :scope > ul.note')];
    const srcs = [...body.querySelectorAll(':scope > .tr-ctl-src, :scope > .refs-h, :scope > ul.refs')];
    const adv = body.querySelector(':scope > details.adv');
    const n = det('more-notes', '補充說明', notes); if (n) { if (adv) body.insertBefore(n, adv); else body.appendChild(n); }
    // 來源：「來源：」字樣改成收合標題
    srcs.forEach(s => { if (s.classList.contains('tr-ctl-src')) s.innerHTML = s.innerHTML.replace(/^來源：/, ''); });
    const s = det('more-src', '來源', srcs); if (s) body.appendChild(s);
  }

  // ---------- 手機：陸上動力頁（曳引機、汽車）的說明欄是可拖曳的下方面板（bottom sheet） ----------
  // 三段高度：peek（只露出章節列，3D 幾乎全螢幕）、half（預設，約一半）、full（3D 只留上方一條）。
  // 拖曳說明欄頂端的把手，放開時吸附到最近的一段；點一下把手在 half ↔ full 間切換（peek 時回到 half）；鍵盤 ↑／↓ 也可。
  // 用 grid-template-rows 改 3D 與說明欄的分配，3D 畫面靠各頁的 ResizeObserver 自動調整。狀態存 localStorage。
  // 12/02 起全站共用：曳引機／汽車（section.trlab）、無人機各原理頁（section.mlab，說明欄一直開著）、無人機整機頁（section.hero，點零件才打開）。
  // 狀態全站一個（lmal.msheet），換頁時沿用。
  (function sheet() {
    const secs = [...document.querySelectorAll('section.view.mlab, section.view.hero')].filter(s => s.querySelector(':scope > aside.info'));
    if (!secs.length) return;
    const KEY = 'lmal.msheet', root = document.documentElement, SNAP = ['peek', 'half', 'full'];
    let st = 'half'; try { st = localStorage.getItem(KEY) || 'half'; } catch (e) {}
    if (!SNAP.includes(st)) st = 'half';
    // 說明欄需點開才出現的頁（曳引機、汽車、無人機整機）看 .open；無人機原理頁說明欄常駐
    const needsOpen = sec => sec.classList.contains('trlab') || sec.classList.contains('hero');
    const C = secs.map(sec => {
      const panels = [...sec.querySelectorAll(':scope > aside.info')];
      const handles = panels.map(a => { const h = document.createElement('button'); h.type = 'button'; h.className = 'msheet';
        h.innerHTML = '<i aria-hidden="true"></i>'; a.prepend(h); return h; });
      return { sec, panels, handles };
    });
    const cur = c => c.panels.find(a => !a.hidden && a.offsetParent !== null);
    // peek：把手＋頁首（.ph：標題與節號列），最多佔 40%
    const peekH = c => { const a = cur(c); if (!a) return 120; const ph = a.querySelector('.ph'), hd = a.querySelector('.msheet');
      return Math.round(Math.min(c.sec.clientHeight * 0.4, (hd ? hd.offsetHeight : 0) + (ph ? ph.offsetHeight : 90) + 2)); };
    const hOf = (c, s) => { const H = c.sec.clientHeight; return s === 'peek' ? peekH(c) : s === 'full' ? Math.round(Math.max(H * 0.6, H - 128)) : Math.round(H * 0.52); };
    const active = c => MOB() && (!needsOpen(c.sec) || c.sec.classList.contains('open')) && !root.classList.contains('pfold') && !!cur(c);
    function apply1(c) {
      c.sec.dataset.sheet = st;
      c.handles.forEach(h => { const t = st === 'full' ? '縮小說明欄（可上下拖曳）' : '放大說明欄（可上下拖曳）'; h.setAttribute('aria-label', t); h.title = t; });
      // msheet-on 只在改變時才切換（同值也會觸發 MutationObserver，避免無限迴圈）
      const on = active(c); if (c.sec.classList.contains('msheet-on') !== on) c.sec.classList.toggle('msheet-on', on);
      if (!on) { c.sec.style.removeProperty('grid-template-rows'); return; }
      c.sec.style.setProperty('grid-template-rows', `minmax(0, 1fr) ${hOf(c, st)}px`, 'important');
    }
    const apply = () => C.forEach(apply1);
    function set(s) { st = s; try { localStorage.setItem(KEY, s); } catch (e) {} apply(); }
    C.forEach(c => {
      let drag = null, dragged = false;
      c.handles.forEach(h => {
        h.addEventListener('pointerdown', e => { if (!active(c)) return; drag = { y0: e.clientY, h0: hOf(c, st), cur: hOf(c, st), moved: false }; dragged = false; try { h.setPointerCapture(e.pointerId); } catch (er) {} });
        h.addEventListener('pointermove', e => { if (!drag) return; const dy = e.clientY - drag.y0; if (Math.abs(dy) > 6) drag.moved = true; if (!drag.moved) return;
          drag.cur = Math.min(c.sec.clientHeight - 64, Math.max(peekH(c), drag.h0 - dy)); c.sec.style.setProperty('grid-template-rows', `minmax(0, 1fr) ${drag.cur}px`, 'important'); });
        const end = () => { if (!drag) return; const d = drag; drag = null; if (!d.moved) return; dragged = true;
          // 吸附到最近的一段；拖得夠遠（> 48 px）時至少換一段，不會彈回原位
          let s = SNAP.map(k => [k, Math.abs(hOf(c, k) - d.cur)]).sort((a, b) => a[1] - b[1])[0][0];
          const i0 = SNAP.indexOf(st); if (s === st && Math.abs(d.cur - d.h0) > 48) s = SNAP[Math.max(0, Math.min(2, i0 + (d.cur > d.h0 ? 1 : -1)))];
          set(s); };
        h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
        h.addEventListener('click', () => { if (dragged) { dragged = false; return; } set(st === 'half' ? 'full' : 'half'); });
        h.addEventListener('keydown', e => { const i = SNAP.indexOf(st);
          if (e.key === 'ArrowUp') { set(SNAP[Math.min(2, i + 1)]); e.preventDefault(); } else if (e.key === 'ArrowDown') { set(SNAP[Math.max(0, i - 1)]); e.preventDefault(); } });
      });
    });
    const mo = new MutationObserver(() => apply());
    C.forEach(c => { mo.observe(c.sec, { attributes: true, attributeFilter: ['class', 'hidden'] }); c.panels.forEach(a => mo.observe(a, { attributes: true, attributeFilter: ['hidden'] })); });
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-model', 'data-view'] });
    addEventListener('resize', apply);
    // 換頁（hash）後頁面才顯示：等版面就緒再算一次 peek 高度
    addEventListener('hashchange', () => requestAnimationFrame(apply));
    // 各節畫好時（ADV.layer）呼叫：收在 peek 時換節，自動拉回 half 讓內容看得到
    window.MSHEET = { shown() { if (st === 'peek' && C.some(active)) set('half'); else apply(); }, set, get: () => st };
    apply();
  })();

  document.documentElement.classList.remove('adv-on');
  // 3D 標籤避讓（各原理頁共用）：標籤互相重疊時依序往下推開，並限制在 3D 區域內。
  // 每幀在各頁 drawLabels 之後呼叫；els 為標籤元素，w、h 為畫布大小。
  const TR = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/;
  window.fixLabels = function (els, w, h) {
    const it = [];
    els.forEach(el => { if (el.style.display === 'none' || !el.isConnected) return; const m = TR.exec(el.style.transform); if (!m) return;
      it.push({ el, x: +m[1], y: +m[2], bw: el.offsetWidth, bh: el.offsetHeight }); });
    if (!it.length) return;
    it.sort((a, b) => a.y - b.y || a.x - b.x);
    const placed = [], gap = 2;
    for (const L of it) {
      // .slab 的 margin 為 -10px 0 0 6px：實際方框左上角 = (x + 6, y − 10)
      L.x = Math.min(Math.max(L.x, -6 + 2), w - L.bw - 6 - 2); L.y = Math.min(Math.max(L.y, 10 + 2), h - L.bh + 10 - 2);
      for (let k = 0; k < 8; k++) {
        const hit = placed.find(P => L.x + 6 < P.x + 6 + P.bw + gap && P.x + 6 < L.x + 6 + L.bw + gap && L.y - 10 < P.y - 10 + P.bh + gap && P.y - 10 < L.y - 10 + L.bh + gap);
        if (!hit) break;
        const down = hit.y + hit.bh + gap; L.y = down + L.bh - 10 - 2 > h ? hit.y - L.bh - gap : down;
      }
      placed.push(L); L.el.style.transform = `translate(${L.x}px, ${L.y}px)`;
    }
  };
  let card = null, owner = null;
  function close() { if (card) card.remove(); card = null; if (owner) owner.setAttribute('aria-expanded', 'false'); owner = null; }
  function open(btn) {
    const k = btn.dataset.pre, P = PRE[k]; if (!P) return;
    if (owner === btn) { close(); return; }
    close(); owner = btn; btn.setAttribute('aria-expanded', 'true');
    card = document.createElement('div'); card.className = 'pre-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', P.t);
    card.innerHTML = `<div class="pre-h"><b>${P.t}</b><code>${P.s}</code><button type="button" class="pre-x" aria-label="關閉">×</button></div>${P.b.map(x => `<p>${x}</p>`).join('')}<div class="pre-use">本站用到：${P.use}</div>`;
    document.body.appendChild(card);
    const r = btn.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    if (W < 640) { card.classList.add('sheet'); }
    else {
      const cw = Math.min(360, W - 24); card.style.width = cw + 'px';
      // 說明欄在右側：卡片優先放在按鈕左邊（蓋在 3D 上），不蓋住下方的滑桿
      let x = r.left - cw - 12 >= 12 ? r.left - cw - 12 : Math.min(Math.max(12, r.left), W - cw - 12); card.style.left = x + 'px';
      const ch = card.offsetHeight, side = r.left - cw - 12 >= 12; let y = side ? Math.min(Math.max(12, r.top - 8), H - ch - 12) : r.bottom + 8; if (!side && y + ch > H - 12) y = Math.max(12, r.top - ch - 8); card.style.top = y + 'px';
    }
    card.querySelector('.pre-x').addEventListener('click', close);
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-pre]'); if (b) { e.preventDefault(); open(b); return; }
    const t = e.target.closest('[data-adv-toggle]'); if (t) { window.ADV.set(t.getAttribute('aria-pressed') !== 'true'); return; }
    if (card && !e.target.closest('.pre-card')) close();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  addEventListener('hashchange', close);
  document.addEventListener('scroll', e => { if (card && !card.classList.contains('sheet') && !(e.target.closest && e.target.closest('.pre-card'))) close(); }, true);
})();
