// Small SVG adapters. Table selection is the keyboard equivalent of scatter picking.
const FactorLab=(()=>{
  const {block,select}=ResearchDesk;
  const fixed=x=>Number.isFinite(x)?x.toFixed(2):'—';
  const pct=x=>Number.isFinite(x)?(x>0?'+':'')+fixed(x)+'%':'—';
  const tone=x=>x>0?'var(--bull)':x<0?'var(--bear)':'var(--text-main)';
  const columns={symbol:'Symbol',percentile:'Rank %ile',momentum:'Return %',excess:'Active pp',vol:'Vol %',drawdown:'Max DD %',beta:'Beta',corr:'Corr',tracking:'TE %'};
  // One bounded cache per page dataset. Never store histories in preferences.
  const saved={n:'63',symbol:null,key:'momentum',order:-1,view:'Return',universe:null};
  let cache,screening;
  const activeSymbol=()=>paneStates[activePaneIdx]?.ticker||currentTicker;
  function fromScreen(symbols){
    screening=new Set(symbols);
    goziShell.invalidate('research/factors');
    saved.universe='matches';
    goziShell.navigate('research/factors');
  }
  function svg(parent,tag,attrs,text){
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    if(text!=null)el.textContent=text;
    parent.append(el);
    return el;
  }
  function plot(parent,values,caption){
    const width=Math.max(310,Math.min(parent.clientWidth-28,820)),height=210,left=58,right=width-14;
    const chart=svg(parent,'svg',{viewBox:'0 0 '+width+' '+height,role:'img','aria-label':caption});
    const low=Math.min(...values,0),hi=Math.max(...values,0);
    const margin=(hi-low)*.06||1;
    const x=t=>left+(right-left)*t;
    const y=v=>12+165*(hi+margin-v)/(hi-low+2*margin);
    for(let i=0;i<=4;i++){
      const v=hi+margin-i*(hi-low+2*margin)/4;
      svg(chart,'line',{x1:left,x2:right,y1:y(v),y2:y(v),stroke:'var(--border-main)','stroke-dasharray':'3 3'});
      svg(chart,'text',{x:0,y:y(v)+4},v.toFixed(1)+'%');
    }
    svg(chart,'line',{x1:left,x2:right,y1:y(0),y2:y(0),stroke:'var(--text-muted)',opacity:.55});
    const label=(t,text)=>svg(chart,'text',{x:x(t),y:202,'text-anchor':t===0?'start':t===1?'end':'middle'},text);
    return {chart,x,y,left,right,label};
  }
  function curves(panel,row,w){
    const rolling=FactorStudy.rolling(row,w);
    const paths=saved.view==='Return'?[row.path,w.path]:[saved.view==='Drawdown'?row.underwater:rolling.map(v=>v.vol)];
    const dates=w.dates.slice(-paths[0].length);
    const note=element(panel,'output');
    const {chart,x,y,label,left,right}=plot(panel,paths.flat(),row.symbol+' · '+saved.view);
    const n=dates.length-1;
    for(const t of [0,1])label(t,dates[t*n]);
    for(const [i,series] of paths.entries()){
      const color=i?'var(--cyan)':'var(--accent)';
      const points=series.map((v,j)=>x(j/n)+','+y(v)).join(' ');
      svg(chart,'polyline',{points,stroke:color,fill:'none','stroke-width':i?1.6:2,'stroke-linejoin':'round'});
      svg(chart,'circle',{cx:right,cy:y(series[n]),r:3,fill:color});
    }
    const cursor=svg(chart,'line',{y1:10,y2:179,stroke:'var(--text-muted)','stroke-dasharray':'2 4'});
    function read(i){
      for(const key of ['x1','x2'])cursor.setAttribute(key,x(i/n));
      note.textContent=dates[i]+'   ';
      for(const [k,path] of paths.entries())element(note,'b',(k?'  IHSG ':row.symbol+' ')+pct(path[i])).style.color=k?'var(--cyan)':'var(--accent)';
    }
    chart.onpointermove=e=>{
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(chart.getScreenCTM().inverse());
      read(Math.max(0,Math.min(n,Math.round(n*(p.x-left)/(right-left)))));
    };
    chart.onpointerleave=()=>read(n);
    read(n);
  }
  function scatter(panel,rows,focus,pick){
    const note=element(panel,'output');
    const {chart,x,y,label}=plot(panel,rows.map(r=>r.momentum),'Annualized volatility versus period return');
    const max=(Math.max(...rows.map(r=>r.vol))||1)*1.06;
    for(const t of [0,.5,1])label(t,(max*t).toFixed(1)+'%');
    const read=r=>note.textContent=r.symbol+'   '+fixed(r.vol)+'% vol   /   '+pct(r.momentum)+' return';
    chart.onpointerleave=()=>read(focus);
    read(focus);
    for(const r of [...rows.filter(r=>r!==focus),focus]){
      const active=r===focus,cx=x(r.vol/max),cy=y(r.momentum);
      const point=svg(chart,'circle',{cx,cy,r:active?6:rows.length>50?3:5,opacity:active?1:.72,
        stroke:active?'var(--text-main)':'none',fill:active?'var(--accent)':tone(r.excess)});
      point.onpointerenter=()=>read(r);
      point.onclick=()=>pick(r);
      if(active||rows.length<7)svg(chart,'text',{x:cx+(cx>x(.75)?-10:10),y:cy+3,'text-anchor':cx>x(.75)?'end':'start'},r.symbol);
    }
  }
  function results(root,study){
    const {rows,excluded,w}=study;
    const band=block(root,'factor-band');
    const winners=rows.filter(r=>r.excess>0).length;
    for(const [title,value] of [['Matched sessions',w.n],['Eligible',rows.length+' / '+(rows.length+excluded.length)],
      ['IHSG return',pct(w.path.at(-1))],['Ahead of IHSG',winners+' / '+rows.length]]){
      const item=block(band,'');element(item,'small',title);element(item,'strong',value);
    }
    if(excluded.length){
      const details=element(root,'details');element(details,'summary',excluded.length+' excluded · inspect data quality');
      const reasons=new Map();
      for(const r of excluded)reasons.set(r.reason,[...(reasons.get(r.reason)||[]),r.symbol]);
      for(const [key,list] of reasons)element(details,'p',key+' · '+list.join(', '));
    }
    if(!rows.length){element(root,'p','No complete series. Shorten the window or change the universe.');return;}
    let focus=rows.find(r=>r.symbol===saved.symbol)||rows.find(r=>r.symbol===activeSymbol())||rows[0];
    const charts=block(root,'factor-plots');
    const path=block(charts,''),risk=block(charts,'');
    const bar=block(root,'factor-bar');
    element(bar,'h2','Factor exposures');
    const search=element(bar,'input');search.placeholder=search.ariaLabel='Find ticker';
    const jump=action(bar,'Open chart',()=>ResearchDesk.open(focus.symbol));
    const screen=action(bar,'Screen results',()=>ResearchDesk.launch({basket:{name:'Factor Lab · '+w.n+'D',members:visible.map(r=>r.symbol)},factor:true}));
    screen.className='primary';
    const scroll=block(root,'factor-scroll');
    const table=element(scroll,'table'),head=element(element(table,'thead'),'tr'),body=element(table,'tbody');
    const pager=block(root,'factor-bar');
    let offset=0,visible=[];
    function draw(){
      path.replaceChildren();risk.replaceChildren();
      const title=block(path,'factor-bar');
      element(title,'h2',focus.symbol);
      select(title,'Path metric',{Return:'Cumulative return',Drawdown:'Drawdown',Vol:'Rolling volatility · 20D'},saved.view,v=>{
        saved.view=v;draw();path.querySelector('select').focus();
      });
      const rb=block(risk,'factor-bar');element(rb,'h2','Risk & return');
      element(rb,'strong','● '+focus.symbol).style.color='var(--accent)';
      element(rb,'span','● Above IHSG').style.color=tone(1);
      element(rb,'span','● Below IHSG').style.color=tone(-1);
      element(rb,'small','Annualized vol  ×  period return');
      curves(path,focus,w);
      scatter(risk,visible.length?visible:rows,focus,pick);
      jump.textContent=focus.symbol+' → Chart';
    }
    function pick(r){
      saved.symbol=r.symbol;focus=r;
      offset=Math.floor(visible.indexOf(r)/25)*25;
      render();
    }
    function render(){
      visible=rows.filter(r=>r.symbol.includes(search.value.trim().toUpperCase())).sort((a,b)=>{
        const x=a[saved.key],y=b[saved.key];
        return (x==null||y==null?Number(x==null)-Number(y==null):saved.order*(typeof x==='string'?x.localeCompare(y):x-y))||a.symbol.localeCompare(b.symbol);
      });
      if(visible.length&&visible.indexOf(focus)<0)focus=visible[0];
      screen.disabled=jump.disabled=charts.hidden=visible.length===0;
      if(visible.length)draw();
      head.replaceChildren();body.replaceChildren();pager.replaceChildren();
      for(const [key,title] of Object.entries(columns)){
        const th=element(head,'th'),active=key===saved.key;
        if(active)th.setAttribute('aria-sort',saved.order===1?'ascending':'descending');
        const button=action(th,title+(active?saved.order===1?' ↑':' ↓':''),()=>{
          saved.order=active?-saved.order:-1;saved.key=key;offset=0;render();
          head.querySelector('[aria-sort] button').focus({preventScroll:true});
        });
        button.title='Sort by '+title;
      }
      for(const r of visible.slice(offset,offset+25)){
        const tr=element(body,'tr');
        tr.classList.toggle('is-current',focus===r);
        tr.onclick=()=>{pick(r);body.querySelector('.is-current button')?.focus({preventScroll:true});};
        for(const key of Object.keys(columns)){
          const td=element(tr,'td');
          if(key==='symbol')action(td,r.symbol,()=>{}).setAttribute('aria-pressed',String(focus===r));
          else td.textContent=fixed(r[key]);
          if(key==='percentile')td.style.setProperty('--rank',r.percentile+'%');
          if(['momentum','excess','drawdown'].includes(key))td.style.color=tone(r[key]);
        }
      }
      element(pager,'small',visible.length?(offset+1)+'–'+Math.min(visible.length,offset+25)+' of '+visible.length:'No ticker matches');
      if(visible.length>25){
        action(pager,'Previous',()=>{offset-=25;render();}).disabled=offset===0;
        action(pager,'Next',()=>{offset+=25;render();}).disabled=offset+25>=visible.length;
      }
    }
    search.oninput=()=>{offset=0;render();};
    render();
  }
  function mount(page){
    const root=block(page,'factor-lab'),bar=block(root,'factor-bar');
    element(bar,'h2','Cross-section');
    const demo=screenerData.metadata?.scope==='demo';
    const options={selected:'Watchlist + chart',all:'All equities'};
    if(screening)options.matches='Screen results · '+screening.size;
    const universe=select(bar,'Study universe',options,saved.universe??(demo?'all':'selected'),schedule);
    const n=select(bar,'Return window',{21:'1 month · 21D',63:'3 months · 63D',126:'6 months · 126D',252:'1 year · 252D'},saved.n,schedule);

    const cancel=action(bar,'Stop',reset);cancel.hidden=true;
    const status=element(root,'p');status.setAttribute('role','status');
    const body=block(root,'factor-results');
    const info=element(root,'details');element(info,'summary','Methodology & limitations');
    element(info,'p','Complete daily price paths only. Rank is the return mid-percentile of the eligible universe before ticker search. Active is return minus IHSG in percentage points. TE and volatility use sample standard deviations of daily active and raw returns × √252. Max DD measures the worst decline from a preceding peak within the window. Beta and Pearson correlation use matching daily returns.');
    element(info,'p','Observed IHSG sessions may have gaps. Current membership can bias history. Prices may reflect corporate actions. Liquidity, dividends, fees and fills are not modeled. A complete series can still be illiquid. Screening carries selected tickers into the latest snapshot.');
    let job=0,timer;

    function schedule(){
      clearTimeout(timer);reset();
      status.textContent='Aligning sessions…';
      timer=setTimeout(()=>{if(root.isConnected)scan();},160);
    }
    function reset(){
      job++;body.replaceChildren();cancel.hidden=true;
      status.textContent='Ready · '+dailySource()+' · All equities loads each available daily history.';
    }
    async function scan(){
      reset();
      const id=job,alive=()=>root.isConnected&&id===job;
      saved.n=n.value;saved.universe=universe.value;
      const members=saved.universe==='matches'?screening:saved.universe==='selected'?new Set([activeSymbol(),...pinnedTickers]):null;
      const symbols=market.getSymbols().filter(s=>s!=='IHSG'&&(!members||members.has(s))).sort();
      const end=market.getSnapshot('IHSG')?.last_date,key=[dailySource(),end,saved.n,...symbols].join('/');
      cancel.hidden=false;
      try{
        status.textContent='Checking benchmark…';
        const index=(await Intelligence.history('IHSG'))?.['1d'].candles;
        if(!alive())return;
        if(!index)throw Error('IHSG unavailable');
        await market.loadCoverage();
        if(!alive())return;
        if(market.coverage?.excluded?.includes('IHSG'))throw Error('IHSG OHLC warning');
        const w=FactorStudy.windowOf(index,+saved.n,end);
        if(cache?.key!==key||cache.excluded.some(r=>r.reason==='History unavailable')){
          const rows=[],excluded=[],warnings=new Set(market.coverage?.excluded);
          for(let i=0;i<symbols.length;i+=8){
            if(!alive())return;
            status.textContent='Aligning '+i+' / '+symbols.length+' with IHSG…';
            const group=await Promise.all(symbols.slice(i,i+8).map(async symbol=>{
              if(warnings.has(symbol))return {symbol,reason:'OHLC warning'};
              if(market.getSnapshot(symbol)?.last_date!==end)return {symbol,reason:'Snapshot mismatch'};
              const data=await Intelligence.history(symbol);
              return FactorStudy.measure(w,symbol,data?.['1d'].candles);
            }));
            for(const r of group)(r.reason?excluded:rows).push(r);
          }
          if(!alive())return;
          cache={key,w,rows:FactorStudy.score(rows),excluded};
        }
        status.textContent=dailySource()+'   /   '+w.start+' → '+w.end+'   /   Daily close · IHSG benchmark';
        results(body,cache);
        if(cache.excluded.some(r=>r.reason==='History unavailable'))action(body,'Retry history',scan);
      }catch(e){if(alive()){status.textContent=e.message+' · Check history or shorten the window.';action(body,'Retry history',scan);}}
      finally{if(alive()){cancel.hidden=true;}}
    }
    scan();
  }
  return {mount,fromScreen,reset(){cache=screening=null;saved.universe=saved.symbol=null;}};
})();
