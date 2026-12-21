async function compareHistory(root,list,start,end){
  if(!list.length||list.length>10)throw Error('Choose 1–10 symbols');
  const history=async s=>(await Intelligence.history(s))?.['1d'];
  const index=(await history('IHSG')).candles.filter(b=>b.time>=start&&b.time<=end);
  if(index.length<2)throw Error('Insufficient daily sessions');
  const reports=[];
  for(const s of new Set(['IHSG',...list])){
    const bars=MarketMath.align(index,await history(s));
    reports.push({...CalendarStudy.measure(index,bars),symbol:s});
  }
  const pct=v=>v==null?'—':(100*v).toFixed(2)+'%';
  element(root,'h2','Daily comparison · '+index[0].time+' – '+index.at(-1).time);
  regimeTable(root,['Symbol','Pairs','Base 100','Relative','Volatility','Beta'],reports.map(r=>
    [r.symbol,r.n+' / '+(index.length-1),r.total==null?'—':(100*(1+r.total)).toFixed(2),pct(r.relative),pct(r.vol),r.beta?.toFixed(2)]));
  element(root,'p','Partial periods marked *. Missing paths = —. Seasonality excludes boundary months. Fewer than 10 observations is insufficient. Wilson ranges for positive frequencies assume independent observations. Serial dependence can narrow these ranges too much. No forecast.');
  for(const r of reports){
    element(root,'h3',r.symbol+' · historical returns');
    const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
    const years=Object.keys(r.years);
    const first=index[0].time.slice(0,7),last=index.at(-1).time.slice(0,7);
    const table=element(ResearchDesk.block(root,'market-table'),'table'),head=element(table,'tr');
    for(const k of ['Year',...months,'Total'])element(head,'th',k);
    for(const year of years){
      const row=element(table,'tr');element(row,'th',year);
      for(const key of [...months.map(m=>year+'-'+m),year]){
        const v=key===year?r.years[year]:r.months[key];
        const td=element(row,'td',pct(v)+(v!=null&&(last.startsWith(key)||first.startsWith(key))?'*':''));
        if(v)td.style.background='color-mix(in srgb,var(--'+(v>0?'bull':'bear')+') '+Math.min(70,12+Math.abs(v)*400)+'%,var(--bg-sub))';
      }
    }
    const box=element(root,'details');element(box,'summary',r.symbol+' · seasonality');
    regimeTable(box,['Period','n','Mean','Median','Positive','95% Wilson range','Coverage'],[...r.days,...r.monthly].map((v,i)=>
      [i<7?['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i]:months[i-7],v.n,pct(v.mean),pct(v.median),pct(v.positive),v.interval?v.interval.map(pct).join(" – "):"—",v.n<10?'Insufficient':'Descriptive']));
  }
  return reports;
}
function extremesPanel(root){
  const box=element(root,'article');box.id='annual-range';
  const button=action(box,'Calculate 52-week range',async()=>{
    button.disabled=true;
    const result=element(box,'section');
    try{
      const index=(await Intelligence.history('IHSG'))['1d'].candles;
      const stocks=market.getSymbols().filter(s=>s!=='IHSG');
      const rows=[];
      for(let i=0;i<stocks.length;i+=8){
        if(!box.isConnected)return;
        result.textContent='Loading '+i+' / '+stocks.length;
        await Promise.all(stocks.slice(i,i+8).map(async s=>{
          const range=CalendarStudy.range(index,MarketMath.align(index,(await Intelligence.history(s))?.['1d']));
          if(range)rows.push({s,sector:market.getSnapshot(s).sector||'Unclassified',...range});
        }));
      }
      result.textContent=rows.length+' / '+stocks.length+' complete on the 364-day observed IHSG grid · '+index.at(-1).time;
      const groups=[...new Set(rows.map(r=>r.sector))];
      const sector=ResearchDesk.select(result,'Range sector',{all:'All sectors',...Object.fromEntries(groups.map(g=>[g,g]))},'all',draw);
      const details=element(result,'section');
      function draw(){
        details.replaceChildren();
        const active=rows.filter(r=>sector.value==='all'||sector.value===r.sector);
        element(details,'p',active.filter(r=>r.newHigh).length+' new highs · '+active.filter(r=>r.newLow).length+' new lows');
        regimeTable(details,['Symbol','Sector','High','Low','From high %','From low %','New extreme'],
          active.sort((a,b)=>b.fromHigh-a.fromHigh).map(r=>[r.s,r.sector,r.high,r.low,(100*r.fromHigh).toFixed(2),(100*r.fromLow).toFixed(2),[r.newHigh?'High':'',r.newLow?'Low':''].join(' ')]));
      }
      draw();
    }catch{result.textContent='History unavailable';button.disabled=false;}
  });
}
