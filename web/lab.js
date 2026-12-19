"use strict";
function distance(a,b){
  const rad=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)));
}
const dot=(a,b)=>a.reduce((sum,x,j)=>sum+x*b[j],0);
// Jacobi 旋转对角化小型实对称协方差矩阵。columns 中每一列是一个站。
function pca(columns,axes=null){
  const n=columns.length,m=columns[0].length;
  const centered=columns.map(series=>{
    const mean=series.reduce((a,b)=>a+b)/m;return series.map(x=>x-mean);
  });
  const A=centered.map(x=>centered.map(y=>dot(x,y)/(m-1)));
  const vec=A.map((row,i)=>row.map((_,j)=>Number(i===j)));
  const trace=A.reduce((sum,row,i)=>sum+row[i],0);
  if(!(trace>0))throw Error('协方差为零，无法分解。');
  for(let iter=0;iter<100*n*n;iter++){
    let p=0,q=1;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(A[i][j])>Math.abs(A[p][q])){p=i;q=j}
    if(Math.abs(A[p][q])<1e-12*trace)break;
    const theta=.5*Math.atan2(2*A[p][q],A[q][q]-A[p][p]),c=Math.cos(theta),s=Math.sin(theta);
    const rotate=(x,y)=>[c*x-s*y,s*x+c*y];
    for(const row of A)[row[p],row[q]]=rotate(row[p],row[q]);
    for(const v of vec)[v[p],v[q]]=rotate(v[p],v[q]);
    for(let j=0;j<n;j++)[A[p][j],A[q][j]]=rotate(A[p][j],A[q][j]);
  }
  const diag=A.map((r,i)=>r[i]),max=Math.max(...diag);
  if(axes)axes.push(...diag.map((variance,j)=>({variance,w:vec.map(r=>r[j])})).sort((a,b)=>b.variance-a.variance));
  const weight=vec.map(r=>r[diag.indexOf(max)]);
  const scores=centered[0].map((_,i)=>centered.reduce((sum,col,j)=>sum+col[i]*weight[j],0));
  return {fraction:max/trace,projection:weight.map(w=>scores.map(x=>x*w))};
}

