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
  element(body,'h2','Data health');
  action(body,'Coverage & stale symbols',validationDialog);
  if(!localResearchMode()){
    element(body,'p','Private SQLite and supplementary imports are available in Personal only.');
    return;
  }
  const meta=screenerData.metadata;
  const imported=meta.refreshed||(meta.retrievedAt?screenerData.last_updated:null);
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
