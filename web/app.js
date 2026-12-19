"use strict";
const icons={
 uncert:'M3 5h8M3 3v4m8-4v4M8 12h12M8 10v4m12-4v4M4 19h12M4 17v4m12-4v4M7 3v4m7 3v4m-4 3v4',
 wavelet:'M2 12h4l2-4 2 8 3-14 3 20 2-13 2 3h2',
 periodic:'M2 18 22 6M2 18Q5 7 9 14T16 10 22 6',
 power:'M3 21h18M5 17V9m5 8V3m5 14V7m5 10v-4',
 layers:'m2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
 db:'M4 6a8 3.3 0 1 0 16 0 8 3.3 0 1 0-16 0M4 6v12a8 3.3 0 0 0 16 0V6M4 12a8 3.3 0 0 0 16 0',
 shelf:'M3 4h4v16H3zM10 4h3v16h-3zM15 6l4-1 3 14-4 1zM3 9h4',
 link:'M10 13a5 5 0 0 0 7 .7l3-3a5 5 0 0 0-7-7l-1.6 1.6M14 11a5 5 0 0 0-7-.7l-3 3a5 5 0 0 0 7 7l1.6-1.6',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
 antenna:'M8 20h8m-6 0 2-9 2 9M9 6q-3 3 0 6M6 3q-6 6 0 12M15 6q3 3 0 6M18 3q6 6 0 12M13 9a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 star:'M12 2l3.2 6.4 7 1-5.1 5 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5.1-5 7-1z',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 center:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5M12 18v5M1 12h5M18 12h5M13 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 image:'M3 4h18v16H3zM3 17l5-5 4 4 5-6 4 5M11 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
 wave:'M2 12h5l3-9 4 18 3-9h5',
 net:'M12 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6M5 21a3 3 0 1 0 0-6 3 3 0 1 0 0 6m14 0a3 3 0 1 0 0-6 3 3 0 1 0 0 6M10 7l-4 8m8-8 4 8M8 18h8',
 flask:'M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
 book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5Q17 3 12 6v15',
 down:'M6 9l6 6 6-6',x:'M6 6l12 12M6 18 18 6',
 expand:'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
 shrink:'M8 4v5H3m13-5v5h5m0 6h-5v5m-8 0v-5H3',
 mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0V9M12 6v4',
 table:'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7.5v.3',
 reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
 dots:'M4 15h.5m3-6H8m3 4h.5m2-8h.5m2 5h.5m3 5h.5M5 19h.5',
 line:'M2 17l6-7 5 4 9-10',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 mountain:'M2 19l8-15 5 9 3-5 5 11H2M7 10l3 2 3-2',
 calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
 play:'M6 3l14 9-14 9z'
};
const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='dots'?3.2:1.8)+'" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('i[data-icon]').forEach(n=>n.outerHTML=icon(n.dataset.icon));
async function load(id){return window.demoRows(id)}
let station,rows,view,first,last,mode='raw',kind='dots',trend=true,route='',notice,token=0;
const fmt=n=>n.toLocaleString('en-US');
function toast(msg){clearTimeout(notice);$('toast').textContent=msg;$('toast').hidden=false;notice=setTimeout(()=>$('toast').hidden=true,3600)}
function modal(title,body,wide=false){
  $('modalTitle').textContent=title;$('modalBody').innerHTML=body;
  $('modal').classList.toggle('wide',wide);$('modal').showModal();
}
$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{
  const r=$('modal').getBoundingClientRect();
  if(e.target===$('modal')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))$('modal').close();
};
function overview(){
  const days=last-first+1,rate=100*view.length/days;
  $('overview').innerHTML='<div class="ring" style="background:conic-gradient(var(--blue) '+rate+'%,#dfe7f4 0)"><div><strong>'+rate.toFixed(2)+'<span>%</span></strong><small>数据完整率</small></div></div>'+
  '<div id="counts"><section><span><b></b>有效观测</span><strong>'+fmt(view.length)+'</strong> 天</section><section><span><b></b>缺测天数</span><strong>'+fmt(days-view.length)+'</strong> 天</section></div>';
}
function plot(){
  if(!view||route!=='analysis')return;
  plotGroup($('charts'),names.map((label,i)=>({label,color:colors[i],data:view.map(r=>[r[0],r[i+(mode==='ref'?7:1)]])})),[first,last],{trend,line:kind==='line',zoom:setRange,restore:()=>setRange(station.first,station.last)});
}
const pressed=(id,v)=>$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.value===String(v)));
function preset(n){
  if(!n)return station.first;
  const t=new Date(station.last*DAY);
  return Math.max(station.first,Date.UTC(t.getUTCFullYear()-n,t.getUTCMonth(),t.getUTCDate()+1)/DAY);
}
function syncDates(){
  for(const [id,value] of [['from',first],['to',last]]){
    const el=$(id);el.min=iso(station.first);el.max=iso(station.last);el.value=iso(value);
  }
  pressed('ranges',last===station.last?[0,5,3,1].find(n=>first===preset(n)):'');
}
function setRange(a,b){
  let data=rows.filter(r=>r[0]>=a&&r[0]<=b);
  if(!(a<b&&a>=station.first&&b<=station.last&&data.length>=2)){
    toast('请在本站时间范围内选择至少两个观测日');syncDates();return;
  }
  first=a;last=b;view=data;syncDates();overview();plot();
}
function changeDate(){
  setRange($('from').valueAsNumber/DAY,$('to').valueAsNumber/DAY);
}
$('from').onchange=$('to').onchange=changeDate;
$('ranges').onclick=e=>{if(e.target.tagName==='BUTTON')setRange(preset(+e.target.value),station.last)};
$('modes').onclick=e=>{if(e.target.tagName==='BUTTON'){mode=e.target.value;pressed('modes',mode);plot()}};
$('types').onclick=e=>{if(e.target.tagName==='BUTTON'){kind=e.target.value;pressed('types',kind);plot()}};
$('trend').onclick=()=>{trend=!trend;$('trend').setAttribute('aria-checked',trend);plot()};
$('reset').onclick=()=>{mode='raw';kind='dots';trend=true;pressed('types',kind);pressed('modes',mode);$('trend').setAttribute('aria-checked',true);setRange(station.first,station.last)};
function expand(flag){
  document.body.classList.toggle('max',flag);$('expand').innerHTML=icon(flag?'shrink':'expand');
  $('expand').title=flag?'缩小图表':'放大图表';$('expand').setAttribute('aria-label',$('expand').title);
  for(const el of document.querySelectorAll('header,.banner,aside,footer,#benchNav'))el.inert=flag;
  plot();
}
$('expand').onclick=()=>expand(!document.body.classList.contains('max'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open&&document.body.classList.contains('max'))expand(false)});
async function choose(code,toAnalysis=false){
  const id=++token;
  const next=stations.find(s=>s.id===code);
  try{
    const data=await load(code);if(id!==token)return;
    station=next;rows=data;
    $('code').textContent=code;
    $('geo').innerHTML='<span>'+icon('pin')+next.lon.toFixed(2)+'° E,　'+next.lat.toFixed(2)+'° N</span><span>'+icon('mountain')+next.height.toFixed(2)+' m</span><span>'+icon('calendar')+iso(next.first)+'　—　'+iso(next.last)+'</span>';
    setRange(next.first,next.last);clearLab();
    if(toAnalysis&&route!=='analysis')location.hash='analysis';
    else if(route==='network')network(true);
    else if(route==='lab')startLab();
    else if(route==='database')renderDatabase();
    else if(route==='learn')renderLearn();
    else if(route==='results')renderResults();
    else if(benchTools[route])benchTools[route]();
    $('modal').close();
    return true;
  }catch(e){modal('载入失败','<p></p>');$('modalBody').firstChild.textContent=e.message}
}
function catalog(el,focus){
  el.innerHTML='<input class="search" type="search" placeholder="搜索 '+stations.length+' 个测站，如 S003" aria-label="搜索测站" autocomplete="off"><div class="list"></div>';
  const input=el.firstChild,list=el.lastChild;
  input.oninput=()=>{
    const q=input.value.trim().toUpperCase(),matches=stations.filter(s=>s.id.includes(q));
    list.innerHTML=matches.map(s=>'<button value="'+s.id+'" class="'+(s===station?'chosen':'')+'"><b>'+s.id+'</b><span>'+s.lon.toFixed(2)+'° E　'+s.lat.toFixed(2)+'° N</span></button>').join('')||'<p>没有匹配的站号</p>';

  };
  list.onclick=e=>{let b=e.target.closest('button');if(b)choose(b.value,!focus)};
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();list.querySelector('button')?.click()}};
  input.oninput();if(focus)input.focus();
}
$('pick').onclick=()=>{modal('切换测站','');catalog($('modalBody'),true)};
function saveCsv(file,headers,data){
  const credit=observationSource.credit(file==='GeoPulse_example');
  const suffix=[credit.provider,credit.product,credit.url,credit.frame];
  const text=[[...headers,'data_provider','data_product','source_url','reference_frame'],...data.map(row=>[...row,...suffix])].map(r=>r.join(',')).join('\r\n');
  const link=document.createElement('a');link.download=file+'.csv';
  link.href=URL.createObjectURL(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}));link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),6000);
}
function tableRows(){
  return view.map(r=>[iso(r[0]),...r.slice(mode==='ref'?7:1,mode==='ref'?10:4),...r.slice(4,7)]);
}
const headers=['日期','N (mm)','E (mm)','U (mm)','原 sig_n (mm)','原 sig_e (mm)','原 sig_u (mm)'];
const seriesName=()=>station.id+'_'+(mode==='ref'?'去趋势':'原始')+'_'+iso(first)+'_'+iso(last);
$('download').onclick=()=>saveCsv(seriesName(),headers,tableRows());
$('dataView').onclick=()=>{
  const data=tableRows();
  modal(station.id+' · '+(mode==='raw'?'原始':'去趋势')+'序列','<div class="tableview"><table><thead><tr>'+headers.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody></tbody></table></div><div class="row" style="margin-top:18px"><button id="prev">上一页</button><span id="page" class="muted"></span><button id="next">下一页</button></div><button class="primary" id="save">导出全部 '+fmt(data.length)+' 行 CSV</button>',true);
  let p=0;
  const fill=()=>{
    const pages=Math.ceil(data.length/50);
    $('modal').querySelector('tbody').innerHTML=data.slice(p*50,p*50+50).map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
    $('modal').querySelector('.tableview').scrollTop=0;
    $('page').textContent=(p+1)+' / '+pages;$('prev').disabled=p===0;$('next').disabled=p===pages-1;
  };
  $('prev').onclick=()=>{p--;fill()};$('next').onclick=()=>{p++;fill()};$('save').onclick=$('download').onclick;fill();
};
$('about').onclick=()=>modal('观测概况说明','<p>数据完整率取所选区间内模拟序列都有记录的天数，除以含首尾两天的日历天数。缺测不补零。</p><p>'+station.id+' 原序列有 '+fmt(station.rawCount)+' 天，去趋势序列有 '+fmt(station.refCount)+' 天。全时段按日期配对后有 '+fmt(station.count)+' 天。</p>');
$('help').onclick=()=>modal('使用指南',`
<h3>五个板块怎么用？</h3><p>从地球上选一座测站，在测站数据库对照几座站的观测日期。进入算法实验室，先看时序，再做区域滤波。将实验存入科研成果库，随时复算、导出。知识中心有图解、练习和延伸阅读。</p>
<h3>估计速度或去噪</h3><p>从「数据接入」导入单站坐标文件，也可使用当前站。噪声与速度、小波去噪共用输入和日期。其他页使用站网数据。导入文件只在本页内存中读取，刷新即清空。</p>
<h3>探索站网</h3><p>拖动地球转动视角，用加减号缩放，点击发光圆点切换测站。键盘按 / 搜索站号，或在目录里按完整率筛选。收藏保留在当前浏览器。</p>
<h3>从一座测站开始</h3><p>点击顶部站号搜索，或在测站网络上选点。站号下方是概略经纬度、高程和本站配对观测的完整时间跨度。这里的 16 个站均为虚拟测站。</p>
<h3>读懂三张图</h3><p>北、东、向上为正方向。模拟序列由线性运动和多种波动叠加而成。去趋势序列扣除了生成时设定的线性运动。两者按日期配对，以毫米显示。去趋势后仍可能保留周期变化和真实形变。</p>
<h3>比较时间段</h3><p>拖动框选日期，双击图表还原。快捷范围从本站最后观测日向前计算。橙色虚线是当前窗口的普通最小二乘直线，按每年 365.25 天换算。未另行估计周期、阶跃或有色噪声，斜率仅供探索。</p>
<h3>数据和实验</h3><p>CSV 导出当前时段和序列，精度列来自原序列。滤波实验独立使用本站和邻站的全部配对数据。内置站网均为模拟，导入文件仅在浏览器内存中处理。</p>`);
const benchTools={noise:()=>renderNoise(),wavelet:()=>renderWavelet(),sources:()=>renderSources(),season:()=>renderSeason(),spectrum:()=>renderSpectrum(),sweep:()=>renderSweep()};
function page(){
  if(document.body.classList.contains('max'))expand(false);
  const routes=['network','database','analysis','lab',...Object.keys(benchTools),'results','learn'];
  route=routes.includes(location.hash.slice(1))?location.hash.slice(1):'network';
  for(const id of routes)$(id).hidden=route!==id;
  const bench=route==='analysis'||route==='lab'||!!benchTools[route];
  $('benchNav').hidden=!bench;
  observationSource.updateBanner();
  document.body.classList.toggle('workbench',bench);
  document.body.classList.toggle('exploring',route==='network');
  for(const a of document.querySelectorAll('nav a[data-page]')){
    const on=a.dataset.page===(a.closest('header')&&bench?'analysis':route);
    if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  if(route==='database'&&station)renderDatabase();
  if(route==='results'&&station)renderResults();
  if(route==='learn'&&station)renderLearn();
  if(route==='network')network();
  if(route==='analysis')plot();
  if(route==='lab')startLab();
  if(station&&benchTools[route])benchTools[route]();
  if(route!=='sweep')window.stopSweep?.();
  window.scrollTo(0,0);
}
let frame;
window.onresize=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{
  if(route==='analysis')plot();else if(route==='network')network();else if(route==='lab')renderLab();
})};
window.onhashchange=page;
window.addEventListener('load',()=>{if(location.hash)window.scrollTo(0,0)});
