"use strict";
(() => {
  const lessons = [
    {
      title: "坐标时序", heading: "曲线上的一个点代表什么？",
      text: "想象在同一个地方架一台接收机，每天用卫星观测算出一次位置。把每天的位置相对参考位置的变化按日期排好，就得到坐标时间序列，简称时序。",
      tip: "通常把位移拆成东向 E、北向 N 和垂向 U。比如 U 为 −3 mm，表示测站比参考位置低 3 毫米。",
      question: "同一天 E 为 +2 mm，N 为 −5 mm，测站偏向哪里？",
      choices: ["东北方", "东南方", "西南方"], answer: 1,
      reason: "E 为正表示向东，N 为负表示向南。把两段位移合起来，就指向东南方。",
      link: "network", action: "在站网中找一个测站"
    },
    {
      title: "趋势与残差", heading: "怎样把斜线变成平线？",
      text: "直线的斜率表示测站在这个方向上的长期速度。先估计这条线，再从每个观测值里减去对应时刻的直线值，这一步叫去趋势。",
      tip: "如果每年还有规律地起伏，可以同时拟合年周期和半年周期。观测值减去模型预测值，剩下的部分叫残差，里面仍可能有真实形变。",
      question: "测站每年向北移动 3 mm，两年后北向位移为 8 mm。若起点为零，只扣掉趋势还剩多少？",
      choices: ["2 mm", "5 mm", "6 mm"], answer: 0,
      reason: "两年的趋势位移为 3 × 2 = 6 mm。因此剩下 8 − 6 = 2 mm。去趋势后仍能看到短期起伏。",
      link: "analysis", action: "在时序分析中看曲线"
    },
    {
      title: "共模误差", heading: "为什么要一起看多个站？",
      text: "如果多个测站的残差同时起伏，可能有共同的误差来源，这类误差叫共模误差（CME）。区域内真实的地表运动也能让多个站同步变化。",
      tip: "主成分分析（PCA）先找出能解释最多变化的方向。独立成分分析（ICA）则尝试分离统计上相互独立的成分。两种方法都需要结合测站分布和观测背景判断成因。",
      question: "第一主成分解释了大部分变化，下一步该做什么？",
      choices: ["直接扣除全部第一主成分", "认定它是地表运动", "检查各站响应和相关事件"], answer: 2,
      reason: "解释的变化越多，说明这个成分越突出。要判断来源，还得看哪些站响应相似，以及当时是否有真实区域形变或设备变更。",
      link: "lab", action: "去实验室比较滤波结果"
    },
    {
      title: "加权滤波", heading: "每次观测都一样可靠吗？",
      text: "加权主成分分析（WPCA）允许不同观测对结果的影响不同。例如，按方差的倒数赋权时，预估标准差越小，该次观测的权重就越大。",
      tip: "权重依赖误差估计的质量。滤波后可以先看残差的均方根（RMS）是否变小，再检查已知的位移突变是否保留下来。曲线变平也可能意味着信号被误删。",
      question: "两次观测的标准差分别为 1 mm 和 2 mm。按方差倒数赋权，前者的权重是后者的几倍？",
      choices: ["2 倍", "4 倍", "一样大"], answer: 1,
      reason: "标准差平方得到方差。两次的权重之比为 1 ÷ (1/4) = 4。这个例子只演示赋权规则，完整的 WPCA 还要估计共同成分。",
      link: "lab", action: "比较 PCA、WPCA 和 ICA"
    }
  ];
  const resources = [
    ["https://network.igs.org/", "IGS Network", "查询全球测站与设备信息"],
    ["https://geodesy.unr.edu/", "Nevada Geodetic Laboratory", "查看测站坐标时序和模型"],
    ["https://www.ngs.noaa.gov/CORS/", "NOAA CORS", "了解连续运行参考站"],
    ["https://www.mdpi.com/2072-4292/10/4/534", "Li 与 Shen（2018）", "阅读顾及形式误差的滤波研究"]
  ];
  const controls = [
    ["rate", "长期速度", -5, 5, 3, "mm/年"],
    ["cycle", "年周期振幅", 0, 6, 4, "mm"],
    ["noise", "噪声幅度上限", 0, 4, 2, "mm"]
  ];
  // Keep the same pseudo-random sequence across redraws so only the controls change.
  let seed = 427;
  const samples = Array.from({length: 209}, (_, i) => {
    seed = seed * 16807 % 2147483647;
    return {t: i / 52, noise: 2 * seed / 2147483647 - 1};
  });
  const answers = [];
  const mastered = new Set();
  const get = key => document.getElementById("lh-" + key);
  let chapter = 0;

  function draw() {
    const svg = get("figure");
    const width = svg.clientWidth;
    if (!width) return;
    const values = controls.map(([name, , , , , unit]) => {
      const input = get(name);
      const label = input.value + " " + unit;
      get(name + "-out").value = label;
      input.setAttribute("aria-valuetext", label);
      return Number(input.value);
    });
    const [rate, amp, noise] = values;
    const residual = get("remove").checked;
    const speed = residual ? 0 : rate;
    const height = svg.clientHeight;
    const x = t => 34 + (width - 52) * t / 4;
    const bound = Math.abs(speed) * 4 + amp + noise;
    const scale = bound <= 6 ? 6 : bound <= 12 ? 12 : bound <= 24 ? 24 : 30;
    const y = v => 20 + (height - 51) * (1 - v / scale) / 2;
    const path = samples.map(({t, noise: r}, i) => {
      const v = speed * t + amp * Math.sin(2 * Math.PI * t) + noise * r;
      return (i ? "L" : "M") + x(t).toFixed(2) + " " + y(v).toFixed(2);
    }).join("");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.innerHTML = `<g font-size="12" fill="#586d89" text-anchor="end">
      ${[-1,-.5,0,.5,1].map(k => `<path d="M34 ${y(k * scale)}H${x(4)}" stroke="${k ? "#e0e8f4" : "#98abc7"}"/>
       <text x="27" y="${y(k * scale) + 4}">${k * scale}</text>`).join("")}
      ${[0,1,2,3,4].map(t => `<path d="M${x(t)} 20V${y(-scale)}" stroke="#e6edf6"/>
       <text text-anchor="middle" x="${x(t)}" y="${height - 8}">${t} 年</text>`).join("")}</g>
      <path d="${path}" fill="none" stroke="#2464eb" stroke-linejoin="round" stroke-width="2"/>
      <path d="M34 ${y(0)}L${x(4)} ${y(speed*4)}" stroke="#ce7624" stroke-dasharray="6 5" stroke-width="2.2"/>`;
    const distance = rate * 4;
    get("caption").textContent = residual
      ? `已扣除每年 ${rate} mm 的趋势，橙线回到零。图中剩下${amp ? noise ? "年周期和噪声" : "年周期" : noise ? "噪声" : "一条与零线重合的直线"}。`
      : `4 年的趋势位移为 ${distance > 0 ? "+" : ""}${distance} mm。勾选「去趋势」，观察还有哪些起伏。`;
    get("series").textContent = residual ? "去趋势后" : "模拟位移";
    svg.setAttribute("aria-label", get("caption").textContent);
  }

  function showLesson() {
    const item = lessons[chapter];
    get("tabs").querySelectorAll("button").forEach((tab, i) => {
      tab.setAttribute("aria-pressed", i === chapter);
      tab.querySelector("span").textContent = mastered.has(i) ? "✓" : "0" + (i+1);
    });
    get("lesson").innerHTML = `<div class="lh-reading">
      <h3>${item.heading}</h3><p>${item.text}</p><p>${item.tip}</p>
      <a href="#${item.link}">${item.action} →</a></div>
      <div class="lh-exercise"><b>随堂练习</b>
      <p>${item.question}</p>
      ${item.choices.map((c,i) => `<button type="button" data-answer="${i}"><span>${"ABC"[i]}</span>${c}</button>`).join("")}
      <div id="lh-result" role="status"></div>
      <button type="button" id="lh-next" hidden>下一课 →</button></div>`;
    if (answers[chapter] !== undefined) answer(answers[chapter]);
  }

  function answer(n) {
    answers[chapter] = n;
    const item = lessons[chapter];
    const correct = item.answer === n;
    if (correct) mastered.add(chapter);
    get("count").textContent = mastered.size + " / " + lessons.length;
    if (correct) get("tabs").children[chapter].querySelector("span").textContent = "✓";
    get("lesson").querySelectorAll("[data-answer]").forEach((btn, i) => {
      btn.setAttribute("aria-pressed", n === i);
      btn.className = n === i ? correct ? "lh-yes" : "lh-no" : "";
    });
    get("result").textContent = (correct ? "答对了！" : "再试一次。") + item.reason;
    const next = get("next");
    next.hidden = !correct || mastered.size === lessons.length;
    next.textContent = chapter === lessons.length - 1 ? "继续未完成的练习 →" : "下一课 →";
    if (correct && mastered.size === lessons.length) get("result").textContent += " 四道练习都答对了！";
  }

  window.renderLearn = function renderLearn() {
    const root = document.getElementById("learn");
    if (get("figure")) return draw();
    root.innerHTML = `<div class="lh-head"><h1>GNSS 知识中心</h1><span>互动图解与入门短课</span></div>
      <div class="lh-panel lh-demo">
      <div class="lh-chart">
        <div class="lh-tag">${icon("wave")} 教学模拟 · 4 年</div>
        <h2>一条坐标曲线里，藏着什么？</h2>
        <div class="lh-key"><span>北向位移（mm）</span><span id="lh-series"></span><span>线性趋势</span></div>
        <svg id="lh-figure" role="img"></svg>
        <p id="lh-caption" aria-live="polite"></p>
      </div>
      <div class="lh-control">
        <div class="lh-pair"><h3>调整曲线分量</h3><button type="button" id="lh-reset">恢复默认</button></div>
        ${controls.map(([name,label,min,max,initial]) => `<label for="lh-${name}" class="lh-pair">${label}<output id="lh-${name}-out" for="lh-${name}"></output></label>
         <input type="range" min="${min}" max="${max}" step="0.5" value="${initial}" id="lh-${name}">`).join("")}
        <label class="lh-check"><input type="checkbox" id="lh-remove">去趋势</label>
        <p>模拟位移 = 线性趋势 + 年周期 + 随机噪声。调整时使用同一组随机数，纵轴自动缩放。</p>
      </div></div>
      <div class="lh-pair lh-section"><h2>入门短课</h2><span>已答对 <b id="lh-count">0 / 4</b></span></div>
      <div class="lh-panel"><div id="lh-tabs" role="group" aria-label="选择课程">
        ${lessons.map((item,i) => `<button type="button" data-lesson="${i}"><span></span>${item.title}</button>`).join("")}</div>
        <div id="lh-lesson"></div></div>
      <h2 class="lh-section">怎样理解 ICA？</h2>
      <article class="lh-panel ic-guide"><h3>多座测站同时起伏，能分出几种来源？</h3>
      <p>假设每个站都混合记录了区域同步起伏和局地变化。PCA 先找方差最大的方向。ICA 尝试把混合信号拆成统计上尽可能独立的分量。WPCA 让不同精度的观测对投影有不同影响。</p>
      <p>打开滤波实验，点「ICA 选择依据」。载荷表示某个候选分量变化一个标准差时，各站对应的位移。观察载荷的正负和大小，再切换到信号检验，看看注入位移会不会改变选取结果。</p>
      <a href="#lab">查看三个算法的结果</a></article>
      <h2 class="lh-section">选题与实验设计</h2>
      <div class="lh-projects">
       <article class="lh-panel"><span>速度估计</span><h3>观测时间越短，季节项的影响越大吗？</h3>
        <p>固定测站、分量和权重，依次选取 2 年、3 年和完整时段。记录加入年、半年项前后的速度差，分别改变起始月份重复实验。</p>
        <p>短时段的速度变化也可能来自阶跃或缺测。保存每组起止日和模型系数。</p>
        <a href="#season">开始拟合</a></article>
       <article class="lh-panel"><span>周期诊断</span><h3>扣除季节项后，哪些峰还在？</h3>
        <p>在同站的北、东、垂向分别导出频谱。把一年和半年附近的峰列在一起，再检查其他频率在邻站是否重复出现。</p>
        <p>功率按各序列自身的变化归一化。一个峰不能单独证明形变来源。</p>
        <a href="#spectrum">比较频谱</a></article>
       <article class="lh-panel"><span>滤波保真</span><h3>区域越大，信号越容易被滤掉吗？</h3>
        <p>固定 6 站、5 mm、3 个窗口，分别选择 100、200、500 km。先按站号、邻站组合和日期配对，再比较保留率与波形误差。</p>
        <p>记录排除原因。站组可能共享邻站，每个窗口都当作独立样本会高估证据强度。</p>
        <a href="#sweep">做区域实验</a></article>
      </div>
      <h2 class="lh-section">从数据到结论</h2>
      <div class="lh-projects">
        <article class="lh-panel"><span>准备观测</span><h3>坐标文件和卫星观测有什么区别？</h3><p>坐标时序已经给出每个日期的位置。RINEX 记录接收机观测，还需要定位解算。先从公开的日坐标入手，记录参考框架和单位。</p><a href="#sources">找数据并导入</a></article>
        <article class="lh-panel"><span>速度精度</span><h3>有一千天数据，就有一千次独立观测吗？</h3><p>相邻日期的误差可能一起变化。固定观测时段和趋势模型，比较白噪声和有色噪声下速度区间的宽度。试试把时段缩短一半。</p><a href="#noise">比较条件标准误</a></article>
        <article class="lh-panel"><span>波形保真</span><h3>一条更平滑的曲线丢掉了什么？</h3><p>先把小波阈值设为零，再逐步调高。比较已知脉冲的保留率和波形误差，留意缺测两侧的变化。</p><a href="#wavelet">动手调阈值</a></article>
      </div>
      <h2 class="lh-section">延伸阅读</h2>
      <div class="lh-links">${resources.map(([href,name,hint]) => `<a href="${href}" target="_blank" rel="noopener"><strong>${name}</strong><span>${hint}</span><i aria-hidden="true">↗</i></a>`).join("")}</div>`;
    get("reset").onclick = () => {
      controls.forEach(([name,,,,v]) => { get(name).value = v; });
      get("remove").checked = false;
      draw();
    };
    root.querySelector(".lh-control").addEventListener("input", draw);
    get("tabs").onclick = e => {
      const btn = e.target.closest("[data-lesson]");
      if (!btn) return;
      chapter = Number(btn.dataset.lesson);
      showLesson();
    };
    get("lesson").onclick = e => {
      const btn = e.target.closest("[data-answer]");
      if (btn) answer(Number(btn.dataset.answer));
      if (e.target === get("next")) {
        chapter = chapter + 1 < lessons.length ? chapter+1 : lessons.findIndex((_,i) => !mastered.has(i));
        showLesson();
        get("tabs").children[chapter].focus();
      }
    };
    new ResizeObserver(draw).observe(get("figure"));
    draw();
    showLesson();
  };
})();
