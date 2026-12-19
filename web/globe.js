'use strict';
// 正射投影。相机朝向由中心经纬度确定，底图与测站采用同一个球体坐标系。
const planet=(()=>{
 const el=$('globe'),ctx=el.getContext('2d'),pi=Math.PI,rad=pi/180;
 const sphere=document.createElement('canvas'),bg=document.createElement('canvas');
 const satellite=new Image(),earth=new Image();
 let texture,ready=false,waiting=false,W,H,R,cx,cy,pr,lon=112,lat=27,zoom=1,points=[],hover,hitList=[];
 let drag=null,scheduled=0,dirty=true,lastTick=0,anim=0;
 let flat=false;
 const west=Math.min(...stations.map(s=>s.lon)),east=Math.max(...stations.map(s=>s.lon));
 const north=Math.max(...stations.map(s=>s.lat)),south=Math.min(...stations.map(s=>s.lat));
 const full={lon:(east+west)/2,lat:(north+south)/2};
 const scale=()=>Math.min((W*.72)/(east-west),(H*.63)/(north-south))*zoom;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
 const active=()=>route==='network'&&el.clientWidth>0;
 function loadEarth(){
   if(waiting||ready)return;
   waiting=true;
   const script=document.createElement('script');
   script.src='web/earth-texture.js';
   script.onload=()=>{earth.src=window.earthTexture};
   script.onerror=()=>{waiting=false;toast('夜光底图加载失败，仍可用目录选站')};
   earth.onload=()=>{
     const c=document.createElement('canvas');c.width=earth.naturalWidth;c.height=earth.naturalHeight;
     const tx=c.getContext('2d');tx.drawImage(earth,0,0);
     texture=tx.getImageData(0,0,c.width,c.height).data;ready=true;dirty=true;update();
   };
   document.head.append(script);
   satellite.onload=()=>update();satellite.src='web/satellite.svg';
 }
 function dot(c,x,y,r,fill,stroke,width=1){
   c.beginPath();c.arc(x,y,r,0,2*pi);
   if(fill){c.fillStyle=fill;c.fill()}
   if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
 }
 function halo(c,x,y,r,color,falloff='.14'){
   const g=c.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,color);g.addColorStop(.42,'rgba(36,144,255,'+falloff+')');g.addColorStop(1,'rgba(21,103,245,0)');
   c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
 }
 function background(){
   bg.width=el.width;bg.height=el.height;
   const b=bg.getContext('2d');b.scale(pr,pr);
   let seed=4623;const rnd=()=>((seed=Math.imul(48271,seed)>>>0)/4294967296);
   for(let i=0;i<W*H/820;i++){
     let x=rnd()*W,y=rnd()*H;
     b.globalAlpha=(.15+.75*rnd())*Math.min(1,x/120,y/55,(W-x)/80,(H-y)/78);
     dot(b,x,y,.24+rnd()**4*1.05,'#badbff');
   }
   b.globalAlpha=1;
 }
 function terrain(){
   const diameter=Math.round(Math.min(2*R*(drag?.72:Math.min(2.2,pr*1.35)),drag?470:1550));
   sphere.width=sphere.height=diameter;
   const c=sphere.getContext('2d'),img=c.createImageData(diameter,diameter),pix=img.data;
   const sl=Math.sin(lat*rad),cl=Math.cos(lat*rad),off=(lon+180)/360,step=2/diameter;
   for(let j=0;j<diameter;j++){
     const y=1-(j+.5)*step,yy=1-y*y;
     for(let i=0;i<diameter;i++){
       const x=(i+.5)*step-1,zz=yy-x*x;
       if(zz<=0)continue;
       const z=Math.sqrt(zz),u=off+Math.atan2(x,z*cl-y*sl)/(2*pi);
       const v=.5-Math.asin(clamp(y*cl+z*sl,-1,1))/pi;
       const dest=(j*diameter+i)*4;
       let a=8,b=12,d=22;
       if(ready){
         const idx=(Math.min(earth.height-1,Math.floor(v*earth.height))*earth.width+Math.floor((u-Math.floor(u))*earth.width))*4;
         a=texture[idx];b=texture[idx+1];d=texture[idx+2];
       }
       const sun=Math.max(0,.36*z+.74*y-.59*x);
       const land=Math.max(0,(d-12))*(.57+sun*.88);
       const ice=(1-z)**3,air=ice*(.46+sun*.85),edge=(1-z)**8;
       const light=Math.max(0,a-8)*1.48;
       pix[dest]=2+.24*land+light*.85+air*38+edge*110;
       pix[dest+1]=11+.91*land+sun*11+light*.56+air*153+edge*96;
       pix[dest+2]=26+1.52*land+sun*24+light*.18+air*275+edge*99;
       pix[dest+3]=Math.min(255,zz*diameter*75);
     }
   }
   c.putImageData(img,0,0);dirty=false;
 }
 function project(lng,phi){
   if(flat)return [cx+scale()*(lng-lon),cy+scale()*(lat-phi),1];
   const l=(lng-lon)*rad,cp=Math.cos(phi*rad),sp=Math.sin(phi*rad);
   const front=Math.cos(l)*cp,co=Math.cos(lat*rad),si=Math.sin(lat*rad);
   return [cx+R*cp*Math.sin(l),cy-R*(sp*co-front*si),sp*si+front*co];
 }
 function region(){
   const k=scale(),gap=zoom<1.4?10:5;
   const x0=W*.09,y0=H*.068,x1=W*.91,y1=H*.86;
   ctx.save();ctx.beginPath();ctx.roundRect(x0,y0,x1-x0,y1-y0,14);ctx.clip();
   ctx.fillStyle='#0b2547';ctx.fill();
   if(ready){
     const mapWidth=k*360;
     ctx.globalAlpha=.65;
     ctx.drawImage(earth,cx-(180+lon)*k,cy-(90-lat)*k,mapWidth,mapWidth/2);
   }
   ctx.globalAlpha=1;ctx.lineWidth=1;ctx.strokeStyle='#b3ddff38';
   ctx.font='12px "Segoe UI", sans-serif';ctx.fillStyle='#b1d4ee';ctx.textAlign='center';
   ctx.textBaseline='middle';
   for(let i=0;i<=180;i+=gap){
     const [x,y]=project(i,i);
     if(x>x0&&x<x1){
       ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x,y1);ctx.stroke();
       if(x>x0+21&&x<x1-20)ctx.fillText(i+'°E',x,y1-13);
     }
     if(i<=90&&y>y0&&y<y1){
       ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();
       if(y>y0+8&&y<y1-20)ctx.fillText(i+'°N',x0+22,y-9);
     }
   }
   ctx.restore();
   ctx.beginPath();ctx.roundRect(x0,y0,x1-x0,y1-y0,14);ctx.strokeStyle='#7394c969';ctx.stroke()
 }
 function grid(){
   ctx.beginPath();
   function path(start,end,fn){
     let line=false;for(let n=start;n<=end;n+=2){
       const [x,y,z]=fn(n);
       if(z>0){if(line)ctx.lineTo(x,y);else ctx.moveTo(x,y)}
       line=z>0;
     }
   }
   for(let l=-180;l<180;l+=15)path(-90,90,n=>project(l,n));
   for(let a=-75;a<=75;a+=15)path(-180,180,n=>project(n,a));
   ctx.strokeStyle='#90cbfa26';ctx.lineWidth=.65;ctx.stroke();
 }
 // 环绕轨道为示意，圆轨道经过倾斜投影后，背面部分由地球遮挡。
 function orbit(angle,squash,scale,phase,front,bright){
   const u=Math.cos(angle),v=Math.sin(angle);
   function pos(t){
     const x=scale*R*Math.cos(t),y=scale*R*squash*Math.sin(t);
     return [cx+x*u-y*v,cy+x*v+y*u];
   }
   const from=front?0:pi;
   ctx.beginPath();
   for(let i=0;i<=180;i++){const [x,y]=pos(from+pi*i/180);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
   ctx.lineWidth=bright?1:.75;ctx.strokeStyle=bright?'#79c2ff85':'#78abf458';
   if(!bright)ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([]);
   const [x,y]=pos(from+phase);
   if(bright&&satellite.naturalWidth){
     const size=clamp(.32*R,34,92);
     ctx.save();ctx.translate(x,y);ctx.rotate(angle+(front?.7:-.65));
     halo(ctx,0,0,size*.89,'#3b9aff55','.07');
     ctx.drawImage(satellite,-size*.5,-size*.26,size,size*.52);ctx.restore()
   }else if(!bright){
     halo(ctx,x,y,12,'#5defff','.32');dot(ctx,x,y,2.4,'#d4ffff')
   }
 }
 function frame(time){
   if(!active())return;
   if(dirty&&!flat)terrain();
   ctx.clearRect(0,0,W,H);ctx.drawImage(bg,0,0,W,H);
   if(flat)region();
   else{
   const shift=zoom>1.35?0:.04*Math.sin(time/7000);
   const tracks=front=>{
     if(zoom>1.35)return;
     orbit(-.38,.37,1.37,(front?2.72:2.52)+shift,front,true);
     orbit(.71,.32,1.25,(front?.42:1.16)-shift,front,false);
     orbit(-1.10,.54,1.14,(front?2.2:.98)+shift,front,false);
   };
   const glow=ctx.createRadialGradient(cx,cy,R*.93,cx,cy,R*1.33);
   glow.addColorStop(0,'#3b9eff');glow.addColorStop(.16,'#1677ec89');glow.addColorStop(.35,'#125ccd27');glow.addColorStop(1,'#0659c600');
   dot(ctx,cx,cy,R*1.33,glow);
   tracks(false);
   ctx.drawImage(sphere,cx-R,cy-R,2*R,2*R);
   dot(ctx,cx,cy,R,null,'#8ccaff99',1);
   grid();tracks(true);
   }
   hitList=[];let current;
   for(const s of points){
     const [x,y,z]=project(s.lon,s.lat);
     if(z<.02||x<0||x>W||y<0||y>H)continue;
     if(flat&&(x<W*.09||x>W*.91||y<H*.068||y>H*.86))continue;
     const p={s,x,y};hitList.push(p);
     if(station===s){current=p;continue}
     const large=points.length<50||zoom>1.5||flat;
     if(large){halo(ctx,x,y,10,'#0cf3d9','.3')}
     dot(ctx,x,y,large?3.3:2.3,'#35f0d6','#05283e',1);
     dot(ctx,x,y,large?1.3:.85,'#eaffff');
   }
   const focus=hitList.find(p=>p.s===hover)||current;
   if(focus){
     const {x,y,s}=focus;
     const pulse=1+(reduced.matches?0:Math.sin(time*.0028));
     dot(ctx,x,y,12+pulse*4,'#60b9ff27','#ecffff80');
     dot(ctx,x,y,6,'#2175ff','white',2.4);
     const sign=x>W*.58?-1:1,yy=y<78?y+59:y-53;
     const xx=x+sign*clamp(R*.32,45,Math.min(W*.19,106));
     ctx.beginPath();ctx.moveTo(x+6*sign,y+(yy-y)*.11);ctx.lineTo(xx-12*sign,yy);ctx.lineTo(xx,yy);
     ctx.lineWidth=1.15;ctx.strokeStyle='#e1efff';ctx.stroke();
     const bw=72,bx=sign<0?xx-bw:xx;
     ctx.beginPath();ctx.roundRect(bx,yy-15,bw,30,7);ctx.fillStyle='#07234ae8';ctx.fill();ctx.strokeStyle='#75caff';ctx.stroke();
     ctx.font='600 14px "Segoe UI", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff';ctx.fillText(s.id,bx+bw/2,yy)
   }
 }
 function loop(t){
   if(!active()||flat||reduced.matches||document.hidden){anim=0;return}
   if(!drag&&t-lastTick>65){frame(t);lastTick=t}
   anim=requestAnimationFrame(loop)
 }
 function update(rebuild=false){
   dirty=dirty||rebuild;
   if(scheduled)return;
   scheduled=requestAnimationFrame(t=>{
     scheduled=0;if(!active())return;
     const box=el.getBoundingClientRect();
     if(box.width!==W||box.height!==H){
       W=box.width;H=box.height;pr=Math.min(devicePixelRatio||1,2);
       el.width=W*pr;el.height=H*pr;ctx.setTransform(pr,0,0,pr,0,0);background();dirty=true
     }
     cx=W*.50;cy=H*(flat?.465:W<575?.462:.488);R=Math.min(W*.349,H*.407)*zoom;
     frame(t);if(!anim&&!reduced.matches)anim=requestAnimationFrame(loop)
   });
 }
 function zoomTo(f){zoom=clamp(f,.72,4);update(true)}
 function recenter(s,f=zoom){lon=s.lon;lat=s.lat;zoomTo(f)}
 function reset(){lon=flat?full.lon:115;lat=flat?full.lat:28;zoomTo(1)}
 function turn(dx,dy){
   if(flat){lon=clamp(lon-dx,west,east);lat=clamp(lat+dy,south,north)}
   else {lon=((lon-dx+540)%360)-180;lat=clamp(lat+dy,-86,86)}
   update(true)
 }
 function projection(useFlat){
   flat=useFlat;hover=null;
   $('roundMap').setAttribute('aria-pressed',!flat);$('flatMap').setAttribute('aria-pressed',flat);
   reset()
 }
 $('roundMap').onclick=()=>projection(false);
 $('flatMap').onclick=()=>projection(true);
 function hit(e){
   let d=14,s=null;
   for(const p of hitList){const r=Math.hypot(p.x-e.offsetX,p.y-e.offsetY);if(r<d){s=p.s;d=r}}
   return s;
 }
 el.onpointerdown=e=>{if(e.button===0&&!drag){el.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};hover=null}};
 el.onpointermove=e=>{
   if(!drag){hover=hit(e);el.style.cursor=hover?'pointer':'grab';update();return}
   if(e.pointerId!==drag.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<4)return;
   drag.moved=true;drag.x=e.clientX;drag.y=e.clientY;
   el.style.cursor='grabbing';const step=flat?1/scale():60/R;turn(dx*step,dy*step)
 };
 el.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   const s=drag.moved?null:hit(e);drag=null;el.style.cursor='grab';if(s)choose(s.id);update(true)
 };
 el.onpointercancel=()=>{drag=null;update(true)};
 el.onpointerleave=()=>{hover=null;update()};
 el.onkeydown=e=>{
   const step=9/zoom;
   const keys={ArrowLeft:()=>turn(step,0),ArrowRight:()=>turn(-step,0),ArrowUp:()=>turn(0,step),ArrowDown:()=>turn(0,-step),'+':()=>zoomTo(zoom*1.25),'=':()=>zoomTo(zoom*1.25),'-':()=>zoomTo(zoom/1.25),Home:reset};
   if(Object.hasOwn(keys,e.key)){keys[e.key]();e.preventDefault()}
 };
 $('plus').onclick=()=>zoomTo(zoom*1.35);$('minus').onclick=()=>zoomTo(zoom/1.35);
 $('homeEarth').onclick=reset;$('centerEarth').onclick=()=>{if(station)recenter(station,2.6)};
 document.addEventListener('visibilitychange',()=>{if(active())update()});
 return {show(sites,focus){points=sites;loadEarth();if(focus&&station&&(!flat||zoom>1))recenter(station);else update()}};
})();
