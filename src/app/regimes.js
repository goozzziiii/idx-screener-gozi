function regimeTable(parent,headers,rows){
  const table=element(ResearchDesk.block(parent,'market-table'),'table'),head=element(table,'tr');
  headers.forEach(s=>element(head,'th',s));
  for(const row of rows){
    const tr=element(table,'tr');
    row.forEach(v=>element(tr,'td',v??'—'));
  }
}
function sentimentResearch(parent,index,universe,sessions){
  const box=element(parent,'details');box.id='sentiment-research';
  element(box,'summary','Forward research · sentiment regimes');
  const horizon=ResearchDesk.select(box,'Sentiment horizon',{1:'1 session',5:'5 sessions',20:'20 sessions'},'5',draw);
  const panel=element(box,'section');
  function draw(){
    panel.replaceChildren();
    const {summary,components,reference,counts}=RegimeStudy.sentiment(index,universe,sessions,+horizon.value);
    const pct=v=>v==null?'—':(100*v).toFixed(2)+'%',r=v=>v==null?'—':v.toFixed(3);
    if(!summary[0].n)return element(panel,'p','Insufficient eligible forward observations');
    element(panel,'p','IHSG mean forward return · first 70% vs held-out 30%. Overlapping observations, no optimization. All = unconditional eligible dates. Excess uses current-member proxy minus IHSG.');
    regimeTable(panel,['Regime','n','Earlier','Later','Later n','Excess','Paired n'],
      summary.map(s=>[s.label,s.n,pct(s.early),pct(s.late),s.held,pct(s.excess),s.paired]));
    element(panel,'p','Pearson vs future IHSG · equal weights '+r(reference)+' · omit one component at a time. Descriptive only.');
    regimeTable(panel,['Component','r','Omitted score r'],components.map(c=>[c.name,r(c.r),r(c.leaveOut)]));
    regimeTable(panel,['Consecutive sessions','Count'],counts);
  }
  box.ontoggle=()=>{if(box.open&&!panel.childElementCount)draw();};
}