// 在每站共同日上归一化逆方差，因子 p=sqrt(P) 只作用于剩余项。
const mean=v=>v.reduce((sum,x)=>sum+x,0)/v.length;
function makeWeights(sigmas){
  return sigmas.map(column=>{
    if(column.some(s=>!(s>0&&Number.isFinite(s))))throw Error('精度字段有缺失或非正值，无法构造权重。');
    const inv=column.map(s=>1/(s*s)),avg=mean(inv);
    return inv.map(w=>w/avg);
  });
}
function compare(columns,weights){
  const X=columns.map(col=>{const mu=mean(col);return col.map(x=>x-mu)});
  const factor=weights.map(col=>col.map(Math.sqrt));
  const axes=[],basic=pca(X,axes),ica=separateICA(X,axes);
  let S=basic.projection,delta=Infinity,step=0;
  while(step<80&&delta>=.001){
    const adjusted=X.map((col,j)=>col.map((v,i)=>S[j][i]+factor[j][i]*(v-S[j][i])));
    const next=pca(adjusted).projection;
    delta=0;
    for(let j=0;j<S.length;j++)for(let i=0;i<S[j].length;i++)
      delta=Math.max(delta,Math.abs(next[j][i]-S[j][i]));
    if(!Number.isFinite(delta))throw Error('迭代数值异常，已停止比较。');
    step++;S=next;
  }
  const remove=signal=>columns[0].map((y,i)=>y-signal[i]);
  return {ica,irest:ica.ok?remove(ica.projection):null,input:columns[0],pc:basic.projection[0],wp:S[0],rest:remove(basic.projection[0]),wrest:remove(S[0]),step,delta,ok:delta<.001,fraction:basic.fraction};
}
// 向本站注入三角脉冲，固定候选站、日期及各日权重，重新估计三种投影。
function windows(dates){
  const mid=(dates[0]+dates.at(-1))/2;
  let best=[],count=0,left=0,right=0;
  for(const day of dates){
    if(day<dates[0]+90||day>dates.at(-1)-90)continue;
    while(dates[left]<day-90)left++;
    while(right<dates.length&&dates[right]<=day+90)right++;
    if(right-left>count){count=right-left;best=[]}
    if(right-left===count)best.push(day);
  }
  const center=best.reduce((a,b)=>Math.abs(b-mid)<Math.abs(a-mid)?b:a);
  return {best,count,center};
}
function inject(base,amp,center){
  const {dates,columns,weights,period:{count}}=base;
  const pulse=dates.map(t=>amp*Math.max(0,1-Math.abs(t-center)/90));
  const trial=compare([columns[0].map((x,i)=>x+pulse[i]),...columns.slice(1)],weights);
  const keys=base.ica.ok&&trial.ica.ok?['rest','wrest','irest']:['rest','wrest'];
  const response=keys.map(key=>trial[key].map((x,i)=>x-base[key][i]));
  const ratio=response.map(v=>dot(v,pulse)/dot(pulse,pulse));
  return {amp,center,count,pulse,response,ratio,ica:trial.ica,ok:trial.ok,step:trial.step,delta:trial.delta};
}
let result,runId=0,running=false,testMode=false;
let pendingExperiment=null;
const selected=id=>+$(id).querySelector('[aria-pressed=true]').value;
const mm=x=>x.toFixed(3);
const pct=x=>(100*x).toFixed(2)+'%';
function clearLab(){
  result=null;runId++;running=false;
  $('report').textContent='';$('group').textContent='';$('saveLab').disabled=$('saveRecord').disabled=true;
}
function switchTab(test){
  testMode=test;pressed('labTabs',test?'test':'data');
  $('simControl').hidden=!test;
  renderLab();
}
$('labTabs').onclick=e=>{if(e.target.value)switchTab(e.target.value==='test')};
$('openPulse').onclick=()=>switchTab(true);
$('epoch').onchange=renderLab;
for(const id of ['comp','size','amp']){
  $(id).onclick=e=>{
    if(!e.target.value||selected(id)===+e.target.value)return;
    pressed(id,e.target.value);
    if(id==='amp')renderLab();else {clearLab();startLab()}
  };
}
$('labReset').onclick=()=>{
  pressed('comp',0);pressed('size',6);pressed('amp',5);
  clearLab();switchTab(false);startLab();
};
$('labHelp').onclick=()=>modal('如何读这组实验',`
<h3>先固定数据，再比较算法</h3>
<p>当前站排在首位。按概略位置的球面距离考察邻站，最多试 40 个观察期重叠至少 365 天的候选。每加入一站，保留所有已选站均有观测的日期，至少保留 365 天。使用全部配对时段，不受时序页的日期筛选影响。</p>
<h3>第一主成分里有什么？</h3>
<p>输入为模拟去趋势序列。把各站同一分量减均值，再将第一主成分投影回各站。普通 PCA 直接扣除这个投影，原均值保留。第一主成分可能含有真实形变、局地异常或季节信号。</p>
<h3>WPCA 怎样用精度信息？</h3>
<p>暂将模拟 sig 当作逐日标准差。每站独立将 1 / sig² 归一到均值 1，得到权 P。用普通 PCA 的投影 S 初始化，反复对 S + √P × (X − S) 逐站中心化、重新提取第一主成分投影。所有站日的投影最大改变量小于 0.001 mm 时停止，上限 80 次。X 为中心化输入，乘法逐元素进行。</p>
<p>RMS 为关于零的均方根。WRMS 使用本站同一套权重，等于 √(Σ P·y² / Σ P)。两种指标都衡量振幅。这里固定提取第一主成分，未额外建模季节项和异常点，不能据此认定提取的成分全是误差。</p>
<h3>ICA 如何选出一个分量？</h3>
<p>将各站视为观测通道，保留前两个主成分，白化为零均值、单位方差且互不相关的两条序列。搜索使两条序列的超额峰度平方和最大的正交旋转，每 0.5° 取样，在局部最大值附近细化。用原中心化序列对独立分量的回归系数作为载荷。固定分量符号使平均载荷为正。</p>
<p>本站的对照规则是选跨站平均载荷绝对值最大的候选，只扣除其在目标站的投影，保留均值和其他维度。这种 ICA-2 设定会受降维、离群点与成分切换影响。分量并不保证真的独立，也不能直接判定为误差。</p>
<p>方法背景 <a class="sourceLink" href="https://journal.r-project.org/articles/RJ-2018-046/" target="_blank" rel="noopener">平方对称 ICA 目标函数</a> · <a class="sourceLink" href="https://html.rhhz.net/DDCLYDQDLX/html/10975.htm" target="_blank" rel="noopener">共模误差 PCA 与 ICA 提取方法的比较</a>。网页使用二维角度搜索及自定选取规则。</p>
<h3>信号检验</h3><p>只给本站加一个已知三角位移，峰值前后各 90 天线性变化。只按观测日期选取覆盖最完整的 181 天窗口，同等条件优先选靠近时段中点的窗口。重新滤波后减去未注入时的输出，得到响应。保留率等于响应与注入信号的内积除以注入信号的平方和。100% 表示沿该形状的投影幅度一致，仍可能有形状失真。数值可超过 100% 或为负。</p>
<p>方法参考鲁铁定等（2025）式（8）至（11）及 Li 与 Shen（2018）。本页用于教学，和论文的数据、预处理及评分方式有差别。</p>`);
async function computeLab(target,direction,n,active=()=>true){
    const sorted=stations.filter(s=>s!==target&&Math.min(s.last,target.last)-Math.max(s.first,target.first)>=364)
      .sort((a,b)=>distance(a,target)-distance(b,target));
    const group=[target],tables=[new Map((await load(target.id)).map(r=>[r[0],r]))];
    let dates=[...tables[0].keys()];
    for(const s of sorted.slice(0,40)){
      const values=await load(s.id);if(!active())return;
      const table=new Map(values.map(r=>[r[0],r]));
      const both=dates.filter(t=>table.has(t));
      if(both.length<365)continue;
      dates=both;group.push(s);tables.push(table);
      if(group.length===n)break;
    }
    if(group.length!==n)throw Error('共同观测日不足，请减少测站数或切换测站。');
    const read=k=>tables.map(t=>dates.map(day=>t.get(day)[direction+k]));
    const columns=read(7),sigmas=read(4),weights=makeWeights(sigmas);
    const period=windows(dates);
    return {...compare(columns,weights),columns,weights,sigmas,dates,group,direction,period};
}
function setExperiment(data,epoch=data.period.center){
  result=data;
  const {period}=data;
  $('epoch').innerHTML=period.best.map(d=>'<option value="'+d+'">'+iso(d)+(d===period.center?'　· 默认':'')+'</option>').join('');
  $('epoch').value=epoch;
}
async function startLab(){
  if(!station||running)return;
  if(result)return renderLab();
  const requested=pendingExperiment;
  pendingExperiment=null;
  const id=++runId;
  running=true;
  $('report').textContent='正在对齐各站观测日并计算三种投影…';
  try{
    const data=await computeLab(station,selected('comp'),selected('size'),()=>id===runId);
    if(id!==runId)return;
    if(requested?.ids && requested.ids.join()!==data.group.map(s=>s.id).join()){
      throw Error('本站的邻站组合已改变，无法复现这条记录。请重置后重新实验。');
    }
    if(requested?.amp && !data.period.best.includes(requested.epoch)){
      throw Error('原峰值日期已超出当前实验的可选范围。请重置后重新实验。');
    }
    setExperiment(data,requested?.amp?requested.epoch:data.period.center);
    renderLab();
  }catch(e){if(id===runId)$('report').textContent=e.message}
  finally{if(id===runId)running=false}
}
function renderLab(){
  if(!result||route!=='lab')return;
  const {dates,group,input,weights,rest,wrest,direction,fraction,ok,step}=result;
  const p=weights[0],amp=selected('amp');
  const epoch=+$('epoch').value;
  if(testMode&&(result.trial?.amp!==amp||result.trial?.center!==epoch))result.trial=inject(result,amp,epoch);
  const t=result.trial;
  const area=$('report'),w=ok&&(!testMode||t.ok);
  const ranges=[dates[0],dates.at(-1)];
  const vals=testMode?[t.pulse,...t.response]:[input,rest,wrest];
  if(!testMode&&result.ica.ok)vals.push(result.irest);
  const labs=testMode?['注入信号','PCA 响应','WPCA 响应']:['去趋势输入','PCA 剩余','WPCA 剩余'];
  if(vals.length===4)labs.push(testMode?'ICA 响应':'ICA 剩余');
  const ratio=testMode?[1,...t.ratio]:null;
  const error=testMode?vals.map(v=>{
    const e=v.map((x,i)=>x-t.pulse[i]);
    return Math.sqrt(dot(e,e)/dot(t.pulse,t.pulse));
  }):null;
  const rms=vals.map(v=>Math.sqrt(dot(v,v)/v.length));
  const wrms=vals.map(v=>Math.sqrt(v.reduce((s,x,i)=>s+p[i]*x*x,0)/v.length));
  const num=(arr)=>arr.map(x=>'<td>'+x+'</td>').join('');
  const rowsOfTable=testMode?
    '<tr><th>投影幅度 (mm)</th>'+num(ratio.map(v=>mm(v*amp)))+'</tr><tr><th>保留率</th>'+num(ratio.map(pct))+'</tr><tr><th>波形误差</th>'+num(error.map(pct))+'</tr>':
    '<tr><th>RMS (mm)</th>'+num(rms.map(mm))+'</tr><tr><th>WRMS (mm)</th>'+num(wrms.map(mm))+'</tr>';
  const intro=testMode?
    '仅向 '+station.id+' 注入 '+amp+' mm 脉冲，峰值日为 '+iso(t.center)+'。脉冲窗口覆盖 '+t.count+' / 181 天。':
    '普通 PCA 第一主成分解释了 '+pct(fraction)+' 的站网方差。WPCA '+(ok?'在第 '+step+' 次迭代收敛。':'已达迭代上限。');
  const note=testMode?
    '响应为注入前后两次滤波结果之差。图中放大峰值前后各 180 天，计算与导出仍用全部共同观测日。保留率超过 100% 表示投影幅度被放大。波形误差是响应与注入之差的范数除以注入范数，越小越好。':
    '各方法使用相同的样本和评分权重。切到「信号检验」，看看降低波动时保留了多少模拟位移。';
  area.innerHTML='<div class="labIntro">'+intro+'</div>'+
    (w?'':'<p class="warn">WPCA 未达到收敛阈值，仅展示最后一次迭代，暂不导出。</p>')+
    '<div class="ic-scroll"><table class="summary"><thead><tr><th>'+names[direction]+'</th>'+labs.map((s,i)=>'<th style="color:'+colors[i]+'">'+s+'</th>').join('')+'</tr></thead><tbody>'+rowsOfTable+'</tbody></table></div>'+icaDiagnostics(result.ica,testMode?t.ica:null)+'<div id="labPlots"></div><div class="labNote">'+note+'</div>';
  if($('icLoadings'))$('icLoadings').onclick=()=>{
    const records=[];
    for(const [stage,ic] of (testMode?[['base',result.ica],['injected',t.ica]]:[['base',result.ica]]))
      ic.parts.forEach((s,j)=>group.forEach((g,i)=>records.push([stage,j?'keep':'subtract',g.id,s.loads[i],s.score,s.kurtosis,ic.fraction])));
    saveCsv(station.id+'_'+'NEU'[direction]+'_ICA_loadings',['stage','action','station','loading_mm','score_mm','excess_kurtosis','two_pc_fraction'],records);
  };
  $('group').innerHTML='<div class="row"><h2>联合测站</h2><span class="muted">'+fmt(dates.length)+' 个共同日</span></div><div class="period">'+iso(ranges[0])+'　—　'+iso(ranges[1])+'</div><div class="neighbors">'+group.map((s,i)=>'<div><b>'+s.id+'</b><span>'+(i?distance(s,station).toFixed(0)+' km':'本站')+'</span></div>').join('')+'</div><div class="labNote">按距离选站，使用全部共同观测日。精度字段 sig 暂按标准差处理。</div>';
  $('saveLab').disabled=$('saveRecord').disabled=!w;
  const windowDays=testMode?[t.center-180,t.center+180]:ranges;
  const series=vals.map((v,k)=>({
    data:dates.map((d,i)=>[d,v[i]]).filter(([d])=>d>=windowDays[0]&&d<=windowDays[1]),label:labs[k],color:colors[k],
    metric:testMode?(k?'保留 '+pct(ratio[k]):'峰值 '+amp+' mm'):'RMS　'+mm(rms[k])+' mm'
  }));
  const limit=Math.max(...series.flatMap(s=>s.data.map(r=>Math.abs(r[1]))))||1;
  plotGroup($('labPlots'),series,windowDays,{lab:true,shared:[-limit,limit]});
}
$('saveLab').onclick=()=>{
  const {dates,group,input,pc,wp,rest,wrest,sigmas,weights,direction,trial,step}=result;
  const suffix=testMode?'_模拟'+trial.amp+'mm_'+iso(trial.center):'';
  const file=group.map(s=>s.id).join('-')+'_'+'NEU'[direction]+'_PCA_WPCA_ICA'+suffix;
  const headers=['日期','输入 (mm)','PCA 投影 (mm)','PCA 剩余 (mm)','WPCA 投影 (mm)','WPCA 剩余 (mm)','本站 sig (mm)','本站 P','WPCA 迭代次数'];
  if(testMode)headers.push('模拟注入 (mm)','PCA 响应 (mm)','WPCA 响应 (mm)','注入后迭代次数');
  headers.push('ICA 投影 (mm)','ICA 剩余 (mm)');
  if(testMode)headers.push('ICA 响应 (mm)');
  const data=dates.map((d,i)=>{
    const row=[iso(d),input[i],pc[i],rest[i],wp[i],wrest[i],sigmas[0][i],weights[0][i],step];
    if(testMode)row.push(trial.pulse[i],trial.response[0][i],trial.response[1][i],trial.step);
    row.push(result.ica.projection?.[i]??'',result.irest?.[i]??'');
    if(testMode)row.push(trial.response[2]?.[i]??'');
    return row;
  });
  saveCsv(file,headers,data);
};
if(window.stations?.length){
  page();
  const query=new URLSearchParams(location.search);
  const code=query.get("station");
  if(route==="lab" && query.has("run"))prepareSharedExperiment(query);
  choose((stations.find(s=>s.id===code)||stations[0]).id);
  $("copySite").onclick=async()=>{
    const link=new URL(document.querySelector('link[rel="canonical"]').href);
    link.searchParams.set('station',station.id);
    try{await navigator.clipboard.writeText(link.href);toast('已复制 '+station.id+' 模拟站链接')}
    catch{modal('复制测站链接','<input id="shareUrl" class="search" readonly aria-label="测站链接">');$("shareUrl").value=link.href;$("shareUrl").select()}
  };
}else{
  modal('加载失败','<p>请刷新后重新加载模拟数据。</p>');
}
