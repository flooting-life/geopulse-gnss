'use strict';
const WaveLab=(()=>{
  const R=Research,root=Math.SQRT1_2;
  const levels=[1,2,3,4,5,6],factors=[0,.25,.5,.75,1,1.25,1.5];
  let depth=3,weight=2,mode=0;
  const rms=v=>Math.sqrt(dot(v,v)/v.length);
  function middle(v){
    const a=v.slice().sort((x,y)=>x-y),n=a.length;
    return (a[n>>1]+a[(n-1)>>1])/2;
  }
  // Each complete 2^j block has two child means. An unpaired tail remains at its own scale.
  function filter(days,y,L,lambda,hard){
    const z=y.slice(),stats=Array.from({length:L},()=>({count:0,zero:0,loss:0}));
    for(let start=0;start<z.length;){
      let end=start+1;
      while(end<z.length&&days[end]-days[end-1]===1)end++;
      for(let level=0;level<L;level++){
        const step=1<<level,rec=stats[level];
        for(let i=start;i+2*step<=end;i+=2*step){
          const a=z[i],b=z[i+step],detail=(a-b)*root;
          const keep=hard?(Math.abs(detail)<lambda?0:detail):Math.sign(detail)*Math.max(0,Math.abs(detail)-lambda);
          z[i]=(a+b)*root;z[i+step]=keep;
          rec.count++;rec.zero+=Number(keep===0);rec.loss+=(detail-keep)**2;
        }
      }
      for(let step=1<<(L-1);step>=1;step>>=1){
        for(let i=start;i+2*step<=end;i+=2*step){
          const a=z[i],b=z[i+step];z[i]=(a+b)*root;z[i+step]=(a-b)*root;
        }
      }
      start=end;
    }
    return {z,stats};
  }
  function calibrate(days,y){
    const details=[],runs=[];
    for(let i=0;i<days.length;){
      let j=i+1;
      while(j<days.length&&days[j]===days[j-1]+1)j++;
      runs.push([i,j]);
      for(let l=i;l+1<j;l+=2)details.push((y[l]-y[l+1])*root);
      i=j;
    }
    if(details.length<16)throw Error('连续观测不足，请选择含至少 16 对不重叠相邻日的时段。');
    const med=middle(details);
    const sigma=middle(details.map(x=>Math.abs(x-med)))/.67448975;
    const longest=runs.reduce((a,b)=>b[1]-b[0]>a[1]-a[0]?b:a);
    const center=longest[1]-longest[0]>=61?days[Math.floor((longest[0]+longest[1])/2)]:null;
    return {sigma,center,count:runs.length};
  }
  function draw(s,d,days,y){
    const out=$('wvOut'),actions=$('wvActions');
    actions.hidden=true;
    depth=+$('wvDepth').value;weight=+$('wvWeight').value;mode=+$('wvMode').value;
    try{
      if(days.length<60||days.at(-1)-days[0]<731)throw Error('为拟合年和半年项，请选择至少两年、含 60 个以上观测日的时段。');
      const {res,model}=R.fit(days,y,2),{sigma,center,count}=calibrate(days,res);
      const L=levels[depth],factor=factors[weight],lambda=sigma*factor*Math.sqrt(2*Math.log(days.length));
      const {z,stats}=filter(days,res,L,lambda,mode),removed=res.map((v,i)=>v-z[i]);
      const before=rms(res),after=rms(z);
      if(!(before>1e-7))throw Error('残差近乎为零，请选择其他时段或分量。');
      const ticks=(a,b)=>Array.from({length:innerWidth<620?3:6},(_,i)=>{
        const x=Math.round(a+i*(b-a)/(innerWidth<620?2:5));
        return [x,iso(x).slice(0,7)];
      });
      const label=mode?'硬阈值':'软阈值',colors=['#7894b6','#006dbe'];
      const stamp=[s.id,s.label,s.frame,names[d],iso(days[0]),iso(days.at(-1))];
      let pulse=[],response=[],recovery='',error='',sweep=[],injection='<p>没有连续 61 天的观测，跳过位移注入检验。</p>';
      if(center!==null){
        pulse=days.map(day=>5*Math.max(0,1-Math.abs(day-center)/30));
        const augmented=res.map((v,i)=>v+pulse[i]);
        sweep=factors.map((f,j)=>{
          const cut=sigma*f*Math.sqrt(2*Math.log(days.length));
          const base=j===weight?z:filter(days,res,L,cut,mode).z;
          const test=filter(days,augmented,L,cut,mode).z;
          const delta=test.map((v,i)=>v-base[i]);
          const keep=100*dot(delta,pulse)/dot(pulse,pulse);
          const err=100*rms(delta.map((v,i)=>v-pulse[i]))/rms(pulse);
          if(j===weight){response=delta;recovery=keep;error=err}
          return [f,cut,rms(base),100*(1-rms(base)/before),keep,err];
        });
        const a=days.indexOf(center)-30,b=a+61,dates=days.slice(a,b).map(x=>x-center);
        injection='<p>在最长连续观测段中间（'+iso(center)+'）加入峰值 5 mm 的三角脉冲，保持阈值不变。两次输出相减，得到滤波器对这次位移的响应。</p>'+
          R.keys(['注入信号','恢复响应'],['#dc8636','#008578'])+
          R.chart('wvPulse','中心日前后 30 天  ·  mm',[{x:dates,y:pulse.slice(a,b),col:'#dc8636'},{x:dates,y:response.slice(a,b),col:'#008578'}],[-30,-15,0,15,30].map(v=>[v,v+' 天']),-30,30)+
          '<p class="rx-tip">投影保留率 <b>'+recovery.toFixed(2)+'%</b>，全时段相对误差 <b>'+error.toFixed(2)+'%</b>。保留率越接近 100%、误差越接近 0%，该脉冲恢复得越好。下表固定层数和处理方式，只改变阈值。高亮行为当前参数。</p>'+
          '<div class="rx-scroll"><table><thead><tr><th>阈值系数</th><th>阈值 (mm)</th><th>输出 RMS (mm)</th><th>RMS 降幅 (%)</th><th>保留率 (%)</th><th>相对误差 (%)</th></tr></thead><tbody>'+
          sweep.map((row,j)=>'<tr class="'+(j===weight?'active':'')+'"><th>'+row[0]+' ×</th>'+row.slice(1).map(v=>'<td>'+v.toFixed(3)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
      }
      out.innerHTML='<div class="rx-stats">'+R.stat('原残差 RMS',before.toFixed(3),'mm')+R.stat('去噪后 RMS',after.toFixed(3),'mm')+R.stat('实际阈值',lambda.toFixed(3),'mm')+R.stat('脉冲保留率',recovery===''?'未检验':recovery.toFixed(2)+'%')+'</div>'+
        R.keys(['去趋势与季节项后的残差','小波重构残差'],colors)+
        R.chart('wvChart','残差对比  ·  mm',[{x:days,y:res,col:colors[0],dots:true},{x:days,y:z,col:colors[1],breaks:true}],ticks(days[0],days.at(-1)),days[0],days.at(-1))+
        '<p class="rx-foot">'+stamp.join(' · ')+'　共 '+count+' 段，缺测处分开计算。RMS 下降 '+(100-100*after/before).toFixed(2)+'% 仅表示波动减小。</p>'+
        '<div class="rx-scroll"><table><thead><tr><th>Haar 层级</th><th>每块天数</th><th>细节系数个数</th><th>输出为零</th><th>改变量 RMS 贡献 (mm)</th></tr></thead><tbody>'+
        stats.map((r,j)=>'<tr><th>D'+(j+1)+'</th><td>'+2**(j+1)+'</td><td>'+r.count+'</td><td>'+r.zero+'</td><td>'+(r.count?Math.sqrt(r.loss/z.length).toFixed(4):'无完整块')+'</td></tr>').join('')+'</tbody></table></div>'+
        '<h2 class="nf-second">已知位移能保留多少？</h2>'+injection;
      const file=s.id+'_'+['N','E','U'][d]+'_'+iso(days[0])+'_'+iso(days.at(-1))+'_haar_'+L+'_'+(mode?'hard':'soft')+'_'+factor;
      $('wvCsv').onclick=()=>saveCsv(file,['station','source','frame','axis','start','end','requested_start','requested_end','span_days','max_gap_days','level','mode','factor','threshold_mm','date','raw_mm','model_mm','residual_mm','filtered_residual_mm','reconstructed_mm','removed_mm','pulse_mm','response_mm','retention_pct','relative_error_pct'],days.map((day,i)=>[...stamp,...s.coverage,L,label,factor,lambda,iso(day),y[i],model[i],res[i],z[i],model[i]+z[i],removed[i],pulse[i],response[i],recovery,error]));
      const caption=[stamp.slice(0,4).join(' · '),stamp.slice(4).join(' · ')+' · Haar '+L+' 层 · '+label+' '+lambda.toFixed(3)+' mm'];
      $('wvFig').onclick=()=>R.figure('wvChart',file,[...caption,'灰蓝点为输入残差，蓝线为重构残差。']);
      $('wvSweep').hidden=$('wvTest').hidden=center===null;
      $('wvSweep').onclick=()=>saveCsv(file+'_thresholds',['station','source','frame','axis','start','end','requested_start','requested_end','span_days','max_gap_days','level','mode','pulse_center','input_rms_mm','factor','threshold_mm','rms_mm','reduction_pct','retention_pct','relative_error_pct'],sweep.map(row=>[...stamp,...s.coverage,L,label,iso(center),before,...row]));
      $('wvTest').onclick=()=>R.figure('wvPulse',file+'_pulse',[...caption,iso(center)+' · 橙线为注入信号，绿线为恢复响应。']);
      actions.hidden=false;
    }catch(e){out.textContent=e.message}
  }
  window.renderWavelet=()=>observationSource.mount('wavelet',R.card('wv','小波去噪与信号保留','先拟合线性趋势、年和半年周期，再用 Haar 小波处理残差。调节阈值，观察曲线变平的同时，已知位移是否被削弱。',
    '<label>分解层数<select id="wvDepth">'+R.option(levels.map(l=>l+' 层'),depth)+'</select></label><label>细节处理<select id="wvMode">'+R.option(['软阈值','硬阈值'],mode)+'</select></label><label>阈值系数<select id="wvWeight">'+R.option(factors.map(f=>f+' ×'),weight)+'</select></label>',
    R.btn('wvCsv','导出逐日结果 CSV')+R.btn('wvSweep','导出阈值对照 CSV')+R.btn('wvFig','保存对比图 SVG')+R.btn('wvTest','保存注入图 SVG')+'<a href="#noise">查看速度不确定度 →</a>',
    '<p>各连续段从首日开始按 2 的幂配对，尾部不够整块时保留已完成层级，孤立日保持原残差。先用全时段等权最小二乘分离趋势和季节项。去噪结果加回拟合项可得重构位移。去噪可能改变速度，估计不确定度时仍应使用原始序列。</p>'+
    '<p>正交 Haar 变换的首层细节以 MAD / 0.67449 估计噪声尺度 σ。通用阈值取系数 × σ × √(2 ln n)，n 为观测日数。软阈值将绝对值减去阈值并截断到零，硬阈值只将低于阈值的细节置零。系数为 0 时原样重构。通用阈值基于白噪声假定，有色噪声下仅作探索。</p>'+
    '<p>已知信号 p 加在残差上，保持原拟合项、阈值不变。记恢复响应为 z，保留率为 100 × (z·p)/(p·p)，相对误差为 100 × ‖z−p‖/‖p‖。保留率可能超过 100%。单次脉冲仅检验该尺度、幅度和位置，无法判定真实变形。</p>'),draw);
  return {filter,calibrate};
})();
