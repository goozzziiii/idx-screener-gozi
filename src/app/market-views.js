// Display published snapshots only. Projection bounds affect SVG coordinates only.
async function renderMarketView(root,path) {
  const calendar=path==='economic-calendar';
  root.textContent='Loading snapshot…';
  const dividends=path==='dividends';
  const [data,coverage,monthly]=await Promise.all([
    dividends?market.getActions():calendar?market.getCalendar():market.getMacro(),
    path==='market/overview'?market.loadCoverage():null,
    calendar?market.getObservations():null
  ]);
  if(!root.isConnected) return;
  root.replaceChildren();
  if(!data && !coverage && !monthly) return element(root,'p','Snapshot unavailable');
  element(root,'small',[data?.source||(!calendar&&!dividends?dailySource()+' · Archive':''),
    data?.last_updated && 'File timestamp '+data.last_updated].filter(Boolean).join(' · '));
  const number=v=>Number.isFinite(v)?v.toLocaleString('id-ID',{maximumFractionDigits:3}):'—';
  function change(node,v){
    node.textContent=Number.isFinite(v)?(v>0?'+':'')+number(v)+'%':'—';
    if(v) node.style.color=v>0?'var(--bull)':'var(--bear)';
  }
  function choices(label,items,update){
    const select=element(root,'select');select.ariaLabel=label;
    for(const [key,title] of Object.entries(items)) select.add(new Option(title,key));
    select.onchange=update;
    return select;
  }
  function table(parent,headers,rows){
    const wrap=element(parent,'div');wrap.className='market-table';
    const table=element(wrap,'table'),head=table.createTHead().insertRow();
    for(const label of headers) element(head,'th',label);
    const body=table.createTBody();
    for(const values of rows){
      const row=body.insertRow();
      for(const value of values){
        const td=row.insertCell();
        if(typeof value==='function') value(td);
        else td.textContent=value??'—';
      }
    }
    if(!rows.length) element(wrap,'p','No entries available');
  }
  function svg(parent,tag,attrs,text=''){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    node.textContent=text;parent.append(node);return node;
  }
  if(dividends){
    const panel=element(root,'article');
    element(panel,'h2','Dividend coverage');
    element(panel,'p',data.coverage||'Coverage not specified');
    const records=(data.events||[]).filter(e=>e.type==='dividend');
    if(records.length) table(panel,['Ticker','Announced','Ex-date','Payment','Per share','Source'],
      records.map(e=>[e.ticker,e.announcement_date,e.ex_date,e.payment_date,number(e.amount)+' '+e.currency,
        td=>{const link=element(td,'a',e.source);if(/^https:\/\//.test(e.source_url)) link.href=e.source_url;}]));
    return;
  }
  if(calendar){
    const monthlyPanel=element(root,'article');
    element(monthlyPanel,'h3','US monthly observations · Bureau of Labor Statistics');
    const series=Object.values(monthly?.series||{}).filter(s=>Number.isFinite(s.history?.[s.as_of]));
    if(!series.length) element(monthlyPanel,'p','Monthly observations unavailable.');
    else table(monthlyPanel,['Series','Period','Value','Units','Last data change (UTC)'],series.map(s=>[
      td=>{
        const link=element(td,'a',s.name);
        link.style.color='var(--accent)';
        if(s.source_url?.startsWith('https://api.bls.gov/')) link.href=s.source_url;
        if(s.revisions?.length){
          const revisions=element(td,'details');
          element(revisions,'summary','Observed revisions');
          for(const rev of s.revisions) element(revisions,'p',rev.period+' · '+number(rev.previous)+' → '+number(rev.value));
        }
      },s.as_of,number(s.history[s.as_of]),s.unit,s.updated_at?.slice(0,10)
    ]));
    if(series.length) element(monthlyPanel,'small','SA = seasonally adjusted · NSA = not seasonally adjusted · Employment is a level, not a monthly change.');
    element(root,'h3','Release schedule · Asia/Jakarta');
    const info=element(root,'details');
    element(info,'summary','Calendar coverage');
    element(info,'p',data?.coverage||'Unverified calendar excluded');
    if(data?.source==='BLS') element(info,'a','BLS subscription').href='https://www.bls.gov/schedule/subscribe.htm';
    const events=data?.source==='BLS' ? (data.events||[]).map(e=>({
      ...e,status:e.status==='upcoming' && Date.parse(e.scheduled_at)<Date.now()?'missing':e.status
    })) : [];
    if(!events.length) return element(root,'p','Verified release schedule unavailable. No forecast or release values supplied.');
    const filter=key=>choices(key,{all:'All '+key,...Object.fromEntries(events.map(e=>[e[key],e[key]]))},draw);
    const currency=filter('currency'),impact=filter('status'),panel=element(root,'article');
    function draw(){
      panel.replaceChildren();
      table(panel,['Date','WIB','Currency','Status','Event','Actual','Forecast','Previous'],
        events.filter(e=>[currency,impact].every(s=>s.value==='all'||e[s.ariaLabel]===s.value))
          .map(e=>[e.date,e.time_wib,e.currency,e.status,td=>{
            const details=element(td,'details');element(details,'summary',e.event);
            table(details,['Period','Actual','Forecast','Previous'],(e.history||[]).map(h=>[h.period,h.actual,h.forecast,h.previous]));
          },e.actual,e.forecast,e.previous]));
    }
    return draw();
  }
  if(path==='market/rotation'){
    const group=choices('Universe',{rrg:'Sectors',rrg_konglo:'Groups',rrg_theme:'Themes'},draw);
    const length=choices('Trail',{5:'5 points',10:'10 points',20:'20 points'},draw);
    const labels=choices('Labels',{on:'Show labels',off:'Hide labels'},draw);
    const quadrant=choices('Quadrant',{all:'All quadrants',LEADING:'Leading',WEAKENING:'Weakening',LAGGING:'Lagging',IMPROVING:'Improving'},draw);
    const panel=element(root,'article');
    function draw(){
      panel.replaceChildren();
      const rows=(data[group.value]||[]).filter(r=>quadrant.value==='all'||r.quadrant===quadrant.value);
      element(panel,'small','Proxy baskets · Last trail date '+(rows.map(r=>r.tail?.at(-1)?.date).filter(Boolean).sort().at(-1)||'—'));
      element(panel,'h2','Relative rotation · RS momentum ↑ / RS ratio →');
      const plot=svg(panel,'svg',{viewBox:'0 0 840 360',class:'rotation-plot'});
      const detail=element(panel,'p','Select a basket to inspect its members');
      const colors={IMPROVING:'#609dea',LEADING:'var(--bull)',LAGGING:'var(--bear)',WEAKENING:'var(--accent)'};
      Object.entries(colors).forEach(([label,fill],i)=>{
        const x=i%2*420,y=i>1?180:0;
        svg(plot,'rect',{x,y,width:420,height:180,fill,opacity:.065});
        svg(plot,'text',{x:x+12,y:y+20,fill},label);
      });
      const trails=rows.map(r=>(r.tail||[]).slice(-Number(length.value)).filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
      const extent=key=>Math.max(.01,...trails.flat().map(p=>Math.abs(p[key]-100)));
      const dx=extent('x'),dy=extent('y');
      function select(r){
        detail.textContent=[r.sector,r.quadrant,...(r.members||[])].join(' · ');
        for(const g of plot.querySelectorAll('g')) g.style.opacity=g.dataset.id===r.sector?1:.22;
      }
      rows.forEach((r,i)=>{
        const points=trails[i].map(p=>[420+315*(p.x-100)/dx,180-145*(p.y-100)/dy]);
        if(!points.length) return;
        const [x,y]=points.at(-1),fill=colors[r.quadrant]||'currentColor';
        const g=svg(plot,'g',{'data-id':r.sector});
        g.onclick=()=>select(r);
        svg(g,'title',{},[r.sector,r.rs_ratio,r.rs_momentum].join(' · '));
        svg(g,'polyline',{points:points.join(' '),fill:'none',stroke:fill,'stroke-width':1.6});
        svg(g,'circle',{cx:x,cy:y,r:5,fill});
        if(labels.value==='on') svg(g,'text',{x:x+7,y:y-5,fill:'currentColor'},r.sector);
      });
      table(panel,['Basket','Quadrant','RS ratio','RS momentum','Close','Change'],rows.map(r=>[
        td=>action(td,r.sector,()=>select(r)),r.quadrant,number(r.rs_ratio),number(r.rs_momentum),number(r.close),td=>change(td,r.change_pct)]));
    }
    return draw();
  }
  element(root,'p',coverage?'Breadth · '+coverage.as_of+' · '+coverage.eligible.length+' of '+coverage.universe+
    ' equities · '+coverage.excluded.length+' OHLC warnings · MA20 n='+coverage.breadth.ma20_count+
    ' · MA50 n='+coverage.breadth.ma50_count:'Same-date breadth unavailable');
  const stats=element(root,'div');stats.className='breadth';
  for(const [key,title] of Object.entries({up:'Advancing',down:'Declining',flat:'Unchanged',above_ma20_pct:'Above MA20',above_ma50_pct:'Above MA50',bear_crt_count:'Bear CRT'})){
    const tile=element(stats,'div'),v=coverage?.breadth?.[key];
    element(tile,'small',title);element(tile,'strong',number(v)+(key.endsWith('pct')&&Number.isFinite(v)?'%':''));
  }
  const grid=element(root,'div');grid.className='overview-grid';
  const chart=element(grid,'article'),list=element(grid,'article');
  function show(name,row){
    chart.replaceChildren();
    element(chart,'small',[row.name||name,row.kind,row.unit,row.source,row.last_date].filter(Boolean).join(' · '));
    element(chart,'h2',number(row.close));change(element(chart,'b'),row.change_pct);
    const history=(row.history||[]).filter(p=>Number.isFinite(p.close));
    if(!history.length) return element(chart,'p','History unavailable');
    const values=history.map(p=>p.close),min=Math.min(...values),max=Math.max(...values);
    const plot=svg(chart,'svg',{viewBox:'0 0 640 250',role:'img','aria-label':name+' close history'});
    for(let y=25;y<=225;y+=50) svg(plot,'path',{d:'M0 '+y+'h640',stroke:'currentColor',opacity:.1});
    const points=values.map((v,i)=>[i*636/Math.max(1,values.length-1)+2,225-200*(v-min)/(max-min||1)]);
    const color=row.change_pct<0?'var(--bear)':'var(--bull)';
    svg(plot,'polygon',{points:points.join(' ')+' 638,248 2,248',fill:color,opacity:.09});
    svg(plot,'polyline',{points:points.join(' '),stroke:color,'stroke-width':2,fill:'none'});
    element(chart,'small',history[0].date+'  —  '+history.at(-1).date);
  }
  const macro=Object.entries(data?.macro||{});
  if(!macro.length) element(chart,'p','Macro snapshot unavailable');
  if(macro.length) show(...(macro.find(([k])=>k==='IHSG')||macro[0]));
  table(list,['Market','Date','Close','Change'],macro.map(([name,r])=>[td=>action(td,name,()=>show(name,r)),r.last_date,number(r.close),td=>change(td,r.change_pct)]));
  const stocks=(coverage?.eligible||[]).map(market.getSnapshot).filter(r=>Number.isFinite(r?.change_pct));
  const volume=element(grid,'article');
  element(volume,'h3','Highest relative volume');
  table(volume,['Symbol','Close','RVOL'],stocks.filter(r=>Number.isFinite(r.vol_ratio))
    .sort((a,b)=>b.vol_ratio-a.vol_ratio).slice(0,8).map(r=>[r.ticker,number(r.close),number(r.vol_ratio)+'×']));
  for(const [title,rows] of [['Top gainers',stocks.filter(r=>r.change_pct>0).sort((a,b)=>b.change_pct-a.change_pct)],['Top losers',stocks.filter(r=>r.change_pct<0).sort((a,b)=>a.change_pct-b.change_pct)],['Sector proxies',data?.rrg||[]]]){
    const panel=element(grid,'article');element(panel,'h3',title);
    table(panel,['Symbol','Close','Change'],rows.slice(0,title==='Sector proxies'?rows.length:8).map(r=>[r.ticker||r.sector,number(r.close),td=>change(td,r.change_pct)]));
  }
}
