// UI state is local to this origin. No chart mutations until an explicit open.
const ResearchDesk=(()=>{
  const api=Intelligence,fmt=v=>Number.isFinite(v)?v.toLocaleString('id-ID',{maximumFractionDigits:3}):v==null||v===''?'—':String(v);
  const rule=(key,value,op='>=',tf='1d')=>({tf,key,op,value:String(value)});
  const stamp=r=>!r?'Unavailable':r.periodLabel===r.asOf?'As of '+r.asOf:r.periodLabel+(r.partial?' · provisional':'')+' · as of '+r.asOf;
  const ranks=new Map();
  const presets={
    'Top quartile + positive excess':[rule('marketRank',75),rule('excess',0,'>')],
    Oversold:[rule('rsi',30,'<')],Momentum:[rule('rsi',55)],'Abnormal volume':[rule('rvol',2)],
    'Confirmed breakouts':[rule('stage','CONFIRMED','is')],
    Harmonics:[rule('score',60)],'Confirmed harmonics':[rule('score',60),rule('state','CONFIRMED','is')],'PRZ proximity':[rule('distance',2),rule('state','FORMING','is')],
    Reversals:[rule('kind','Reversal','is')],Compression:[rule('compression',1,'=')],
    'Relative strength':[rule('rel_ihsg',0,'>')],'Sector leadership':[rule('sectorRank',80)],'Low beta':[rule('beta',1,'<')]
  };
  function select(parent,title,choices,value,onchange){
    const el=element(parent,'select');el.ariaLabel=title;el.title=title;
    for(const [id,label] of Object.entries(choices))el.add(new Option(label,id,false,id===value));
    el.onchange=()=>onchange(el.value);return el;
  }
  function input(parent,title,value,update){
    const el=element(parent,'input');el.placeholder=title;el.ariaLabel=title;el.value=value;
    el.oninput=()=>update(el.value);return el;
  }
  function block(parent,cls){const el=element(parent,'div');el.className=cls;return el;}
  function open(symbol){goziShell.navigate('chart');loadHTFChart(symbol,'1d',activePaneIdx);}
  function spark(parent,values){
    if(values.length<2)return;
    const min=Math.min(...values),max=Math.max(...values);
    const points=values.map((n,i)=>[i*300/(values.length-1),82-76*(n-min)/(max-min||1)]).join(' ');
    block(parent,'mini-trend').innerHTML=`<svg viewBox="0 0 300 88"><polyline fill="none" stroke="var(--cyan)" stroke-width="2" points="${points}"/></svg>`;
  }
  let request,instance;
  function launch(options){
    request=options;
    if(goziShell.route==='screener'){
      const previous=deskNode('intelligence'),parent=previous.parentElement;
      previous.remove();mount(parent);parent.prepend(deskNode('intelligence'));parent.scrollTop=0;
    }else goziShell.navigate('screener');
  }
  function mount(page){
    if(instance&&!request)return instance.move(page);
    instance?.root.remove();
    let compact=page===sidebar;
    const root=block(page,'intel');root.id='intelligence';
    const state={tf:'1d',columns:['close','change_pct','vol_ratio','tx_miliar','sector'],filter:{join:'AND',rules:[]},
      inspector:innerWidth>850,...preferences.read('intel15')};
    const save=()=>preferences.write('intel15',state);
    const custom=preferences.read('filters15')||[];
    let basket=request?.basket,selected=currentTicker,records=[],offset=0,sort='change_pct',order=-1,job=0;
    if(request?.preset||basket){state.signal='';state.preset=request?.preset||'';}
    if(request?.preset)state.filter={join:'AND',rules:structuredClone(presets[request.preset])};
    if(request?.watch)state.watch=true;
    if(request?.symbols)state.symbols=true;
    if(basket)state.filter={join:'AND',rules:[]};
    if(request?.factor)state.tf='1d';
    if(request?.dailySetup){
      state.tf='1d';
      element(root,'small',basket.name+' · '+request.dailySetup+' · Overview order before table sorting');
    }
    request=null;
    const top=block(root,'intel-bar');
    const title=element(top,'strong');
    const buttons={},panels={};
    for(const [id,label] of Object.entries({symbols:'Symbols',watch:'Watchlist',builder:'Filter Builder',inspector:'Inspector'})){
      buttons[id]=action(top,label,()=>{
        const key=compact?'compact'+id:id;
        state[key]=!state[key];
        if(compact&&state[key])state[id==='builder'?'compactinspector':'compactbuilder']=false;
        layout();save();
      });
    }
    action(top,'Maximize ↗',()=>goziShell.navigate('screener')).id='maximize-scan';
    action(top,'×',toggleScreenerDrawer).id='close-scan';
    action(top,'Chart + scan',()=>{
      goziShell.navigate('chart');
      if(sidebar.classList.contains('hidden'))toggleScreenerDrawer();
      switchScreenerTab('screener');
    }).id='dock-scan';
    const layoutBox=block(root,'intel-layout');
    const left=block(layoutBox,'intel-side');
    for(const id of ['symbols','watch'])panels[id]=element(left,'article');
    const center=block(layoutBox,'intel-center');
    panels.builder=element(left,'article');
    const tablePanel=element(center,'article');
    panels.inspector=element(layoutBox,'article');
    function move(host){
      compact=host===sidebar;
      if(compact)selected=paneStates[activePaneIdx].ticker;
      host.append(root);
      MarketDesk.populate(membership,groups);
      for(const c of fields.querySelectorAll('input'))c.checked=columnsForMode().includes(c.dataset.column);
      root.classList.toggle('compact-scan',compact);
      title.textContent=compact?'Compact Screener':'Advanced Screener';
      buttons.symbols.hidden=buttons.watch.hidden=compact;
      buttons.inspector.textContent=compact?'Summary':'Inspector';
      layout();render();
    }
    function layout(){
      if(compact&&state.compactinspector)state.compactbuilder=false;
      for(const id in panels){
        const on=compact?['builder','inspector'].includes(id)&&state['compact'+id]:state[id];
        panels[id].hidden=!on;buttons[id].setAttribute('aria-pressed',!!on);
      }
      left.hidden=compact?!state.compactbuilder:panels.symbols.hidden&&panels.watch.hidden&&panels.builder.hidden;
      if(!panels.inspector.hidden)inspect(selected);
    }
    for(const [id,panel] of [['left',left],['preview',panels.inspector]]){
      panel.classList.add('intel-rail');
      panel.style.width=(state[id+'Width']|| (id==='left'?354:302))+'px';
      panel.onpointerup=()=>{if(!compact&&innerWidth>900){state[id+'Width']=panel.offsetWidth;save();}};
    }
    function refreshPin(pin){
      const s=pin.dataset.symbol,pinned=pinnedTickers.includes(s);
      pin.textContent=pinned?'★':'☆';pin.ariaLabel='Pin '+s;
      pin.setAttribute('aria-pressed',String(pinned));
    }
    function instrumentRow(list,s){
      const info=market.getSnapshot(s);
      const row=block(list,'instrument-row');
      const button=action(row,s,()=>{
        choose(s);
        if(innerWidth<901)panels.inspector.scrollIntoView({block:'start'});
      });
      button.title=[info.company_name,info.sector,info.last_date].filter(Boolean).join(' · ');
      const change=element(row,'b',Number.isFinite(info.change_pct)?fmt(info.change_pct)+'%':'—');
      if(info.last_date!==market.getSnapshot('IHSG')?.last_date){
        change.textContent+=' · stale';change.title=info.last_date||'No date';
      }else if(info.change_pct)change.style.color=info.change_pct>0?'var(--bull)':'var(--bear)';
      element(row,'small',info.company_name||info.sector||info.last_date||'—');
      const pin=action(row,'',e=>{
        togglePinTicker(e,s);
      });
      pin.dataset.symbol=s;refreshPin(pin);
    }
    function watchRows(){
      const watch=panels.watch;
      watch.replaceChildren();
      element(watch,'h3','Watchlist');
      select(watch,'Active list',lists.items.map(l=>l.name),String(lists.index),i=>{chooseList(+i);symbols();});
      const members=pinnedTickers.filter(s=>market.getSnapshot(s));
      action(watch,'Screen list',()=>{basket={name:lists.items[lists.index].name,members,watch:true};run();}).disabled=!members.length;
      for(const s of members)instrumentRow(watch,s);
      if(!members.length)element(watch,'small','Pin symbols with ☆');
    }
    function symbols(){
      const all=panels.symbols,watch=panels.watch;
      all.replaceChildren();watch.replaceChildren();
      element(all,'h3','Symbols Explorer');
      const search=input(all,'Find symbol','',draw);
      const list=block(all,'symbol-set');
      function draw(){
        list.replaceChildren();
        const matches=market.getSymbols().sort().filter(s=>{
          const r=market.getSnapshot(s);
          return [s,r?.company_name,r?.sector].join(' ').toUpperCase().includes(search.value.trim().toUpperCase());
        });
        let count=0;
        function more(){
          for(const s of matches.slice(count,count+60))instrumentRow(list,s);
          count+=60;
          if(count<matches.length){
            const next=action(list,'More symbols',()=>{next.remove();more();});
          }
        }
        more();
      }
      draw();watchRows();
    }
    async function inspect(s){
      selected=s;
      const panel=panels.inspector;
      panel.replaceChildren();
      element(panel,'h2',s);
      const info=market.getSnapshot(s);
      element(panel,'small',[info?.company_name,info?.sector,info?.industry].filter(Boolean).join(' · '));
      action(panel,'Open chart ↗',()=>{goziShell.navigate('chart');loadHTFChart(s,state.tf,activePaneIdx);});
      discoveryLinks(panel,info);
      const view=block(panel,'preview');
      const data=await api.history(s);
      if(!view.isConnected)return;
      if(!data)return element(view,'p','History unavailable');
      if(!compact)spark(view,data['1d'].candles.slice(-100).map(b=>b.close));
      for(const tf of api.frames){
        const r=api.snapshot(s,tf);
        if(!r)continue;
        element(view,'p',tf.toUpperCase()+' · '+stamp(r)+' · '+fmt(r.close)+'  '+fmt(r.change_pct)+'%');
      }
      try{
        const base=await api.enrich(s,'1d',['rsi','rvol','relativeIHSG','harmonic','shape','kde','fib']);
        const matched=records.find(r=>r.ticker===s);
        const m={...base,...matched?.daily};
        const active=base.harmonics?.find(e=>['FORMING','PRZ_REACHED','CONFIRMED'].includes(e.state));
        if(active&&!matched?.reason)Object.assign(m,active);
        if(matched)element(view,'small',matched.reason);
        const dl=element(view,'dl');
        for(const key of ['rsi','rvol','relativeIHSG','structure','harmonic','direction','state','score','confirmed','low','high','distance','tp1','tp2','tp3','shape','stage','kde','fib','per','pbv']){
          element(dl,'dt',api.fields[key]||key.toUpperCase());element(dl,'dd',key==='pbv'&&info.pbvReview?'— · verify source':fmt(m[key]??info[key]));
        }
      }catch{element(view,'p','Analysis unavailable for this series');}
      if(!view.isConnected)return;
      const membership=MarketDesk.groups(await market.getMacro()).filter(g=>!['sector','industry'].includes(g.mode)&&g.members.includes(s));
      if(membership.length)element(view,'p','Baskets · '+membership.map(MarketDesk.groupLabel).join(' · '));
      const news=await market.getNews();
      for(const n of NewsDesk.classify(news?.articles||[],[info]).filter(n=>n.symbols.includes(s)).slice(0,3)){
        const link=element(view,'a',n.title);
        link.href=n.url;link.target='_blank';link.rel='noopener noreferrer';
        element(view,'small','Archive · '+n.source+' · '+(n.day||'Time unverified'));
      }
    }
    const bar=block(tablePanel,'intel-bar scan-tools');
    const frame=select(bar,'Results timeframe',{'1d':'1D','1w':'1W','1m':'1M'},state.tf,v=>{
      const old=state.tf;state.tf=v;
      for(const r of api.leaves(state.filter))if(r.tf===old&&!rankKeys.has(r.key))r.tf=v;
      builder();run();
    });
    const rankKeys=new Set(['marketRank','sectorRank','excess','sectorExcess']);
    const classic={crt:'CRT',div:'Divergence',smc:'SMC / ICT',vol:'Volume',trend:'Patterns & MA',hedge:'Low beta'};
    const signals=new Map();
    for(const [key,name] of Object.entries(classic)){
      for(const p of SECTION_CONFIG[key].pills)signals.set(key+'/'+p.id,name+' · '+p.label);
    }
    const find=input(bar,'Find preset','',()=>options(find.value));
    const preset=select(bar,'Preset',{},'',key=>{
      const saved=key.startsWith('@')?custom[+key.slice(1)]:null;
      state.signal=saved?.signal||(signals.has(key)?key:'');
      state.preset=key;
      if(saved){frame.value=state.tf=saved.tf||'1d';state.filter=structuredClone(saved.filter);}
      else state.filter={join:'AND',rules:(presets[key]||[]).map(r=>({...r,tf:rankKeys.has(r.key)?'1d':state.tf}))};
      builder();run();
    });
    function options(query=''){
      preset.replaceChildren(new Option('All setups',''));
      const add=(id,label)=>{
        if(label.toLowerCase().includes(query.toLowerCase()))preset.add(new Option(label,id,false,id===state.preset));
      };
      custom.forEach((p,i)=>add('@'+i,'★ '+p.name));
      for(const name in presets)add(name,name);
      for(const [key,label] of signals)add(key,label);
    }
    options();
    const universe=select(bar,'Universe',{all:'All equities',watch:'Active watchlist'},'all',()=>run());
    const membership=select(bar,'Sector or theme',{all:'All baskets'},'all',()=>run());
    const groups=new Map();
    action(bar,'Save preset',()=>{
      const name=prompt('Preset name')?.trim();
      if(!name)return;
      try{api.validate(state.filter);}catch(e){return showToast(e.message);}
      const prior=custom.findIndex(p=>p.name===name);
      custom[prior<0?custom.length:prior]={name,filter:structuredClone(state.filter),tf:state.tf,signal:state.signal};
      preferences.write('filters15',custom);options();
    });
    const horizon=select(bar,'Daily relative ranking window',{5:'1W',21:'1M',63:'3M',126:'6M',YTD:'YTD'},state.horizon||'21',v=>{state.horizon=v;run();});
    const search=input(bar,'Ticker or sector','',()=>{offset=0;render();});
    const historical=element(bar,'label','Include stale ');
    const check=element(historical,'input');check.type='checkbox';check.onchange=()=>run();
    let pending;
    function queueScan(){
      clearTimeout(pending);
      pending=setTimeout(()=>{if(root.isConnected)run();},300);
    }
    panels.builder.addEventListener('input',e=>{if(e.target.closest('.rule-group'))queueScan();});
    panels.builder.addEventListener('click',e=>{if(e.target.closest('button'))queueScan();});
    const cancel=action(bar,'Cancel',()=>{job++;status.textContent='Cancelled';cancel.hidden=true;});
    const columns=element(tablePanel,'details');
    element(columns,'summary','Columns');
    const fields=block(columns,'field-picks');
    state.compactColumns??=['close','change_pct','vol_ratio'];
    const columnsForMode=()=>compact?state.compactColumns:state.columns;
    for(const [key,label] of Object.entries(api.fields)){
      const l=element(fields,'label'),c=element(l,'input');c.type='checkbox';c.dataset.column=key;c.checked=columnsForMode().includes(key);
      l.append(' '+label);
      c.onchange=()=>{
        const current=columnsForMode();
        state[compact?'compactColumns':'columns']=c.checked?[...current,key]:current.filter(k=>k!==key);
        run();
      };
    }
    const chips=block(tablePanel,'intel-bar criteria'),status=element(tablePanel,'p');
    status.role='status';
    const scopeNote=element(tablePanel,'small');
    bar.prepend(search,frame);
    const settings=element(tablePanel,'details');
    element(settings,'summary','Scope & settings');
    settings.append(universe,membership,horizon,historical);
    const tools=block(tablePanel,'intel-bar scan-options');
    tools.append(columns,settings);
    const factors=action(tools,'Factor Lab',()=>FactorLab.fromScreen(entries().map(row=>row.ticker)));
    factors.className='open-factors';factors.title='Compare complete daily price paths against IHSG';
    element(columns,'small',' GOZI-TA-1.4.1 · archived fields');
    let shown=[];
    const display=scanViews(tablePanel,render);
    const grid=block(tablePanel,'market-table scan-grid'),pager=block(tablePanel,'intel-bar');

    grid.tabIndex=0;
    grid.setAttribute('role','region');
    grid.setAttribute('aria-label','Screener results');
    function builder(){
      const panel=panels.builder;panel.replaceChildren();
      const title=block(panel,'intel-bar');
      element(title,'h3','Filter Builder');
      if(screenerData.metadata?.scope==='personal')action(title,'Export study rules',()=>{
        try{
          const group=api.validate(state.filter);
          const rules=api.leaves(group);
          if(!rules.length)throw Error('Add a historical rule first');
          const historic='close volume compression structure kde fib shape kind stage breakout harmonic direction state score confirmed low high distance tp1 tp2 tp3'.split(' ');
          if(rules.some(r=>!historic.includes(r.key)&&!Object.hasOwn(api.studies,r.key)))
            throw Error('Snapshot fields cannot be replayed. Select historical studies.');
          const file=new Blob([JSON.stringify(group)],{type:'application/json'});
          const link=document.createElement('a');
          link.href=URL.createObjectURL(file);link.download='gozi-rules.json';link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),1000);
          showToast('Rules only · universe and snapshot filters excluded');
        }catch(error){showToast(error.message);}
      });
      const query=input(title,'Search filter library','',library);
      const choices=block(panel,'field-picks');
      function library(){
        choices.replaceChildren();
        for(const [k,v] of Object.entries(api.fields).filter(([k,v])=>(k+' '+v).toLowerCase().includes(query.value.toLowerCase())).slice(0,10))
          action(choices,'+ '+v,()=>{state.filter.rules.push(make(k));builder();});
      }
      function make(k){return rule(k,'',api.text.includes(k)?'is':'>=',rankKeys.has(k)?'1d':state.tf);}
      library();
      function group(parent,g,depth){
        const box=block(parent,'rule-group');
        select(box,'Match',{AND:'All · AND',OR:'Any · OR'},g.join,v=>g.join=v);
        action(box,'+ Rule',()=>{g.rules.push(make('close'));builder();});
        if(depth<2)action(box,'+ Group',()=>{g.rules.push({join:'OR',rules:[make('close')]});builder();});
        g.rules.forEach((r,i)=>{
          const row=block(box,'intel-bar');
          if(!r.rules)row.classList.add('rule-inputs');
          if(r.rules)group(row,r,depth+1);
          else{
            select(row,'Frame',{'1d':'Daily','1w':'Weekly','1m':'Monthly'},r.tf,v=>r.tf=v);
            const field=select(row,'Field',api.fields,r.key,v=>{Object.assign(r,make(v),{tf:r.tf});builder();});
            const sections=new Map();
            for(const opt of [...field.options]){
              const k=opt.value;
              const category=/vol_ratio|volume|tx_miliar|rvol/.test(k)?'Volume':
                /score|pattern|crt|sweep|harmonic|fvg|distance|^state$|^kind$/.test(k)?'Pattern':
                /sector|industry|cap_t/.test(k)?'Market context':
                /rel_|beta|rank/i.test(k)?'Relative strength':
                /^(roe|roa|der|pbv|per|eps|profit|revenue|div_yield)/.test(k)?'Financials':'Technical';
              if(!sections.has(category)){
                const group=element(field,'optgroup');group.label=category;sections.set(category,group);
              }
              sections.get(category).append(opt);
            }
            field.value=r.key;
            const ops=api.text.includes(r.key)?['is','contains']:api.operators.filter(o=>!o.startsWith('cross')||Object.hasOwn(api.studies,r.key)||['close','volume','compression'].includes(r.key));
            select(row,'Operator',Object.fromEntries(ops.map(v=>[v,v])),r.op,v=>r.op=v);
            input(row,'Value or low,high',r.value,v=>r.value=v);
          }
          action(row,'×',()=>{g.rules.splice(i,1);builder();}).ariaLabel='Remove condition';
        });
      }
      group(panel,state.filter,0);
      element(panel,'small','Latest matching event · 250 bars · harmonic states FORMING, PRZ_REACHED, CONFIRMED, EXPIRED, INVALIDATED. Cross compares consecutive bars to a fixed threshold.');
    }
    function entries(){
      return records.filter(r=>(r.ticker+' '+(r.sector||'')).toUpperCase().includes(search.value.toUpperCase()))
        .sort((a,b)=>{
          const x=a[sort],y=b[sort];
          return (x==null||y==null?Number(x==null)-Number(y==null):order*(typeof x==='number'?x-y:String(x).localeCompare(String(y))))||a.ticker.localeCompare(b.ticker);
        });
    }
    function choose(symbol){
      if(compact){

        const pane=activePaneIdx;
        return loadHTFChart(symbol,paneStates[pane].tf,pane);
      }else{
        state.inspector=true;selected=symbol;
      }
      layout();save();render();
    }
    function render(){
      const rows=entries(),primary=['close','change_pct','vol_ratio'];
      factors.disabled=!rows.length;
      const keys=['ticker',...new Set([...primary.filter(k=>columnsForMode().includes(k)),...(compact?state.compactColumns||[]:state.columns),...(compact?[]:shown)])];
      if(!compact)keys.push('asOf',...(state.tf==='1d'?[]:['periodLabel','partial']));
      grid.replaceChildren();pager.replaceChildren();
      if(display(grid,rows,compact,choose))return;
      const table=element(grid,'table'),head=element(element(table,'thead'),'tr'),body=element(table,'tbody');
      for(const key of keys){
        const th=element(head,'th');
        if(key===sort)th.setAttribute('aria-sort',order===1?'ascending':'descending');
        action(th,(({vol_ratio:'RVOL',change_pct:'Chg %',periodLabel:'Period',partial:'Provisional'})[key]||api.fields[key]|| (key==='ticker'?'Symbol':'As of'))+(sort===key?(order===1?' ↑':' ↓'):''),()=>{
          order=sort===key?-order:-1;sort=key;offset=0;render();
          grid.querySelector('[aria-sort] button')?.focus({preventScroll:true});
        });
      }
      for(const r of rows.slice(offset,offset+25)){
        const tr=element(body,'tr');
        tr.onclick=()=>choose(r.ticker);
        if(selected===r.ticker)tr.className='selected';
        for(const k of keys){
          const td=element(tr,'td');
          if(k==='ticker')action(td,r.ticker,()=>{});
          else td.textContent=fmt(r[k]);
          if(k==='change_pct')td.style.color=r[k]>0?'var(--bull)':r[k]<0?'var(--bear)':'';
        }
      }
      action(pager,'‹',()=>{offset-=25;render();}).disabled=!offset;
      element(pager,'small',(rows.length?offset+1:0)+'–'+Math.min(offset+25,rows.length)+' / '+rows.length);
      action(pager,'›',()=>{offset+=25;render();}).disabled=offset+25>=rows.length;
      if(screenerData.metadata?.scope==='personal')action(pager,'Export CSV',()=>{
        const cell=v=>'"'+String(v??'').replace(/^[=+@-]/,m=>typeof v==='number'?m:"'"+m).replaceAll('"','""')+'"';
        const csv=[keys,...rows.map(r=>keys.map(k=>r[k]))].map(r=>r.map(cell).join(',')).join('\r\n');
        const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='gozi-screen.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      });
    }
    async function run(){
      const group=structuredClone(state.filter),include=check.checked;
      clearTimeout(pending);
      try{api.validate(group);}catch(e){
        job++;cancel.hidden=true;records=[];offset=0;chips.replaceChildren();
        status.textContent=e.message;render();return;
      }
      const id=++job,output=[],rules=api.leaves(group);
      if(!state.columns.includes(sort)&&!rules.some(r=>r.key===sort)&&!['ticker','asOf','periodLabel','partial'].includes(sort)){
        sort='ticker';order=1;
      }
      const tf=state.tf;
      const required=[...new Set([...state.columns,...state.compactColumns])];
      const keys={[tf]:new Set(required),'1d':new Set(tf==='1d'?required:required.filter(k=>rankKeys.has(k)))};
      const signal=state.signal;
      const members=membership.value==='all'?null:groups.get(membership.value);
      chips.replaceChildren();
      if(signal)action(chips,signals.get(signal)+' ×',()=>{state.signal='';state.preset='';options();run();});
      if(members)action(chips,members.name+' ×',()=>{membership.value='all';run();});
      if(universe.value==='watch')action(chips,'Watchlist ×',()=>{universe.value='all';run();});
      if(basket)action(chips,basket.name+' ×',()=>{basket=null;run();});
      for(const r of rules){
        (keys[r.tf]??=new Set()).add(r.key);
        action(chips,[r.tf,api.fields[r.key],r.op,r.value,'×'].join(' '),()=>{
          function prune(g){
            for(const child of g.rules)if(child.rules)prune(child);
            g.rules=g.rules.filter(c=>c!==r&&(!c.rules||c.rules.length));
          }
          prune(group);state.filter=group;state.preset='';options();builder();run();
        });
      }
      const scores=rules.filter(r=>r.key==='score');
      scopeNote.textContent=scores.length?'Any matching harmonic in 250 bars, including invalidated and expired events unless filtered by state. Showing the latest match. Geometric conformity only. Filter by state for lifecycle research, never an entry signal.':'';
      shown=rules.filter(r=>r.tf===tf||rankKeys.has(r.key)).map(r=>r.key);
      if(scores.some(r=>r.tf===tf))shown.push('harmonic','state');
      save();records=[];render();cancel.hidden=false;
      const symbols=market.getSymbols().filter(s=>s!=='IHSG'&&(!basket||basket.members.includes(s))&&(!members||members.members.includes(s))&&(universe.value!=='watch'||pinnedTickers.includes(s)));
      let stale=0,missing=0,unknown=0;
      const live=()=>id===job&&root.isConnected;
      const fresh=Object.fromEntries(api.frames.map(tf=>[tf,api.snapshot('IHSG',tf)?.last_date]));
      const extra=k=>Object.hasOwn(api.studies,k)||'compression volume structure kde fib shape kind stage breakout harmonic direction state score confirmed low high distance tp1 tp2 tp3'.split(' ').includes(k);
      const window=horizon.value;
      let ranking;
      if([...keys['1d']].some(k=>['marketRank','sectorRank','excess','sectorExcess'].includes(k))){
        const cacheKey=window+'/'+fresh['1d'];
        const index=(await api.history('IHSG'))?.['1d'].candles||[];
        if(!live())return;
        const period=MarketMath.rankWindow(index,window);
        if(!period||period.end.time!==fresh['1d']){
          cancel.hidden=true;status.textContent='Rank unavailable · check the IHSG history or choose a shorter window.';return;
        }
        if(!ranks.has(cacheKey)){
          const all=market.getSymbols().filter(s=>s!=='IHSG'&&market.getSnapshot(s).last_date===fresh['1d']);
          const series=new Map();
          for(let i=0;i<all.length;i+=8){
            if(!live())return;
            status.textContent='Ranking '+i+' / '+all.length;
            await Promise.all(all.slice(i,i+8).map(async s=>{
              const bars=(await api.history(s))?.['1d'].candles;
              if(bars?.length)series.set(s,MarketMath.endpoints(bars,period));
            }));
          }
          if(!live())return;
          ranking=MarketMath.performanceRanks(index,all.map(market.getSnapshot),series,window);
          if(series.size===all.length)ranks.set(cacheKey,ranking);
        }
        ranking=ranking||ranks.get(cacheKey);
        scopeNote.textContent+=' Daily mid-percentile · '+ranking.size+' equities · '+period.start.time+' → '+period.end.time+
          ' · Matching endpoints only, gaps between them allowed. Excess = return minus IHSG in pp. Sector ranks need two peers including the ticker.';
      }
      async function process(s){
        const rows={};
        for(const tf in keys){
          const row=rows[tf]=api.snapshot(s,tf);
          if(!row?.last_date||!fresh[tf]){missing++;return;}
          if(row.asOf>fresh['1d']){missing++;return;}
          if(tf==='1m'&&row.partial){
            try{
              const data=await api.history(s);
              if(!api.validMonth(data,row.asOf)||data['1m'].candles.at(-1).close!==row.close){missing++;return;}
            }catch{missing++;return;}
          }
          if(!include&&row.last_date!==fresh[tf]){stale++;return;}
        }
        for(const tf in keys){
          const need=[...keys[tf]].filter(extra);
          if(rules.some(r=>r.tf===tf&&r.key==='close'&&r.op.startsWith('cross')))need.push('close');
          if(need.length){
            try{Object.assign(rows[tf],await api.enrich(s,tf,need));}catch{missing++;return;}
          }
        }
        Object.assign(rows['1d'],ranking?.get(s));
        if(signal&&!matchScreenerSection(rows[tf],...signal.split('/')))return;
        const match=api.match(group,rows);
        if(match===null)unknown++;
        if(match){
          const reason=rules.filter(r=>api.test(r,rows[r.tf])).map(r=>r.tf+' '+api.fields[r.key]+' '+fmt(rows[r.tf][r.key])).join(' · ');
          output.push({...rows[tf],...ranking?.get(s),ticker:s,sector:rows['1d'].sector,reason,daily:rows['1d']});
        }
      }
      for(let i=0;i<symbols.length;i+=8){
        if(!live())return;
        status.textContent='Scanning '+i+' / '+symbols.length;
        await Promise.all(symbols.slice(i,i+8).map(process));
        if(i%32===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(!live())return;
      cancel.hidden=true;records=output;offset=0;
      status.textContent=output.length+' matches · '+(symbols.length-stale-missing-unknown)+' / '+symbols.length+' evaluated · '+stale+' stale excluded · '+missing+' missing · '+unknown+' unavailable / warm-up · '+stamp(api.snapshot('IHSG',tf))+
        (tf!=='1m'&&keys['1m']&&api.snapshot('IHSG','1m')?' · monthly '+stamp(api.snapshot('IHSG','1m')):'');
      render();if(!panels.inspector.hidden)inspect(selected);
    }
    instance={root,move,watchChanged(){
      watchRows();
      for(const button of panels.symbols.querySelectorAll('button[data-symbol]'))refreshPin(button);
      if(basket?.watch)basket={name:lists.items[lists.index].name,members:[...pinnedTickers],watch:true};
      if(basket?.watch||universe.value==='watch')run();
    },sync(symbol){
      if(!compact||!symbol||selected===symbol)return;
      selected=symbol;
      if(!panels.inspector.hidden)inspect(symbol);
      for(const row of grid.querySelectorAll('tbody tr')){
        row.classList.toggle('selected',row.querySelector('button')?.textContent===symbol);
      }
    }};
    symbols();builder();move(page);run();
  }
  function reset(){
    instance?.root.remove();instance=null;ranks.clear();
  }
  return {mount,reset,launch,watchChanged:()=>instance?.watchChanged(),sync:s=>instance?.sync(s),open,select,block,spark,fmt,presets};
})();
registerScreenCommands(ResearchDesk.presets);
