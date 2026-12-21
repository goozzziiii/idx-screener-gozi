function researchWorkbench(page){
  const {select,block}=ResearchDesk;
  const personal=screenerData.metadata?.scope==='personal'&&location.hostname==='127.0.0.1';
  const root=block(page,'intel lab');
  const config=element(root,'article'),results=element(root,'article'),notes=element(root,'article');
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
  const mode=picker(config,'Study type',personal?{study:'Event study',trade:'Backtest',calendar:'Comparison & seasonality'}:{trade:'Synthetic backtest',calendar:'Comparison & seasonality'},personal?'study':'trade',toggle);
  const symbol=input(config,'Symbols · comma separated',all.includes(currentTicker)?currentTicker:all[0]);
  const tf=picker(config,'Timeframe',{'1d':'Daily','1w':'Weekly','1m':'Monthly'},'1d');
  const end=market.getSnapshot('IHSG')?.last_date;
  const from=input(config,'From','2000-01-01','date'),through=input(config,'Through',end,'date');
  picker(config,'Benchmark',{IHSG:'IHSG'},'IHSG');
  const setup=element(config,'section'),trade=element(config,'section');
  const scope=picker(setup,'Universe',{list:'Selected symbols',all:'Archive equities',watch:'Watchlist',
    ...Object.fromEntries(groups.map((g,i)=>['g'+i,g.mode+' · '+g.name]))},'list');
  const events={momentum:'RSI crossing 50',relativeVolume:'RVOL ≥ 2',harmonic:'Confirmed harmonic',
    chartPattern:'Confirmed pattern',breakout:'Breakout',structure:'Structure',crt:'CRT',fvg:'FVG',sweep:'Sweep',
    div_rsi:'RSI divergence',div_macd:'MACD divergence',kde:'KDE touch',fibonacci:'Fib cluster touch',
    compression:'Compression',macd:'MACD',sma:'Above SMA',stochRSI:'Stoch RSI',relativeStrength:'Relative strength'};
  presets.forEach((p,i)=>events['p'+i]='Rules · '+p.name);
  const kind=picker(setup,'Event or saved rules',events,'momentum',toggle);
  const horizon=picker(setup,'Forward sessions',Object.fromEntries([1,3,5,10,20,60].map(h=>[h,h])),'20');
  const regime=picker(setup,'IHSG · prior 20 sessions',{any:'All regimes',up:'Rising',down:'Falling'},'any');
  action(setup,'Open Rule Builder',()=>goziShell.navigate('screener'));
  element(setup,'small','Save a study-only preset in Advanced Screener. Rules use their own frames. Daily RSI and RVOL support the full archive. Other studies accept up to five symbols.');
  const template=picker(trade,'Strategy',{ma_stoch:'EMA + Stoch RSI',breakout_rvol:'Breakout RVOL',rsi_rebound:'RSI rebound'},'ma_stoch');
  const risk=input(trade,'Risk %',1,'number'),buy=input(trade,'Buy fee %',.15,'number'),sell=input(trade,'Sell fee %',.25,'number'),slip=input(trade,'Slippage bp',0,'number');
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
  element(notes,'p',personal?'Private loopback · Python + Node · IHSG calendar. No remote uploads.':'Public Demo · synthetic prices only. Historical event studies require GOZI Personal.');
  function toggle(){
    trade.hidden=mode.value!=='trade';setup.hidden=mode.value!=='study';tf.parentElement.hidden=mode.value==='calendar'||(mode.value==='study'&&kind.value.startsWith('p'));
    results.replaceChildren();element(results,'h2','Results');
    element(results,'p','Run a configuration to inspect coverage and outcomes.');
  }
  function exportResult(report){
    if(!personal)return;
    action(results,'Export local JSON',()=>{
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
        save('Daily comparison · '+list.join(', '),values,{});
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
        action(results,'Performance & validation',()=>performanceReport({options,result,ticker,tf:frame,series,code},reference));
        exportResult({values,report,options,trades:result.trades,engine:result.strategyVersion,session:end});
        save(title,values,{});
      }else{
        if(!personal||!kind.value)throw Error('Select a valid Personal study');
        const symbols=scope.value==='all'?'all':scope.value==='list'?list:scope.value==='watch'?[...pinnedTickers]:groups[+scope.value.slice(1)].members;
        const rules=kind.value.startsWith('p')?presets[+kind.value.slice(1)]?.filter:undefined;
        const request={event:rules?'builder':kind.value,rules,symbols,start:from.value,end:through.value,
          horizon:+horizon.value,frame:rules?'1d':tf.value,regime:regime.value};
        if((tf.value!=='1d'||!['momentum','relativeVolume'].includes(request.event))&&(symbols==='all'||symbols.length>5))
          throw Error('Choose up to five symbols for this study');
        const response=await fetch('/study',{method:'POST',headers:{'Content-Type':'application/json','X-Gozi-Study':'1'},body:JSON.stringify(request)});
        if(!response.ok)throw Error(response.status===409?'Another local task is active':'Check dates, historical fields, symbols and Node installation');
        const report=await response.json(),row=report.horizons[request.horizon];
        const title=kind.selectedOptions[0].text+' · '+report.frame+' · '+report.through+' · '+report.symbols+' assets';
        element(results,'h2',title);
        element(results,'p','Signal frame · '+(rules?'per saved rule':report.frame)+' · forward horizons in daily IHSG sessions · n counts eligible events');
        element(results,'p',report.analysis+' · '+report.basis+' · '+report.dataset);
        table(['Sessions','n','Mean','Median','Positive','Excess'],Object.entries(report.horizons).map(([d,r])=>[d,r.n,...[r.mean,r.median,r.positive,r.excess].map(pct)]));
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
  toggle();library();
}
