// Render the completed run without rerunning an editable strategy.
function performanceReport(run, reference){
  const {result,options,ticker,tf}=run;
  const data=PerformanceStudy.stats(result,options.initCapital,tf,reference);
  const fmt=(v,pct=false)=>Number.isFinite(v)?(v*(pct?100:1)).toLocaleString('id-ID',{maximumFractionDigits:2})+(pct?'%':''):'—';
  const panel=element(document.body,'dialog');
  panel.id='bt-report';panel.setAttribute('aria-label','Performance report');
  panel.onclose=()=>panel.remove();
  const title=element(panel,'header');
  element(title,'strong',ticker+' · '+tf.toUpperCase()+' / Performance');
  action(title,'Close',()=>panel.close());
  element(panel,'small',result.execution+' · '+fmt(options.feeBuy,true)+' buy / '+fmt(options.feeSell,true)+' sell · '+result.slippageBps+' bps · realized equity only · '+(result.openPosition?'position still open':'no open position'));
  element(panel,'p',(result.execution==='next'?'Next open · stop first on collision · skip zero volume':'Legacy · signal entry · minimum one lot · zero fee input uses defaults')+
    ' · risk '+fmt(options.riskPct,true)+' before costs · lot 100 · 98% affordability cap · '+result.candles.length+' bars · '+({'1d':252,'1w':52,'1m':12})[tf]+' periods/year');
  const method=[...panel.children].slice(1);
  function trace(label, lines){
    element(panel,'h3',label);
    const graph=element(panel,'div');
    const vals=lines.flatMap(([k])=>data.curve.map(r=>r[k])).filter(Number.isFinite);
    const lo=Math.min(0,...vals),hi=Math.max(0,...vals);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 800 90');svg.setAttribute('preserveAspectRatio','none');
    for(const [k,color] of lines){
      if(data.curve[0][k]==null)continue;
      const line=document.createElementNS(svg.namespaceURI,'polyline');
      line.setAttribute('points',data.curve.map((b,i)=>[i*800/Math.max(1,data.curve.length-1),3+84*(hi-b[k])/(hi-lo||1)].join(',')).join(' '));
      line.setAttribute('fill','none');line.setAttribute('stroke',color);line.setAttribute('stroke-width','2');svg.append(line);
    }
    graph.append(svg);
    element(graph,'small',data.curve[0].time+' → '+data.curve.at(-1).time+' · '+fmt(lo,true)+' to '+fmt(hi,true));
  }
  trace('Strategy (amber) · '+(data.metrics.benchmark==null?'IHSG unavailable':'IHSG (cyan)'),[['relative','var(--accent)'],['benchmark','var(--cyan)']]);
  const summary=[...panel.children].slice(-2);
  trace('Drawdown',[['dd','var(--bear)']]);
  const grid=element(panel,'dl');
  const labels={total:'Return',cagr:'CAGR',vol:'Annual volatility',sharpe:'Sharpe',sortino:'Sortino',calmar:'Calmar',
    worst:'Max drawdown',longest:'Underwater bars',recovery:'Recovery bars',winRate:'Wins',expectancy:'Mean P&L · Rp',
    profitFactor:'Profit factor',avgWin:'Avg win · Rp',avgLoss:'Avg loss · Rp',payoff:'Payoff',exposure:'Exposure',
    turnover:'Turnover ×',frequency:'Trades / year',mfe:'Mean MFE',mae:'Mean MAE',maxWins:'Win streak',
    maxLosses:'Loss streak',benchmark:'IHSG return',excess:'Excess (pp)'};
  for(const [k,name] of Object.entries(labels)){
    const box=element(grid,'div');
    element(box,'dt',name);
    const v=data.metrics[k];
    element(box,'dd',k==='excess'&&v!=null?fmt(v*100):fmt(v,['total','cagr','vol','worst','winRate','exposure','mfe','mae','benchmark'].includes(k)));
  }
  element(panel,'h3','Monthly & annual returns · %');
  const table=element(element(panel,'section'),'table'),head=element(table,'tr');
  const months=Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
  for(const m of ['Year',...months,'Total'])element(head,'th',m);
  for(const [year,total] of Object.entries(data.annual)){
    const row=element(table,'tr');element(row,'th',year);
    for(const v of [...months.map(m=>data.monthly[year+'-'+m]),total]){
      const cell=element(row,'td',v==null?'—':fmt(100*v));
      if(v)cell.style.background='color-mix(in srgb,var(--'+(v>0?'bull':'bear')+') '+Math.min(70,12+Math.abs(v)*400)+'%,transparent)';
    }
  }
  function histogram(title,key,edges,labels){
    element(panel,'h3',title);
    const counts=labels.map(()=>0);
    for(const trade of data.details)counts[edges.filter(x=>trade[key]>=x).length]++;
    const box=element(panel,'div');
    labels.forEach((label,i)=>{
      const bar=element(box,'div',label+' · '+counts[i]);
      bar.className='bucket';bar.style.setProperty('--share',100*counts[i]/Math.max(...counts,1)+'%');
    });
  }
  histogram('Trade returns · %','net',[-.05,0,.05,.1],['< −5','[−5, 0)','[0, 5)','[5, 10)','≥ 10']);
  histogram('Duration · bars','duration',[2,6,21],['1','2–5','6–20','21+']);
  element(panel,'p','Single instrument · zero risk-free rate · no unrealized P&L. Excursions omit exit-bar extremes. CAGR requires one year. Dashes indicate unavailable or undefined values.');
  method.push(panel.lastElementChild);
  robustnessSection(panel,run,fmt);
  const nav=element(panel,'nav');
  title.append(nav);
  const ledger=element(panel,'section');
  ledger.tabIndex=0;
  ledger.setAttribute('aria-label','Trade ledger');
  ledger.className='wide-report';
  element(ledger,'small','↔ Scroll to inspect trade details').className='scroll-note';
  const tableTrades=element(ledger,'table');
  const tradeHead=element(tableTrades,'tr');
  const body=element(tableTrades,'tbody');
  const records=result.trades.map(t=>[t.entryDate,t.exitDate,t.entry,t.exit,t.lots,
    (t.entry*t.feeBuy+t.exit*t.feeSell)*t.lots*100,t.netPnL,t.rMult,t.status]);
  let sorted=-1,direction=1;
  function drawTrades(column){
    if(column!=null){
      direction=column===sorted?-direction:1;sorted=column;
      records.sort((a,b)=>direction*(typeof a[column]==='number'?a[column]-b[column]:String(a[column]).localeCompare(String(b[column]))));
      [...tradeHead.children].forEach((th,i)=>th.setAttribute('aria-sort',i!==column?'none':direction>0?'ascending':'descending'));
    }
    body.replaceChildren();
    for(const values of records){
      const tr=element(body,'tr');
      values.forEach((value,i)=>element(tr,'td',i>=2&&i<=7?fmt(value):value));
    }
  }
  tableTrades.prepend(tradeHead);
  for(const label of ['Entry date','Exit date','Entry','Exit','Lots','Fees · Rp','Net P&L · Rp','R','Exit reason']){
    const i=tradeHead.children.length;
    action(element(tradeHead,'th'),label,()=>drawTrades(i));
  }
  drawTrades();
  if(ticker)action(ledger,'Open '+ticker+' · '+tf,()=>{
    panel.close();goziShell.navigate('chart');loadHTFChart(ticker,tf,0);
  });
  const validation=panel.querySelector('#bt-validation');
  const content=[...panel.children].filter(el=>el!==title);
  const views={All:content,Overview:[...summary,grid],Performance:content.filter(el=>
    !method.includes(el)&&!summary.includes(el)&&el!==ledger&&el!==validation),
    Trades:[ledger],Robustness:[validation],Methodology:method};
  for(const [name,items] of Object.entries(views)){
    const button=action(nav,name,()=>{
      for(const item of content)item.hidden=!items.includes(item);
      for(const tab of nav.children)tab.setAttribute('aria-pressed',tab===button);
      panel.scrollTop=0;
    });
    button.setAttribute('aria-pressed',name==='All');
  }
  panel.showModal();
}
