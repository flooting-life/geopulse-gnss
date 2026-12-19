'use strict';
// Orthogonal ICA of two whitened time series. Squared excess kurtosis contrast.
// The same spatial rule is applied to baseline and perturbed data without using the injected waveform.
const icaMethod='ICA-2 · 前两主成分白化，最大化两分量超额峰度平方和，扣除跨站平均载荷绝对值最大的投影';
function separateICA(centered,axes){
  const days=centered[0].length;
  const fail=reason=>({ok:false,reason});
  if(axes.length<2||axes[1].variance<=axes[0].variance*1e-10)return fail('有效秩不足 2');
  if(axes[2]&&axes[1].variance-axes[2].variance<1e-10*axes[0].variance)return fail('第二与第三主轴无法区分');
  const [x,y]=axes.slice(0,2).map(({w,variance})=>{
    const scale=Math.sqrt(variance*(days-1)/days);
    const v=new Float64Array(days);
    for(let j=0;j<w.length;j++)for(let t=0;t<days;t++)v[t]+=w[j]*centered[j][t];
    return v.map(a=>a/scale);
  });
  let a=0,b=0,c=0,d=0,e=0;
  for(let i=0;i<days;i++){
    const u=x[i],v=y[i],xx=u*u,yy=v*v;
    a+=xx*xx;b+=xx*u*v;c+=xx*yy;d+=u*v*yy;e+=yy*yy;
  }
  const kurt=(p,q)=>(a*p**4+4*b*p**3*q+6*c*p*p*q*q+4*d*p*q**3+e*q**4)/days-3;
  const objective=t=>{
    const p=Math.cos(t),q=Math.sin(t);
    return kurt(p,q)**2+kurt(-q,p)**2;
  };
  // The contrast repeats every quarter turn (sign/permutation). Refine every grid maximum.
  const step=Math.PI/360;
  const grid=Array.from({length:180},(_,i)=>objective(step*i));
  if(!(Math.max(...grid)-Math.min(...grid)>1e-12))return fail('峰度对方向不敏感');
  let best=-Infinity,angle=0;
  for(let i=0;i<180;i++){
    if(grid[i]<grid[(i+179)%180]||grid[i]<grid[(i+1)%180])continue;
    let left=(i-1)*step,right=(i+1)*step;
    for(let k=0;k<42;k++){
      const l=(2*left+right)/3,r=(left+2*right)/3;
      if(objective(l)<objective(r))left=l;else right=r;
    }
    const t=(left+right)/2;
    if(objective(t)>best){angle=t;best=objective(t)}
  }
  const p=Math.cos(angle),q=Math.sin(angle);
  const parts=[[p,q],[-q,p]].map(([u,v])=>{
    let source=x.map((value,i)=>value*u+y[i]*v);
    let loads=centered.map(col=>dot(col,source)/days);
    if(mean(loads)<0){loads=loads.map(s=>-s);source=source.map(s=>-s)}
    return {source,loads,score:Math.abs(mean(loads)),kurtosis:kurt(u,v)};
  }).sort((a,b)=>b.score-a.score);
  const [primary,other]=parts;
  if(!(primary.score>0)||primary.score-other.score<=primary.score*1e-10)return fail('候选空间得分并列');
  const fraction=(axes[0].variance+axes[1].variance)/axes.reduce((s,a)=>s+a.variance,0);
  const projection=Array.from(primary.source,s=>s*primary.loads[0]);
  return {ok:true,parts,fraction,projection};
}
function icaDiagnostics(info,after){
  if(!info.ok||after&&!after.ok)return '<p class="warn">ICA 暂不可估。'+(!info.ok?info:after).reason+'。其余曲线仍可查看。</p>';
  function format(data){
    return data.parts.map((s,i)=>'<section><b>'+(i?'保留':'扣除')+'</b><strong>'+s.score.toFixed(3)+' mm</strong><small>超额峰度 '+s.kurtosis.toFixed(3)+'</small></section>').join('');
  }
  const scale=Math.max(...info.parts.flatMap(s=>s.loads.map(Math.abs)));
  const rows=result.group.map((s,i)=>'<tr><th>'+s.id+'</th>'+info.parts.map(part=>{
    const v=part.loads[i],width=48*Math.abs(v)/scale;
    return '<td><span class="ic-track"><i style="left:'+(v>=0?50:50-width)+'%;width:'+width+'%"></i></span>'+v.toFixed(3)+'</td>';
  }).join('')+'</tr>').join('');
  return '<details class="ic-info"><summary>ICA 选择依据 · 两个候选分量</summary><p>前两主成分覆盖 '+pct(info.fraction)+' 的方差。以下按未注入时各分量的跨站平均载荷绝对值排序，得分高的作为共同变化候选。</p><div class="ic-parts">'+format(info)+'</div>'+
    '<table><thead><tr><th>站号</th><th>扣除载荷 (mm)</th><th>保留载荷 (mm)</th></tr></thead><tbody>'+rows+'</tbody></table>'+
    (after?'<p>注入后独立重选，两个候选的得分为 '+after.parts.map(p=>p.score.toFixed(3)).join(' 和 ')+' mm。排序可能变化。</p>':'')+
    '<p>正负号表示各站相对方向。两项得分接近时，轻微扰动就可能改变选择。真实同步位移也可能得高分。</p><button id="icLoadings">导出候选载荷 CSV</button></details>';
}
