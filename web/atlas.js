'use strict';
const cover=s=>100*s.count/(1+s.last-s.first);
const key='geopulse.saved.'+stations[0].id;
let favorites=new Set(),onlySaved=false,offset=0;
try{favorites=new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
const q=$('lookup'),popup=$('suggestions');
$('siteTotal').textContent=stations.length+' 个测站';
q.placeholder='搜索测站编号，如 '+stations[0].id;
function shortPosition(s){return s.lon.toFixed(2)+'° E　'+s.lat.toFixed(2)+'° N'}
function filtered(){
  const limit=+$('filter').value;
  let list=stations.filter(s=>(!onlySaved||favorites.has(s.id))&&(limit<0?cover(s)<-limit:cover(s)>=limit));
  const by=$('sort').value;
  return by==='id'?list:list.sort((a,b)=>by==='cover'?cover(b)-cover(a):b[by]-a[by])
}
function star(id){
  if(favorites.has(id))favorites.delete(id);else favorites.add(id);
  try{localStorage.setItem(key,JSON.stringify([...favorites]))}catch{toast('此浏览器仅在本次访问保留收藏')}
  $('favorite').setAttribute('aria-pressed',favorites.has(station.id));
  directory()
}
function directory(focus=false){
  const sites=filtered(),n=sites.length,per=8;
  if(focus&&station)offset=Math.max(0,Math.floor(sites.indexOf(station)/per)*per);
  offset=Math.max(0,Math.min(offset,Math.floor((n-1)/per)*per));
  $('matching').textContent=n+' 站';
  $('pageInfo').textContent=n?(offset+1)+' – '+Math.min(n,offset+per)+' / '+n:'0';
  $('backPage').disabled=!offset;$('morePage').disabled=offset+per>=n;
  const visible=sites.slice(offset,offset+per);
  $('stationList').innerHTML=n?'<div class="siteRow head"><span>测站编号</span><span>经纬度</span><span>高程 (m)</span><span>观测时间</span><span>观测天数</span><span>数据完整率</span><span>操作</span></div>'+visible.map(s=>`
    <div class="siteRow ${s===station?'highlight':''}" data-site="${s.id}">
      <span><button aria-label="收藏 ${s.id}" aria-pressed="${favorites.has(s.id)}" data-action="bookmark">${icon('star')}</button><button class="siteID" title="在地球上定位" data-action="pin">${s.id}</button></span>
      <span>${shortPosition(s)}</span><span>${s.height.toFixed(2)}</span>
      <span>${iso(s.first)}　–　${iso(s.last)}</span><span>${fmt(s.count)}</span>
      <span><i style="--pct:${cover(s)}%"></i>${cover(s).toFixed(2)}%</span>
      <span><button data-action="open">时序</button><button data-action="lab">滤波</button></span>
    </div>`).join(''):'<div class="empty">'+(onlySaved?'此筛选下没有收藏的测站。':'暂无符合条件的测站。')+' <button data-action="clear">显示全部</button></div>';
  planet.show(sites,focus);
}
function chooseInAtlas(id){
  const s=stations.find(item=>item.id===id);
  if(!filtered().includes(s)){onlySaved=false;$('savedOnly').setAttribute('aria-pressed',false);$('filter').value='0'}
  choose(id);
}
$('stationList').onclick=async e=>{
  const b=e.target.closest('button');if(!b)return;
  const id=b.closest('[data-site]')?.dataset.site;
  switch(b.dataset.action){
    case 'bookmark':return star(id);
    case 'pin':chooseInAtlas(id);window.scrollTo({top:0});break;
    case 'open':choose(id,true);break;
    case 'lab':await choose(id);if(station?.id===id)location.hash='lab';break;
    case 'clear':onlySaved=false;$('savedOnly').setAttribute('aria-pressed',false);$('filter').value='0';directory()
  }
};
$('favorite').onclick=()=>{if(station)star(station.id)};
$('savedOnly').onclick=()=>{onlySaved=!onlySaved;$('savedOnly').setAttribute('aria-pressed',onlySaved);offset=0;directory()};
$('filter').onchange=$('sort').onchange=()=>{offset=0;directory()};
$('backPage').onclick=()=>{offset-=8;directory()};
$('morePage').onclick=()=>{offset+=8;directory()};
function mini(){
  const el=$('trace'),{ctx:c,w,h}=scaleCanvas(el);
  const values=rows.map(r=>r[3]),lo=Math.min(...values),hi=Math.max(...values),X=t=>w*(t-station.first)/(station.last-station.first),Y=v=>h-4-(h-8)*(v-lo)/(hi-lo||1);
  c.strokeStyle='#88c4fa30';c.lineWidth=1;
  for(let i=1;i<=3;i++){c.beginPath();c.moveTo(0,h*i/4);c.lineTo(w,h*i/4);c.stroke()}
  c.strokeStyle='#49d7fe';c.lineWidth=1.25;c.lineJoin='round';
  const bins=new Map();
  for(const [i,v] of values.entries()){
    const x=Math.floor(X(rows[i][0]));const p=bins.get(x)||[Infinity,-Infinity,0,0];
    bins.set(x,[Math.min(p[0],v),Math.max(p[1],v),p[2]+v,p[3]+1]);
  }
  c.beginPath();
  for(const [x,p] of bins){c.moveTo(x,Y(p[0]));c.lineTo(x,Y(p[1]))}
  c.globalAlpha=.55;c.stroke();c.globalAlpha=1;
  c.beginPath();let prev=-5;
  for(const [x,p] of bins){if(x-prev>2)c.moveTo(x,Y(p[2]/p[3]));else c.lineTo(x,Y(p[2]/p[3]));prev=x}
  c.strokeStyle='#5cdffc';c.stroke()
}
function network(focus=false){
  if(route!=='network')return;
  if(station){
    $('focusId').textContent=station.id;
    $('latlon').textContent=shortPosition(station);
    $('years').textContent=iso(station.first)+' — '+iso(station.last);
    $('favorite').setAttribute('aria-pressed',favorites.has(station.id));mini();
  }
  directory(focus);
}
function suggest(){
  const matches=stations.filter(s=>s.id.includes(q.value.trim().toUpperCase()));
  popup.innerHTML=matches.length?matches.slice(0,7).map(s=>'<button value="'+s.id+'"><b>'+s.id+'</b><span>'+shortPosition(s)+'</span></button>').join(''):'<p>未找到站号，请更换关键词</p>';
  popup.hidden=false;q.setAttribute('aria-expanded','true');
}
function hidePopup(){popup.hidden=true;q.setAttribute('aria-expanded','false')}
function pickQuick(id){hidePopup();q.blur();q.value='';chooseInAtlas(id)}
q.oninput=q.onfocus=suggest;
popup.onclick=e=>{const b=e.target.closest('button');if(b)pickQuick(b.value)};
$('quick').onkeydown=e=>{
  const opts=[...popup.querySelectorAll('button')],index=opts.indexOf(e.target);
  if(e.key==='Escape'){hidePopup();q.blur()}
  if(e.key==='Enter'&&e.target===q&&opts.length){e.preventDefault();pickQuick(opts[0].value)}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();(opts[index+(e.key==='ArrowDown'?1:-1)]||q).focus()}
};
document.addEventListener('pointerdown',e=>{if(!$('quick').contains(e.target))hidePopup()});
$('quick').onfocusout=e=>{if(!$('quick').contains(e.relatedTarget))hidePopup()};
document.addEventListener('keydown',e=>{if(e.key==='/'&&route==='network'&&!$('modal').open&&e.target!==q){e.preventDefault();q.focus()}});
$('baseInfo').onclick=()=>modal('地球与测站标记',`<p>拖动地球旋转，点击青色站点切换测站。白圈标记当前站。使用定位按钮可放大到本站附近。</p><p>底图来自 <a class="sourceLink" target="_blank" rel="noopener" href="https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/">NASA Earth Observatory · Black Marble 2016</a>。夜间灯光、卫星图标和轨道仅作示意，不反映实时卫星位置或接收状态。</p><p>测站分布按经纬度正射投影显示，球面距离仅供教学。</p>`);
