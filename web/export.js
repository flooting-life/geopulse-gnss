"use strict";
// 以固定尺寸重新绘图，让窄屏和桌面导出具有相同的版面。
function exportFigure(lab){
  const plot=lab?$('labPlots'):$('charts');
  if(!plot?.figure||(lab&&$('saveLab').disabled))return;
  const {linked,opts,range,paint}=plot.figure;
  const test=lab&&testMode;
  const title=lab?(test?'模拟位移保留检验':(linked.length===4?'PCA、WPCA 与 ICA 滤波对比':'PCA 与 WPCA 滤波对比')):(mode==='raw'?'原始坐标序列':'去趋势坐标序列');
  const windowLabel=iso(range[0])+' 至 '+iso(range[1]);
  const tag=lab?names[result.direction]+'   /   '+result.group.length+' 站':'N  /  E  /  U';
  const prefix=lab?result.group.map(s=>s.id).join('-')+'_'+'NEU'[result.direction]:station.id;
  const file=prefix+'_'+title+'_'+iso(range[0])+'_'+iso(range[1])+(test?'_'+result.trial.amp+'mm':'');
  const canvas=document.createElement('canvas');
  canvas.width=3300;canvas.height=2460;
  const c=canvas.getContext('2d');
  c.scale(3,3);c.fillStyle='#fff';c.fillRect(0,0,1100,820);
  const ink='#142c4b',muted='#455c77';
  function label(text,x,y,size=14,color=muted,bold=false,right=false){
    c.font=(bold?'600 ':'')+size+'px "Segoe UI","Microsoft YaHei",sans-serif';
    c.textAlign=right?'right':'left';c.textBaseline='middle';c.fillStyle=color;
    c.fillText(text,x,y,1010);
  }
  const rule=y=>{c.fillStyle='#dce4ed';c.fillRect(40,y,1020,1)};
  label(station.id+'    '+title,40,42,25,ink,true);
  label(tag,1060,42,16,ink,true,true);
  label((test?'显示窗口　':'观测区间　')+windowLabel+'　·　'+fmt(linked[0].data.length)+' 个观测日',40,80);
  const descriptor=test?'峰值日 '+iso(result.trial.center)+'　/　覆盖 '+result.trial.count+' 天':
    lab?'第一主成分占比 '+pct(result.fraction)+'　/　WPCA 迭代 '+result.step+' 次':
    station.lon.toFixed(2)+'° E　'+station.lat.toFixed(2)+'° N　'+station.height.toFixed(2)+' m';
  label(descriptor,1060,80,14,muted,false,true);
  rule(104);
  linked.forEach((s,i)=>{
    const y=132+i*(linked.length===4?139:185);
    c.fillStyle=s.color;c.beginPath();c.arc(47,y,5,0,Math.PI*2);c.fill();
    label(s.label+'  (mm)',63,y,16,ink,true);
    if(opts.trend){
      c.fillStyle='#e78624';
      for(let j=0;j<4;j++)c.fillRect(815+j*10,y-1,6,2);
      label('线性趋势   '+s.rate.toFixed(2)+' mm/年',1060,y,15,ink,false,true);
    }
    if(lab){
      const P=result.weights[0];
      const score=test?'':'     /     WRMS   '+Math.sqrt(s.data.reduce((a,r,j)=>a+P[j]*r[1]*r[1],0)/P.length).toFixed(3)+' mm';
      label(s.metric+score,1060,y,15,ink,false,true);
    }
    c.save();c.translate(40,y+19);c.font='13px "Segoe UI",sans-serif';
    paint({ctx:c,w:1020,h:(linked.length===4?98:144)+(i===linked.length-1?19:0)},i);
    c.restore();
  });
  rule(708);
  let note,source;
  if(lab){
    source='联合测站　'+result.group.map(s=>s.id).join('  ·  ')+'　｜　全时段共同观测 '+fmt(result.dates.length)+' 天';
    note=test?'仅向本站注入三角脉冲，峰值前后各 90 天。响应为注入前后输出之差，保留率按全时段投影计算。':
      '各站去趋势序列按共同日对齐，PCA、WPCA 扣第一主成分，ICA-2 扣平均载荷绝对值最大项。WRMS 使用同一套权重。';
  }else{
    source='观测范围　同站原始与去趋势模拟序列的配对观测日，单位为毫米。缺测不插值。';
    note=opts.trend?'橙色虚线为选定区间的等权最小二乘直线。年变化率按 365.25 天换算，未额外建模周期和阶跃。':
      '各分量独立设置纵轴刻度，正值分别表示向北、向东、向上。';
  }
  label(source,40,733,14,ink,true);
  label(note,40,760,14);
  label('数据来源　GeoPulse 模拟数据 · 仅供教学',40,792,13);
  label('GeoPulse    /    GNSS 时序分析',1060,792,13,muted,false,true);
  canvas.toBlob(blob=>{
    if(!blob){toast('图片生成失败，请重试');return}
    const a=document.createElement('a');
    a.download=file+'.png';a.href=URL.createObjectURL(blob);a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  },'image/png');
}
$('savePlot').onclick=()=>exportFigure(false);
$('saveFigure').onclick=()=>exportFigure(true);
