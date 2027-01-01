// Presentation only. No fetch, enrichment or scan job on display changes.
function scanViews(parent,render,groupsOnly=false){
  const {select,block,fmt}=ResearchDesk;
  const box=block(parent,'intel-bar scan-views');
  const modes={table:'Table',rank:'Leaderboard',heat:'Heatmap',hist:'Histogram',scatter:'Scatter',
    matrix:'Multi-timeframe',sector:'Sector dashboard',industry:'Industry dashboard'};
  const base={change_pct:'Change %',vol_ratio:'Snapshot RVOL',rsi14:'RSI 14',atrPct:'ATR 14 / close %',
    close:'Close',macd_hist:'MACD histogram',rel_ihsg:'Relative vs IHSG',tx_miliar:'Value · Rp bn'};
  element(box,'small','View');
  const mode=select(box,'Presentation',groupsOnly?{sector:modes.sector,industry:modes.industry}:modes,
    groupsOnly?'sector':'table',render);
  const field=select(box,'Metric X',base,'change_pct',render);
  const axis=select(box,'Metric Y',base,'vol_ratio',render);
  const value=(r,k)=>k==='atrPct'?Number.isFinite(r?.atr14)&&r.atr14>=0&&r.close>0?100*r.atr14/r.close:null:r?.[k];
  let matrixPage=0;
  function matrix(grid,rows,open){
    const size=25;
    if(matrixPage*size>=rows.length)matrixPage=0;
    const offset=matrixPage*size;
    const pages=block(grid,'intel-bar matrix-pages');
    element(pages,'strong','Page '+(rows.length?matrixPage+1:0)+' / '+Math.ceil(rows.length/size));
    const go=delta=>{matrixPage+=delta;render();grid.scrollTop=0;};
    action(pages,'Previous',()=>go(-1)).disabled=!offset;
    element(pages,'small',(rows.length?offset+1:0)+'–'+Math.min(rows.length,offset+size)+' / '+rows.length);
    action(pages,'Next',()=>go(1)).disabled=offset+size>=rows.length;
    element(pages,'small','↔ Scroll for metrics').className='scroll-note';
    element(pages,'small','Snapshot only · as-of date below each value · P provisional');
    const table=element(grid,'table'),head=element(element(table,'thead'),'tr');
    ['Symbol','Daily','Weekly','Monthly'].forEach(s=>element(head,'th',s));
    const body=element(table,'tbody');
    const benchmark=market.getSnapshot('IHSG')?.last_date;
    for(const r of rows.slice(offset,offset+size)){
      const tr=element(body,'tr');
      action(element(tr,'td'),r.ticker,()=>open(r.ticker));
      for(const tf of Intelligence.frames){
        const item=Intelligence.snapshot(r.ticker,tf);
        const safe=item&&benchmark&&item.asOf<=benchmark;
        const v=safe?value(item,field.value):null;
        const td=element(tr,'td',Number.isFinite(v)?fmt(v):'—');
        td.title=safe?item.periodLabel+(item.partial?' · provisional':'')+' · as of '+item.asOf:'Unavailable';
        if(safe){
          const date=element(td,'small',item.asOf+(item.partial?' · P':''));
          date.style.display='block';
          if(item.partial)date.style.color='var(--accent)';
          if(['change_pct','macd_hist','rel_ihsg'].includes(field.value)&&Number.isFinite(v)&&v)
            td.style.background='color-mix(in srgb,var('+(v>0?'--bull':'--bear')+') 12%,var(--bg-panel))';
        }
      }
    }
  }
  function display(grid,rows,compact,open){
    box.hidden=compact;
    field.hidden=mode.value==='table';axis.hidden=mode.value!=='scatter';
    if(compact||field.hidden)return false;
    for(const key of Object.keys(Intelligence.fields)){
      if(Object.hasOwn(base,key)||!rows.some(r=>Number.isFinite(r[key])))continue;
      if(!field.querySelector('option[value="'+key+'"]')){
        for(const picker of [field,axis])picker.add(new Option(Intelligence.fields[key],key));
      }
    }
    const valid=rows.filter(r=>Number.isFinite(value(r,field.value))).sort((a,b)=>value(b,field.value)-value(a,field.value));
    const values=valid.map(r=>value(r,field.value));
    if(mode.value==='matrix'){
      matrix(grid,rows,open);
      return true;
    }
    element(grid,'p',valid.length+' / '+rows.length+' numeric · '+field.selectedOptions[0].text);
    if(!valid.length)return true;
    if(mode.value==='rank'||mode.value==='heat'){
      const tiles=block(grid,'metric-tiles');
      valid.forEach((r,i)=>{
        const item=action(tiles,(i+1)+' · '+r.ticker+'  '+fmt(values[i]),()=>open(r.ticker));
        if(mode.value==='heat'){
          const fraction=values[0]===values.at(-1)?0:(values[i]-values.at(-1))/(values[0]-values.at(-1));
          item.style.background='color-mix(in srgb,var(--cyan) '+(8+50*fraction)+'%,var(--bg-sub))';
        }
      });
    }else if(mode.value==='hist'){
      const low=values.at(-1),high=values[0],bins=Array(low===high?1:10).fill(0);
      const width=(high-low)/bins.length;
      for(const v of values)bins[width?Math.min(9,Math.floor((v-low)/width)):0]++;
      bins.forEach((n,i)=>{
        const item=element(grid,'div',fmt(low+i*width)+' – '+fmt(low+(i+1)*width)+' · '+n);
        item.style.background='linear-gradient(90deg,var(--accent-soft) '+100*n/Math.max(...bins)+'%,transparent 0)';
        item.style.padding='7px';
      });
    }else if(mode.value==='scatter'){
      const points=valid.filter(r=>Number.isFinite(value(r,axis.value)));
      if(!points.length){element(grid,'p','No paired observations');return true;}
      const ys=points.map(r=>value(r,axis.value));
      const min=Math.min(...ys),max=Math.max(...ys);
      element(grid,'p',points.length+' pairs · Y '+axis.selectedOptions[0].text+' '+fmt(min)+' to '+fmt(max)+' · X '+fmt(values.at(-1))+' to '+fmt(values[0]));
      const canvas=element(grid,'canvas');canvas.width=760;canvas.height=380;canvas.style.width='100%';
      const ctx=canvas.getContext('2d'),coords=[];
      ctx.fillStyle='#25b9bcbb';
      points.forEach((r,i)=>{
        const x=values[0]===values.at(-1)?380:10+740*(value(r,field.value)-values.at(-1))/(values[0]-values.at(-1));
        const y=max===min?190:370-360*(ys[i]-min)/(max-min);
        coords.push({x,y,r});ctx.fillRect(x-4,y-4,8,8);
      });
      const hint=element(grid,'p','Select a point to inspect');
      canvas.onpointermove=canvas.onclick=e=>{
        const x=e.offsetX*760/canvas.clientWidth,y=e.offsetY*380/canvas.clientHeight;
        const item=coords.find(p=>Math.hypot(p.x-x,p.y-y)<9);
        if(!item)return;
        hint.textContent=item.r.ticker+' · '+fmt(value(item.r,field.value))+' / '+fmt(value(item.r,axis.value));
        if(e.type==='click')open(item.r.ticker);
      };
    }else{
      const groups=new Map();
      valid.forEach((r,i)=>{
        const name=MarketMath.classification(r.daily?.[mode.value]||r[mode.value])||'Unclassified';
        if(!groups.has(name))groups.set(name,[]);
        groups.get(name).push(values[i]);
      });
      regimeTable(grid,['Group','n','Mean','Min','Max'],[...groups].map(([name,a])=>
        [name,a.length,fmt(RegimeStudy.mean(a)),fmt(a.at(-1)),fmt(a[0])]));
    }
    return true;
  }
  return display;
}
