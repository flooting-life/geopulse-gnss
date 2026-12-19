'use strict';
const NoiseLab=(()=>{
  const R=Research;
  const models=[
    {id:'WN',label:'白噪声',tau:[],color:'#7388a9'},
    {id:'WN + AR1',label:'白噪声 + 短期相关',tau:[30],color:'#1767db'},
    {id:'WN + FN*',label:'白噪声 + 近似闪烁',tau:[1,4,16,64,256,1024],color:'#008578'},
    {id:'WN + RW',label:'白噪声 + 随机游走',tau:[0],color:'#b05328'}
  ];
  const harmonics=['线性','线性 + 年','线性 + 年 + 半年'];
  // Subtract a preliminary OLS fit for stability. Its coefficients are added back after GLS.
  function design(days,y,h){
    if(days.length<60||days.at(-1)-days[0]<731)throw Error('请选择至少两年、含 60 个以上观测日的时段。');
    const fit=R.fit(days,y,h);
    if(!(fit.rms>1e-7))throw Error('残差过小，无法辨识噪声强度。');
    const m=3+2*h,a=new Float64Array(days.length*m);
    for(let i=0;i<days.length;i++){
      const j=i*m,t=(days[i]-days[0])/365.25;
      a[j]=1;a[j+1]=t;
      for(let k=1;k<=h;k++){
        a[j+2*k]=Math.sin(2*Math.PI*k*t);
        a[j+2*k+1]=Math.cos(2*Math.PI*k*t);
      }
      a[j+m-1]=fit.res[i];
    }
    return {days,a,m,v:fit.coef[1]};
  }
  // Whiten all design columns and the response with the same innovations filter.
  function evaluate({days,a,m,v},model,ratio){
    const n=days.length,p=m-1,k=ratio?model.tau.length:0;
    const arr=l=>new Float64Array(l);
    const P=arr(k*k),B=arr(k*m),decay=arr(k),u=arr(k),e=arr(m),G=arr(m*m);
    const walk=model.tau[0]===0,amp=k?ratio/k:0;
    let logdet=0,prev=-1;
    if(!walk)for(let i=0;i<k;i++)P[i*k+i]=amp;
    for(let r=0;r<n;r++){
      if(k&&r){
        const gap=days[r]-days[r-1];
        if(prev!==gap){
          for(let i=0;i<k;i++)decay[i]=walk?1:Math.exp(-gap/model.tau[i]);
          prev=gap;
        }
        for(let i=0;i<k;i++){
          for(let j=0;j<k;j++)P[i*k+j]*=decay[i]*decay[j];
          P[i*k+i]+=walk?amp*gap/365.25:amp*(1-decay[i]*decay[i]);
          for(let j=0;j<m;j++)B[i*m+j]*=decay[i];
        }
      }
      let F=1;
      for(let i=0;i<k;i++){
        let z=0;for(let j=0;j<k;j++)z+=P[i*k+j];
        u[i]=z;F+=z;
      }
      logdet+=Math.log(F);
      for(let j=0;j<m;j++){
        let z=a[r*m+j];for(let i=0;i<k;i++)z-=B[i*m+j];
        e[j]=z;
        for(let l=0;l<=j;l++)G[j*m+l]+=z*e[l]/F;
      }
      for(let i=0;i<k;i++){
        const gain=u[i]/F;
        for(let j=0;j<k;j++)P[i*k+j]-=gain*u[j];
        for(let j=0;j<m;j++)B[i*m+j]+=gain*e[j];
      }
    }
    // Cholesky on augmented Gram: last diagonal squared is the GLS residual sum of squares.
    for(let i=0;i<m;i++){
      const diagonal=G[i*m+i];
      for(let j=0;j<=i;j++){
        let z=G[i*m+j];
        for(let l=0;l<j;l++)z-=G[i*m+l]*G[j*m+l];
        if(i===j&&!(z>diagonal*1e-12))throw Error('当前观测分布无法稳定分离参数，请更换时段。');
        G[i*m+j]=i===j?Math.sqrt(z):z/G[j*m+j];
      }
    }
    const sigma=G[p*m+p]/Math.sqrt(n),b=arr(p),col=arr(p);
    let variance=0;
    for(let i=p-1;i>=0;i--){
      let z=G[p*m+i];for(let j=i+1;j<p;j++)z-=G[j*m+i]*b[j];
      b[i]=z/G[i*m+i];
    }
    for(let i=0;i<p;i++){
      let z=i===1?1:0;for(let j=0;j<i;j++)z-=G[i*m+j]*col[j];
      col[i]=z/G[i*m+i];variance+=col[i]*col[i];
    }
    return {v:v+b[1],se:sigma*Math.sqrt(variance),sigma,ratio,
      bic:2*n*Math.log(sigma)+logdet+(p+1+(model.tau.length?1:0))*Math.log(n)};
  }
  const grid=[0,...Array.from({length:21},(_,j)=>2**(j-12))];
  function intervals(results){
    const small=innerWidth<620,w=small?424:980,left=small?99:135,right=w-40;
    const lo=Math.min(...results.map(r=>r.v-1.96*r.se)),hi=Math.max(...results.map(r=>r.v+1.96*r.se));
    const X=v=>R.n(left+(v-lo)/(hi-lo)*(right-left));
    let body='';
    const ticks=small?3:6;
    for(let i=0;i<=ticks;i++){
      const v=lo+(hi-lo)*i/ticks,x=X(v);
      body+='<path d="M'+x+' 44V242" stroke="#d9e6f3"/><text x="'+x+'" y="264" text-anchor="middle">'+Number(v.toFixed(Math.min(7,Math.max(2,Math.ceil(-Math.log10((hi-lo)/ticks))+1))))+'</text>';
    }
    if(lo<0&&hi>0)body+='<path d="M'+X(0)+' 44V242" stroke="#607ca0" stroke-dasharray="4 3"/>';
    results.forEach(({v,se},i)=>{
      const y=68+i*49,l=X(v-1.96*se),r=X(v+1.96*se),c=models[i].color;
      body+='<text x="8" y="'+(y+5)+'" fill="'+c+'" font-weight="bold">'+models[i].id+'</text><path stroke="'+c+'" stroke-width="3" d="M'+l+' '+y+'H'+r+'M'+l+' '+(y-7)+'v14M'+r+' '+(y-7)+'v14"/><circle fill="'+c+'" stroke="white" stroke-width="2" cx="'+X(v)+'" cy="'+y+'" r="7"/>';
    });
    return R.svg('nsChart','站速度与近似 95% 区间  ·  mm/年',body,w,276);
  }
  let generation=0,h=2;
  async function draw(s,d,days,y){
    const job=++generation,out=$('nsOut'),actions=$('nsActions');
    actions.hidden=true;h=+$('nsH').value;
    try{
      const matrix=design(days,y,h),results=[];
      out.textContent='正在比较噪声模型…';
      for(const model of models){
        let best;
        for(const ratio of model.tau.length?grid:[0]){
          const trial=evaluate(matrix,model,ratio);
          if(!best||best.bic>trial.bic)best=trial;
        }
        results.push(best);
        await new Promise(done=>setTimeout(done,0));
        if(job!==generation||route!=='noise'||!out.isConnected)return;
      }
      const min=Math.min(...results.map(r=>r.bic)),idx=results.findIndex(r=>r.bic===min),best=results[idx];
      const scale=r=>r.se/results[0].se,stamp=[s.id,s.label,s.frame,names[d],iso(days[0]),iso(days.at(-1)),harmonics[h]];
      const table=results.map((r,i)=>[models[i].id,r.v,r.se,r.v-1.96*r.se,r.v+1.96*r.se,scale(r),r.bic-min,r.sigma,r.ratio]);
      const fixed=v=>Math.abs(v)>0&&Math.abs(v)<.001?v.toPrecision(3):v.toFixed(3);
      const head=['噪声模型','速度','标准误','下限','上限','标准误倍数','ΔBIC','白噪声 σ','方差比'];
      const edge=results.some(r=>r.ratio===grid.at(-1));
      out.innerHTML='<div class="rx-stats">'+R.stat('观测日',fmt(days.length))+R.stat('最低 BIC',models[idx].id)+R.stat('该模型速度',fixed(best.v),'mm/年')+R.stat('标准误相对白噪声',scale(best).toFixed(2),'倍')+'</div>'+
        intervals(results)+'<p class="rx-foot">点代表速度，横线越长，估计越不确定。虚线若出现，表示零速度。'+stamp.join(' · ')+'</p>'+
        '<div class="rx-scroll"><table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+table.map((row,i)=>'<tr class="'+(idx===i?'active':'')+'"><th><span style="color:'+models[i].color+'">'+models[i].id+'</span>　'+models[i].label+'</th>'+row.slice(1).map(x=>'<td>'+fixed(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
        '<p class="rx-tip">速度、标准误及区间单位为 mm/年，白噪声 σ 为 mm。ΔBIC 越小越受当前数据支持。'+(results.some((r,i)=>i!==idx&&r.bic-min<2)?'有模型差值小于 2，排序接近。':'')+(edge?'存在方差比触及上界的模型，请谨慎判断。':'')+' 未校正阶跃、异常值和震后变化。正式使用前请核对测站日志。</p>';
      const file=s.id+'_'+['N','E','U'][d]+'_'+iso(days[0])+'_'+iso(days.at(-1))+'_noise';
      $('nsCsv').onclick=()=>saveCsv(file,['station','source','frame','axis','start','end','trend','n','requested_start','requested_end','span_days','max_gap_days','model','v_mm_yr','se_mm_yr','lo95','hi95','se_factor','delta_bic','white_sigma_mm','variance_ratio'],table.map(row=>[...stamp,days.length,...s.coverage,...row]));
      $('nsFig').onclick=()=>R.figure('nsChart',file,[stamp.slice(0,4).join(' · '),stamp.slice(4).join(' · '),'FN* 为有限尺度近似。区间以拟合噪声参数为条件。']);
      actions.hidden=false;
    }catch(e){out.textContent=e.message}
  }
  window.renderNoise=()=>observationSource.mount('noise',R.card('ns','噪声模型与站速度','如果相邻几天的误差相似，连续观测能提供多少独立信息？用同一段原始坐标估计速度，比较四种假设下的误差范围。',
    '<label>趋势与季节项<select id="nsH">'+R.option(harmonics,h)+'</select></label>',
    R.btn('nsCsv','导出模型对比 CSV')+R.btn('nsFig','保存区间图 SVG')+'<a href="#wavelet">查看小波去噪 →</a>',
    '<p>WN 假定各天误差独立且方差相同。AR1 加入相关时间为 30 天的指数过程。FN* 用 1、4、16、64、256、1024 天的六个独立等方差指数过程近似有限频带的闪烁噪声。RW 从首日零点开始随机游走。各过程均与白噪声独立。</p>'+
    '<p>按实际日差传播状态，用卡尔曼新息白化观测和设计矩阵，广义最小二乘联合估计截距、速度和所选季节项。年长 365.25 天，忽略单日形式误差。以白噪声为基准，相关过程方差比在 0 和 2 的 −12 至 8 次整数幂上搜索，RW 使用一年增量方差。零值即退化为白噪声。</p>'+
    '<p>采用高斯剖面极大似然，方差估计除以观测数。BIC = −2 log L + 参数数 × ln n，有色模型多计一个方差比。区间取速度 ± 1.96 倍条件标准误，未计模型选择、噪声参数和参考框架的不确定度。短记录对低频噪声区分能力有限。此处仅用于模型敏感性实验。</p>'),draw);
  return {design,evaluate,models};
})();
