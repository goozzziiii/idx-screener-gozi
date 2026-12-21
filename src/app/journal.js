function tradingJournal(page){
  if(!localResearchMode())return;
  const root=ResearchDesk.block(page,'intel'),input=element(root,'article'),ledger=element(root,'article');
  element(input,'h2','Journal Lite · closed purchases');
  element(input,'p','Personal browser storage only. Long trades, rupiah, manual fees. Back up before clearing site data.');
  const fields=ResearchDesk.block(input,'intel-bar');
  const date=toolInput(fields,'Exit date','','date'),ticker=toolInput(fields,'Symbol',currentTicker,'text');
  const entry=toolInput(fields,'Entry'),exit=toolInput(fields,'Exit'),qty=toolInput(fields,'Lots',1),lot=toolInput(fields,'Shares per lot',100);
  const buy=toolInput(fields,'Buy fee %',0),sell=toolInput(fields,'Sell fee %',0);
  const tag=toolInput(fields,'Strategy tag','','text'),note=toolInput(fields,'Trade note','','text');
  const bar=ResearchDesk.block(input,'intel-bar'),status=element(input,'p');
  status.role='status';
  let rows;
  try{
    const probe='gozi-storage-check-'+crypto.randomUUID();
    localStorage.setItem(probe,'1');localStorage.removeItem(probe);
    rows=JSON.parse(localStorage.getItem('gozi_v1_journalLite')??'[]').map(JournalLite.validate);
  }catch{
    status.textContent='Cannot safely open this journal. Check browser storage permissions, free space and saved records. No entries overwritten.';
    return;
  }
  function commit(next){
    savePrivate('journalLite',next);rows=next;draw();status.textContent='Saved in this browser';
  }
  action(bar,'Record trade',()=>{
    try{
      if(![qty,lot].every(f=>Number.isSafeInteger(f.valueAsNumber)&&f.valueAsNumber>0))throw Error('Positive whole lots and lot size required');
      const row=JournalLite.validate({date:date.value,symbol:ticker.value.trim().toUpperCase(),
        entry:entry.value,exit:exit.value,shares:qty.valueAsNumber*lot.valueAsNumber,
        buyPct:buy.value,sellPct:sell.value,strategy:tag.value,note:note.value});
      commit([row,...rows]);entry.value=exit.value=note.value='';
    }catch(e){status.textContent=e.message;}
  }).className='primary';
  action(bar,'Export journal CSV',()=>downloadLocal('journal.csv',JournalLite.csv(rows),'text/csv'));
  const file=toolInput(bar,'Import CSV','','file');file.accept='.csv';
  file.onchange=async()=>{
    try{
      const chosen=file.files[0];
      if(!chosen||chosen.size>1e6)throw Error('Choose a CSV smaller than 1 MB');
      const batch=JournalLite.parse(await chosen.text());
      if(confirm('Append '+batch.length+' trades? Reimporting duplicates them.'))commit([...batch,...rows]);
    }catch(e){status.textContent=e.message;}
    finally{file.value='';}
  };
  function draw(){
    ledger.replaceChildren();
    const stats=PerformanceStudy.closed(rows),fmt=ResearchDesk.fmt;
    element(ledger,'h3',rows.length+' trades · net Rp '+fmt(rows.reduce((s,t)=>s+t.netPnL,0)));
    element(ledger,'p','Wins '+(stats.winRate==null?'—':fmt(stats.winRate*100)+'%')+' · expectancy Rp '+fmt(stats.expectancy)+' · profit factor '+fmt(stats.profitFactor));
    const table=element(ResearchDesk.block(ledger,'market-table'),'table'),head=element(table,'tr');
    for(const name of ['Exit date','Symbol','Entry','Exit','Shares','Net Rp','Strategy','Note',''])element(head,'th',name);
    rows.forEach((row,i)=>{
      const tr=element(table,'tr');
      for(const key of ['date','symbol','entry','exit','shares','netPnL','strategy','note'])element(tr,'td',fmt(row[key]));
      action(element(tr,'td'),'Delete',()=>{if(confirm('Delete this trade?'))commit(rows.filter((_,j)=>i!==j));});
    });
  }
  draw();
}
