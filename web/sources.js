'use strict';
const observationSource=(()=>{
  const R=Research;
  let imported=null,current=null,windowState,readId=0;
  const fmtDay=day=>iso(day).slice(2,4)+'JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'.slice((new Date(day*DAY).getUTCMonth())*3,(new Date(day*DAY).getUTCMonth()+1)*3)+iso(day).slice(-2);
  const clean=value=>String(value||'').normalize('NFKC').replace(/[^\p{L}\p{N} .·_()/-]/gu,' ').trim().slice(0,65).replace(/^[-. /]+/,'');
  const nglPage=id=>'https://geodesy.unr.edu/NGLStationPages/stations/'+id+'.sta';
  function credit(template=false){
    if(template)return {provider:'GeoPulse',product:'模拟坐标 CSV 模板',url:'',frame:'模拟框架'};
    if(imported&&['noise','wavelet','sources'].includes(route))return imported.credit;
    const demo=R.source==='教学模拟';
    return {provider:$('sourceFooter').dataset.network,product:demo?'程序生成的坐标时序':'原始及去趋势坐标产品',url:'',frame:demo?'模拟框架':'待核实'};
  }
  function annotate(container){
    const c=credit(),node=document.createElement('div');
    node.className='gp-attribution';
    const title=document.createElement('strong');title.textContent='数据来源';
    const description=document.createElement('span');
    description.textContent=[c.provider,c.product,c.frame].join(' · ');
    const copy=document.createElement('button');copy.type='button';copy.textContent='复制来源';
    const citation=[c.provider,c.product,c.frame,c.url,c.url?'Blewitt et al. (2018)':''].filter(Boolean).join(' · ');
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(citation);toast('已复制数据来源')}
      catch{modal('数据来源','<textarea id="creditText" readonly rows="5" style="width:100%"></textarea>');$('creditText').value=citation;$('creditText').select()}
    };
    node.append(title,description,copy);
    if(c.url){
      const link=document.createElement('a');link.href=c.url;link.target='_blank';link.rel='noopener';link.textContent='测站资料 ↗';node.append(link);
    }
    container.after(node);
  }
  function parse(text,frame,declared=''){
    const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
    const ngl=/^site\s+YYMMMDD\s+yyyy\.yyyy\s+__MJD/.test(lines[0]);
    const cols=lines[0].split(',').map(s=>s.trim());
    const valid=cols.slice(0,4).join(',');
    if(ngl&&lines[0].split(/\s+/).slice(6,13).join(' ')!=='reflon _e0(m) __east(m) ____n0(m) _north(m) u0(m) ____up(m)')throw Error('该文件缺少 tenv3 坐标字段。');
    if(!ngl&&!['date,N_mm,E_mm,U_mm','日期,N (mm),E (mm),U (mm)'].includes(valid))throw Error('表头或单位不符。请用 NGL tenv3 或本页的毫米模板。');
    const creditIndex=cols.indexOf('data_provider');
    let id,meridian,csvCredit;
    const data=[],seen=new Set();
    const number=v=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)?Number(v):NaN;
    for(let i=1;i<lines.length;i++){
      const line=lines[i].trim();if(!line)continue;
      const fail=msg=>{throw Error('第 '+(i+1)+' 行 · '+msg)};
      const cells=ngl?line.split(/\s+/):line.split(',').map(s=>s.trim());
      let day,n,e,u;
      if(ngl){
        if(cells.length!==23||!/^[A-Za-z0-9]{4}$/.test(cells[0]))fail('需要单站 23 列 tenv3 格式');
        id??=cells[0];if(id!==cells[0])fail('检测到多个站号');
        const v=cells.map(number);
        day=v[3]-40587;
        if(!Number.isInteger(day)||day<0||day>47846||fmtDay(day)!==cells[1].toUpperCase())fail('MJD 与日期不一致');
        meridian??=v[6];if(meridian!==v[6]||!Number.isFinite(meridian))fail('参考经线改变，请先分段检查');
        n=(v[9]+v[10])*1000;e=(v[7]+v[8])*1000;u=(v[11]+v[12])*1000;
      }else{
        if(cells.length!==cols.length)fail('列数与表头不一致');
        day=Date.parse(cells[0]+'T00:00:00Z')/DAY;
        if(!Number.isInteger(day)||day<0||day>47846||iso(day)!==cells[0])fail('日期应为 YYYY-MM-DD');
        [n,e,u]=cells.slice(1,4).map(number);
        if(creditIndex>=4){
          const value=clean(cells[creditIndex]);
          if(csvCredit!=null&&csvCredit!==value)fail('数据来源不同，请拆分文件');
          csvCredit=value;
        }
      }
      if(![n,e,u].every(v=>Number.isFinite(v)&&Math.abs(v)<2e10))fail('位移缺失、非数值或超出范围');
      if(seen.has(day))fail('日期重复 '+iso(day));
      seen.add(day);data.push([day,n,e,u]);
      if(data.length>20000)fail('单次最多 20,000 条记录');
    }
    if(data.length<30)throw Error('至少需要 30 个有效日。');
    data.sort((a,b)=>a[0]-b[0]);
    const base=data[0].slice();
    for(const r of data)for(let j=1;j<=3;j++)r[j]=Number((r[j]-base[j]).toFixed(6));
    const name=clean(declared)||csvCredit;
    const info=ngl?{provider:'Nevada Geodetic Laboratory (UNR)',product:id+' tenv3 日坐标',url:nglPage(id),frame}:
      {provider:name?'用户标注 · '+name:'用户导入 · 来源待补充',product:'CSV 毫米坐标',url:'',frame};
    return {id:id||'CSV',data,frame,origin:ngl?'NGL tenv3':'CSV',label:'本地导入',credit:info};
  }
  function source(){
    const key=imported||station;
    if(key!==current){
      current=key;const data=imported?.data||rows;
      windowState={first:data[0][0],last:data.at(-1)[0],d:0};
    }
    return imported||{data:rows,id:station.id,frame:R.source==='教学模拟'?'模拟框架':'待核实',origin:'内置',label:R.source};
  }
  function updateBanner(){
    const show=!!imported&&['noise','wavelet','sources'].includes(route);
    document.body.classList.toggle('using-file',show);
    $('sourceFooter').textContent='数据来源　'+credit().provider;
    $('fileTitle').textContent=show?imported.id+' · '+imported.origin+' · '+imported.frame:'';
  }
  function replaceFile(value){
    imported=value;current=null;
    for(const id of ['noise','wavelet'])$(id).replaceChildren();
    updateBanner();renderSources();
  }
  function mount(id,body,draw){
    const s=source(),el=$(id);
    el.innerHTML=body;
    el.querySelector('.dataSource').textContent=s.label+' · '+s.id;
    annotate(el.querySelector('.rx-title + p'));
    const controls=el.querySelector('.rx-controls');
    controls.insertAdjacentHTML('afterbegin',R.axis(id+'Axis')+'<label>起始日期<input type="date" id="'+id+'From"></label><label>结束日期<input type="date" id="'+id+'To"></label>');
    controls.insertAdjacentHTML('beforeend','<button type="button" id="'+id+'Reset">全时段</button><a href="#sources">切换数据源</a>');
    const coverage=document.createElement('p');coverage.className='nf-coverage';controls.after(coverage);
    const start=$(id+'From'),end=$(id+'To'),axis=$(id+'Axis');
    axis.value=windowState.d;
    for(const e of [start,end]){e.min=iso(s.data[0][0]);e.max=iso(s.data.at(-1)[0])}
    start.value=iso(windowState.first);end.value=iso(windowState.last);
    const refresh=()=>{
      const first=start.valueAsNumber/DAY,last=end.valueAsNumber/DAY,d=+axis.value;
      if(!Number.isFinite(first+last)||first>last||first<s.data[0][0]||last>s.data.at(-1)[0]){
        coverage.textContent='请在文件日期范围内选择有效起止日期，也可以点击「全时段」。';
        draw(s,d,[],[]);return;
      }
      windowState={first,last,d};
      const part=s.data.filter(r=>r[0]>=first&&r[0]<=last);
      const span=last-first+1,n=part.length;
      let prev=first-1,gap=0;
      for(const row of part){gap=Math.max(gap,row[0]-prev-1);prev=row[0]}
      gap=Math.max(gap,last-prev);
      coverage.textContent='有效观测 '+fmt(n)+' / '+fmt(span)+' 天　覆盖率 '+(100*n/span).toFixed(1)+'%　最长连续缺测 '+gap+' 天'+(gap>=30?'　·　有长缺口，请检查测站日志。':'');
      draw({...s,coverage:[iso(first),iso(last),span,gap]},d,part.map(r=>r[0]),part.map(r=>r[d+1]));
    };
    controls.onchange=refresh;
    $(id+'Reset').onclick=()=>{start.value=start.min;end.value=end.max;refresh()};
    refresh();
  }
  window.renderSources=()=>{
    const box=$('sources'),s=source();
    const ngl=site=>'https://geodesy.unr.edu/gps_timeseries/IGS20/tenv3/IGS20/'+site+'.tenv3';
    box.innerHTML='<article class="panel rx-card"><div class="rx-title"><h1>单站日坐标接入</h1><span class="dataSource">'+s.label+'</span></div>'+
      '<p>导入数据仅用于「噪声与速度」和「小波去噪」，两个页面共用时段和分量。原测站网络保持不变。</p>'+
      '<div class="nf-input"><div><strong>当前使用 '+s.id+' · '+s.origin+'</strong><p>'+iso(s.data[0][0])+' 至 '+iso(s.data.at(-1)[0])+'　'+fmt(s.data.length)+' 个观测日 · '+s.frame+'</p>'+
      '<a href="#noise">噪声与速度</a>　<a href="#wavelet">小波去噪</a></div><button id="clearFile" '+(!imported?'hidden':'')+'>清除文件，恢复站网数据</button></div>'+
      '<div class="rx-controls"><label>文件的参考框架<select id="srcFrame"><option>未确认</option><option>IGS20</option><option>IGS14</option><option>ITRF2020</option><option>板块固定</option><option>其他</option></select></label>'+
      '<label>本机文件<input id="srcFile" type="file" accept=".tenv3,.txt,.csv"></label><label>CSV 来源（机构或数据集）<input id="srcProvider" maxlength="65" placeholder="例如 EPN，tenv3 自动标注"></label><button class="primary" id="srcRead">读取并检查</button><button id="srcTemplate">下载 CSV 模板</button></div>'+
      '<p id="srcStatus" role="status">文件只在浏览器内存中处理，刷新即清除。一次读取一座站，最多 20,000 日或 8 MB。</p>'+
      '<details class="rx-notes"><summary>格式、单位和质量检查</summary><p>CSV 表头为 date,N_mm,E_mm,U_mm，日期用 YYYY-MM-DD。可用时序页导出的原始序列，不要使用已去趋势数据估计站速度。空值、重复日期或站号混杂将停止导入。按日期排序，缺测日不补零。</p>'+
      '<p>NGL 原始 tenv3 文件以 MJD 定日并核对日期。坐标的整数米和小数米相加，再转为毫米。两类文件均以首个有效日为零点。这里不使用文件中的精度、相关系数和天线高。框架由你根据下载页指定，不做框架转换。请另行核实换机、震后和跳变记录。</p></details></article>'+
      '<section class="nf-library"><h2>从哪里获得数据？</h2><div>'+
      '<article class="panel"><b>可直接导入</b><h3>内华达大学 · NGL</h3><p>下载 IGS20 框架下的原始日坐标，保存为 .tenv3，选择 IGS20 后读取。文件由外站提供。</p>'+
      ['BJFS','SHAO'].map(id=>'<a href="'+ngl(id)+'" target="_blank" rel="noopener">'+id+' 日坐标</a>　<a href="https://geodesy.unr.edu/NGLStationPages/stations/'+id+'.sta" target="_blank" rel="noopener">测站说明</a><br>').join('')+
      '<a href="https://geodesy.unr.edu/gps_timeseries/readmes/README_tenv3.txt" target="_blank" rel="noopener">官方列定义</a></article>'+
      '<article class="panel"><b>先转换格式</b><h3>欧洲永久站网 · EPN</h3><p>查找位置时间序列。确认框架和单位，转换为逐日北、东、垂向的毫米 CSV。请勿直接把地心 XYZ 当成局地位移。</p><a href="https://epncb.oma.be/_productsservices/" target="_blank" rel="noopener">EPN 产品目录</a></article>'+
      '<article class="panel"><b>需先定位解算</b><h3>IGS 与 NASA CDDIS</h3><p>RINEX 是接收机观测。结合精密轨道、钟差等产品解算成坐标后再导入。发布研究时保留数据版本、获取日期和引用要求。</p><a href="https://igs.org/data-products-overview/" target="_blank" rel="noopener">IGS 数据产品</a>　<a href="https://www.earthdata.nasa.gov/centers/cddis" target="_blank" rel="noopener">CDDIS</a></article></div></section>';
    annotate(box.querySelector('.nf-input'));
    box.querySelector('.nf-library').insertAdjacentHTML('beforeend','<aside class="gp-cite"><h3>论文中如何引用数据？</h3><p>记录数据机构、测站、坐标框架、产品版本、下载日期和观测时段。模拟坐标与人工脉冲应明确写为 GeoPulse 生成。CSV 来源由文件或用户提供，缺失时标为待补充。tenv3 按格式标注 NGL，请核对原始文件和站点记录。</p><p>NGL 日坐标来自内华达大学里诺分校 Nevada Geodetic Laboratory。处理方法请引用 <a target="_blank" rel="noopener" href="https://doi.org/10.1029/2018EO104623">Blewitt 等（2018）</a>，并根据站点说明另引原始观测提供方。上方机构链接仅供查找数据，本站不会自动下载外站观测。</p></aside>');
    $('srcTemplate').onclick=()=>saveCsv('GeoPulse_example',['date','N_mm','E_mm','U_mm'],Array.from({length:1100},(_,i)=>[iso(18262+i),.01*i+Math.sin(i*.73)+Math.sin(i*.03),Math.cos(i*.31),Math.sin(i*.57)]));
    $('clearFile').onclick=()=>{readId++;replaceFile(null)};
    $('srcRead').onclick=async()=>{
      const file=$('srcFile').files[0],frame=$('srcFrame').value,output=$('srcStatus'),ticket=++readId;
      try{
        if(!file||file.size>8388608)throw Error('请选择大小不超过 8 MB 的坐标文件。');
        const text=await file.text();if(ticket!==readId||!output.isConnected||route!=='sources')return;
        replaceFile(parse(text,frame,$('srcProvider').value));
        $('srcStatus').textContent='已载入并按日期排序，所有位移均已归零到首日。';
      }catch(e){output.textContent=e.message+' 原数据未更换。'}
    };
  };
  return {source,mount,parse,updateBanner,credit};
})();
