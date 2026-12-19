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
        ['Dataset',meta.scope==='demo'?'Synthetic demonstration':meta.source==='idx_archive'?'Historical IDX':'Personal'],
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
      const select=element(body,'select');
      for(const [id,[label]] of Object.entries(studySpecs))select.add(new Option(label,id));
      element(body,'p','Uses current settings. Empty values indicate missing observations or warm-up.');
      action(body,'Export indicator CSV',async()=>{
        const id=select.value,tf=activeChartTF,ticker=currentTicker;
        const {candles,volume}=currentChartData;
        const params={...indConfig[id],volume};
        if(id==='relativeIHSG')params.benchmark=(await dataset('charts/IHSG.json'))?.[tf]?.candles||[];
        const plots=computeIndicator(id,candles,params);
        const lines=[['time',...plots.map((_,i)=>id+'_'+(i+1))],...candles.map((b,i)=>[b.time,...plots.map(a=>a[i])])];
        const a=document.createElement('a');
        a.download=[ticker,tf,id,params.period,params.source,'v141'].join('-')+'.csv';
        a.href=URL.createObjectURL(new Blob([lines.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
      });
    }
  },()=>true);
}
if(document.querySelector('meta[name=gozi-local],meta[name=gozi-demo]')){
  action(workspaceMenu,'Data & validation',validationDialog);
}
