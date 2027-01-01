function regimeTable(parent,headers,rows){
  const table=element(ResearchDesk.block(parent,'market-table'),'table'),head=element(table,'tr');
  headers.forEach(s=>element(head,'th',s));
  for(const row of rows){
    const tr=element(table,'tr');
    row.forEach(v=>element(tr,'td',v??'—'));
  }
}
function sentimentResearch(parent,index,universe,sessions,inline=false){
  const box=element(parent,inline?'article':'details');box.id='sentiment-research';
  if(inline)element(box,'h3','Sentiment Regimes');
  else element(box,'summary','Forward research · sentiment regimes');
  const reports=new Map();
  const horizon=ResearchDesk.select(box,'Sentiment horizon',{1:'1 session',5:'5 sessions',20:'20 sessions'},'5',draw);
  const panel=element(box,'section');
  function draw(){
    panel.replaceChildren();
    if(!reports.has(horizon.value))reports.set(horizon.value,RegimeStudy.sentiment(index,universe,sessions,+horizon.value));
    const {summary,components,reference,counts}=reports.get(horizon.value);
    const pct=v=>v==null?'—':(100*v).toFixed(2)+'%',r=v=>v==null?'—':v.toFixed(3);
    if(!summary[0].n)return element(panel,'p','Insufficient eligible forward observations');
    element(panel,'p',inline?'IHSG mean forward return · earlier 70% / held-out 30% · overlapping sessions':'IHSG mean forward return · first 70% vs held-out 30%. Overlapping observations, no optimization. All = unconditional eligible dates. Excess uses current-member proxy minus IHSG.');
    regimeTable(panel,['Regime','n','Earlier','Later','Later n','Excess','Paired n'],
      summary.map(s=>[s.label,s.n,pct(s.early),pct(s.late),s.held,pct(s.excess),s.paired]));
    element(panel,'p','Pearson vs future IHSG · equal weights '+r(reference)+(inline?'':' · omit one component at a time. Descriptive only.'));
    regimeTable(panel,['Component','r','Omitted score r'],components.map(c=>[c.name,r(c.r),r(c.leaveOut)]));
    regimeTable(panel,['Consecutive sessions','Count'],counts);
  }
  if(inline)draw();
  else box.ontoggle=()=>{if(box.open&&!panel.childElementCount)draw();};
}
function rotationResearch(parent,group,window,tf){
  const box=element(parent,'section');box.className='rotation-research';
  const study=group.study;
  const horizon=ResearchDesk.select(box,'Forward bars',{1:'1 bar',5:'5 bars',20:'20 bars'},study.horizon||'5',draw);
  const panel=element(box,'section');
  const {index,series}=group.history;
  study.reports??=new Map();
  const universe=group.members.map(s=>series.get(s)||Array(index.length).fill(null));
  const pct=v=>v==null?'—':(100*v).toFixed(1)+'%';
  function draw(){
    study.horizon=horizon.value;
    if(!study.reports.has(horizon.value)){
      study.history??=MarketMath.rotation(index,series,group.members,window,index.length);
      study.scores??=tf==='1d'&&universe.length>=20?MarketMath.sentiment(index,universe).sessions:[];
      study.reports.set(horizon.value,RegimeStudy.rotation(index,universe,study.history,+horizon.value,study.scores));
    }
    const groups=study.reports.get(horizon.value);
    panel.replaceChildren();
    element(panel,'p','Current-member proxy · '+tf+' · survivorship bias. Only adjacent states count. Cells show next-state frequency. No official sector index or proprietary model.');
    regimeTable(panel,['From / To','n',...groups.map(g=>g.label)],groups.map(g=>[g.label,g.total,...g.counts.map(n=>pct(g.total?n/g.total:null))]));
    const corr=pair=>pair.r==null?'—':pair.r.toFixed(2)+' ('+pair.n+')';
    regimeTable(panel,['Quadrant','Stay','Forward n','Excess','Momentum SD','Breadth r','Mood r'],
      groups.map(g=>[g.label,pct(g.persistence),g.n,pct(g.average),g.sd?.toFixed(2),corr(g.breadth),corr(g.mood)]));
    element(panel,'small','Mean excess vs IHSG · overlapping paths · ≥80% member coverage per forward bar. Pearson needs 10 pairs. Mood uses daily basket sentiment only.');
  }
  draw();
}
