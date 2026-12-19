"use strict";
const $=id=>document.getElementById(id), DAY=86400000;
const iso=d=>new Date(d*DAY).toISOString().slice(0,10);
const names=['北向 N','东向 E','垂向 U'], colors=['#256af4','#05a387','#8752e7','#c2570c'];
function scaleCanvas(el){
  const r=el.getBoundingClientRect(), ratio=Math.min(devicePixelRatio||1,3);
  const w=r.width,h=r.height;
  el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);
  const ctx=el.getContext('2d');
  ctx.scale(ratio,ratio);
  ctx.font='12px "Segoe UI",sans-serif';
  ctx.textBaseline='middle';
  return {ctx,w,h};
}
// 日序号作为自变量，对每个观测日给相同权重。
function model(data){
  let n=data.length,xm=0,ym=0,lo=Infinity,hi=-Infinity;
  for(const [t,y] of data){xm+=t;ym+=y;lo=Math.min(lo,y);hi=Math.max(hi,y)}
  xm/=n;ym/=n;
  let xx=0,xy=0,ss=0;
  for(const [t,y] of data){xx+=(t-xm)**2;xy+=(t-xm)*(y-ym);ss+=y*y}
  const slope=xx?xy/xx:0;
  return {lo,hi,rate:slope*365.25,fit:t=>ym+(t-xm)*slope,rms:Math.sqrt(ss/n)};
}
function timeTicks(a,b,w){
  const n=Math.max(2,Math.floor(w/72)), span=b-a;
  if(span<110){
    const step=Math.max(1,Math.ceil(span/n));
    return Array.from({length:Math.floor(span/step)+1},(_,i)=>[a+i*step,iso(a+i*step).slice(5)]);
  }
  const months=span/30.44/n;
  const step=[1,2,3,4,6,12,24,36,48,60,120,240].find(s=>s>=months)||360;
  let y=Number(iso(a).slice(0,4)),out=[];
  for(let m=0;;m+=step){
    const d=Date.UTC(y,m,1)/DAY;
    if(d>b)break;
    if(d>=a)out.push([d,iso(d).slice(0,step>=12?4:7)]);
  }
  if(out.length===0)out.push([a,iso(a).slice(0,7)]);
  return out;
}
function plotGroup(parent,series,range,opts={}){
  const [a,b]=range;
  const linked=series.map(s=>({...s, ...model(s.data)}));
  parent.innerHTML=linked.map((s,i)=>'<div class="plot"><div class="plotTitle"><b style="background:'+s.color+'"></b>'+s.label+' <small>(mm)</small>'+
    (opts.lab?'<small style="margin-left:auto">'+(s.metric||'RMS　'+s.rms.toFixed(2)+' mm')+'</small>':opts.trend?'<span>线性趋势 <strong>'+(s.data.length<2?'—':s.rate.toFixed(2))+'</strong> mm/年</span>':'')+'</div><div class="graph"><canvas aria-label="'+s.label+'时序图"></canvas></div></div>').join('');
  const dates=linked[0].data;
  let hover=null,drag=null;
  const tip=document.createElement('div');tip.className='tip';tip.hidden=true;
  const cvs=[...parent.querySelectorAll('canvas')];
  const xDate=(v,rect)=>Math.max(a,Math.min(b,Math.round(a+(v-rect.left-43)*(b-a)/(rect.width-66))));
  function draw(c,i,base=true,print=null){
    if(!print&&!c.clientWidth)return;
    const s=linked[i],last=i===linked.length-1;
    if(base){
      const {ctx,w,h}=print||scaleCanvas(c);
      const W=w-66,H=h-(last?39:20);
      const yMin=opts.shared?.[0]??s.lo,yMax=opts.shared?.[1]??s.hi;
      const mid=(yMax+yMin)/2,gap=(yMax-yMin)||1;
      const tickBase=10**Math.floor(Math.log10(gap*.38));
      const tick=[1,1.5,2,2.5,3,4,5,6,8,10].map(v=>v*tickBase).find(v=>v>=gap*.38);
      const center=Math.round(mid/tick)*tick;
      const bottom=Math.min(yMin-.05*gap,center-tick),top=Math.max(yMax+.05*gap,center+tick);
      const X=t=>43+W*((t-a)/(b-a||1)),Y=v=>8+H*(top-v)/(top-bottom);
      ctx.strokeStyle='#e5ebf3';ctx.fillStyle='#738197';ctx.lineWidth=1;
      ctx.textAlign='right';
      for(let k=-1;k<=1;k++){
        let value=center+k*tick,yy=Math.round(Y(value))+.5;
        ctx.fillText(String(+value.toFixed(4)),34,yy,35);
        ctx.beginPath();ctx.moveTo(43,yy);ctx.lineTo(43+W,yy);ctx.stroke();
      }
      ctx.textAlign='center';ctx.setLineDash([3,4]);
      for(const [d,label] of timeTicks(a,b,W)){
        const x=Math.round(X(d))+.5;
        ctx.beginPath();ctx.moveTo(x,6);ctx.lineTo(x,H+10);ctx.stroke();
        if(last)ctx.fillText(label,x,H+27);
      }
      ctx.setLineDash([]);ctx.save();
      ctx.beginPath();ctx.rect(40,1,W+6,H+14);ctx.clip();
      ctx.fillStyle=ctx.strokeStyle=s.color;
      if(opts.line){
        ctx.beginPath();ctx.lineWidth=1.15;ctx.globalAlpha=.88;
        let prev=-Infinity;
        for(const [d,y] of s.data){if(d-prev>1)ctx.moveTo(X(d),Y(y));else ctx.lineTo(X(d),Y(y));prev=d}
        ctx.stroke();
      }
      const radius=opts.line?.75:Math.min(2.5,Math.max(1.15,1.6*Math.pow(W*4/s.data.length,.2)));
      ctx.globalAlpha=opts.line?.74:.75;
      for(const [t,y] of s.data){
        const px=X(t),py=Y(y);
        ctx.beginPath();ctx.arc(px,py,radius,0,Math.PI*2);ctx.fill();
      }
      if(opts.trend&&s.data.length>1){
        ctx.globalAlpha=1;ctx.lineWidth=1.85;ctx.strokeStyle='#f29532';ctx.setLineDash([6,4]);
        ctx.beginPath();ctx.moveTo(X(a),Y(s.fit(a)));ctx.lineTo(X(b),Y(s.fit(b)));ctx.stroke();
      }
      ctx.restore();
      if(print)return;
      const saved=document.createElement('canvas');saved.width=c.width;saved.height=c.height;
      saved.getContext('2d').drawImage(c,0,0);
      s.view={X,Y,H,W,ctx,saved};
    }
    if(!s.view)return;
    const {X,Y,H,W,ctx,saved}=s.view;
    if(!base){ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(saved,0,0);ctx.restore()}
    if(hover===null)return;
    const [t,y]=s.data[hover],x=X(t);
    if(drag!==null){ctx.fillStyle='#296cef22';ctx.fillRect(X(drag),5,x-X(drag),H+6)}
    ctx.beginPath();ctx.moveTo(x,2);ctx.lineTo(x,H+10);ctx.lineWidth=1;ctx.strokeStyle='#8098bb';ctx.stroke();
    ctx.fillStyle=s.color;ctx.beginPath();ctx.arc(x,Y(y),4.4,0,Math.PI*2);ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.6;ctx.stroke();
  }
  // 输出独立画布，沿用同一套坐标变换，不复制屏幕像素或悬停状态。
  parent.figure={linked,range,opts,paint:(target,i)=>draw(null,i,true,target)};
  function repaint(){cvs.forEach((c,i)=>draw(c,i,false))}
  function leave(){tip.hidden=true;drag=null;hover=null;repaint()}
  cvs.forEach((c,i)=>{
    draw(c,i);
    c.onpointermove=e=>{
      const r=c.getBoundingClientRect(),t=xDate(e.clientX,r);
      let ix=dates.findIndex(row=>row[0]>=t);
      if(ix<0)ix=dates.length-1;
      if(ix>0&&t-dates[ix-1][0]<dates[ix][0]-t)ix--;
      hover=ix;repaint();
      if(drag!==null)return;
      c.parentNode.append(tip);tip.hidden=false;
      tip.innerHTML='<small>'+iso(dates[ix][0])+'</small>'+linked.map(s=>'<div>'+s.label+'　'+s.data[ix][1].toFixed(2)+' mm</div>').join('');
      tip.style.top='0';tip.style.left=Math.max(0,Math.min(r.width-tip.offsetWidth,e.clientX-r.left+(e.clientX-r.left>r.width*.58?-tip.offsetWidth-12:14)))+'px';
    };
    c.onpointerleave=()=>{if(drag===null)leave()};
    c.onpointercancel=leave;
    if(!opts.zoom)return;
    c.onpointerdown=e=>{if(e.button===0){c.setPointerCapture(e.pointerId);drag=xDate(e.clientX,c.getBoundingClientRect());tip.hidden=true}};
    c.onpointerup=e=>{
      if(drag===null)return;
      const t=xDate(e.clientX,c.getBoundingClientRect()),start=drag;leave();
      if(Math.abs(t-start)>1&&Math.abs(t-start)/(b-a)>.008)opts.zoom(Math.min(t,start),Math.max(t,start));
    };
    c.ondblclick=opts.restore;
  });
}
