function researchWorkbench(page){
  const {select,block}=ResearchDesk;
  const personal=screenerData.metadata?.scope==='personal'&&location.hostname==='127.0.0.1';
  const demo=screenerData.metadata?.scope==='demo'&&!!screenerData.metadata.research;
  const root=block(page,'intel lab');
  const config=element(root,'article'),results=element(root,'article'),notes=element(root,'article');
  const jumps=element(root,'nav');
  jumps.className='study-jumps';
  jumps.setAttribute('aria-label','Study navigation');
  root.before(jumps);
  for(const [name,section] of [['Setup',config],['Results',results]]){
    section.tabIndex=-1;
    action(jumps,name,()=>{section.focus({preventScroll:true});section.scrollIntoView({block:'start'});});
  }
  const presets=(preferences.read('filters15')||[]).filter(p=>!p.signal&&p.filter?.rules?.length);
  const all=market.getSymbols().filter(s=>s!=='IHSG').sort();
  const groups=MarketDesk.groups(null);
  const field=(parent,title)=>{
    const label=element(parent,'label');element(label,'span',title);return label;
  };
  const picker=(parent,title,map,value,change=()=>{})=>select(field(parent,title),title,map,value,change);
  function input(parent,title,value,type='text'){
    const el=element(field(parent,title),'input');el.type=type;el.value=value;return el;
  }
  element(config,'h2','Research setup');
  const mode=picker(config,'Study type',personal||demo?{study:personal?'Event study':'Event study · precomputed',trade:'Backtest',calendar:'Comparison & seasonality'}:{trade:'Backtest',calendar:'Comparison & seasonality'},personal?'study':'trade',toggle);
  action(config,'Compare on chart',()=>{goziShell.navigate('chart');if(!deskNode('compare-pane').closePanel)compareChart();});
  const symbol=input(config,'Symbols · comma separated',all.includes(paneStates[activePaneIdx].ticker)?paneStates[activePaneIdx].ticker:all[0]);
  const tf=picker(config,'Timeframe',{'1d':'Daily','1w':'Weekly','1m':'Monthly'},paneStates[activePaneIdx].tf);
  const end=market.getSnapshot('IHSG')?.last_date;
  const from=input(config,'From','2000-01-01','date'),through=input(config,'Through',end,'date');
  picker(config,'Benchmark',{IHSG:'IHSG'},'IHSG');
  const setup=element(config,'section'),trade=element(config,'section');
  const scope=picker(setup,'Universe',{list:'Selected symbols',all:'Archive equities',watch:'Watchlist',
    ...Object.fromEntries(groups.map((g,i)=>['g'+i,g.mode+' · '+g.name]))},'list');
  const events={bullCRT:'Bullish CRT',fvgVolume:'FVG + RVOL ≥ 2',momentum:'RSI crossing 50',relativeVolume:'RVOL ≥ 2',harmonic:'Confirmed harmonic',
    chartPattern:'Confirmed pattern',breakout:'Breakout',structure:'Structure',crt:'CRT',fvg:'FVG',sweep:'Sweep',
    div_rsi:'RSI divergence',div_macd:'MACD divergence',kde:'KDE touch',fibonacci:'Fib cluster touch',
    compression:'Compression',macd:'MACD',sma:'Above SMA',stochRSI:'Stoch RSI',relativeStrength:'Relative strength'};
  if(!personal)for(const k of ['compression','macd','sma','stochRSI','relativeStrength'])delete events[k];
  if(personal)presets.forEach((p,i)=>events['p'+i]='Rules · '+p.name);
  const kind=picker(setup,'Event or saved rules',events,personal?'momentum':'bullCRT',toggle);
  const horizon=picker(setup,'Forward sessions',Object.fromEntries([1,3,5,10,20,60].map(h=>[h,h])),'20');
  const regime=picker(setup,'IHSG · prior 20 sessions',{any:'All regimes',up:'Rising',down:'Falling'},'any');
  action(setup,'Open Rule Builder',()=>goziShell.navigate('screener'));
  element(setup,'small',!personal?'Fixed synthetic sample · DEMO, TEST or both. Daily, weekly or monthly signals. Custom studies require Personal.':'Save a study-only preset in Advanced Screener. Rules use their own frames. Daily RSI and RVOL support the full archive. Other studies accept up to five symbols.');
  const template=picker(trade,'Strategy',{bull_crt:'Bullish CRT · 2R',ma_stoch:'EMA + Stoch RSI',breakout_rvol:'Breakout RVOL',rsi_rebound:'RSI rebound'},'ma_stoch');
  const risk=input(trade,'Risk %',1,'number'),buy=input(trade,'Buy fee %',.15,'number'),sell=input(trade,'Sell fee %',.25,'number'),slip=input(trade,'Slippage bp',0,'number');
  const costs=element(trade,'details');
  element(costs,'summary','Risk, fees & slippage');
  for(const el of [risk,buy,sell,slip])costs.append(el.parentElement);
  element(trade,'small','One symbol · next open · Rp 100M. Chronological validation is available in Performance.');
  const button=action(config,'Run research',run);button.className='primary';
  const status=element(config,'p');status.role='status';
  element(notes,'h2','Research library');
  const history=element(notes,'section');
  const controls=[mode,symbol,tf,from,through,scope,kind,horizon,regime,template,risk,buy,sell,slip];
  function library(){
    history.replaceChildren();
    for(const entry of preferences.read('research16')||[]){
      action(history,entry.title,()=>{
        controls.forEach((el,i)=>el.value=entry.values[i]);
        if(entry.symbols&&entry.symbols!=='all'){symbol.value=entry.symbols.join(',');scope.value='list';}
        if(entry.rules){
          const i=presets.findIndex(p=>JSON.stringify(p.filter)===JSON.stringify(entry.rules));
          kind.value=i<0?'':'p'+i;
        }
        toggle();status.textContent='Restored inputs · check dataset and saved rules before running';
      });
    }
  }
  function save(title,values,request){
    preferences.write('research16',[{title,values,symbols:request.symbols,rules:request.rules},
      ...(preferences.read('research16')||[])].slice(0,10));library();
  }
  element(notes,'p','Last ten runs on this device. Recheck dataset identity before comparing. Current baskets carry survivorship bias. Returns exclude execution costs in event studies.');
  element(notes,'p',personal?'Private loopback · Python + Node · IHSG calendar. No remote uploads.':!demo?'Archive · browser backtests only. No live refresh verified.':'Synthetic demo · precomputed event studies, browser backtests. No real market observations.');
  let delay;
  function scheduleComparison(){
    clearTimeout(delay);
    if(mode.value==='calendar')delay=setTimeout(()=>{
      if(root.isConnected&&!button.disabled)run();
    },350);
  }
  config.addEventListener('input',scheduleComparison);
  function toggle(){
    button.hidden=mode.value==='calendar';
    scheduleComparison();
    trade.hidden=mode.value!=='trade';setup.hidden=mode.value!=='study';tf.parentElement.hidden=mode.value==='calendar'||(mode.value==='study'&&kind.value.startsWith('p'));
    if(trade.hidden)costs.remove();else trade.prepend(costs);
    if(demo){
      const fixed=mode.value==='study';
      if(fixed){from.value=screenerData.metadata.researchStart;through.value=end;regime.value='any';}
      from.readOnly=through.readOnly=fixed;regime.parentElement.hidden=true;
    }
    results.replaceChildren();element(results,'h2',mode.value==='study'?('What followed '+kind.selectedOptions[0]?.text+'?'):mode.value==='trade'?'What did the strategy earn?':'Compare historical returns');
    element(results,'p',mode.value==='study'?'Event close → future close. Positive-return rate measures direction, without fees or simulated trades.':'Price returns only. Check assumptions before comparing runs.');
    if(mode.value==='study'&&['bullCRT','crt'].includes(kind.value))element(results,'p','CRT uses a sweep with the body inside the prior range. Bullish requires a lower sweep only. Weekly and monthly events become observable at the first close of the next period.');
    if(mode.value==='trade'&&template.value==='bull_crt')element(results,'p','Bullish CRT close → next open. Stop at sweep low, target two signal risks above close. Stop first on ambiguous bars. Hold to exit or sample end.');

    element(results,'p','Run a configuration to inspect coverage and outcomes.');
  }
  function exportResult(report){
    if(!personal&&!demo)return;
    action(results,personal?'Export local JSON':'Export synthetic JSON',()=>{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}));
      a.download='gozi-research.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    });
  }
  const pct=x=>Number.isFinite(x)?(100*x).toFixed(2)+'%':'—';
  function table(labels,rows){
    const grid=element(block(results,'market-table'),'table'),head=element(grid,'tr');
    labels.forEach(l=>element(head,'th',l));
    for(const row of rows){
      const tr=element(grid,'tr');row.forEach(v=>element(tr,'td',v??'—'));
    }
  }
  async function run(){
    const values=controls.map(el=>el.value);
    button.disabled=true;controls.forEach(el=>el.disabled=true);
    results.replaceChildren();status.textContent='Running…';
    try{
      if(!from.value||!through.value||from.value>=through.value)throw Error('Choose an ordered date range');
      const list=[...new Set(symbol.value.toUpperCase().split(',').map(s=>s.trim()).filter(Boolean))];
      if(mode.value==='calendar'){
        if(list.some(s=>!all.includes(s)&&s!=='IHSG'))throw Error('Unknown instrument');
        const reports=await compareHistory(results,list,from.value,through.value);
        exportResult({values,reports});
        const store=action(results,'Save comparison',()=>{save('Comparison · '+list.join(', '),values,{});store.disabled=true;status.textContent='Saved locally';});
        status.textContent='Comparison ready';return;
      }else if(mode.value==='trade'){
        if(list.length!==1||!all.includes(list[0]))throw Error('Choose one available equity');
        const ticker=list[0],frame=tf.value,code=SCRIPT_PRESETS[template.value];
        const options={initCapital:1e8,riskPct:risk.valueAsNumber/100,feeBuy:buy.valueAsNumber/100,feeSell:sell.valueAsNumber/100,bps:slip.valueAsNumber,mode:'next'};
        if([risk,buy,sell,slip].some(el=>!Number.isFinite(el.valueAsNumber)))throw Error('Enter risk, both fees and slippage');
        if(!(options.riskPct>0&&options.riskPct<=1))throw Error('Choose 0 < risk ≤ 100%');
        const [bars,ref]=await Promise.all([Intelligence.history(ticker),Intelligence.history('IHSG')]);
        if(!bars?.['1d']?.candles?.length||!ref?.['1d']?.candles?.length)throw Error('Symbol or IHSG history unavailable');
        const cutoff=[through.value,bars['1d'].candles.at(-1).time,end].sort()[0];
        const inside=b=>b.time>=from.value&&b.time<=cutoff;
        if(!bars[frame]?.candles?.length||!ref[frame]?.candles?.length)throw Error('No matching timeframe or IHSG history');
        const series={candles:bars[frame].candles.filter(inside),volume:bars[frame].volume.filter(inside)};
        if(series.candles.length<2)throw Error('Insufficient observations');
        const result=evaluateStrategy(series,code,options);
        const reference=ref[frame].candles.filter(inside);
        const report=PerformanceStudy.stats(result,options.initCapital,frame,reference);
        const title=ticker+' · '+template.value+' · '+frame+' · '+series.candles.at(-1).time;
        element(results,'h2',title);
        element(results,'p',series.candles.length+' bars from '+series.candles[0].time+' · IHSG '+reference.length+' bars · annualization '+({'1d':252,'1w':52,'1m':12})[frame]+' periods · '+dailySource()+' · '+result.strategyVersion+' · '+result.indicatorVersion);
        table(['Trades','Return','Drawdown','IHSG'],[[result.trades.length,...['total','worst','benchmark'].map(k=>pct(report.metrics[k]))]]);
        element(results,'p','Strategy win rate '+pct(report.metrics.winRate)+' · net of costs · expectancy Rp '+ResearchDesk.fmt(report.metrics.expectancy)+' · profit factor '+ResearchDesk.fmt(report.metrics.profitFactor));
        if(template.value==='bull_crt')element(results,'small','Confirmed bullish sweep · next open · stop at signal low · target 2R from signal close · stop first · final close if still open.');
        action(results,'Performance & validation',()=>performanceReport({options,result,ticker,tf:frame,series,code},reference));
        exportResult({values,report,options,trades:result.trades,engine:result.strategyVersion,session:end});
        save(title,values,{});
      }else{
        if(!(personal||demo)||!kind.value)throw Error('Select a valid Personal study');
        const symbols=scope.value==='all'?'all':scope.value==='list'?list:scope.value==='watch'?[...pinnedTickers]:groups[+scope.value.slice(1)].members;
        const rules=kind.value.startsWith('p')?presets[+kind.value.slice(1)]?.filter:undefined;
        const request={event:rules?'builder':kind.value,rules,symbols,start:from.value,end:through.value,
          horizon:+horizon.value,frame:rules?'1d':tf.value,regime:regime.value};
        if((tf.value!=='1d'||!['momentum','relativeVolume'].includes(request.event))&&personal&&(symbols==='all'||symbols.length>5))
          throw Error('Choose up to five symbols for this study');
        let report;
        if(demo)report=await staticStudy(request);
        else{
        const response=await fetch('/study',{method:'POST',headers:{'Content-Type':'application/json','X-Gozi-Study':'1'},body:JSON.stringify(request)});
        if(!response.ok)throw Error(response.status===409?'Another local task is active':'Check dates, historical fields, symbols and Node installation');
        report=await response.json();
        }
        const row=report.horizons[request.horizon];
        element(results,'p',row.n?row.n+' eligible events · '+pct(row.positive)+' positive forward returns before fees. This is not a trading win rate.':'No eligible events. No return estimate.');
        if(!row.ci95)element(results,'small','95% interval withheld · need ≥30 observations, ≥10 symbols and ≥10 time blocks plus valid bootstrap draws.');
        const title=kind.selectedOptions[0].text+' · '+report.frame+' · '+report.through+' · '+report.symbols+' assets';
        element(results,'h2',title);
        element(results,'p','Signal frame · '+(rules?'per saved rule':report.frame)+' · forward horizons in daily IHSG sessions · n counts eligible events');
        const identity=element(results,'p',report.analysis+' · '+report.basis+' · '+report.dataset.slice(0,12));
        identity.title=report.dataset;
        table(['Sessions','n','Mean','Median','Positive','Excess'],Object.entries(report.horizons).map(([d,r])=>[d,r.n,...[r.mean,r.median,r.positive,r.excess].map(pct)]));
        const points=Object.entries(report.horizons).filter(([,r])=>Number.isFinite(r.mean));
        if(points.length>1){
          const curve=element(results,'figure');
          element(curve,'figcaption','Mean forward return · daily sessions · samples vary');
          const bound=Math.max(...points.map(([,r])=>Math.abs(r.mean)))||1;
          const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
          svg.setAttribute('viewBox','0 0 480 130');
          const coords=points.map(([h,r],i)=>[36+i*408/(points.length-1),54-r.mean*37/bound,h,r.mean]);
          svg.innerHTML='<path d="M10 54H470" stroke="currentColor" opacity=".3"/><polyline fill="none" stroke="var(--cyan)" stroke-width="2" points="'+coords.map(([x,y])=>x+','+y).join(' ')+'"/>';
          for(const [x,y,h,v] of coords){
            for(const [text,top] of [[pct(v),y-5],[h+'d',119]]){
              const label=document.createElementNS(svg.namespaceURI,'text');
              label.setAttribute('x',x);label.setAttribute('y',top);label.setAttribute('text-anchor','middle');label.setAttribute('fill','currentColor');label.textContent=text;svg.append(label);
            }
          }
          curve.append(svg);
        }
        element(results,'h3',request.horizon+' sessions · '+row.inference);
        element(results,'p','Missing '+(row.missing||0)+' · censored '+(row.censored||0)+' · overlap '+(row.overlap||0)+' · regime exclusions '+(report.conditioning.regime_excluded||0));
        if(row.ci95)element(results,'p','Mean · 95% crossed bootstrap '+row.ci95.mean.map(pct).join(' to '));
        if(row.histogram)table(['< −10%','−10 to −5','−5 to 0','0 to 5','5 to 10','≥ 10%'],[row.histogram.counts]);
        element(results,'h3','Observations · first 200 by symbol and date');
        table(['Symbol','Event close','Through','Return','MFE','MAE'],report.observations.map(r=>[r.symbol,r.day,r.through,pct(r.simple),pct(r.mfe),pct(r.mae)]));
        exportResult({request,report});save(title,values,request);
      }
      status.textContent='Saved locally';
      if(results.isConnected)results.scrollIntoView({block:'start'});
    }catch(error){status.textContent=error.message;}
    finally{button.disabled=false;controls.forEach(el=>el.disabled=false);}
  }
  template.onchange=toggle;
  element(notes,'p','Overlapping windows excluded per symbol. Multiple tests increase false discoveries. Membership and corporate-action history may be incomplete. No predictive guarantee.');
  toggle();library();
}
