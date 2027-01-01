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
  const count=element(stats,'small','MARKET BREADTH');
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
  function show(name,row){
    chart.replaceChildren();
    const benchmark=row===domestic;
    element(chart,'small',benchmark?'IHSG · COMPOSITE INDEX':[row.name||name,row.kind,row.unit,row.source,row.last_date].filter(Boolean).join(' · '));
    const quote=element(chart,'div');
    element(quote,'h2',number(row.close));change(element(quote,'b'),row.change_pct);
    if(benchmark)element(quote,'small','H '+number(last.high)+'   L '+number(last.low));

    // Keep the session grid intact. A missing close invalidates its entire trailing window.
    const history=(row.history||[]).slice(benchmark?-(30+19):-30);
    const recent=history.map((point,i)=>{
      const closes=history.slice(Math.max(0,i-19),i+1).map(p=>p?.close);
      const ma=benchmark&&closes.length===20&&closes.every(Number.isFinite)
        ?closes.reduce((sum,v)=>sum+v,0)/20:null;
      return {date:point?.date,close:point?.close,ma};
    }).slice(-30);
    const values=recent.flatMap(p=>[p.close,p.ma]).filter(Number.isFinite);
    if(!values.length)return element(chart,'p','History unavailable');
    const legend=element(chart,'section');legend.className='trajectory-key';
    element(legend,'span',name);
    if(benchmark)element(legend,'span','MA20');
    const min=Math.min(...values),max=Math.max(...values);
    const plot=svg(chart,'svg',{viewBox:'0 0 400 170',preserveAspectRatio:'none',role:'img','aria-label':name+' close history'+(benchmark?' and MA20':'')});
    const x=i=>recent.length===1?200:5+i*390/(recent.length-1);
    const y=v=>max===min?85:155-140*(v-min)/(max-min);
    for(let h=25;h<=145;h+=40)svg(plot,'path',{d:'M0 '+h+'h400',stroke:'currentColor',opacity:.11});
    const gradient=svg(svg(plot,'defs',{}),'linearGradient',{id:'close-fill',x2:0,y2:1});
    for(const offset of [0,1])svg(gradient,'stop',{offset,'stop-color':'var(--trajectory)','stop-opacity':offset?0:.15});
    function trace(key,color){
      let points=[];
      function flush(){
        if(!points.length)return;
        if(points.length===1)svg(plot,'circle',{cx:points[0][0],cy:points[0][1],r:2,fill:color});
        else{
          if(key==='close')svg(plot,'polygon',{points:points.join(' ')+' '+points.at(-1)[0]+',170 '+points[0][0]+',170',fill:'url(#close-fill)'});
          svg(plot,'polyline',{points:points.join(' '),stroke:color,'stroke-width':key==='ma'?1.6:2.2,
            'stroke-dasharray':key==='ma'?'4 4':'none',fill:'none','vector-effect':'non-scaling-stroke','data-series':key});
        }
        points=[];
      }
      recent.forEach((p,i)=>{if(Number.isFinite(p[key]))points.push([x(i),y(p[key])]);else flush();});
      flush();
    }
    trace('close','var(--trajectory)');
    if(benchmark)trace('ma','var(--average)');
    const cursor=svg(plot,'path',{stroke:'currentColor',opacity:.4,'stroke-dasharray':'3 4'});
    const tip=element(chart,'output');tip.hidden=true;
    const dates=element(chart,'footer');
    for(const p of [recent[0],recent.at(-1)])element(dates,'small',p.date||'—');
    plot.onpointermove=e=>{
      const rect=plot.getBoundingClientRect(),px=e.clientX-rect.left;
      const i=Math.max(0,Math.min(recent.length-1,Math.round((400*px/rect.width-5)*(recent.length-1)/390)));
      const p=recent[i];
      cursor.setAttribute('d','M'+x(i)+' 0v170');
      tip.textContent=(p.date||'—')+' · '+name+' '+number(p.close)+(benchmark?' · MA20 '+number(p.ma):'');
      tip.hidden=false;
    };
    plot.onpointerleave=()=>{tip.hidden=true;cursor.removeAttribute('d');};
  }
  const mood=element(pulse,'article');mood.className='pro-mood';
  element(mood,'small','IDX SENTIMENT');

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
  const switcher=element(list,'div');switcher.className='snapshot-tabs';
  const title=element(switcher,'h3');
  const globalPanel=element(list,'section'),volumePanel=element(list,'section');
  const globalButton=action(switcher,'Global',()=>snapshot(false));
  const volumeButton=action(switcher,'High RVOL',()=>snapshot(true));
  function snapshot(volume){
    title.textContent=volume?'Relative Volume':'Global Snapshot';
    globalPanel.hidden=volume;volumePanel.hidden=!volume;
    globalButton.setAttribute('aria-pressed',!volume);
    volumeButton.setAttribute('aria-pressed',volume);
  }
  snapshot(false);
  const macro=Object.entries(data?.macro||{}).filter(([k])=>k!=='IHSG');
  if(!macro.length)element(globalPanel,'p','Macro snapshot unavailable');
  else element(globalPanel,'small','Independent sessions · archived close');
  if(domestic)macro.unshift(['IHSG',domestic]);
  if(!macro.length) element(chart,'p','Macro snapshot unavailable');
  if(macro.length) show(...(macro.find(([k])=>k==='IHSG')||macro[0]));
  table(globalPanel,['Market','Date','Close','Change'],macro.map(([name,r])=>[td=>action(td,name,()=>{show(name,r);chart.scrollIntoView({block:'nearest'});}),r.last_date,number(r.close),td=>change(td,r.change_pct)]));
  const stocks=(aligned?.eligible||[]).map(market.getSnapshot).filter(r=>r?.last_date===last?.time&&Number.isFinite(r?.change_pct));
  const volume=stocks.filter(r=>Number.isFinite(r.vol_ratio)).sort((a,b)=>b.vol_ratio-a.vol_ratio).slice(0,8);
  element(volumePanel,'small','Highest relative volume · aligned equities');
  table(volumePanel,['Symbol','Close','RVOL'],volume.map(r=>[td=>action(td,r.ticker,()=>ResearchDesk.open(r.ticker)),number(r.close),number(r.vol_ratio)+'×']));
  const links=ResearchDesk.block(root,'overview-links');
  action(links,'Heatmap',()=>goziShell.navigate('market/heatmap'));
  action(links,'Sectors',()=>goziShell.navigate('market/rotation'));
  for(const [title,key,sign] of [['Gainers','change_pct',1],['Losers','change_pct',-1],['Top value','tx_miliar',1]]){
    const rows=stocks.filter(r=>Number.isFinite(r[key])&&(key!=='change_pct'||sign*r[key]>0))
      .sort((a,b)=>sign*(b[key]-a[key])).slice(0,8);
    if(rows.length)action(links,title+' →',()=>ResearchDesk.launch({
      dailySetup:rows.map(r=>r.ticker+' '+number(r[key])+(key==='change_pct'?'%':' bn')).join(' · '),
      basket:{name:title+' · '+last.time,members:rows.map(r=>r.ticker)}
    }));
  }
  source.className='macro-source';
  MarketDesk.overview(root,grid);
}
