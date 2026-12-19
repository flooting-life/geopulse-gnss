'use strict';
(()=>{
  const R=Research,methods=['STACK','PCA','WPCA','ICA'],palette=['#627693','#1561e8','#008579','#c2570c'];
  let generation=0,active=false,code;
  const rms=x=>Math.sqrt(dot(x,x)/x.length);
  const median=a=>{a.sort((a,b)=>a-b);return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2};
  function outputs(columns,comparison){
    const neighbors=columns.slice(1).map(v=>{const mu=mean(v);return v.map(x=>x-mu)});
    const stack=columns[0].map((v,i)=>v-neighbors.reduce((sum,y)=>sum+y[i],0)/neighbors.length);
    return [stack,comparison.rest,comparison.wrest,comparison.irest];
  }
  // Only use the sampling calendar, never the residual amplitudes, to position pulses.
  function centers(days,n){
    const start=days[0],span=days.at(-1)-start+1,best=Array(n).fill(null);
    let l=0,r=0;
    for(const t of days){
      const j=Math.min(n-1,Math.floor((t-start)*n/span)),a=start+Math.ceil(j*span/n),b=start+Math.ceil((j+1)*span/n)-1;
      if(t-90<a||t+90>b)continue;
      while(days[l]<t-90)l++;
      while(r<days.length&&days[r]<=t+90)r++;
      const count=r-l,offset=Math.abs(t-(a+b)/2);
      if(count>=145&&(!best[j]||count>best[j].count||(count===best[j].count&&offset<best[j].offset)))best[j]={t,count,offset};
    }
    return best;
  }
  function targets(mode){
    if(mode===0)return [station];
    if(mode===1)return stations.filter(x=>favorites.has(x.id));
    if(mode===2){
      const byLon=stations.slice().sort((a,b)=>a.lon-b.lon||a.id.localeCompare(b.id));
      return Array.from({length:12},(_,j)=>byLon[Math.floor((j+.5)*byLon.length/12)]);
    }
    return stations.slice();
  }
  function filters(){
    const mode=+$('swSet').value;
    return {ids:targets(mode).map(s=>s.id),mode,d:+$('swAxis').value,n:+$('swSize').value,
      amp:+$('swAmp').value,radius:+$('swRadius').value,reps:+$('swWindows').value};
  }
  const labels=c=>['仅本站','区域 '+c.radius+' km','整组等幅'];
  function chart(c,stats,metric){
    const title=['信号保留率','相对波形误差'][metric],w=innerWidth<600?452:968,h=363,x=innerWidth<600?116:163,right=w-49;
    const values=stats.flatMap(s=>s.map(v=>v[metric]));
    const low=Math.floor(Math.min(0,...values)/20)*20,high=Math.ceil(Math.max(100,...values)/20)*20;
    const X=v=>x+(right-x)*(v-low)/(high-low);
    let body='';
    for(let i=0;i<=5;i++){
      const v=low+(high-low)*i/5;
      body+='<path stroke="#dae4f0" d="M'+X(v)+' 42V331"/><text x="'+X(v)+'" y="353" text-anchor="middle">'+Math.round(v)+'%</text>';
    }
    body+='<path stroke="#718baa" stroke-dasharray="5 5" d="M'+X(metric?0:100)+' 42V331"/>';
    stats.forEach((group,j)=>{
      const y=83+j*97;
      body+='<text x="7" y="'+(y+4)+'">'+labels(c)[j]+'</text>';
      group.forEach((v,i)=>{
        const val=v[metric],py=y+(i-1.5)*19;
        body+='<rect fill="'+palette[i]+'" x="'+Math.min(X(0),X(val))+'" y="'+(py-5)+'" width="'+Math.abs(X(val)-X(0))+'" height="10" rx="3"/><text x="'+(X(val)+5)+'" y="'+(py+4)+'">'+val.toFixed(1)+'</text>';
      });
    });
    return R.svg('swChart',title+' (%) · 每站先取中位数，再跨站取中位数',body,w,h);
  }
  const fields='status,target,component,stations,days,center,amp_mm,scale,method,rms_in_mm,rms_out_mm,retention_pct,shape_error_pct,coverage_days,base_steps,trial_steps,first,last,source,group_size,requested_windows,regional_km,ica_base_score_mm,ica_trial_score_mm,ica_base_fraction,ica_trial_fraction'.split(',');
  const protocol='空间注入试验 v2。每组按近邻选站，仅保留共同日期，至少 365 天。按日历等分时段，在每段内选覆盖最多的完整 ±90 天窗口，要求至少 145 个共同日，并列时取最靠近分段中点、再取较早者。任一窗口不合格或不收敛则整站排除。';
  const explain='p(t) = A × max(1 − |t − t₀| / 90, 0)。仅本站注入、以本站为中心按 exp(−d²/(2L²)) 衰减、整组等幅，d 为球面距离，L 为所选尺度。STACK 从本站扣除其他站各自去均值后的等权平均。PCA 和 WPCA 沿用滤波实验的第一主成分、逐站归一化逆方差权与迭代设置。每次注入均重新估计。'+icaMethod+'。ICA 先扣均值并白化，正交旋转使超额峰度平方和最大，注入后按相同规则重选，可能发生分量切换。';
  const score='响应 z 为注入后与注入前的本站滤波输出之差。保留率 = 100 × (z·p)/(p·p)，可能为负或超过 100%。相对波形误差 = 100 × ‖z−p‖/‖p‖，越小越接近注入波形。均用全部共同日计算。未注入 RMS 关于零计算，下降率 = 100 × (1−输出 RMS / 输入 RMS)。';
  const limit='只测假设位移的算法响应。邻站叠加不使用本站，单站注入保留率理论上为 100%。整组等幅仍可能因保留均值而有非零响应。重叠站组并不独立，不据此推断地壳形变或统计显著性。';
  function show(c,records,skips){
    const counts=c.ids.length-skips.length;
    const prefix='GeoPulse_'+(c.mode===0?c.ids[0]:'set'+c.mode)+'_'+'NEU'[c.d]+'_'+c.n+'st_'+c.amp+'mm_'+c.radius+'km_'+c.reps+'w';
    $('swActions').hidden=false;
    $('swCsv').onclick=()=>saveCsv(prefix,fields,[...records,...skips].map(row=>fields.map(k=>row[k]??'')));
    $('swProtocol').onclick=()=>R.save(prefix+'.json',JSON.stringify({source:R.source,attribution:observationSource.credit(),component:'NEU'[c.d],settings:c,protocol,explain,score,limit,
      aggregation:'窗口内算指标，每站跨窗口取中位数，再跨站取中位数。',algorithm:'PCA rank 1, WPCA delta < 0.001 mm, max 80, sphere 6371 km, ICA2 squared kurtosis',skips,records},null,2),'application/json');
    const excluded=skips.length?'<details class="rx-notes"><summary>未纳入的目标站与原因（'+skips.length+'）</summary><p>'+skips.map(r=>r.target+' · '+r.status).join('，')+'</p></details>':'';
    $('swFig').hidden=!counts;
    const out=$('swOut');
    if(!counts){out.innerHTML='<p class="rx-tip">没有完整可比的结果。请检查排除原因，尝试减少窗口或测站数。</p>'+excluded;return}
    const ids=[...new Set(records.map(r=>r.target))],scales=['local',c.radius,'common'];
    const stats=scales.map(scale=>methods.map(method=>{
      const groups=ids.map(id=>records.filter(r=>r.target===id&&r.method===method&&r.scale===scale));
      return [r=>r.retention_pct,r=>r.shape_error_pct,r=>100*(1-r.rms_out_mm/r.rms_in_mm),r=>r.rms_out_mm].map(f=>median(groups.map(group=>median(group.map(f)))));
    }));
    const regional=new Map(ids.map(id=>[id,{}]));
    for(const r of records)if(r.scale===c.radius)(regional.get(r.target)[r.method]??=[]).push(r);
    const paired=ids.map(id=>{
      const group=regional.get(id);
      const metrics=methods.map(m=>['retention_pct','shape_error_pct'].map(k=>median(group[m].map(r=>r[k]))));
      return [id,...[1,2].flatMap(j=>metrics[3].map((v,k)=>v-metrics[j][k]))];
    });
    const pairedRows=['PCA','WPCA'].map((m,j)=>{
      const diff=paired.map(row=>row[1+2*j]),errors=paired.map(row=>row[2+2*j]);
      const fmtDiff=x=>(x>0?'+':'')+x.toFixed(2);
      return '<tr><th>ICA − '+m+'</th><td>'+fmtDiff(median(diff))+'</td><td>'+fmtDiff(median(errors))+'</td><td>'+errors.filter(v=>v<0).length+' / '+counts+'</td></tr>';
    }).join('');
    const settings=(c.mode===0?c.ids[0]:counts+' 个有效目标站')+' · '+names[c.d]+' · '+c.n+' 站组 · '+c.amp+' mm · 每站 '+c.reps+' 窗';
    out.innerHTML='<div class="rx-stats">'+R.stat('有效 / 计划目标站',counts+' / '+c.ids.length)+R.stat('有效注入场景',counts*c.reps*3,'组')+R.stat('未注入 RMS 中位数',median(ids.map(id=>records.find(r=>r.target===id).rms_in_mm)).toFixed(3),'mm')+R.stat('排除站数',skips.length)+'</div>'+excluded+
      '<div class="sw-bar">'+R.keys(methods,palette)+'<div class="seg" id="swMetric"><button value="0">保留率</button><button value="1">波形误差</button></div></div><div id="swPlot"></div>'+
      '<p class="rx-tip">'+settings+'。同一套站组和日期，仅改变脉冲影响范围。保留率越接近 100% 越好，波形误差越小越好。</p>'+
      '<div class="rx-scroll"><table><thead><tr><th>滤波方法</th><th>输出 RMS (mm)</th><th>RMS 下降</th><th>仅本站保留率</th><th>区域保留率</th><th>整组保留率</th></tr></thead><tbody>'+
      methods.map((key,i)=>'<tr><th>'+key+'</th><td>'+stats[0][i][3].toFixed(3)+'</td>'+[stats[0][i][2],...stats.map(s=>s[i][0])].map(v=>'<td>'+v.toFixed(2)+'%</td>').join('')+'</tr>').join('')+'</tbody></table></div><section class="ic-paired"><h2>同站配对 · '+c.radius+' km</h2><p>每站先对各窗口取中位数，再算 ICA 减对照方法的差，最后取各站差值的中位数。保留率以接近 100% 为宜，波形误差差值为负说明 ICA 误差较小。</p><div class="rx-scroll"><table id="icDiff"><thead><tr><th>同站差值</th><th>保留率 (百分点)</th><th>波形误差 (百分点)</th><th>ICA 误差较小的站</th></tr></thead><tbody>'+pairedRows+'</tbody></table></div><button id="icPairCsv">'+icon('download')+'导出站级差值 CSV</button></section><p class="rx-foot">'+limit+'</p>';
    $('icPairCsv').onclick=()=>saveCsv(prefix+'_paired',['target','ICA_minus_PCA_retention_pp','ICA_minus_PCA_error_pp','ICA_minus_WPCA_retention_pp','ICA_minus_WPCA_error_pp'],paired);
    const draw=m=>{
      pressed('swMetric',m);$('swPlot').innerHTML=chart(c,stats,m);
      $('swFig').onclick=()=>R.figure('swChart',prefix+'_'+(m?'error':'retention'),[R.source+' · '+settings,'灰色 STACK　 蓝色 PCA　 绿色 WPCA　 橙色 ICA']);
    };
    $('swMetric').onclick=e=>{if(e.target.tagName==='BUTTON')draw(+e.target.value)};draw(0);
  }
  const pause=()=>new Promise(r=>setTimeout(r,0));
  function lock(flag){
    active=flag;
    for(const s of $('sweep').querySelectorAll('select'))s.disabled=flag;
    $('swRun').disabled=flag;$('swStop').hidden=!flag;
  }
  window.stopSweep=()=>{if(active){generation++;lock(false);$('swOut').textContent='计算已停止，未生成部分统计。'}};
  async function run(){
    if(active)return;
    const c=filters(),id=++generation,records=[],skips=[],out=$('swOut');
    $('swActions').hidden=true;
    if(!c.ids.length){out.textContent='还没有收藏测站。请先在地球探索中点击星标。';return}
    lock(true);
    const live=()=>id===generation;
    try{
      for(const [j,target] of c.ids.entries()){
        const meta={target,component:'NEU'[c.d],source:R.source,group_size:c.n,requested_windows:c.reps,amp_mm:c.amp,regional_km:c.radius};
        const pending=[];
        out.textContent='正在计算 '+target+'　'+(j+1)+' / '+c.ids.length+' 个目标站';
        await pause();if(!live())return;
        try{
          const base=await computeLab(stations.find(s=>s.id===target),c.d,c.n,live);
          if(!live())return;
          const {columns,weights,dates,group}=base;
          Object.assign(meta,{stations:group.map(s=>s.id).join('|'),days:dates.length,first:iso(dates[0]),last:iso(dates.at(-1)),base_steps:base.step});
          const slots=centers(dates,c.reps);
          if(slots.some(v=>!v))throw Error('注入窗口覆盖不足');
          if(!base.ok)throw Error('原始 WPCA 未收敛');
          if(!base.ica.ok)throw Error('原始 ICA '+base.ica.reason);
          const initial=outputs(columns,base),rmsIn=rms(columns[0]);
          if(!rmsIn)throw Error('输入 RMS 为零');
          for(const {t,count} of slots){
            const p=dates.map(day=>c.amp*Math.max(1-Math.abs(day-t)/90,0)),den=dot(p,p);
            for(const scale of ['local',c.radius,'common']){
              await pause();if(!live())return;
              const augmented=columns.map((a,k)=>{
                const w=scale==='local'?Number(k===0):scale==='common'?1:Math.exp(-.5*(distance(group[0],group[k])/scale)**2);
                return a.map((v,i)=>v+p[i]*w);
              });
              const trial=compare(augmented,weights);
              if(!trial.ok)throw Error('注入后 WPCA 未收敛');
              if(!trial.ica.ok)throw Error('注入后 ICA '+trial.ica.reason);
              outputs(augmented,trial).forEach((v,i)=>{
                const z=v.map((a,k)=>a-initial[i][k]),err=z.map((a,k)=>a-p[k]);
                pending.push({...meta,status:'ok',center:iso(t),scale,method:methods[i],rms_in_mm:rmsIn,rms_out_mm:rms(initial[i]),
                  retention_pct:100*dot(z,p)/den,shape_error_pct:100*Math.sqrt(dot(err,err)/den),coverage_days:count,trial_steps:trial.step,ica_base_score_mm:base.ica.parts[0].score,ica_trial_score_mm:trial.ica.parts[0].score,ica_base_fraction:base.ica.fraction,ica_trial_fraction:trial.ica.fraction});
              });
            }
          }
          records.push(...pending);
        }catch(e){
          if(!live())return;
          const known=/^(共同观测日不足|注入窗口|原始 ICA|注入后 ICA|原始 WPCA|注入后 WPCA|输入 RMS|精度字段|协方差|迭代数值|无法读取)/.test(e.message);
          if(!known)throw e;
          skips.push({...meta,status:e.message.replace(/[,\n]/g,' ')});
        }
      }
      if(live())show(c,records,skips);
    }catch(e){if(live()){out.textContent='本次运算失败。'+e.message;console.error(e)}}
    finally{if(live())lock(false)}
  }
  function setup(){
    const select=(id,label,values,init)=>'<label>'+label+'<select id="'+id+'">'+values.map(([v,x])=>'<option value="'+v+'" '+(v===init?'selected':'')+'>'+x+'</option>').join('')+'</select></label>';
    const options=(id,l,a,v,u)=>select(id,l,a.map(x=>[x,x+u]),v);
    $('sweep').innerHTML=R.card('sw','区域信号保留实验','在相同站组、日期和脉冲条件下，比较 STACK、PCA、WPCA 和 ICA 对不同范围位移的影响。',
      select('swSet','目标站',[[0,'当前站'],[1,'我的收藏'],[2,'按经度抽 12 站'],[3,'全网 '+stations.length+' 站']],0)+R.axis('swAxis')+
      options('swSize','每组含本站',[4,6,8],6,' 站')+options('swAmp','位移峰值',[2,5,10],5,' mm')+
      options('swRadius','区域尺度 L',[100,200,500,1000],200,' km')+options('swWindows','每站窗口',[1,3,5],3,' 个')+
      '<button class="primary" id="swRun">'+icon('play')+'运行实验</button><button id="swStop" hidden>停止</button>',
      R.btn('swCsv','逐次结果 CSV')+R.btn('swProtocol','方案与结果 JSON')+R.btn('swFig','矢量图 SVG','image'),
      [protocol,explain,score,'按经度抽样时，排序后取 12 个等人数区间的中位位置，不代表随机或空间均匀抽样。全网模式可能需要数分钟，切走页面会停止。'].map(t=>'<p>'+t+'</p>').join('')+
      '<p>方法背景 <a href="https://doi.org/10.1029/2005JB003806" target="_blank" rel="noopener">Dong 等（2006）</a> · <a href="https://doi.org/10.3390/rs10040534" target="_blank" rel="noopener">Li 与 Shen（2018）</a>。三种注入场景为本站设计的对照实验。</p>');
    $('swRun').onclick=run;$('swStop').onclick=stopSweep;
    $('sweep').onchange=()=>{$('swOut').textContent='参数已改变，请重新运行实验。';$('swActions').hidden=true};
  }
  window.renderSweep=()=>{
    if(!$('swSet'))setup();
    if(code!==station.id){stopSweep();code=station.id;$('swSet').value='0';run()}
  };
})();
