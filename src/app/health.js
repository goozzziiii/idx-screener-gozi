function localResearchMode(){
  return location.hostname==='127.0.0.1'&&screenerData?.metadata?.scope==='personal';
}
async function privateStatus(path){
  if(!localResearchMode())return null;
  const response=await fetch(path,{headers:{'X-Gozi-Health':'1'}});
  if(!response.ok)throw Error('Local store unavailable or busy');
  return response.json();
}
function marketClock(parent){
  const text=element(parent,'small');
  const local=new Intl.DateTimeFormat(undefined,{timeStyle:'medium'});
  const exchange=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',timeStyle:'medium'});
  let sessions=[],holidays=[];
  privateStatus('/calendar').then(calendar=>{
    if(!calendar)return;
    holidays=calendar.holidays;
    sessions=calendar.sessions.filter(([start])=>!holidays.includes(start.slice(0,10))).map(a=>a.map(Date.parse));
  }).catch(()=>{});
  function tick(){
    if(!text.isConnected)return;
    const now=Date.now(),day=new Date(now+7*3600000).toISOString().slice(0,10);
    const active=sessions.some(([a,b])=>a<=now&&now<b);
    const next=sessions.find(([a])=>a>now);
    const status=active?'Inside listed interval':holidays.includes(day)?'Listed holiday':
      sessions.some(([a])=>new Date(a+7*3600000).toISOString().startsWith(day))?'Outside listed intervals':'Session unverified';
    text.textContent='Local '+local.format(now)+' · Jakarta '+exchange.format(now)+' · '+status+
      (next?' · next listed start in '+Math.ceil((next[0]-now)/60000)+' min':' · no verified future start');
    setTimeout(tick,1000);
  }
  tick();
}
function dataHealth(page){
  const body=element(page,'article');
  element(body,'h2','Dataset coverage');
  const rows=market.getSymbols().filter(s=>s!=='IHSG').map(market.getSnapshot);
  const asof=market.getSnapshot('IHSG')?.last_date;
  const aligned=rows.filter(r=>asof&&r?.last_date===asof).length;
  const snapshot=snapshotFreshness(asof);
  const facts=element(body,'dl');facts.className='health-summary';
  for(const [title,value] of [['Source',dailySource()],['IHSG session',asof||'—'],['Aligned',aligned+' / '+rows.length],
    ['Stale or missing',rows.length-aligned],['Last successful import',snapshot.refreshed||'Unavailable'],['Freshness',snapshot.status]]){
    const pair=element(facts,'div');element(pair,'dt',title);
    if(title==='Freshness'&&snapshot.stale)pair.className='warning';
    element(pair,'dd',String(value));
  }
  const metaInfo=screenerData.metadata||{};
  const environment=localResearchMode()?'Personal · loopback':metaInfo.scope==='demo'?'Synthetic demonstration' :metaInfo.scope==='public'?'Public IDX · snapshot':'Archive · delivery unverified';
  element(body,'p',environment+' · '+location.hostname+' · '+(metaInfo.research?'Precomputed studies '+metaInfo.research.slice(0,12):'Dataset identity recorded per historical study'));
  if(!localResearchMode())element(body,'small','No live observations verified. Manual provider refresh unavailable here.');
  const pipeline=element(body,'section');
  if(localResearchMode()){
    pipeline.textContent='Checking pipeline…';
    function showArchive(){market.getNews().then(feed=>{
      if(body.isConnected)element(body,'p','News view · '+(feed?.articles?.length||0)+' loaded URLs including archive · archive stamp '+(feed?.last_updated||'unavailable'));
    }).catch(()=>{});}
    if(document.querySelector('meta[name=gozi-local]')?.content!=='Historical validation'){
      const refresh=action(body,'Check local news',async()=>{
        refresh.disabled=true;
        try{
          const result=await fetch('/refresh-news',{method:'POST',headers:{'X-Gozi-Refresh':'1'}});
          if(!result.ok)throw Error();
          goziShell.refreshNews();
          dataHealthReplacement();
        }catch{refresh.textContent='Retry news check';refresh.disabled=false;}
      });
      function dataHealthReplacement(){
        if(!body.isConnected)return;
        const marker=document.createElement('section');
        dataHealth(marker);
        body.replaceWith(marker.firstChild);
      }
    }
    privateStatus('/pipeline').then(report=>{
      showArchive();
      const m=report.market;
      pipeline.textContent='EOD attempt · '+(m?.at||'unknown')+' · '+(m?.status||'no record')+' '+(m?.error||'');
      element(pipeline,'p','News · '+report.enabled.length+' opted in · '+report.enabled.filter(name=>report.sources.some(s=>s.source===name&&s.error)).length+' failed on last check');
      element(pipeline,'p','News cache · '+report.count+' unique URLs · '+report.sources.length+' sources with attempts · next task unknown');
      for(const s of report.sources)element(pipeline,'p',s.source+' · attempted '+s.attempt+' · last successful check '+(s.success||'none')+' · '+(s.error||'OK'));
    }).catch(()=>pipeline.textContent='Pipeline status unavailable · reopen Settings to retry');
  }else pipeline.textContent='No Personal refresh here · live market and news sync unavailable';
  action(body,'Coverage & stale symbols',validationDialog);
  if(!localResearchMode()){
    element(body,'p','Private SQLite and supplementary imports are available in Personal only.');
    return;
  }
  const imported=snapshotFreshness().refreshed;
  element(body,'p','Source · '+dailySource()+' · live provider status unverified');
  element(body,'p','Last recorded refresh · '+(imported||'unavailable')+' · latest IHSG session '+(market.getSnapshot('IHSG')?.last_date||'unavailable'));
  const check=action(body,'Check SQLite & coverage',async()=>{
    check.disabled=true;details.textContent='Checking archive…';
    try{
      const row=await privateStatus('/health');
      details.replaceChildren();
      for(const [label,value] of Object.entries({
        'SQLite quick check':row.integrity?'OK':'Failed','Dataset':row.dataset,'Through':row.through,
        'IHSG sessions':row.sessionsCount,'Equities':row.equities,'Missing or invalid aligned closes':row.missing_or_invalid,
        'Off-calendar bars':row.off_grid,'Excluded archive candles · all frames':row.excluded,
        'Complete trailing 20 returns':row.eligible,'Research version':row.version
      }))element(details,'p',label+' · '+(value??'Unavailable'));
      element(details,'h3','Supplementary imports · observations');
      for(const [name,n] of Object.entries(row.counts))element(details,'p',name+' · '+(n||'Unavailable'));
    }catch(error){details.textContent=error.message;}
    finally{check.disabled=false;}
  });
  const details=element(body,'section');details.id='health-details';details.style.overflowWrap='anywhere';
}
