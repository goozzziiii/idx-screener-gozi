// Local / demo exports use the active replay prefix and aligned timestamps.
function validationDialog(){
  const meta=screenerData?.metadata||{};
  const local=document.querySelector('meta[name=gozi-local]');
  const {dialog}=editor('data-validation','Data & validation',{
    Coverage(body){
      const stocks=Object.entries(screenerData['1d'].all_data).filter(([key])=>key!=='IHSG');
      const latest=market.getSnapshot('IHSG')?.last_date;
      const behind=stocks.filter(([,row])=>row.last_date<latest);
      for(const [name,value] of [
        ['Dataset',meta.scope==='demo'?'Synthetic demonstration':meta.source==='idx_archive'?'Historical IDX':meta.scope==='public'?'Public IDX':'Personal'],
        ['Source',dailySource()],['Provider',local?.content||'Offline'],
        ['Latest IHSG',latest],[currentTicker+' · last daily',market.getSnapshot(currentTicker)?.last_date],
        ['Last successful import',meta.refreshed||(meta.retrievedAt?screenerData.last_updated:'Archive only')],
        ['Equities',stocks.length],['Behind IHSG',behind.length],
        ['Weekly unavailable',stocks.filter(([s])=>!screenerData['1w'].all_data[s]).length],
        ['Monthly unavailable',stocks.filter(([s])=>!screenerData['1m'].all_data[s]).length]
      ]){
        const row=element(body,'div');row.className='mini-row';
        element(row,'span',name);element(row,'strong',value??'Unavailable');
      }
      if(behind.length){
        const details=element(body,'details');
        element(details,'summary','Stale symbols');
        element(details,'p',behind.map(([k,r])=>k+' '+r.last_date).join(' · '));
      }
      if(local&&local.content!=='Historical validation')action(body,'Refresh local data',()=>{dialog.close();document.getElementById('refresh-local').click();});
    },
    Indicators(body){
      element(body,'p',currentTicker+' · '+activeChartTF+' · primary chart through '+currentChartData.candles.at(-1).time);
      const toggle=action(body,precisionMode?'Math · 1.4.1 (switch to legacy)':'Math · legacy (switch to 1.4.1)',()=>{
        precisionMode=!precisionMode;
        preferences.write('mathVersion',precisionMode?mathVersion:'legacy');
        clearQuick();recomputeIndicators();dialog.close();dialog.remove();
      });
      toggle.id='math-mode';
      element(body,'p','Affects primary indicators and both strategy testers. Historical screener values stay unchanged.');
      const select=element(body,'select');
      for(const id of Object.keys(classicPeriods))select.add(new Option(id.toUpperCase()+' · 1.4.1',id));
      for(const [id,[label]] of Object.entries(studySpecs))select.add(new Option(label,id));
      element(body,'p','Classic exports always use 1.4.1. SMA and EMA use 20 bars. Empty values indicate missing observations or warm-up.');
      action(body,'Export indicator CSV',async()=>{
        const id=select.value,tf=activeChartTF,ticker=currentTicker;
        const {candles,volume}=currentChartData;
        const params={...indConfig[id],volume};
        if(id==='relativeIHSG')params.benchmark=(await dataset('charts/IHSG.json'))?.[tf]?.candles||[];
        if(classicPeriods[id]){
          const m=indConfig.macd,s=indConfig.stoch;
          Object.assign(params,{period:classicPeriods[id],source:'close'});
          if(id==='rsi')params.period=indConfig.rsi.period;
          if(id==='macd')Object.assign(params,{period:m.slow,fast:m.fast,signal:m.sig});
          if(id==='stochRSI')Object.assign(params,{period:s.rsiLen,window:s.stochLen,k:s.smoothK,d:s.smoothD});
        }
        const {plots}=GoziAnalysis.indicator(id,candles,params);
        const lines=[['time',...plots.map((_,i)=>id+'_'+(i+1))],...candles.map((b,i)=>[b.time,...plots.map(a=>a[i])])];
        const a=document.createElement('a');
        a.download=[ticker,tf,id,params.period,params.source,'v141'].join('-')+'.csv';
        a.href=URL.createObjectURL(new Blob([lines.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      });
    }
  },()=>true);
}
if(document.querySelector('meta[name=gozi-local],meta[name=gozi-demo],meta[name=gozi-public]')){
  action(workspaceMenu,'Data & validation',validationDialog);
}
