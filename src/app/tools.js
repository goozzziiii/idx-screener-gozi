function savePrivate(key,value){
  localStorage.setItem('gozi_v1_'+key,JSON.stringify(value));
}
function downloadLocal(name,text,type='application/json'){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function toolInput(body,name,value='',type='number'){
  const label=element(body,'label',name),input=element(label,'input');
  input.type=type;input.value=value;input.ariaLabel=name;
  if(type==='number')input.step='any';
  return input;
}
function evaluateAlerts(){
  if(!localResearchMode())return;
  const rules=preferences.read('priceAlerts')||[],log=preferences.read('priceHistory')||[];
  const benchmark=market.getSnapshot('IHSG')?.last_date;
  for(const r of rules){
    const row=market.getSnapshot(r.symbol);
    if(!r.enabled||!row?.last_date||!Number.isFinite(row.close)||row.close<=0||!benchmark||row.last_date>benchmark)continue;
    if((r.side==='above'?row.close>r.price:row.close<r.price)&&!log.some(x=>x.id===r.id&&x.day===row.last_date)){
      log.unshift({...r,day:row.last_date,close:row.close,asOf:benchmark,checked:new Date().toISOString()});
      showToast(r.symbol+' · '+r.side+' '+r.price+' · '+row.last_date+(row.last_date<benchmark?' · stale':''));
    }
  }
  preferences.write('priceHistory',log.slice(0,200));
}
function chartTools(){
  const symbol=currentTicker;
  const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:3});
  function calculator(body,mode){
    const fields={};
    const add=(k,name,v,type)=>fields[k]=toolInput(body,name,v,type);
    if(mode==='risk'){
      fields.short=ResearchDesk.select(body,'Direction',{long:'Long',short:'Short · hypothetical'},'long',()=>{});
      add('capital','Capital · Rp','');add('risk','Risk %',1);
      add('lot','Shares per lot',100);add('entry','Entry',market.getSnapshot(symbol)?.close);
      add('stop','Stop','');add('targets','Targets · comma separated','','text');
    }else if(mode==='fees'){
      add('entry','Buy price','');add('exit','Sell price','');add('shares','Shares','');
    }else{
      add('existing','Existing shares','');add('avg','Average cost incl. fees','');
      add('additional','Additional shares','');add('price','Purchase price','');
    }
    add('buy','Buy fee %',0);add('sell','Sell fee %',0);
    if(mode!=='average')add('slip','Slippage bp per side',0);
    const output=element(body,'div');
    action(body,'Calculate',()=>{
      const params=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.valueAsNumber]));
      params.buy/=100;params.sell/=100;params.slip/=10000;
      output.replaceChildren();
      try{
        let rows;
        if(mode==='risk'){
          const p=TradeMath.size({...params,risk:params.risk/100,short:fields.short.value==='short',
            targets:fields.targets.value.split(',').map(Number)},getIDXTickSize);
          rows={'Lots':p.lots,'Capital used':p.cost,'Loss at stop':p.loss,'Break-even':p.even};
          for(const t of p.targets)rows['Target '+t.exit+' · '+fmt(t.r)+' R']=t.profit;
        }else if(mode==='fees'){
          const p=TradeMath.amounts(params);
          rows={'Gross buy':p.purchase,'Gross sell':p.sale,'Net debit':p.netBuy,'Net credit':p.netSell,'Break-even':p.even,'Net P&L':p.pnl};
        }else{
          const p=TradeMath.average(params);
          rows={'Average cost':p.cost,'Additional capital':p.capital,'Break-even':p.even};
        }
        for(const [label,n] of Object.entries(rows))element(output,'p',label+' · '+fmt(n));
      }catch(e){output.textContent=e.message;}
    });
    element(body,'small','Illustration only. Verify broker fees, tick rounding and lot size. No borrowing, gap, market impact or short-sale eligibility model.');
  }
  const tabs={
    Size:body=>calculator(body,'risk'),Fees:body=>calculator(body,'fees'),Average:body=>calculator(body,'average'),
    Recent(body){
      for(const s of preferences.read('recent16')||[])action(body,s,()=>{dialog.remove();loadHTFChart(s,activeChartTF,0);});
      action(body,'Clear history',()=>{preferences.write('recent16',[]);render();});
    }
  };
  if(localResearchMode()){
    tabs.Notes=body=>{
      const notes=preferences.read('symbolNotes')||{};
      const area=element(body,'textarea');area.value=notes[symbol]?.text||'';area.ariaLabel='Symbol note';
      const status=element(body,'p',notes[symbol]?.updated||'Stored only in this browser');
      function save(){
        const updated=new Date().toISOString();
        if(area.value.trim())notes[symbol]={text:area.value,updated};else delete notes[symbol];
        try{savePrivate('symbolNotes',notes);status.textContent='Saved · '+updated;}
        catch{status.textContent='Storage unavailable · changes not saved';}
        list();
      }
      area.oninput=save;
      action(body,'Delete note',()=>{area.value='';save();});
      action(body,'Export notes',()=>downloadLocal('symbol-notes.json',JSON.stringify(notes)));
      const search=toolInput(body,'Search notes','','search'),results=element(body,'div');
      function list(){
        results.replaceChildren();
        for(const [s,item] of Object.entries(notes)){
          if((s+' '+item.text).toLowerCase().includes(search.value.toLowerCase()))
            action(results,s+' · '+item.text.slice(0,48),async()=>{dialog.remove();await loadHTFChart(s,activeChartTF,0);});
        }
      }
      search.oninput=list;list();
    };
    tabs.Alerts=body=>{
      element(body,'p','Daily closes on load or manual check. No background monitoring. Older observations are flagged.');
      const side=ResearchDesk.select(body,'Condition',{above:'Above',below:'Below'},'above',()=>{});
      const price=toolInput(body,'Threshold');
      const rules=preferences.read('priceAlerts')||[];
      const save=()=>{savePrivate('priceAlerts',rules);evaluateAlerts();render();};
      action(body,'Add alert',()=>{
        if(!(price.valueAsNumber>0))return showToast('Positive threshold required');
        rules.push({id:crypto.randomUUID(),symbol,side:side.value,price:price.valueAsNumber,enabled:true});save();
      });
      action(body,'Check now',save);
      rules.forEach((r,i)=>{
        const row=element(body,'div',r.symbol+' '+r.side+' '+r.price);
        action(row,r.enabled?'Disable':'Enable',()=>{r.enabled=!r.enabled;save();});
        action(row,'Delete',()=>{rules.splice(i,1);save();});
      });
      element(body,'h3','History · last 200 observations');
      for(const h of preferences.read('priceHistory')||[])
        element(body,'p',h.symbol+' · '+h.close+' '+h.side+' '+h.price+' · '+h.day+(h.day<h.asOf?' stale':' aligned')+' vs '+h.asOf+' · checked '+h.checked);
    };
  }
  const {dialog,render}=actionManager('chart-tools','Tools · '+symbol,tabs);
}
