'use strict';
// All three research pages share these export, chart and regression helpers.
const Research=(()=>{
  const source=typeof window.demoRows==='function'?'教学模拟':'本地观测';
  const n=x=>Number(x.toFixed(3));
  const save=(file,content,type)=>{
    const link=document.createElement('a');link.download=file;
    link.href=URL.createObjectURL(new Blob([content],{type}));link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  };
  const option=(a,i=0)=>a.map((v,j)=>'<option value="'+j+'" '+(i===j?'selected':'')+'>'+v+'</option>').join('');
  const axis=id=>'<label>坐标分量<select id="'+id+'">'+option(names)+'</select></label>';
  const btn=(id,label,type='download')=>'<button id="'+id+'">'+icon(type)+label+'</button>';
  const stat=(l,v,u='')=>'<div><span>'+l+'</span><strong>'+v+'</strong> '+u+'</div>';
  const keys=(labels,palette)=>'<div class="rx-keys">'+labels.map((x,i)=>'<span style="--key:'+palette[i]+'">'+x+'</span>').join('')+'</div>';
  const card=(id,title,desc,controls,action,notes)=>'<article class="panel rx-card"><div class="rx-title"><h1>'+title+'</h1><span class="dataSource">'+source+'</span></div><p>'+desc+'</p><div class="rx-controls">'+controls+'</div><div id="'+id+'Out" aria-live="polite"></div><div class="rx-actions" id="'+id+'Actions">'+action+'</div><details class="rx-notes"><summary>计算方法与使用限制</summary>'+notes+'</details></article>';
  const svg=(id,title,content,w,h)=>'<svg id="'+id+'" class="rx-plot" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" font-family="Arial, Microsoft YaHei, sans-serif" font-size="14" role="img" aria-label="'+title+'" fill="#425775"><rect width="100%" height="100%" fill="white"/><text x="8" y="23" font-size="16" font-weight="bold" fill="#1f375a">'+title+'</text>'+content+'</svg>';
  function figure(id,name,caption){
    const source=observationSource.credit();
    const plot=$(id).cloneNode(true),box=plot.viewBox.baseVal;
    const w=box.width,h=box.height;
    const info=source.url?['数据来源 · Nevada Geodetic Laboratory (UNR)',source.product+' · Blewitt et al. (2018)',source.url]:
      ['数据来源 · '+source.provider,source.product];
    const probe=document.createElement('canvas').getContext('2d');
    probe.font='14px Arial, Microsoft YaHei, sans-serif';
    const lines=[];
    for(const text of [...caption,...info]){
      let line='';
      for(const ch of text){
        if(probe.measureText(line+ch).width>w-26){lines.push(line);line=''}
        line+=ch;
      }
      lines.push(line);
    }
    caption=lines;
    box.height=h+caption.length*23+14;plot.setAttribute('width',w);plot.setAttribute('height',box.height);
    plot.firstElementChild.setAttribute('height',box.height);
    caption.forEach((line,i)=>{
      const t=document.createElementNS(plot.namespaceURI,'text');t.setAttribute('x',8);t.setAttribute('y',h+18+i*23);
      t.textContent=line;plot.append(t);
    });
    save(name+'.svg',new XMLSerializer().serializeToString(plot),'image/svg+xml');
  }
  function chart(id,title,series,ticks,x0,x1,positive=false){
    const w=innerWidth<600?440:990,h=w<500?316:325,l=60,r=w-37,b=h-36,t=49;
    let lo=Infinity,hi=-Infinity;
    for(const s of series)for(const y of s.y){lo=Math.min(lo,y);hi=Math.max(hi,y)}
    const pad=(hi-lo||1)*.08;lo=positive?0:lo-pad;hi+=pad;
    const X=x=>n(l+(x-x0)/(x1-x0)*(r-l)),Y=y=>n(t+(hi-y)/(hi-lo)*(b-t));
    let out='';
    for(let i=0;i<5;i++){
      const v=lo+(hi-lo)*i/4;
      out+='<path d="M'+l+' '+Y(v)+'H'+r+'" stroke="#dfebf8"/><text x="'+(l-8)+'" text-anchor="end" y="'+(Y(v)+5)+'">'+Number(v.toPrecision(3))+'</text>';
    }
    for(const [x,label] of ticks)out+='<path d="M'+X(x)+' '+t+'V'+b+'" stroke="#e7eff8"/><text x="'+X(x)+'" y="'+(b+23)+'" text-anchor="middle">'+label+'</text>';
    series.forEach(({x,y,col,dots,breaks})=>{
      const d=y.map((v,i)=>(dots||!i||(breaks&&x[i]-x[i-1]>1)?'M':'L')+X(x[i])+' '+Y(v)+(dots?'h.1':'')).join('');
      out+='<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="'+(dots?2.5:2)+'" stroke-linecap="round" stroke-opacity="'+(dots?.52:1)+'"/>';
    });
    return svg(id,title,out,w,h);
  }
  // Two-pass modified Gram-Schmidt on the weighted design, avoiding normal equations.
  function fit(days,y,degree,trend=true,sigma=null){
    const t=days.map(d=>(d-days[0])/365.25),a=[t.map(()=>1)];
    if(trend)a.push(t);
    for(let j=1;j<=degree;j++){
      a.push(t.map(x=>Math.sin(2*Math.PI*x*j)),t.map(x=>Math.cos(2*Math.PI*x*j)));
    }
    if(sigma?.some(v=>!Number.isFinite(v)||v<=0))throw Error('存在无效标准差，无法赋权。');
    const weight=v=>v.map((x,i)=>sigma?x/sigma[i]:x);
    const q=[],r=a.map(()=>a.map(()=>0)),z=weight(y),coef=[];
    for(let i=0;i<a.length;i++){
      const v=weight(a[i]),norm=Math.sqrt(dot(v,v));
      for(let pass=0;pass<2;pass++)for(let j=0;j<i;j++){
        const h=dot(q[j],v);r[j][i]+=h;
        for(let k=0;k<v.length;k++)v[k]-=q[j][k]*h;
      }
      const len=Math.sqrt(dot(v,v));
      if(!(len>norm*1e-8))throw Error('当前时段不足以分离这些参数，请扩大时段。');
      r[i][i]=len;q.push(v.map(x=>x/len));coef.push(dot(q[i],z));
    }
    for(let i=a.length-1;i>=0;i--){
      for(let j=i+1;j<a.length;j++)coef[i]-=r[i][j]*coef[j];
      coef[i]/=r[i][i];
    }
    const model=t.map((_,i)=>a.reduce((s,v,j)=>s+coef[j]*v[i],0)),res=y.map((v,i)=>v-model[i]);
    return {coef,model,res,rms:Math.sqrt(dot(res,res)/res.length)};
  }
  return {source,n,save,axis,btn,stat,keys,card,svg,figure,chart,option,fit};
})();
(()=>{
  const R=Research;
  let code;
  function draw(){
    const out=$('snOut');$('snActions').hidden=true;
    try{
      const first=$('snFirst').valueAsNumber/DAY,last=$('snLast').valueAsNumber/DAY;
      const part=rows.filter(r=>r[0]>=first&&r[0]<=last),days=part.map(r=>r[0]),d=+$('snAxis').value;
      const k=+$('snHarm').value,weighted=$('snW').checked,span=days.at(-1)-days[0],residual=$('snRes').checked;
      if(days.length<30||span<(k?365:30))throw Error('请检查起止日期。至少需要 30 条记录，线性模型需跨 30 天，季节模型需跨 365 天。');
      const sigma=weighted?part.map(r=>r[d+4]):null,y=part.map(r=>r[d+1]);
      const models=[0,1,2].slice(0,span<365?1:3).map(m=>R.fit(days,y,m,true,sigma));
      const fit=models[k],v=fit.coef[1],delta=v-models[0].coef[1],labels=['线性','线性 + 年','线性 + 年 + 半年'];
      const amp=(m,i)=>m.coef.length>i?Math.hypot(m.coef[i],m.coef[i+1]):null;
      const col=['#2464df','#e57821'],yy=residual?fit.res:y;
      const curves=[{x:days,y:yy,col:col[0],dots:true},{x:days,y:residual?days.map(()=>0):fit.model,col:col[1],breaks:true}];
      const ticks=Array.from({length:innerWidth<600?3:6},(_,j)=>{const x=days[0]+Math.round(span*j/(innerWidth<600?2:5));return [x,iso(x).slice(0,7)]});
      const title=station.id+' · '+names[d]+' '+(residual?'残差':'位移')+' (mm) · '+(weighted?'WLS':'OLS');
      out.innerHTML='<div class="rx-stats">'+R.stat('估计速度',v.toFixed(3),'mm/年')+R.stat('相对纯线性速度差',delta.toFixed(3),'mm/年')+R.stat('残差 RMS',fit.rms.toFixed(3),'mm')+R.stat('有效 / 缺测',fmt(days.length)+' / '+fmt(span+1-days.length),'天')+'</div>'+
        R.keys(residual?['观测减模型','零线']:['原始位移',labels[k]],col)+R.chart('snChart',title,curves,ticks,days[0],days.at(-1))+
        '<p class="rx-tip">'+(span<2.5*365.25?'观测跨度不足 2.5 年，速度更容易受季节变化干扰。':'')+'同一批日期、相同权设置。蓝底行对应当前模型，振幅为正余弦系数的平方和开方。</p>'+
        '<div class="rx-scroll"><table><thead><tr><th>拟合模型</th><th>速度 (mm/年)</th><th>年振幅 (mm)</th><th>半年振幅 (mm)</th><th>残差 RMS (mm)</th></tr></thead><tbody>'+
        models.map((m,i)=>'<tr class="'+(k===i?'active':'')+'"><th>'+labels[i]+'</th>'+[m.coef[1],amp(m,2),amp(m,4),m.rms].map(x=>'<td>'+(x===null?'—':x.toFixed(3))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
      const prefix=station.id+'_'+'NEU'[d]+'_'+(weighted?'WLS':'OLS')+'_'+iso(days[0])+'_'+iso(days.at(-1));
      $('snCsv').onclick=()=>saveCsv(prefix+'_k'+k,['日期','原位移_mm','sig_mm','拟合_mm','残差_mm'],part.map((r,i)=>[iso(days[i]),y[i],r[d+4],fit.model[i],fit.res[i]]));
      $('snCoef').onclick=()=>saveCsv(prefix+'_models',['station','component','t0','last','days','weight','harmonics','intercept_mm','velocity_mm_yr','sin1_mm','cos1_mm','sin2_mm','cos2_mm','rms_mm'],models.map((m,i)=>[station.id,'NEU'[d],iso(days[0]),iso(days.at(-1)),days.length,weighted?'inverse_variance':'equal',i,...m.coef,...Array(6-m.coef.length).fill(''),m.rms]));
      $('snFig').onclick=()=>R.figure('snChart',prefix,[R.source+' · '+labels[k]+' · '+iso(days[0])+' 至 '+iso(days.at(-1)),residual?'蓝点为残差，橙线为零线':'蓝点为原始位移，橙线为拟合值']);
      $('snActions').hidden=false;
    }catch(e){out.textContent=e.message}
  }
  window.renderSeason=()=>{
    if(!$('snAxis')){
      $('season').innerHTML=R.card('sn','趋势与周期','同一座站，加入季节变化后，每年的运动速度会改变多少？',
        R.axis('snAxis')+'<label>拟合模型<select id="snHarm">'+R.option(['线性','线性 + 年','线性 + 年 + 半年'],2)+'</select></label>'+
        '<label>起始日<input type="date" id="snFirst"></label><label>结束日<input type="date" id="snLast"></label>'+
        '<label class="rx-check"><input type="checkbox" id="snW">按精度赋权</label><label class="rx-check"><input type="checkbox" id="snRes">只看残差</label><button id="snReset">全时段</button>',
        R.btn('snCoef','模型参数 CSV')+R.btn('snCsv','逐日拟合 CSV')+R.btn('snFig','矢量图 SVG','image'),
        '<p>使用本站原始位移。t 为距首个有效日的天数除以 365.25。模型含截距、速度乘 t，以及所选的 sin(2πkt) 和 cos(2πkt)，k 为 1 或 2。普通最小二乘等权，加权拟合暂以 sig 的逆方差赋权。RMS 始终等权计算。</p><p>不填补缺测，未建模阶跃、震后变化或相关噪声。加入参数通常能改善样本内拟合，速度差不能当作误差或显著性。<a href="https://doi.org/10.1029/2001JB000570" target="_blank" rel="noopener">Blewitt 与 Lavallée（2002）</a></p>');
      $('season').onchange=draw;
      $('snReset').onclick=()=>{$('snFirst').value=iso(station.first);$('snLast').value=iso(station.last);draw()};
    }
    if(code!==station.id){code=station.id;$('snReset').click()}else draw();
  };
})();
