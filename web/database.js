'use strict';
(() => {
  const root = $('database'), selected = new Set(), size = 10;
  let page = 0, version = 0;
  const byId = (a,b) => a.id.localeCompare(b.id);
  const sorters = {
    id: byId, count: (a,b) => b.count-a.count, cover: (a,b) => cover(b)-cover(a),
    first: (a,b) => a.first-b.first, last: (a,b) => b.last-a.last,
    height: (a,b) => b.height-a.height
  };

  function catalog() {
    const query = $('dbQuery').value.trim().toUpperCase(), filter = $('dbFilter').value;
    const compare = sorters[$('dbSort').value];
    const list = stations.filter(s => s.id.includes(query) && (
      filter==='all' || (filter==='saved' && favorites.has(s.id)) ||
      (filter==='selected' && selected.has(s.id)) || (filter==='full' && cover(s)>=95)
    )).sort((a,b) => compare(a,b)||byId(a,b));
    const pages = Math.max(1,Math.ceil(list.length/size));
    page = Math.min(page,pages-1);
    $('dbCount').textContent = list.length+' / '+stations.length+' 站';
    $('dbPage').textContent = (page+1)+' / '+pages;
    $('dbPrev').disabled = !page;
    $('dbNext').disabled = page+1>=pages;
    $('dbList').innerHTML = list.slice(page*size,page*size+size).map(s => {
      const picked = selected.has(s.id);
      return `<tr class="${picked?'dbPicked':''}">
        <td><input type="checkbox" aria-label="对比 ${s.id}" value="${s.id}"
          ${picked?'checked':selected.size===4?'disabled':''}>
          <button data-station="${s.id}" title="查看 ${s.id} 坐标时序">${s.id}</button></td>
        <td class="dbExtra">${s.lon.toFixed(3)}° E · ${s.lat.toFixed(3)}° N</td>
        <td class="dbExtra">${s.height.toFixed(1)}</td>
        <td class="dbPeriod">${iso(s.first)} <span>—</span> ${iso(s.last)}</td>
        <td>${fmt(s.count)}</td>
        <td><meter min="0" max="100" value="${cover(s)}"></meter>${cover(s).toFixed(1)}%</td>
      </tr>`;
    }).join('') || '<tr><td colspan="6" class="dbEmpty">没有匹配的测站，试试其他编号或筛选条件。</td></tr>';
  }

  // Draw contiguous days together. The scale includes both endpoints.
  function strip(label, days, first, span, overlap) {
    let paths = '';
    for (let i=0; i<days.length;) {
      const start = days[i++];
      while (i<days.length && days[i]===days[i-1]+1) i++;
      paths += `M${start-first} 0h${days[i-1]-start+1}v1H${start-first}Z`;
    }
    return `<div class="dbTrack"><b>${label}</b>
      <svg preserveAspectRatio="none" viewBox="0 0 ${span} 1" aria-hidden="true">
        ${overlap}<path d="${paths}" fill="currentColor"/></svg>
      <span>${fmt(days.length)} 天</span></div>`;
  }

  const palette = ['#2365df','#078875','#d16b18','#8b4dc8'];
  let comparison, component = 0, focusStation = -1;
  function drawDisplacement() {
    const canvas = $('dbPlot');
    if (!comparison || !$('dbDisplacement').open || !canvas.clientWidth) return;
    const {ids,maps,common} = comparison, column = 7+component;
    const {ctx,w,h} = scaleCanvas(canvas);
    const start = common[0], end = common[common.length-1], span = end-start;
    const left = 43, width = w-left-8, height = h-44;
    const X = d => left+width*(span ? (d-start)/span : .5);
    // Keep the same scale when highlighting a station. Include the zero line.
    let low=0, high=0;
    for (const m of maps) for (const day of common) {
      const v=m.get(day)[column];
      low=Math.min(low,v);
      high=Math.max(high,v);
    }
    const raw=(high-low || 2)/5;
    const base=10**Math.floor(Math.log10(raw));
    const tick=base*[1,2,2.5,5,10].find(t=>t*base>=raw);
    const bottom=Math.floor(low/tick)||-1, top=Math.ceil(high/tick)||1;
    const Y = v => 12+height*(top-v/tick)/(top-bottom);
    ctx.fillStyle='#65758f';
    ctx.textAlign='right';
    for(let i=bottom; i<=top; i++) {
      const y=Math.round(Y(i*tick))+.5;
      ctx.fillText(String(+(i*tick).toPrecision(5)),left-8,y,left-9);
      ctx.strokeStyle=i?'#e5ebf3':'#a9bad0';
      ctx.beginPath(); ctx.moveTo(left,y); ctx.lineTo(w-8,y); ctx.stroke();
    }
    const intervals=Math.min(span,Math.max(1,Math.floor(width/115)));
    for(let i=0; i<=intervals; i++) {
      const day=start+Math.round(span*i/(intervals||1));
      ctx.textAlign=!span?'center':!i?'left':i===intervals?'right':'center';
      ctx.fillText(iso(day),X(day),h-12);
    }
    // At high density, plot individual observations instead of overlapping lines.
    const dots = common.length>width;
    maps.forEach((m,i) => {
      ctx.strokeStyle=palette[i];
      ctx.globalAlpha=focusStation<0 ? (dots ? .58 : .78) : focusStation===i ? 1 : .1;
      ctx.lineWidth=dots?2:1.3;
      ctx.lineJoin=ctx.lineCap='round';
      ctx.beginPath();
      for(let j=0; j<common.length; j++) {
        const d=common[j], x=X(d), y=Y(m.get(d)[column]);
        if (dots || d!==common[j-1]+1) {
          ctx.moveTo(x,y);
          ctx.lineTo(x+.1,y);
        } else ctx.lineTo(x,y);
      }
      ctx.stroke();
    });
    canvas.setAttribute('aria-label',ids.join('、')+' 的'+names[component]+'去趋势位移，单位毫米，'+iso(start)+' 至 '+iso(end));
    $('dbPlotNote').textContent = dots?'每个点代表一个共同观测日。':'仅连接连续观测日。';
  }

  function initDisplacement() {
    const details=$('dbDisplacement'), legend=$('dbPlotKey'), selector=$('dbComponent');
    selector.onclick = e => {
      const button=e.target.closest('[data-component]');
      if (!button) return;
      component=Number(button.dataset.component);
      for (const b of selector.children) b.setAttribute('aria-pressed',b===button);
      drawDisplacement();
    };
    legend.onclick = e => {
      const button=e.target.closest('[data-focus]');
      if (!button) return;
      const index=Number(button.dataset.focus);
      focusStation=focusStation===index?-1:index;
      for (const b of legend.children) b.setAttribute('aria-pressed',Number(b.dataset.focus)===focusStation);
      drawDisplacement();
    };
    details.ontoggle = drawDisplacement;
    new ResizeObserver(drawDisplacement).observe($('dbPlot'));
  }

  async function compareDays() {
    const run = ++version, ids = [...selected];
    const box = $('dbChart'), output = $('dbExport');
    output.disabled = true;
    output.onclick = null;
    comparison = null;
    $('dbDisplacement').hidden = true;
    $('dbChips').innerHTML = ids.map(id =>
      `<button data-remove="${id}" aria-label="移除 ${id}">${id}${icon('x')}</button>`
    ).join('') + `<span>已选 ${ids.length} / 4</span>`;
    if (ids.length<2) {
      box.textContent = '在下方勾选 2 至 4 个测站，比较它们的观测日期。';
      return;
    }
    box.textContent = '正在按日对齐…';
    let records;
    try {
      records = await Promise.all(ids.map(load));
    } catch {
      if (run===version) {
        box.textContent = '部分测站数据未能加载。';
        const retry = document.createElement('button');
        retry.textContent = '重试';
        retry.onclick = compareDays;
        box.append(retry);
      }
      return;
    }
    if (run!==version) return;
    if (records.some(series => !series.length)) {
      box.textContent = '所选测站中有空序列，请重新选择。';
      return;
    }
    const maps = records.map(series => new Map(series.map(row => [row[0],row])));
    const days = maps.map(m => Array.from(m.keys()));
    const starts = days.map(d => d[0]), ends = days.map(d => d[d.length-1]);
    const first = Math.min(...starts), last = Math.max(...ends), span = last-first+1;
    const left = Math.max(...starts), right = Math.min(...ends), length = Math.max(0,right-left+1);
    const common = days[0].filter(day => maps.every(m => m.has(day)));
    const overlap = `<rect x="${left-first}" width="${length}" height="1" fill="#b8e6de"/>`;
    box.innerHTML = `<div class="dbTimeline">
      <div class="dbAxis"><span>${iso(first)}</span><span>${iso(last)}</span></div>
      ${ids.map((id,i) => strip(id,days[i],first,span,overlap)).join('')}
      ${strip('共同',common,first,span,overlap)}
      </div>
      <div class="dbStat"><div>共同观测日</div><strong>${fmt(common.length)}</strong> 天
      <p>${length ? '重叠 '+fmt(length)+' 天，缺 '+fmt(length-common.length)+' 天<br>'+iso(left)+' 至 '+iso(right) : '所选测站的时段没有重叠'}</p></div>`;
    output.disabled = !common.length;
    output.onclick = () => saveCsv('common_'+ids.join('_'),
      ['日期',...ids.flatMap(id => ['N','E','U'].map(d => id+'_'+d+' (mm)'))],
      common.map(day => [iso(day),...maps.flatMap(m => m.get(day).slice(1,4))]));
    if (common.length) {
      comparison={ids,maps,common};
      focusStation=-1;
      $('dbPlotKey').innerHTML = ids.map((id,i) =>
        `<button data-focus="${i}" aria-pressed="false" title="突出显示 ${id}" style="--station-color:${palette[i]}">${id}</button>`
      ).join('');
      $('dbDisplacement').hidden=false;
      drawDisplacement();
    }
  }

  function pickGroup() {
    const start = station || stations[0];
    selected.clear();
    selected.add(start.id);
    const overlap = s => Math.min(s.last,start.last)-Math.max(s.first,start.first);
    stations.filter(s => s!==start && overlap(s)>=0)
      .sort((a,b) => overlap(b)-overlap(a)).slice(0,2).forEach(s => selected.add(s.id));
  }
  function setup() {
    pickGroup();
    root.innerHTML = `
      <div class="dbHeading"><h1>测站数据库</h1><a class="nf-link" href="#sources">导入单站坐标</a><span class="dataSource">${typeof window.demoRows==='function'?'模拟数据':'本地实测'}</span>
        <p>勾选 2 至 4 个测站，找出可以一起分析的日期。</p>
        <button id="dbAuto" title="选择当前站和观测时段重叠最长的两个站"></button></div>
      <div class="panel dbCompare">
        <div class="dbTools"><h2>观测时段对比</h2><div id="dbChips"></div>
          <button class="primary" id="dbExport" disabled>${icon('download')}导出共同日 CSV</button>
        </div>
        <div id="dbChart" aria-live="polite"></div>
        <div class="dbLegend"><span>有记录</span><span>重叠区间内缺测</span><span>共同观测</span>
          <p>CSV 仅包含各站均有记录的原始 N、E、U 分量（mm），不插值。</p></div>
        <details id="dbDisplacement" open hidden>
          <summary>${icon('down')}比较多站位移 <span>去趋势 · mm</span></summary>
          <div class="dbPlotTools">
            <div id="dbPlotKey" aria-label="突出显示测站" role="group"></div>
            <div id="dbComponent" class="seg" aria-label="位移方向" role="group">
              ${names.map((name,i)=>`<button data-component="${i}" aria-pressed="${!i}">${name}</button>`).join('')}
            </div>
          </div>
          <canvas id="dbPlot" role="img"></canvas>
          <p><span id="dbPlotNote"></span>点击图例可突出显示单站，再次点击恢复。</p>
        </details>
      </div>
      <div class="panel dbCatalog">
        <div class="dbTools"><h2>测站目录</h2><span id="dbCount"></span>
          <label>${icon('search')}<input id="dbQuery" type="search" aria-label="搜索测站编号" placeholder="搜索测站编号"></label>
          <select id="dbFilter" aria-label="筛选测站"><option value="all">全部测站</option><option value="saved">我的收藏</option><option value="selected">已选测站</option><option value="full">完整率 ≥ 95%</option></select>
          <select id="dbSort" aria-label="排序方式"><option value="id">编号升序</option><option value="count">观测日最多</option><option value="cover">完整率最高</option><option value="first">最早开始</option><option value="last">最近结束</option><option value="height">高程最高</option></select>
        </div>
        <table aria-label="测站目录"><thead><tr><th>对比 · 站号</th><th class="dbExtra">经纬度</th><th class="dbExtra">高程 (m)</th><th class="dbPeriod">起止日期</th><th>天数</th><th>完整率</th></tr></thead><tbody id="dbList"></tbody></table>
        <div class="dbTools"><p>点击站号查看时序。完整率按各站首末日期之间的总天数计算。</p>
          <button id="dbPrev">上一页</button><span id="dbPage"></span><button id="dbNext">下一页</button></div>
      </div>`;
    initDisplacement();
    $('dbQuery').oninput = $('dbFilter').onchange = $('dbSort').onchange = () => { page=0; catalog(); };
    $('dbAuto').onclick=()=>{
      pickGroup();page=0;$('dbFilter').value='all';$('dbQuery').value='';
      window.renderDatabase();
    };
    $('dbPrev').onclick = () => { page--; catalog(); };
    $('dbNext').onclick = () => { page++; catalog(); };
    $('dbList').onchange = e => {
      const id = e.target.value;
      if (e.target.checked) selected.add(id);
      else selected.delete(id);
      window.renderDatabase();
      $('dbList').querySelector('input[value="'+id+'"]')?.focus({preventScroll:true});
    };
    $('dbList').onclick = e => {
      if (e.target.dataset.station) choose(e.target.dataset.station,true);
    };
    $('dbChips').onclick = e => {
      const button = e.target.closest('[data-remove]');
      if (button) { selected.delete(button.dataset.remove); window.renderDatabase(); }
    };
  }
  window.renderDatabase = () => {
    if (!$('dbList')) setup();
    $('dbAuto').innerHTML=icon('reset')+'以 '+station.id+' 重新选组';
    catalog();
    return compareDays();
  };
})();
