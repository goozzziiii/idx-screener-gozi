const MarketDesk=(()=>{
  const {block,select,fmt,spark,open}=ResearchDesk;
  let destination;
  function jump(path,id){
    destination=id;
    goziShell.navigate(path);
    if(path==='market/rotation'){
      const picker=document.querySelector('[aria-label=Universe]');
      if(picker){picker.value=id;picker.onchange();destination=null;}
    }else if(document.getElementById(id)){
      document.getElementById(id).scrollIntoView();destination=null;
    }
  }
  const stocks=()=>market.getSymbols().filter(s=>s!=='IHSG').map(market.getSnapshot);
  const custom=()=>preferences.read('baskets15')||[];
  const groups=data=>MarketMath.groups(stocks(),data,custom());
  const date=()=>market.getSnapshot('IHSG')?.last_date;
  const current=()=>stocks().filter(r=>r.last_date===date());
  const pct=x=>Number.isFinite(x)?fmt(x)+'%':'—';
  const tint=(el,value)=>{
    if(!Number.isFinite(value))return;
    const color=value>0?'var(--bull)':value<0?'var(--bear)':'var(--text-muted)';
    el.style.background='color-mix(in srgb,'+color+' '+Math.min(74,18+Math.abs(value)*6)+'%,var(--bg-sub))';
  };
  async function load(root,tf,symbols,progress){
    const index=(await Intelligence.history('IHSG'))?.[tf]?.candles;
    if(!index?.length)throw Error('Missing benchmark');
    const series=new Map();
    for(let i=0;i<symbols.length;i+=8){
      if(!root.isConnected||!progress.isConnected)return;
      progress.textContent='Loading '+tf+' · '+i+' / '+symbols.length;
      await Promise.all(symbols.slice(i,i+8).map(async symbol=>{
        const data=await Intelligence.history(symbol);
        if(data?.[tf]?.candles.length)series.set(symbol,MarketMath.align(index,data[tf]));
      }));
      if(i%40===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    progress.textContent=series.size+' / '+symbols.length+' series · '+index.at(-1).time;
    return {index,series};
  }
  function heatmap(root,rows){
    const box=element(root,'article');box.id='equity-map';
    const heading=block(box,'intel-bar');element(heading,'strong','Sector heatmap');
    const color=select(heading,'Color by',{change_pct:'Change %',rel_ihsg:'Relative vs IHSG',vol_ratio:'Relative volume'},'change_pct',draw);
    const size=select(heading,'Tile size',{equal:'Equal',tx_miliar:'Value',market_cap_t:'Profile cap'},'equal',draw);
    const panel=block(box,'sector-map');
    function draw(){
      panel.replaceChildren();
      const sets=new Map();
      for(const row of rows){
        const key=row.sector||'Unclassified';
        if(!sets.has(key))sets.set(key,[]);
        sets.get(key).push(row);
      }
      for(const [key,members] of [...sets].sort((a,b)=>b[1].length-a[1].length)){
        const cell=block(panel,'map-sector');
        const up=members.filter(m=>m.change_pct>0).length;
        element(cell,'small',key+' · '+up+'/'+members.length+' advancing');
        const tiles=block(cell,'tiles');
        const max=Math.max(1,...members.map(m=>m[size.value]||0));
        for(const r of members.sort((a,b)=>(b[size.value]||0)-(a[size.value]||0))){
          const v=r[color.value],relative=color.value==='vol_ratio';
          const btn=action(tiles,r.ticker,()=>open(r.ticker));
          const weight=r[size.value];
          btn.style.flexGrow=size.value==='equal'?1:1+10*Math.sqrt(Math.max(0,weight||0)/max);
          btn.title=r.ticker+' · '+fmt(v)+(relative?'×':'%')+' · '+r.last_date;
          tint(btn,relative&&Number.isFinite(v)?(v-1)*3:v);
        }
      }
    }
    draw();
    element(box,'small','Profile sectors · green above zero or RVOL 1× · muted if missing. Size uses square root within sector with a minimum clickable width.');
  }
  function sentiment(root){
    const box=element(root,'article');box.id='sentiment';
    const header=block(box,'intel-bar');
    element(header,'strong','IDX Sentiment');
    const progress=element(header,'small','Historical universe · on demand');
    const content=block(box,'sentiment-data');
    const button=action(header,'Calculate breadth & sentiment',async()=>{
      button.disabled=true;
      try{
        const members=stocks().map(r=>r.ticker);
        const result=await load(box,'1d',members,progress);
        if(!result)return;
        const {index,series}=result;
        const {sessions,minimum}=MarketMath.sentiment(index,members.map(s=>series.get(s)||[]));
        const row=sessions.at(-1),prev=sessions.at(-2);
        content.replaceChildren();
        if(!row)return element(content,'p','No sessions');
        sentimentResearch(content,index,members.map(s=>series.get(s)||Array(index.length).fill(null)),sessions);
        const gauge=block(content,'gauge');
        element(gauge,'h2',row.label?fmt(row.score)+' · '+row.label:'Insufficient history / coverage');
        const track=block(gauge,'sentiment-track');
        if(row.label)element(track,'i').style.left=row.score+'%';
        else track.style.background='var(--border-main)';
        element(gauge,'p',row.time+' · '+row.n+' paired · minimum '+minimum+' · previous '+fmt(prev?.score));
        row.parts?.forEach((value,i)=>element(gauge,'p',['Momentum','Breadth','20D strength','Volume balance','Inverse volatility'][i]+' · '+fmt(value)));
        for(const [name,k] of [['Sentiment history','score'],['Advance–decline line','ad']]){
          const plot=block(content,'breadth-line');element(plot,'h3',name);
          const values=sessions.filter(r=>Number.isFinite(r[k]));
          spark(plot,values.map(r=>r[k]));
          element(plot,'small',values.length?values[0].time+' — '+values.at(-1).time+' · '+values.length+' observations':'No eligible observations');
        }
        element(gauge,'p','20D highs / lows · '+row.high+' / '+row.low+' of '+row.extremes);
        const dist={};
        for(const [s,a] of series){
          if(!a.at(-1))continue;
          const candles=(await Intelligence.history(s))['1d'].candles;
          if(!validSwingSeries(candles))continue;
          const label=swingLevels(candles)[0].structure.at(-1)?.label;
          if(label)dist[label]=(dist[label]||0)+1;
        }
        element(gauge,'small','Last confirmed structure · '+(Object.entries(dist).map(([k,n])=>k+' '+n).join(' · ')||'unavailable'));
      }catch(e){progress.textContent=e.message;}finally{button.disabled=false;}
    });
    const info=element(box,'details');element(info,'summary','Methodology & limitations');
    element(info,'p','Equal-weight midrank percentiles vs up to 120 prior sessions (60 required). IHSG 20-session return and inverse realized volatility, net advances, net new 20-session highs and signed volume share. Minimum 20 stocks and half of archive membership. Point-in-time membership unavailable. Missing sessions omitted. Five 20-point bands from Extreme Fear to Extreme Greed.');
  }
  async function overview(root,grid){
    const rows=current();
    const summary=block(root,'session-line');
    marketClock(summary);
    const total=rows.filter(r=>Number.isFinite(r.tx_miliar));
    const ma=rows.filter(r=>r.ma200>0);
    element(summary,'strong','IDX · '+(date()||'—'));
    element(summary,'span','Value proxy '+(total.length?fmt(total.reduce((s,r)=>s+r.tx_miliar,0))+' bn · '+total.length+' symbols':'—'));
    element(summary,'span','Above MA200 · '+(ma.length?pct(100*ma.filter(r=>r.close>r.ma200).length/ma.length)+' / '+ma.length:'—'));
    element(summary,'small',dailySource()+' · Last successful refresh '+(screenerData.metadata?.refreshed||'unavailable'));
    root.insertBefore(summary,grid);
    const section=block(root,'research-stack');grid.before(section);
    sentiment(section);
    heatmap(root,rows);
    extremesPanel(root);
    if(destination){document.getElementById(destination)?.scrollIntoView();destination=null;}
    const panel=element(root,'article');
    element(panel,'h3','Archived headlines & releases');
    const [feed,calendar]=await Promise.all([market.getNews(),market.getCalendar()]);
    for(const a of (feed?.articles||[]).slice(0,4)){
      const line=element(panel,'p');
      element(line,'a',a.title).href=a.url;
      element(line,'small',' · '+[a.source,a.published_at,a.tickers?.join(', ')].filter(Boolean).join(' · '));
    }
    if(!feed?.articles?.length)element(panel,'p','No archived headlines available');
    element(panel,'small','Economic schedule · '+(calendar?.events?.length??0)+' archived entries');
    action(panel,'View calendar',()=>goziShell.navigate('economic-calendar'));
  }
  function rotation(root,data,table,svg){
    const hero=block(root,'session-line');element(hero,'strong','Sector Intelligence');
    element(hero,'small','Profile membership · effective dates unknown · archived IDX proxies are sample baskets');
    const modes={rrg:'IDX proxies',sector:'Profile sectors',industry:'Industry',rrg_theme:'Archived themes',theme:'Industry themes',rrg_konglo:'Groups',custom:'My baskets'};
    const mode=select(root,'Universe',modes,'rrg',reset);
    const pick=element(root,'select');pick.ariaLabel='Basket';
    const frame=select(root,'Interval',{'1d':'Daily','1w':'Weekly'},'1d',reset);
    const windowSize=select(root,'Return window',{5:'5 bars',20:'20 bars',60:'60 bars',120:'120 bars'},'20',reset);
    const trail=select(root,'Trail',{5:'5 points',10:'10 points',20:'20 points'},'10',reset);
    const labels=select(root,'Labels',{on:'Show labels',off:'Hide labels'},'on',draw);
    const quadrant=select(root,'Quadrant',{all:'All quadrants',LEADING:'Leading',WEAKENING:'Weakening',LAGGING:'Lagging',IMPROVING:'Improving'},'all',draw);
    const edit=element(root,'details');element(edit,'summary','Manage personal baskets');
    const name=element(edit,'input');name.placeholder='Basket name';
    const codes=element(edit,'input');codes.placeholder='Symbols separated by commas';codes.size=40;
    action(edit,'Save basket',()=>{
      const members=[...new Set(codes.value.toUpperCase().split(/[\s,]+/).filter(Boolean))];
      if(!name.value.trim()||!members.length||members.some(s=>!market.getSnapshot(s)||s==='IHSG'))return showToast('Enter a name and available equity symbols');
      const item={name:name.value.trim(),members};
      preferences.write('baskets15',[item,...custom().filter(g=>g.name!==item.name)]);
      mode.value='custom';reset();
    });
    action(edit,'Delete selected basket',()=>{
      const item=universe[+pick.value];
      if(item?.mode==='custom'&&confirm('Delete '+item.name+'?')){
        preferences.write('baskets15',custom().filter(g=>g.name!==item.name));reset();
      }
    });
    const progress=element(root,'p');
    const canvas=block(root,'rotation-board'),tiles=block(root,'tiles'),matrix=element(root,'article');matrix.id='rotation-matrix';
    let universe=[],results=[],version=0;
    function reset(){
      version++;
      universe=groups(data).filter(g=>g.mode===mode.value);
      pick.replaceChildren(...universe.map((g,i)=>new Option(g.name,i)));
      results=universe.map(g=>{
        const archived=data?.[g.mode]?.find?.(r=>r.sector===g.name);
        return {...g,tail:frame.value==='1d'?archived?.tail?.slice(-Number(trail.value))||[]:[],archived:true};
      });
      progress.textContent=universe.length+' baskets · '+new Set(universe.flatMap(g=>g.members)).size+' unique members · Archived trails where available. Calculate for selected window and interval.';
      draw();
    }
    const calc=action(root,'Calculate rotation',async()=>{
      const token=++version,tf=frame.value;
      const names=[...new Set(universe.flatMap(g=>g.members))];
      if(!names.length)return;
      const status=element(progress,'span');
      try{
        const input=await load(root,tf,names,status);
        if(token!==version||!input)return;
        const {index,series}=input;
        results=universe.map(g=>({...g,history:input,tail:MarketMath.rotation(index,series,g.members,+windowSize.value,+trail.value)}));
        progress.textContent='Equal-weight · '+index.at(-1).time+' · ≥50% coverage · RS = 100 × basket growth / IHSG growth · momentum = 100 × RS / RS four bars ago';
        for(const r of results)if(r.tail.at(-1)?.date!==index.at(-1).time)r.tail=[];
        draw();
      }catch(e){progress.textContent=e.message;}
    });
    progress.before(calc);
    function draw(){
      canvas.replaceChildren();matrix.replaceChildren();tiles.replaceChildren();
      const chart=element(canvas,'article'),detail=element(canvas,'article');
      element(chart,'h3','Relative strength  →     /     Momentum  ↑');
      const plot=svg(chart,'svg',{viewBox:'0 0 720 380',class:'rotation-plot'});
      const colors={IMPROVING:'#609dea',LEADING:'var(--bull)',LAGGING:'var(--bear)',WEAKENING:'var(--accent)'};
      Object.entries(colors).forEach(([label,fill],i)=>{
        const x=i%2*360,y=i>1?190:0;
        svg(plot,'rect',{x,y,width:360,height:190,fill,opacity:.075});
        svg(plot,'text',{x:x+10,y:y+18,fill},label);
      });
      for(const g of results){
        const p=g.tail.at(-1);
        g.zone=p?RegimeStudy.zone(p):'—';
      }
      const rows=results.filter(r=>quadrant.value==='all'||quadrant.value===r.zone).sort((a,b)=>(b.tail.at(-1)?.y||0)-(a.tail.at(-1)?.y||0));
      const points=rows.flatMap(g=>g.tail);
      const extent=k=>Math.max(.01,...points.map(p=>Math.abs(p[k]-100)));
      const dx=extent('x'),dy=extent('y');
      if(!points.length)element(chart,'p',rows.length?'Calculate rotation to populate trails. Missing histories stay unranked.':'No matching classifications. Create a personal basket with available symbols.');
      function focus(g){
        detail.replaceChildren();
        if(!g)return;
        pick.value=String(results.indexOf(g));
        if(g.mode==='custom'){name.value=g.name;codes.value=g.members.join(', ');}
        element(detail,'h3',g.name+' · '+g.zone);
        const members=g.members.map(market.getSnapshot).filter(r=>r&&r.last_date===date()).sort((a,b)=>b.change_pct-a.change_pct);
        element(detail,'p','Daily · '+date()+' · '+members.length+'/'+g.members.length+' current · '+members.filter(r=>r.change_pct>0).length+' advancing');
        action(detail,'Screen members ↗',()=>ResearchDesk.launch({basket:g}));
        if(g.history)rotationResearch(detail,g,+windowSize.value,frame.value);
        if(g.members.length>=20){
          const button=action(detail,'Daily basket sentiment',async()=>{
            button.disabled=true;
            const status=element(detail,'small');
            try{
              const input=await load(detail,'1d',g.members,status);
              if(!input)return;
              const data=MarketMath.sentiment(input.index,g.members.map(s=>input.series.get(s)||[]));
              const row=data.sessions.at(-1);
              sentimentResearch(detail,input.index,g.members.map(s=>input.series.get(s)||Array(input.index.length).fill(null)),data.sessions);
              status.textContent=row?.label?row.time+' · '+row.label+' '+fmt(row.score)+' · '+row.n+' paired · IHSG momentum & volatility':'Insufficient history or coverage';
            }catch(e){status.textContent=e.message;}
          });
        }
        table(detail,['Members','Close','Change'],members.map(r=>[td=>action(td,r.ticker,()=>open(r.ticker)),fmt(r.close),pct(r.change_pct)]));
        for(const group of plot.querySelectorAll('g'))group.style.opacity=group.dataset.name===g.name?1:.42;
      }
      pick.onchange=()=>focus(results[+pick.value]);
      rows.forEach((g,i)=>{
        const tile=action(tiles,g.name,()=>focus(g)),p=g.tail.at(-1);
        tint(tile,p?p.y-100:null);
        if(!p)return;
        const pts=g.tail.map(t=>[360+280*(t.x-100)/dx,190-155*(t.y-100)/dy]);
        const [x,y]=pts.at(-1),fill=colors[g.zone];
        const group=svg(plot,'g',{'data-name':g.name});
        group.onclick=()=>focus(g);
        svg(group,'title',{},g.name+' · '+p.date);
        svg(group,'polyline',{points:pts.join(' '),fill:'none',stroke:fill,'stroke-width':1.6});
        svg(group,'circle',{cx:x,cy:y,r:5,fill});
        if(labels.value==='on'&&i<16)svg(group,'text',{x:x+7,y:y-6,fill:'currentColor'},g.name.slice(0,15));
      });
      focus(rows.find(r=>r===results[+pick.value])||rows[0]);
      element(matrix,'h3','Momentum ranking · '+rows.length+' baskets');
      table(matrix,['Basket','Quadrant','As of','RS','Momentum','Return','IHSG','Positive','Coverage'],rows.map(g=>{
        const p=g.tail.at(-1);
        return [td=>action(td,g.name,()=>focus(g)),g.zone,p?.date,fmt(p?.x),fmt(p?.y),pct(p?.change),pct(p?.benchmark),pct(p?.breadth),(p?.n??'—')+' / '+g.members.length];
      }));
    }
    if(destination&&Object.hasOwn(modes,destination))mode.value=destination;
    destination=null;reset();
  }
  return {jump,rotation,overview,groups};
})();
