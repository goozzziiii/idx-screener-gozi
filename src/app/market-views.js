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
  if(path==='market/rotation')return MarketDesk.rotation(root,data,table,svg);
  if(calendar&&!data&&!monthly)return element(root,'p','Economic calendar unavailable · no verified schedule or release history in this dataset.');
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
    element(panel,'p',data?.coverage||'No verified dividend feed in this dataset.');
    const records=(data?.events||[]).filter(e=>e.type==='dividend');
    const days=[...new Set(records.flatMap(e=>[e.cum_date,e.ex_date,e.record_date,e.payment_date]).filter(Boolean))].sort();
    const filter=choices('Event date',Object.fromEntries([['all','All event dates'],...days.map(d=>[d,d])]),render);
    const ticker=element(panel,'input');ticker.placeholder='Ticker';ticker.ariaLabel='Dividend ticker';ticker.oninput=render;
    const period=choices('Dividend window',{all:'All dates',ahead:'Upcoming',past:'History'},render);
    panel.append(filter,period);
    blockCalendar();
    function blockCalendar(){
      const box=element(panel,'div');box.className='session-line';
      for(const day of days){
        const entries=records.flatMap(e=>[['Cum',e.cum_date],['Ex',e.ex_date],['Record',e.record_date],['Pay',e.payment_date]]
          .filter(([,d])=>d===day).map(([type])=>e.ticker+' '+type));
        action(box,day+' · '+entries.join(' / '),()=>{filter.value=day;render();});
      }
      box.hidden=!days.length;
    }
    const body=element(panel,'section');
    function render(){
      body.replaceChildren();
      const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      const rows=records.filter(e=>String(e.ticker).includes(ticker.value.trim().toUpperCase())&&
        [e.cum_date,e.ex_date,e.record_date,e.payment_date].some(d=>d&&(filter.value==='all'||filter.value===d)&&
          (period.value==='all'||(period.value==='ahead'?d>=today:d<today))));
      if(!rows.length&&records.length)element(body,'p','No dated records match these filters.');
      table(body,['Ticker','Announced','Cum','Ex-date','Record','Payment','Per share','Verification','Source'],
        rows.map(e=>[e.ticker,e.announcement_date,e.cum_date,e.ex_date,e.record_date,e.payment_date,
          number(e.amount)+' '+(e.currency||''),e.verified===true?'Verified':'Unverified',
          td=>{const link=element(td,'a',e.source||'—');if(/^https:\/\//.test(e.source_url))link.href=e.source_url;}]));
    }
    render();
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
    const dates=events.map(e=>e.scheduled_at).filter(Boolean).sort();
    if(dates.length)element(info,'p',dates.length+' recorded events · '+dates[0]+' – '+dates.at(-1));
    if(!events.some(e=>Date.parse(e.scheduled_at)>Date.now()))element(root,'p','Archive only · no verified future release times.');
    const filter=key=>choices(key,{all:'All '+key,...Object.fromEntries(events.map(e=>[e[key],e[key]]))},draw);
    const dateFilter=element(root,'input');dateFilter.type='date';dateFilter.ariaLabel='Release date WIB';dateFilter.onchange=draw;
    const currency=filter('currency'),impact=filter('status'),panel=element(root,'article');
    function draw(){
      panel.replaceChildren();
      table(panel,['Date','WIB','Currency','Status','Event','Actual','Forecast','Previous'],
        events.filter(e=>(!dateFilter.value||dateFilter.value===e.date)&&[currency,impact].every(s=>s.value==='all'||e[s.ariaLabel]===s.value))
          .map(e=>[e.date,e.time_wib,e.currency,e.status,td=>{
            const details=element(td,'details');element(details,'summary',e.event);
            table(details,['Period','Actual','Forecast','Previous'],(e.history||[]).map(h=>[h.period,h.actual,h.forecast,h.previous]));
          },e.actual,e.forecast,e.previous]));
    }
    return draw();
  }
  const series=(await Intelligence.history('IHSG'))?.['1d']?.candles||[];
  if(!root.isConnected)return;
  const last=series.at(-1),previous=series.at(-2);
  const aligned=coverage?.as_of===last?.time?coverage:null;
  const domestic=last?{name:'IHSG',source:dailySource(),last_date:last.time,close:last.close,
    change_pct:previous?100*(last.close/previous.close-1):null,history:series.map(b=>({date:b.time,close:b.close}))}:null;
  root.className='market-home';
  const source=root.firstElementChild;
  const coverageNote=element(root,'p',aligned?aligned.eligible.length+' / '+aligned.universe+
    ' equities · '+aligned.excluded.length+' OHLC warnings':'Same-date breadth unavailable');

  coverageNote.className='coverage-note';
  const stats=element(root,'div');stats.className='breadth';
  for(const [key,title] of Object.entries({up:'Advancing',down:'Declining',flat:'Unchanged',above_ma20_pct:'Above MA20',above_ma50_pct:'Above MA50',bear_crt_count:'Bear CRT'})){
    const tile=element(stats,'div'),v=aligned?.breadth?.[key];
    const sample=key==='above_ma20_pct'?aligned?.breadth.ma20_count:key==='above_ma50_pct'?aligned?.breadth.ma50_count:null;
    element(tile,'small',title+(sample!=null?' · '+sample:''));element(tile,'strong',number(v)+(key.endsWith('pct')&&Number.isFinite(v)?'%':''));
  }
  const count=element(stats,'small','MARKET BREADTH · n = '+(aligned?.eligible.length??'—'));
  stats.prepend(count);
  const pulse=element(root,'div');pulse.className='pro-pulse overview-grid';
  const grid=element(root,'div');grid.className='overview-grid';
  const counts=['up','down','flat'].map(k=>aligned?.breadth[k]);
  if(counts.every(Number.isFinite)&&counts.some(Boolean)){
    const strip=element(stats,'section');strip.className='breadth-strip';
    strip.ariaLabel='Advancing, declining and unchanged';
    const total=counts.reduce((sum,n)=>sum+n,0);
    const legend=element(stats,'footer');
    element(legend,'span',number(+(100*counts[0]/total).toFixed(1))+'% Up');
    element(legend,'span',number(+(100*counts[1]/total).toFixed(1))+'% Down');
    counts.forEach((n,i)=>{
      const segment=element(strip,'span');
      segment.style.flex=n;
      segment.style.background=['var(--bull)','var(--bear)','var(--text-muted)'][i];
    });
  }
  const chart=element(pulse,'article'),list=element(grid,'article');
  function show(name,row,full=false){
    chart.replaceChildren();
    element(chart,'small',[row.name||name,row.kind,row.unit,row.source,row.last_date].filter(Boolean).join(' · '));
    const quote=element(chart,'div');
    element(quote,'h2',number(row.close));change(element(quote,'b'),row.change_pct);
    if(row===domestic)element(quote,'small','H '+number(last.high)+'   L '+number(last.low));
    const history=(row.history||[]).filter(p=>Number.isFinite(p.close));
    if(!history.length) return element(chart,'p','History unavailable');
    const recent=full?history:history.slice(-30),values=recent.map(p=>p.close);
    const min=Math.min(...values),max=Math.max(...values);
    const plot=svg(chart,'svg',{viewBox:'0 0 500 170',preserveAspectRatio:'none',role:'img','aria-label':name+' close history'});
    for(let y=40;y<=130;y+=45)svg(plot,'path',{d:'M0 '+y+'h500',stroke:'currentColor',opacity:.12,'stroke-dasharray':'4 4'});
    const points=values.map((v,i)=>[i*492/Math.max(1,values.length-1)+4,145-120*(v-min)/(max-min||1)]);
    const color=row.change_pct<0?'var(--bear)':'var(--bull)';
    const gradient=svg(svg(plot,'defs',{}),'linearGradient',{id:'close-fill',x2:0,y2:1});
    for(const offset of [0,1])svg(gradient,'stop',{offset,'stop-color':color,'stop-opacity':offset?0:.25});
    svg(plot,'polygon',{points:points.join(' ')+' 496,170 4,170',fill:'url(#close-fill)'});
    svg(plot,'polyline',{points:points.join(' '),stroke:color,'stroke-width':2,fill:'none'});
    const marker=svg(plot,'circle',{r:3.5,fill:color});
    const footer=element(chart,'small');
    function inspect(i){
      const j=i??points.length-1;
      marker.setAttribute('cx',points[j][0]);marker.setAttribute('cy',points[j][1]);
      footer.textContent=i==null?recent[0].date+'   ·   EOD · Hover to inspect   ·   '+recent.at(-1).date:recent[j].date+' · '+number(values[j]);
    }
    plot.onpointermove=e=>inspect(Math.max(0,Math.min(points.length-1,Math.round((e.clientX-plot.getBoundingClientRect().left)/plot.clientWidth*(points.length-1)))));
    plot.onpointerleave=()=>inspect(null);
    inspect(null);
    if(history.length>30){
      const toggle=action(chart,'Full history',()=>{
        const expanded=toggle.textContent==='Full history';
        show(name,row,expanded);
      });
      if(full)toggle.textContent='30 sessions';
    }
  }
  const mood=element(pulse,'article');mood.className='pro-mood';
  element(mood,'small','IDX SENTIMENT · '+(last?.time||'—'));

  pulse.append(stats);
  const state=aligned&&!aligned.excluded.includes('IHSG')&&FactorStudy.regime(series,market.getSnapshot('IHSG')?.last_date);
  const risk=ResearchDesk.block(root,'risk-strip');
  pulse.after(risk);
  element(risk,'strong','IHSG · 20D volatility');
  if(state){
    element(risk,'b',state.label+' · '+number(state.vol)+'% annualized');
    const track=element(risk,'meter');
    track.min=0;track.max=100;track.value=state.percentile;
    track.ariaLabel='Volatility percentile';
    element(risk,'small','Percentile '+number(state.percentile)+' · '+state.n+' prior windows');
    const details=element(risk,'details');
    element(details,'summary','Method');
    element(details,'p','Sample SD of 20 daily price returns × √252. Mid-percentile versus the previous 60–252 overlapping windows. Quiet ≤20, Elevated ≥80. Observed sessions only. Descriptive, no forecast.');
  }else element(risk,'small','Unavailable · requires aligned coverage and at least 81 valid closes.');
  action(risk,'Factor Lab',()=>goziShell.navigate('research/factors'));
  element(list,'h3','Global Market Snapshot');
  const macro=Object.entries(data?.macro||{}).filter(([k])=>k!=='IHSG');
  if(!macro.length)element(list,'p','Macro snapshot unavailable');
  else element(list,'small','Independent market sessions · archived observations');
  if(domestic)macro.unshift(['IHSG',domestic]);
  if(!macro.length) element(chart,'p','Macro snapshot unavailable');
  if(macro.length) show(...(macro.find(([k])=>k==='IHSG')||macro[0]));
  table(list,['Market','Date','Close','Change'],macro.map(([name,r])=>[td=>action(td,name,()=>{show(name,r);chart.scrollIntoView({block:'nearest'});}),r.last_date,number(r.close),td=>change(td,r.change_pct)]));
  const stocks=(aligned?.eligible||[]).map(market.getSnapshot).filter(r=>r?.last_date===last?.time&&Number.isFinite(r?.change_pct));
  const leaders=element(root,'div');leaders.className='market-leaders';
  const sectors=element(root,'article');sectors.className='market-sectors';
  element(sectors,'h3','Sector Performance');
  element(sectors,'small','1D · equal weight · ≥5 issues');
  const groups=DailyBrief.summary(market.getSnapshot('IHSG'),stocks,aligned?.universe).groups;
  const limit=Math.max(...groups.map(g=>Math.abs(g.mean)),.01);
  if(!groups.length)element(sectors,'p','Insufficient sector coverage');
  for(const g of groups){
    const line=element(sectors,'div');
    element(line,'span',g.name+' · '+g.n);
    const bar=element(element(line,'div'),'i');
    bar.style.width=50*Math.abs(g.mean)/limit+'%';
    bar.style[g.mean<0?'right':'left']='50%';
    bar.style.background=g.mean<0?'var(--bear)':'var(--bull)';
    change(element(line,'b'),+g.mean.toFixed(2));
  }
  for(const [title,key,label,sign] of [
    ['Top gainers','change_pct','1D',1],['Top losers','change_pct','1D',-1],
    ['Top value proxy','tx_miliar','Rp bn',1],['Unusual volume','vol_ratio','RVOL',1]
  ]){
    const panel=element(leaders,'article');element(panel,'h3',title);
    const rows=stocks.filter(r=>Number.isFinite(r[key])&&(label!=='1D'||sign*r[key]>0))
      .sort((a,b)=>sign*(b[key]-a[key])).slice(0,8);
    table(panel,['Symbol','Close',label],rows.map(r=>[td=>action(td,r.ticker,()=>ResearchDesk.open(r.ticker)),number(r.close),
      label==='1D'?td=>change(td,r[key]):number(r[key])+(key==='vol_ratio'?'×':'')]));
  }

  grid.before(leaders);
  grid.append(sectors);
  risk.after(source);
  MarketDesk.overview(root,grid);
}
