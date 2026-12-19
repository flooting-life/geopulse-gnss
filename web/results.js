'use strict';
(()=>{
  const root=$('results'), demo=typeof window.demoRows==='function';
  const key='geopulse.reports.v1.'+stations[0].id;
  const source=demo?'模拟测站 · 教学数据':'本地测站 · 配对数据';
  const sameParams=r=>[r.ids.join('-'),r.d,r.amp,r.epoch].join('/');
  const validParams=r=>[0,1,2].includes(r.d)&&[4,6,8].includes(r.n)
    &&[0,2,5,10].includes(r.amp)&&Number.isSafeInteger(r.epoch)&&Math.abs(r.epoch)<1e6;
  const valid=r=>r&&validParams(r)&&Array.isArray(r.ids)&&r.ids.length===r.n
    &&r.ids.every(id=>stations.some(s=>s.id===id))
    &&[r.first,r.last,r.days,r.step,r.trialStep,r.saved].every(x=>Number.isSafeInteger(x)&&x>=0)
    &&r.saved<8640000000000000&&r.last<1e6&&r.first<=r.last
    &&[r.rms,r.wrms,r.values].every(arr=>Array.isArray(arr)&&[3,4].includes(arr.length)&&arr.length===r.values.length&&arr.every(Number.isFinite));
  let saved=[],samples=[],tab='all',type='all',sampleTask=null,volatile=false;
  try{
    saved=JSON.parse(localStorage.getItem(key)||'[]').filter(valid);
  }catch{volatile=true}
  function persist(){
    try{localStorage.setItem(key,JSON.stringify(saved));volatile=false}catch{volatile=true}
  }
  function summarize(data,trial=null){
    const {group,direction,dates,input,rest,wrest,weights,step}=data;
    const vals=[input,rest,wrest];
    if(data.ica.ok&&(!trial||trial.ica.ok))vals.push(data.irest);
    const rms=vals.map(v=>Math.sqrt(dot(v,v)/v.length));
    const wrms=vals.map(v=>Math.sqrt(v.reduce((sum,x,i)=>sum+weights[0][i]*x*x,0)/v.length));
    return {ids:group.map(s=>s.id),d:direction,n:group.length,days:dates.length,first:dates[0],last:dates.at(-1),step,
      waveform:trial?trial.response.map(v=>{const e=v.map((x,i)=>x-trial.pulse[i]);return Math.sqrt(dot(e,e)/dot(trial.pulse,trial.pulse))}):null,
      rms,wrms,amp:trial?.amp||0,epoch:trial?.center||0,trialStep:trial?.step||0,values:trial?[1,...trial.ratio]:rms};
  }
  $('saveRecord').onclick=()=>{
    if(!result||!result.ok||(testMode&&!result.trial?.ok))return;
    const r={...summarize(result,testMode?result.trial:null),saved:Date.now()};
    const rest=saved.filter(x=>sameParams(r)!==sameParams(x));
    const update=saved.length!==rest.length;
    saved=[r,...rest];persist();tab='saved';type='all';location.hash='results';
    toast(volatile?'存储不可用，记录仅本次有效，请导出备份':update?'已更新同参数记录':'已将实验保存在当前浏览器');
  };
  // Built-in records use exactly the same input rows, date selection and code as the lab.
  async function examples(){
    const records=[];
    for(const d of [0,2]){
      const data=await computeLab(stations[0],d,6);
      if(!data.ok)continue;
      records.push(summarize(data));
      if(d===0){
        const trial=inject(data,5,data.period.center);
        if(trial.ok)records.push(summarize(data,trial));
      }
    }
    return records;
  }
  function configure(r){
    pressed('comp',r.d);pressed('size',r.n);pressed('amp',r.amp||5);
    switchTab(!!r.amp);pendingExperiment=r;
  }
  window.prepareSharedExperiment=query=>{
    const values=query.get('run').split('.');
    const [d,n,amp,epoch]=values.map(Number);
    if(values.length===4&&values.every(v=>/^-?\d+$/.test(v))&&validParams({d,n,amp,epoch})
      &&stations.some(s=>s.id===query.get('station')))configure({d,n,amp,epoch});
    else toast('实验链接参数无效，已使用默认设置');
  };
  async function replay(r){
    if(!await choose(r.ids[0])||route!=='results')return;
    configure(r);
    location.hash='lab';
  }
  async function share(r){
    const url=new URL(document.querySelector('link[rel="canonical"]').href);
    url.searchParams.set('station',r.ids[0]);
    url.searchParams.set('run',[r.d,r.n,r.amp,r.epoch].join('.'));
    url.hash='lab';
    try{await navigator.clipboard.writeText(url.href);toast('已复制实验链接，打开即可复算')}
    catch{
      modal('复制实验链接','<input id="shareRun" class="search" readonly aria-label="实验链接">');
      $('shareRun').value=url.href;$('shareRun').select();
    }
  }
  function download(r){
    const record={platform:'GeoPulse',source,attribution:observationSource.credit(),station:r.ids[0],component:'NEU'[r.d],stationIds:r.ids,
      period:[iso(r.first),iso(r.last)],commonDays:r.days,unit:'mm',
      method:'PCA 和 WPCA 逐站去均值，提取第一主成分。各站逆方差权均值为 1，WPCA 迭代阈值 0.001 mm，上限 80 次。',
      wpcaSteps:r.step,ica:r.rms.length===4?icaMethod:null,order:['去趋势输入','PCA 剩余','WPCA 剩余','ICA 剩余'].slice(0,r.rms.length),rms:r.rms,wrms:r.wrms,
      signal:r.amp?{shape:'三角脉冲，峰值前后各 90 天',peakMm:r.amp,date:iso(r.epoch),
        wpcaSteps:r.trialStep,retentionPCA:r.values[1],retentionWPCA:r.values[2],retentionICA:r.values[3]??null,relativeWaveformError:r.waveform??null}:null,
      savedAt:r.saved?new Date(r.saved).toISOString():null};
    const a=document.createElement('a');
    a.download=['GeoPulse',record.station,record.component,r.n,r.amp?'signal-'+r.amp+'mm-'+iso(r.epoch):'RMS'].join('_')+'.json';
    a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  const title=r=>r.ids[0]+' · '+names[r.d]+(r.amp?' 信号检验':' 滤波对比');
  const method=r=>r.amp?'保留率':'RMS (mm)';
  function chart(r){
    const labels=[r.amp?'注入':'输入','PCA','WPCA','ICA'],values=r.values;
    const lo=Math.min(0,...values),hi=Math.max(0,...values),span=hi-lo||1;
    return values.map((v,i)=>'<div class="rs-line"><span>'+labels[i]+'</span><div><i style="left:'+100*(Math.min(v,0)-lo)/span+'%;width:'+100*Math.abs(v)/span+'%;background:'+colors[i]+'"></i></div><b>'+(r.amp?pct(v):mm(v))+'</b></div>').join('');
  }
  function card(r,i){
    return '<article class="panel rs-card" data-index="'+i+'">'+
      '<div class="row"><span class="rs-stamp '+(r.amp?'pulse':'')+'">'+icon(r.amp?'wave':'flask')+method(r)+'</span><small>'+(r.saved?new Date(r.saved).toLocaleDateString('zh-CN')+' 保存':'示例实验')+'</small></div>'+
      '<h2>'+title(r)+'</h2><p>'+r.n+' 个站　·　'+fmt(r.days)+' 个共同日'+(r.amp?'　·　'+r.amp+' mm':'')+'</p>'+
      '<div class="rs-bars">'+chart(r)+'</div>'+
      '<details><summary>测站与参数</summary><p>'+(r.values.length===3?'本条没有 ICA 指标，复算可重新检查。<br>':'')+r.ids.join(' · ')+'<br>'+iso(r.first)+' 至 '+iso(r.last)+'<br>WPCA 迭代 '+r.step+' 次'+
      (r.amp?'，注入后 '+r.trialStep+' 次<br>峰值日期 '+iso(r.epoch):'<br>WRMS（mm）按图示顺序<br>'+r.wrms.map(mm).join(' / '))+'</p></details>'+
      '<div class="rs-actions"><button data-act="replay">'+icon('play')+'复算</button><button data-act="download" title="下载实验记录 JSON">'+icon('download')+'记录</button>'+
      (demo?'<button data-act="share" title="复制实验链接">'+icon('link')+'分享</button>':'')+
      (r.saved?'<button data-act="remove" aria-label="删除记录" title="删除记录">'+icon('x')+'</button>':'')+'</div></article>';
  }
  function show(){
    const records=[...(tab==='samples'?[]:saved),...(tab==='saved'?[]:samples)].filter(r=>type==='all'||!!r.amp===(type==='signal'));
    pressed('rs-tabs',tab);
    $('rs-total').textContent=saved.length;
    $('rs-type').value=type;
    $('rs-list').innerHTML=records.map(card).join('')||
      '<div class="panel rs-empty">'+(tab!=='saved'&&!samples.length?'暂无可用的示例记录。':'暂无匹配记录。可在滤波实验中选择「存入科研成果库」。')+' <a href="#lab">去做实验 →</a></div>';
    $('rs-list').onclick=e=>{
      const b=e.target.closest('button[data-act]');if(!b)return;
      const r=records[b.closest('article').dataset.index];
      if(b.dataset.act==='replay')replay(r);
      if(b.dataset.act==='download')download(r);
      if(b.dataset.act==='share')share(r);
      if(b.dataset.act==='remove'){
        modal('删除实验记录','<p>将从当前浏览器移除「'+title(r)+'」。测站数据不受影响。</p><button class="primary" id="rs-confirm">确认删除</button>');
        $('rs-confirm').onclick=()=>{saved=saved.filter(x=>x!==r);persist();$('modal').close();show();if(volatile)toast('浏览器存储不可用，仅本次移除')};
      }
    };
  }
  // A small decorative stack of waveforms, separate from the numeric charts.
  function waves(){
    return '<svg aria-hidden="true" viewBox="0 0 470 190" fill="none">'+Array.from({length:17},(_,i)=>{
      const points=Array.from({length:121},(_,j)=>{
        const t=(j-66)/15,dy=48*Math.exp(-t*t*.72)*Math.cos(3.5*t+i*.13)+9*Math.sin(j*.12-i*.15);
        return (j*3.3+i*4)+','+(58+i*5.6-dy).toFixed(2);
      });
      return '<polyline points="'+points.join(' ')+'" stroke="hsl('+(179+i*3)+' 100% 71%)" stroke-width="1.25" opacity=".78"/>';
    }).join('')+'</svg>';
  }
  window.renderResults=async()=>{
    if(!$('rs-list')){
      root.innerHTML='<div class="rs-hero">'+waves()+'<h1>科研成果库 <span class="dataSource">'+(demo?'模拟数据':'本地实测')+'</span></h1><p>保存测站、参数与指标，随时回到实验室复算。</p><a href="#lab">'+icon('flask')+'开始滤波实验</a></div>'+
        '<div class="rs-tools"><div id="rs-tabs"><button value="all">全部记录</button><button value="samples">示例实验</button><button value="saved">我的实验 <span id="rs-total"></span></button></div>'+
        '<select id="rs-type" aria-label="筛选实验类型"><option value="all">全部类型</option><option value="filter">滤波对比</option><option value="signal">信号检验</option></select></div>'+
        '<div id="rs-list" aria-live="polite">正在计算示例实验…</div>'+
        '<div class="rs-note"><p>'+source+'。这里展示实验记录，尚无已发表论文。个人记录保存在当前浏览器，同一组参数再次保存会更新记录。</p>'+
        '<a href="#learn">怎样理解 RMS 和信号保留率？ →</a></div>';
      const routes=document.createElement('div');routes.className='sw-archive';
      routes.innerHTML='<a href="#sweep">'+icon('layers')+'新建区域信号对照实验</a><a href="#learn">'+icon('book')+'选题与实验设计</a>';
      if(!demo&&$('fieldReport'))routes.prepend($('fieldReport').content.cloneNode(true));
      root.querySelector('.rs-hero').after(routes);
      $('rs-tabs').onclick=e=>{const b=e.target.closest('button');if(b){tab=b.value;show()}};
      $('rs-type').onchange=e=>{type=e.target.value;show()};
    }
    if(tab==='saved'||saved.length)show();
    if(!sampleTask)sampleTask=examples().catch(()=>[]);
    samples=await sampleTask;show();
  };
})();
