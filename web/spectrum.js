'use strict';
(()=>{
  const R=Research;
  // Difference in residual sum of squares relative to a floating constant.
  function powers(days,values,freq){
    const y=values.map(a=>{const m=mean(a);return a.map(v=>v-m)}),sums=y.map(a=>dot(a,a));
    const n=days.length;
    return freq.map(f=>{
      let c=0,s=0,cc=0,ss=0,sc=0,x0=0,x1=0,y0=0,y1=0;
      const w=2*Math.PI*f;
      for(let i=0;i<n;i++){
        const a=w*(days[i]-days[0]),u=Math.cos(a),v=Math.sin(a);
        c+=u;s+=v;cc+=u*u;ss+=v*v;sc+=u*v;
        x0+=u*y[0][i];y0+=v*y[0][i];x1+=u*y[1][i];y1+=v*y[1][i];
      }
      cc-=c*c/n;ss-=s*s/n;sc-=s*c/n;
      const det=cc*ss-sc*sc;
      const evaluate=(x,y,k)=>det>1e-12*n*n&&sums[k]>1e-18*n?Math.max(0,Math.min(1,(ss*x*x-2*sc*x*y+cc*y*y)/(det*sums[k]))):null;
      return [f,evaluate(x0,y0,0),evaluate(x1,y1,1)];
    });
  }
  let serial=0;
  async function calculate(){
    const id=++serial,data=rows,d=+$('spAxis').value,out=$('spOut'),days=data.map(r=>r[0]);
    $('spActions').hidden=true;
    const span=days.at(-1)-days[0],min=[30,90,7][+$('spRange').value],max=Math.min(800,span/2);
    if(span<731||days.length<365){out.textContent='需至少 365 条观测且首末跨度达到 731 天，才能在本页比较年周期。';return}
    const values=data.map(r=>r[d+7]);
    out.textContent='正在按实际观测日期扫描频率…';
    try{
      const residual=R.fit(days,values,2,false).res;
      const f0=1/max,f1=1/min,m=Math.ceil((f1-f0)*span*5);
      const grid=Array.from({length:m+1},(_,i)=>f0+(f1-f0)*i/m);
      for(const period of [365.25,182.625])if(period<=max)grid.push(1/period);
      const fs=[...new Set(grid)].sort((a,b)=>a-b),all=[];
      for(let i=0;i<fs.length;i+=160){
        await new Promise(r=>setTimeout(r,0));
        if(serial!==id||route!=='spectrum')return;
        all.push(...powers(days,[values,residual],fs.slice(i,i+160)));
      }
      const fine=all.filter(a=>a[1]!=null).reverse();
      if(!fine.length)throw Error('输入序列缺乏可分析的变化。');
      const best=k=>fine.filter(a=>a[k]!=null).sort((a,b)=>b[k]-a[k])[0],peak=a=>a?(1/a[0]).toFixed(1):'—';
      const at=f=>fine.find(a=>a[0]===f)?.[1]?.toFixed(3)??'—';
      const log=Math.log10,cols=['#2865ed','#009983'],labels=['去趋势输入','再扣年和半年项'];
      const ticks=[7,10,14,30,60,90,120,182.625,365.25,730.5].filter(x=>x>=min&&x<=max&&![10,60,120].includes(x)&&!(x===14&&innerWidth<600));
      const curves=[1,2].filter(k=>best(k)).map(k=>({x:fine.map(a=>log(1/a[0])),y:fine.map(a=>a[k]),col:cols[k-1]}));
      const peaks=[];
      for(const v of fine.filter((a,i)=>i>0&&i<fine.length-1&&a[1]>=fine[i-1][1]&&a[1]>fine[i+1][1]).sort((a,b)=>b[1]-a[1])){
        if(peaks.every(p=>Math.abs(p[0]-v[0])>=1/span))peaks.push(v);
        if(peaks.length===5)break;
      }
      const title=station.id+' · '+names[d]+' 标准化功率 · 周期 (天，对数轴)';
      out.innerHTML='<div class="rx-stats">'+R.stat('输入最强周期',peak(best(1)),'天')+R.stat('扣季节项后最强周期',peak(best(2)),'天')+R.stat('输入年周期功率',at(1/365.25))+R.stat('输入半年周期功率',at(2/365.25))+'</div>'+
        R.keys(labels.slice(0,curves.length),cols)+R.chart('spChart',title,curves,ticks.map(x=>[log(x),Math.round(x)]),log(min),log(max),true)+
        '<p class="rx-tip">'+fmt(days.length)+' 个观测日 · '+fmt(fine.length)+' 个频点。各曲线按自身方差归一化，峰高反映相对贡献，不能直接比较毫米振幅。最大功率可能出现在扫描边界。</p>'+
        '<div class="rx-scroll"><table><thead><tr><th>输入局部峰 (天)</th><th>周 / 年</th><th>输入功率</th><th>扣季节项后同频功率</th></tr></thead><tbody>'+
        peaks.map(a=>'<tr><th>'+peak(a)+'</th><td>'+(365.25*a[0]).toFixed(3)+'</td><td>'+a[1].toFixed(5)+'</td><td>'+(a[2]?.toFixed(5)??'—')+'</td></tr>').join('')+'</tbody></table></div>';
      const prefix=station.id+'_'+'NEU'[d]+'_LS_'+min+'d';
      $('spCsv').onclick=()=>saveCsv(prefix,['cycles_per_day','period_days','input_power','season_removed_power','first','last','days'],all.map(a=>[a[0],1/a[0],a[1],a[2],iso(days[0]),iso(days.at(-1)),days.length]));
      $('spFig').onclick=()=>R.figure('spChart',prefix,[R.source+' · '+iso(days[0])+' 至 '+iso(days.at(-1))+' · '+days.length+' 天','蓝色为去趋势输入，绿色为再扣年和半年项后的频谱']);
      $('spActions').hidden=false;
    }catch(e){out.textContent=e.message}
  }
  window.renderSpectrum=()=>{
    if(!$('spAxis')){
      $('spectrum').innerHTML=R.card('sp','频谱诊断','一年、半年之外还存在哪些起伏？比较本站配套去趋势序列扣除季节项前后的 Lomb–Scargle 周期图。',R.axis('spAxis')+'<label>最短周期<select id="spRange">'+R.option(['30 天','90 天','7 天'])+'</select></label><a href="#season">查看季节拟合</a>',
        R.btn('spCsv','完整频谱 CSV')+R.btn('spFig','矢量图 SVG','image'),
        '<p>按共同观测日等权，不补零。绿线输入先同时拟合常数和年、半年正余弦并取残差。每个扫描频率再拟合常数和一对正余弦。功率为 1 − 拟合残差平方和 / 去均值平方和。近零方差时不画曲线。</p><p>最长周期取 800 天和时长一半的较小值。频率步长不超过 1/(5 × 跨度天数)，另查年与半年频率。表格仅选间隔至少 1/跨度的前五个内部局部峰。缺测、混叠和有色噪声会影响峰值，未做显著性检验。<a href="https://arxiv.org/abs/0901.2573" target="_blank" rel="noopener">Zechmeister 与 Kürster（2009）</a></p>');
      $('spectrum').onchange=calculate;
    }
    calculate();
  };
})();
