const MarketDesk=(()=>{
  const {block,select,fmt,open}=ResearchDesk;
  let destination;
  function jump(path,id){
    destination=id;
    goziShell.navigate(path);
    if(path==='market/rotation'){
      const view=document.querySelector('#shell-page .rotation-workspace');
      if(view){view.chooseRotationMode(id);destination=null;}
    }else if(document.getElementById(id)){
      const node=document.getElementById(id);
      if(id==='sentiment')node.closest('.market-home')?.showDepth(true);
      else node.scrollIntoView();
      destination=null;
    }
  }
  const stocks=()=>market.getSymbols().filter(s=>s!=='IHSG').map(market.getSnapshot);
  const custom=()=>preferences.read('baskets15')||[];
  const modes={sector:'Profile sectors',industry:'Industries',theme:'Industry themes',rrg:'IDX proxy baskets',
    rrg_theme:'Archived themes',rrg_konglo:'Business groups',index:'Verified index membership',custom:'My baskets'};
  const groupLabel=g=>modes[g.mode]+' · '+g.name;
  const groupKey=g=>g.mode+'/'+g.name;
  const groups=data=>MarketMath.groups(stocks(),data,custom(),verifiedIndices);
  // Read optional baskets without holding up chart startup. Keys survive reordered memberships.
  async function populate(picker,items){
    const catalog=groups(await market.getMacro());
    if(!picker.isConnected)return;
    const previous=picker.value,prior=items.get(previous);
    for(const option of [...picker.options])if(items.has(option.value))option.remove();
    items.clear();
    for(const g of catalog){
      items.set(groupKey(g),g);
      picker.add(new Option(groupLabel(g),groupKey(g)));
    }
    if(items.has(previous))picker.value=previous;
    if(prior&&JSON.stringify(prior.members)!==JSON.stringify(items.get(previous)?.members))picker.onchange();
  }
  const heatState={};
  const date=()=>market.getSnapshot('IHSG')?.last_date;
  const current=()=>stocks().filter(r=>r.last_date===date());
  const pct=x=>Number.isFinite(x)?fmt(x)+'%':'—';
  const tint=(el,value)=>{
    if(!Number.isFinite(value))return;
    const color=value>0?'var(--bull)':value<0?'var(--bear)':'var(--text-muted)';
    el.style.background='color-mix(in srgb,'+color+' '+Math.min(74,18+Math.abs(value)*6)+'%,var(--bg-sub))';
  };
  // Reuse the same alignment in Overview, Rotation and basket studies. The benchmark
  // array is scoped to the current snapshot and timeframe by Intelligence.history.
  let alignments=new WeakMap();
  function aligned(index,symbol,data){
    if(!data?.candles?.length)return MarketMath.align(index,data);
    if(!alignments.has(index))alignments.set(index,new Map());
    const saved=alignments.get(index);
    if(!saved.has(symbol)){
      saved.set(symbol,MarketMath.align(index,data));
      if(saved.size>1024)saved.delete(saved.keys().next().value);
    }
    return saved.get(symbol);
  }
  async function load(root,tf,symbols,progress,current=()=>true,observe){
    const index=(await Intelligence.history('IHSG'))?.[tf]?.candles;
    if(!index?.length)throw Error('Missing benchmark');
    if(!alignments.has(index))alignments.set(index,new Map());
    const saved=alignments.get(index),series=new Map();
    const missing=[];
    for(const symbol of symbols){
      if(!observe&&saved.has(symbol))series.set(symbol,saved.get(symbol));
      else missing.push(symbol);
    }
    for(let i=0;i<missing.length;i+=8){
      if(!current()||!root.isConnected||!progress.isConnected)return;
      progress.textContent='Loading '+tf+' · '+series.size+' / '+symbols.length;
      await Promise.all(missing.slice(i,i+8).map(async symbol=>{
        const data=await Intelligence.history(symbol);
        if(data?.[tf]?.candles.length){
          const bars=aligned(index,symbol,data[tf]);
          series.set(symbol,bars);
          if(bars.at(-1))observe?.(data[tf].candles);
        }
      }));
      if(i%40===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    progress.textContent=series.size+' / '+symbols.length+' series · '+index.at(-1).time;
    return {index,series};
  }
  // Binary treemap. Split the longest axis near half the remaining weight.
  function partition(entries,w,h,place,x=0,y=0){
    if(entries.length===1)return place(entries[0],x,y,w,h);
    const total=entries.reduce((a,b)=>a+b.weight,0);
    let cut=1,sum=entries[0].weight;
    while(cut<entries.length-1&&Math.abs(sum+entries[cut].weight-total/2)<Math.abs(sum-total/2))
      sum+=entries[cut++].weight;
    const ratio=sum/total,wide=w>=h;
    partition(entries.slice(0,cut),wide?w*ratio:w,wide?h:h*ratio,place,x,y);
    partition(entries.slice(cut),wide?w*(1-ratio):w,wide?h:h*(1-ratio),place,wide?x+w*ratio:x,wide?y:y+h*ratio);
  }
  function heatmap(root,rows){
    const box=element(root,'article');box.id='equity-map';
    const heading=block(box,'intel-bar');element(heading,'strong','Sector heatmap');
    const color=select(heading,'Color by',{change_pct:'Change %',rel_ihsg:'Relative vs IHSG',vol_ratio:'Relative volume'},'change_pct',draw);
    const size=select(heading,'Tile size',{equal:'Equal',tx_miliar:'Value proxy',market_cap_t:'Verified cap'},'equal',draw);
    const zoom=action(heading,'Fullscreen',async()=>{
      if(document.fullscreenElement)return document.exitFullscreen();
      try{await box.requestFullscreen();}catch{showToast('Fullscreen unavailable in this browser');}
    });
    box.onfullscreenchange=()=>{zoom.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen';draw();};
    const inspect=element(box,'p'),panel=block(box,'sector-map'),note=element(box,'small');
    const weight=(r,key)=>key==='equal'?1:key==='market_cap_t'&&r.market_cap_verified!==true?null:r[key];
    const usable=(r,key)=>Number.isFinite(weight(r,key))&&weight(r,key)>0;
    for(const option of size.options)option.disabled=!rows.some(r=>usable(r,option.value));
    if(heatState.color)color.value=heatState.color;
    if([...size.options].some(o=>o.value===heatState.size&&!o.disabled))size.value=heatState.size;
    const byWeight=(a,b)=>b.weight-a.weight;
    function draw(){
      Object.assign(heatState,{color:color.value,size:size.value});
      panel.replaceChildren();
      const sets=new Map(),subset=rows.filter(r=>usable(r,size.value));
      inspect.textContent=subset.length+' / '+rows.length+' stocks · '+date()+' · hover or focus for details';
      note.textContent='Area by '+size.selectedOptions[0].text+' · missing weights excluded. Green above zero or RVOL 1×. Muted when missing. Cap requires source verification.';
      if(!subset.length)return element(panel,'p','No eligible observations for this weighting.');
      for(const row of subset){
        const key=MarketMath.classification(row.sector)||'Unclassified';
        if(!sets.has(key))sets.set(key,{key,weight:0,items:[]});
        const group=sets.get(key),amount=weight(row,size.value);
        group.items.push({row,weight:amount});group.weight+=amount;
      }
      const width=Math.max(260,panel.clientWidth),height=Math.max(420,Math.min(1800,subset.length*2450/width));
      panel.style.height=height+'px';
      function position(el,x,y,w,h,W,H){
        Object.assign(el.style,{left:100*x/W+'%',top:100*y/H+'%',width:100*w/W+'%',height:100*h/H+'%'});
      }
      partition([...sets.values()].sort(byWeight),width,height,({key,items},x,y,w,h)=>{
        const cell=block(panel,'map-sector');
        position(cell,x,y,w,h,width,height);
        if(h>62&&w>72)element(cell,'small',key+' · '+items.length);
        const tiles=block(cell,'tiles');
        partition(items.sort(byWeight),w,h,({row:r},a,b,u,v)=>{
          const value=r[color.value],relative=color.value==='vol_ratio';
          const label=r.ticker+' · '+pct(r.change_pct)+' · '+key+' · '+color.selectedOptions[0].text+' '+fmt(value)+' · '+r.last_date;
          const btn=action(tiles,'',async()=>{
            if(document.fullscreenElement===box)await document.exitFullscreen();
            open(r.ticker);
          });
          position(btn,a,b,u,v,w,h);
          element(btn,'strong',r.ticker);element(btn,'small',pct(r.change_pct));
          btn.title=btn.ariaLabel=label;
          btn.onfocus=btn.onmouseenter=()=>inspect.textContent=label;
          tint(btn,relative&&Number.isFinite(value)?(value-1)*3:value);
        });
      });
    }
    draw();
  }
  function historyChart(graph,sample,key,name){
    graph.replaceChildren();
    const values=sample.map(r=>r[key]).filter(Number.isFinite);
    if(!values.length)return element(graph,'p','No eligible observations');
    let low=key==='score'?0:Math.min(...values),high=key==='score'?100:Math.max(...values);
    if(low===high){low--;high++;}
    const plot=block(graph,'history-grid');
    const x=i=>sample.length===1?50:100*i/(sample.length-1);
    const y=value=>100*(high-value)/(high-low);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 100 100');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-label',name);
    svg.setAttribute('role','img');
    plot.append(svg);
    const intervals=key==='ad'?Math.min(4,high-low):4;
    for(let i=0;i<=intervals;i++){
      const rule=block(plot,'history-rule');rule.style.top=100*i/intervals+'%';
      const label=element(plot,'small',fmt(Math.round(high-(high-low)*i/intervals)));
      label.className='history-y';
      label.style.top=100*i/intervals+'%';
    }
    for(const i of new Set([0,Math.floor(sample.length/2),sample.length-1])){
      const label=element(plot,'small',sample[i].time);
      label.className='history-x';
      label.style.left=x(i)+'%';
      label.style.transform='translateX('+(i===0?0:i===sample.length-1?-100:-50)+'%)';
    }
    // Draw each contiguous run independently, leaving missing observations blank.
    let points=[];
    function flush(){
      if(!points.length)return;
      if(points.length===1){
        const dot=block(plot,'history-dot');
        dot.style.left=points[0][0]+'%';dot.style.top=points[0][1]+'%';
      }else{
        for(const area of [true,false]){
          const shape=document.createElementNS(svg.namespaceURI,area?'polygon':'polyline');
          shape.setAttribute('points',area?points[0][0]+',100 '+points.join(' ')+' '+points.at(-1)[0]+',100':points.join(' '));
          shape.setAttribute('vector-effect','non-scaling-stroke');
          svg.append(shape);
        }
      }
      points=[];
    }
    sample.forEach((row,i)=>{
      if(Number.isFinite(row[key]))points.push([x(i),y(row[key])]);
      else flush();
    });
    flush();
    const cross=block(plot,'history-cross'),tip=element(plot,'output');
    function hide(){cross.hidden=tip.hidden=true;}
    function inspect(i){
      const row=sample[i],value=row[key],available=Number.isFinite(value);
      cross.hidden=tip.hidden=false;
      const rect=plot.getBoundingClientRect();
      cross.style.setProperty("--plot-width",rect.width+"px");
      cross.style.setProperty("--plot-height",rect.height+"px");
      cross.style.setProperty("--cross-x",-x(i)+"%");
      cross.style.setProperty("--cross-y",available?-y(value)+"%":"0%");
      cross.style.left=x(i)+'%';
      cross.style.top=available?y(value)+'%':'0';
      cross.classList.toggle('missing',!available);
      tip.textContent=row.time+' · '+(key==='ad'?'A/D':'Sentiment')+' '+(available?fmt(value):'—');
      tip.style.left=x(i)>50?'4px':'auto';
      tip.style.right=x(i)>50?'auto':'4px';
      tip.style.top=available&&y(value)<30?'70%':'4px';
    }
    hide();
    plot.onpointermove=e=>{
      const rect=plot.getBoundingClientRect();
      inspect(Math.round(Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*(sample.length-1)));
    };
    plot.onpointerleave=hide;
    element(graph,'small',values.length+' / '+sample.length+' observations');
  }

  function methodology(root){
    for(const [title,description] of [
      ['Daily Market Brief','The brief compares the archived IHSG change with advances and declines on the same date. Breadth requires at least 20 equities and half the universe. The next session means the session following the archive date. Scenarios are conditional, not forecasts or trading signals.'],
      ['Prices and breadth','The IHSG chart uses the last 30 trading sessions. MA20 requires 20 consecutive observed closes, including the plotted close. Opportunity matches are descriptive only. Value is a proxy. The advance–decline line accumulates net advances on eligible sessions. Rounding affects only the displayed percentages.'],
      ['IDX Sentiment','Equal-weight midrank percentiles versus up to 120 prior sessions (60 required). Components are the IHSG 20-session return, net advances, net new 20-session highs, signed volume share and inverse realized volatility. Minimum 20 stocks and half the archive membership. Point-in-time membership is unavailable. Missing observations are omitted. Five 20-point bands range from Extreme Fear to Extreme Greed.'],
      ['Volatility','Sample standard deviation of 20 daily price returns × √252. Mid-percentile versus the previous 60–252 overlapping windows. Quiet ≤20, Elevated ≥80. Observed sessions only.'],
      ['Sentiment Regimes','Earlier and held-out samples use a chronological 70/30 split. Forward observations overlap. All includes all eligible dates. Excess compares a current-member proxy with IHSG. Component correlations omit one component at a time. Historical associations do not establish future performance.'],
      ['52-Week Range','Uses complete histories on the observed IHSG grid over 364 calendar days. Missing coverage can reduce the eligible universe.']
    ]){
      const card=element(root,'article');
      element(card,'h3',title);element(card,'p',description);
    }
  }

  function sentiment(root,report){
    const box=element(root,'article');box.id='sentiment';
    const header=block(box,'intel-bar');
    element(header,'strong','IDX Sentiment');
    const progress=element(header,'small','Loading historical universe…');
    const content=block(box,'sentiment-data');content.setAttribute('aria-busy','true');
    async function refreshSentiment(){
      try{
        const members=stocks().map(r=>r.ticker);
        // Inspect the original unaligned candles while they are still in the history LRU.
        const dist={};
        let skipped=0;
        const result=await load(box,'1d',members,progress,undefined,candles=>{
          try{
            if(!validSwingSeries(candles))return;
            const label=swingLevels(candles)[0].structure.at(-1)?.label;
            if(label)dist[label]=(dist[label]||0)+1;
          }catch{skipped++;}
        });
        if(!result)return;
        const {index,series}=result;
        const {sessions,minimum}=MarketMath.sentiment(index,members.map(s=>series.get(s)||[]));
        const row=sessions.at(-1),prev=sessions.at(-2);
        report(row,prev);
        content.replaceChildren();
        if(!row)return element(content,'p','No sessions');
        const gauge=block(content,'gauge');
        const track=block(gauge,'sentiment-track');
        if(Number.isFinite(row.score)){
          const needle=element(track,'i');
          needle.style.transform='rotate('+(row.score*1.8-90)+'deg)';
        }else track.classList.add('empty');
        element(track,'strong',fmt(row.score));
        element(gauge,'h2',row.label||'Insufficient history / coverage');
        element(gauge,'p',row.time+' · '+row.n+' / '+members.length+' paired · minimum '+minimum);
        element(gauge,'p','Previous session '+fmt(prev?.score)+(Number.isFinite(prev?.score)&&Number.isFinite(row.score)?' · Δ '+fmt(row.score-prev.score):''));
        const parts=block(content,'sentiment-parts');
        element(parts,'h3','Component percentiles');
        ['Momentum','Breadth','20D strength','Volume balance','Inverse volatility'].forEach((name,i)=>{
          const value=row.parts?.[i],line=block(parts,'part');
          element(line,'span',name);element(line,'strong',Number.isFinite(value)?Math.round(value)+'%':'—');
          const fill=block(line,'part-bar');
          if(Number.isFinite(value))block(fill,'part-fill').style.width=value+'%';
        });
        for(const [name,k] of [['Sentiment history','score'],['Advance–decline line','ad']]){
          const plot=block(content,'breadth-line');element(plot,'h3',name);
          const range=select(plot,name+' range',{21:'1M',63:'3M',126:'6M',252:'1Y',all:'All'},'252',draw);
          const graph=block(plot,'history-plot');
          function draw(){
            const sample=range.value==='all'?sessions:sessions.slice(-Number(range.value));
            historyChart(graph,sample,k,name);
          }
          draw();
        }
        element(gauge,'p','20D highs / lows · '+row.high+' / '+row.low+' of '+row.extremes);
        sentimentResearch(root,index,members.map(s=>series.get(s)||Array(index.length).fill(null)),sessions,true);
        element(gauge,'small','Last confirmed structure · '+(Object.entries(dist).map(([k,n])=>k+' '+n).join(' · ')||'unavailable')+
          (skipped?' · '+skipped+' unavailable':''));
      }catch(e){progress.textContent=e.message;report(null);}finally{content.removeAttribute('aria-busy');}
    }
    refreshSentiment();
  }
  async function overview(root,grid){
    const rows=current();
    const summary=block(root,'session-line');
    const freshness=snapshotFreshness(date());
    const status=element(summary,'strong',freshness.status+(freshness.stale?' · not active signals':''));
    if(freshness.stale)status.className='archive-warning';
    const total=rows.filter(r=>Number.isFinite(r.tx_miliar));
    const ma=rows.filter(r=>r.ma200>0);

    element(summary,'span','Value proxy '+(total.length?fmt(total.reduce((s,r)=>s+r.tx_miliar,0))+' bn · '+total.length+' symbols':'—'));
    element(summary,'span','Above MA200 · '+(ma.length?Math.round(100*ma.filter(r=>r.close>r.ma200).length/ma.length)+'%'+' / '+ma.length:'—'));
    const provenance=element(summary,'details');
    element(provenance,'summary','Sources');
    const info=block(provenance,'source-info');
    info.append(root.querySelector('.macro-source'));
    element(info,'small','Last successful refresh '+(freshness.refreshed||'unavailable'));
    marketClock(info);

    const section=block(root,'overview-grid overview-bottom');
    const report=DailyBrief.mount(section,rows.filter(r=>market.coverage?.eligible?.includes(r.ticker)),stocks().length);
    const pulse=root.querySelector('.pro-pulse');
    const opportunities=element(grid,'article');
    opportunities.append(section.querySelector('.pro-setups'));
    grid.prepend(opportunities);
    opportunities.append(root.querySelector('.overview-links'));
    pulse.after(grid,section);
    pulse.before(summary);
    summary.prepend(root.querySelector('.coverage-note'));
    const depth=block(root,'research-stack');
    depth.classList.add('market-depth');
    section.after(depth);
    const tabs=element(root,'nav');tabs.className='market-tabs';
    goziShell.attachTabs(root,tabs);
    const mobile=tabs.cloneNode();root.prepend(mobile);
    const breadth=pulse.querySelector('.breadth');
    const risk=root.querySelector('.risk-strip');
    const range=block(root,'range-view');
    const controls=[];
    for(const bar of [tabs,mobile]){
      for(const [id,title] of [['overview','Overview'],['sentiment','Sentiment & Breadth'],['range','52-Week Range']]){
        controls.push([id,action(bar,title,()=>show(id))]);
      }
    }
    function show(id){
      for(const [key,button] of controls)button.setAttribute('aria-pressed',id===key);
      root.classList.toggle('with-depth',id!=='overview');
      depth.hidden=id!=='sentiment';
      range.hidden=id!=='range';
      if(id==='sentiment')risk.before(breadth);
      else pulse.append(breadth);
      if(id==='range'&&!range.childElementCount)extremesPanel(range);
      root.parentElement.scrollTop=0;
    }
    root.showDepth=active=>show(active?'sentiment':'overview');
    sentiment(depth,report);
    depth.append(risk,section.querySelector('.participation'));
    root.showDepth(destination==='sentiment');
    destination=null;
    const panel=element(section,'article');panel.className='overview-news';
    const header=block(panel,'digest-head');
    element(header,'h3','Latest Headlines');
    action(header,'Open News →',()=>goziShell.navigate('news'));
    let ticket=0;
    root.refreshHeadlines=async()=>{
      const id=++ticket;
      const feed=await market.getNews();
      if(!panel.isConnected||id!==ticket)return;
      panel.replaceChildren(header);
      const news=NewsDesk.classify(feed?.articles||[],rows);
      const list=element(panel,'ul');
      for(const a of news.slice(0,4)){
        const line=element(list,'li');
        const link=element(line,'a',a.title);
        link.href=a.url;link.target='_blank';link.rel='noopener noreferrer';
        link.title=a.title;
        const source=element(line,'small',a.source.replace(/^IDX Channel$/,'IDX Ch.').replace(/^CNBC Indonesia$/,'CNBC ID'));
        source.title=[a.source,a.day||'Time unverified'].join(' · ');
        source.setAttribute('aria-label',source.title);
      }
      if(!news.length)element(panel,'p','No archived headlines available');
    };
    root.refreshHeadlines();
    discoveryLinks(info,market.getSnapshot('IHSG'));


  }
  function rotation(root,data,table,svg){
    const target=destination;destination=null;
    RotationWorkspace.mount(root,data,table,svg,{groups,modes,current,custom,date,load,destination:target});
  }
  return {aligned,reset(){alignments=new WeakMap();},jump,rotation,overview,methodology,groups,modes,groupLabel,groupKey,populate,map:root=>heatmap(root,current())};
})();
