// Rotation adapters only. All returns and four-bar comparisons come from MarketMath.rotation.
const RotationWorkspace=(()=>{
  const math=typeof module==='undefined'?MarketMath:require('../analysis/breadth');
  const phases={LEADING:'#32bdad',WEAKENING:'#dfb955',LAGGING:'#ef6872',IMPROVING:'#68acff'};
  const palette=['#39caba','#70acff','#e4b652','#ef7985','#b799f5','#64cf87','#e88f53','#60d1ec','#eb92ce','#b3ce65','#989ffc'];
  const state={tab:'Sector',mode:'sector',theme:'theme',selections:new Map(),hidden:new Set(),
    frame:'1d',window:'20',trail:'10',labels:'on',quadrant:'all',benchmark:'sector'};
  const cache=new WeakMap();
  const replayBars=12,maxTrail=20;
  function liquidity(rows){
    const bands=[['≥100',100],['10–<100',10],['1–<10',1],['<1',0]].map(([name,min])=>
      ({name:name+' bn',min,mode:'liquidity',members:[]}));
    for(const r of rows)if(Number.isFinite(r.tx_miliar)&&r.tx_miliar>0)
      bands.find(b=>r.tx_miliar>=b.min).members.push(r.ticker);
    return bands.filter(b=>b.members.length);
  }
  function relative(points,sector){
    // Both sides already use the same IHSG denominator. Dividing cancels it
    // without constructing a sector price series or filling missing dates.
    return points.flatMap(p=>{
      const b=sector.get(p.date);
      return b?.x>0&&b.y>0?[{...p,x:100*p.x/b.x,y:100*p.y/b.y,benchmark:b.change,sectorN:b.n}]:[];
    });
  }
  function calculate(input,universe,window,sector){
    const {index,series}=input;
    const dates=new Map(index.map((b,i)=>[b.time,i]));
    function points(members){
      return math.rotation(index,series,members,window,replayBars+maxTrail-1).filter(p=>{
        const i=dates.get(p.date);
        return [i,i-window,i-4,i-window-4].every(k=>index[k]?.close>0)&&
          Number.isFinite(p.x)&&Number.isFinite(p.y);
      });
    }
    const bench=sector&&new Map(points(sector.members).map(p=>[p.date,p]));
    return universe.map((g,i)=>{
      const raw=points(g.members);
      const path=bench?relative(raw,bench):raw;
      return {...g,history:input,color:palette[i%palette.length],id:g.mode+'/'+g.name,
        points:new Map(path.map(p=>[dates.get(p.date),p]))};
    });
  }

  function mount(root,data,table,svg,{groups,modes,current,custom,date,load,destination}){
    const {block,select,open,fmt}=ResearchDesk;
    const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—';
    const dec=x=>Number.isFinite(x)?x.toFixed(1):'—';
    const thematic=['theme','rrg_theme','rrg_konglo','custom'];
    const catalog=()=>groups(data);
    const sectors=catalog().filter(g=>g.mode==='sector');
    const sectorName=()=>sectors.find(g=>g.name===sector.value);
    const selectedKey=()=>state.tab==='Stock'?'stock/'+sector.value:state.tab==='Liquidity'?'liquidity':mode.value;
    let universe=[],results=[],index=[],cursor=0,version=0,timer,playTimer,selected,rows=[],hover;
    let sectorBenchmark=null,description='',chartSize;
    root.className='rotation-workspace';
    const tabs=element(root,'nav');tabs.className='market-tabs rotation-tabs';
    document.querySelector('#shell-head h1').after(tabs);
    const mobile=tabs.cloneNode();root.prepend(mobile);
    const buttons=[];
    for(const nav of [tabs,mobile]){
      nav.setAttribute('aria-label','Rotation views');
      for(const title of ['Sector','Stock','Liquidity','Thematic']){
        buttons.push([title,action(nav,title,()=>switchTab(title))]);
      }
    }
    const bar=block(root,'rrg-controls');
    const mode=select(bar,'Universe',modes,state.mode,chooseMode);
    const sector=select(bar,'Stock sector',Object.fromEntries(sectors.map(g=>[g.name,g.name])),state.selections.get('sector'),reset);
    const bench=select(bar,'Stock benchmark',{sector:'vs Sector',ihsg:'vs IHSG'},state.benchmark,reset);
    const benchmark=element(bar,'span','vs IHSG');benchmark.className='rrg-benchmark';
    const frame=select(bar,'Interval',{'1d':'Daily','1w':'Weekly'},state.frame,reset);
    const length=element(bar,'label','Tail');
    const slider=element(length,'input');slider.type='range';slider.min=4;slider.max=maxTrail;slider.value=state.trail;
    slider.ariaLabel='Trail length';
    const trail=select(length,'Trail',Object.fromEntries(Array.from({length:maxTrail-3},(_,i)=>[i+4,i+4])),state.trail,value=>{
      state.trail=slider.value=value;draw();
    });
    slider.oninput=()=>{state.trail=trail.value=slider.value;draw();};
    const filters=block(bar,'rrg-phases');
    for(const phase of ['all',...Object.keys(phases)]){
      const button=action(filters,phase[0].toUpperCase()+phase.slice(1).toLowerCase(),()=>{
        state.quadrant=phase;draw();
      });
      button.dataset.phase=phase;button.style.setProperty('--phase',phases[phase]||'var(--accent)');
    }
    const play=action(bar,'▶ Play Trail',togglePlay);play.className='rrg-play';
    const stamp=element(bar,'time','—');
    const latest=action(bar,'Latest',()=>{stop();cursor=index.length-1;draw();});
    latest.hidden=true;
    const progress=element(root,'div');progress.className='rrg-status';progress.role='status';
    const board=block(root,'rotation-board');
    const chart=element(board,'article'),head=block(chart,'rrg-head');
    element(head,'strong','Relative Rotation Graph');
    element(head,'span','Hover to focus · Click to inspect');
    const surface=block(chart,'rrg-surface');
    const plot=svg(surface,'svg',{class:'rotation-plot',role:'group','aria-label':'Relative strength versus momentum'});
    const tip=element(surface,'output');tip.hidden=true;
    const notice=element(surface,'p');notice.className='rotation-notice';notice.hidden=true;
    const foot=block(chart,'rrg-foot');
    element(foot,'span','Relative strength →  ·  Momentum ↑');
    element(foot,'span','Neutral 100 / 100');
    const side=element(board,'article');side.id='rotation-matrix';
    const heading=block(side,'rrg-head'),title=element(heading,'strong','Momentum ranking');
    const pick=element(heading,'select');pick.ariaLabel='Basket';
    const ranking=block(side,'market-table');
    const detail=block(side,'rrg-inspect');
    const options=block(root,'rrg-options');
    const windowSize=select(options,'Return window',{5:'5 bars',20:'20 bars',60:'60 bars',120:'120 bars'},state.window,reset);
    const labels=select(options,'Labels',{on:'Show labels',off:'Hide labels'},state.labels,v=>{state.labels=v;plotData();});
    const meta=element(options,'span');
    const more=element(root,'div');more.className='rrg-more';
    const technical=element(root,'details');
    element(technical,'summary','Sector & industry dashboard · daily snapshot');
    technical.ontoggle=()=>{
      if(!technical.open||technical.querySelector('.scan-views'))return;
      const daily=current();
      element(technical,'p',date()+' · '+daily.length+' current equities · independent of rotation interval');
      const display=scanViews(technical,render,true);
      const output=element(technical,'section');
      function render(){output.replaceChildren();display(output,daily,false);}
      render();
    };
    const edit=element(root,'details');element(edit,'summary','Manage personal baskets');
    const name=element(edit,'input');name.placeholder='Basket name';
    const codes=element(edit,'input');codes.placeholder='Symbols separated by commas';codes.size=40;
    action(edit,'Save basket',()=>{
      const members=[...new Set(codes.value.toUpperCase().split(/[\s,]+/).filter(Boolean))];
      if(!name.value.trim()||!members.length||members.some(s=>!market.getSnapshot(s)||s==='IHSG'))return showToast('Enter a name and available equity symbols');
      const item={name:name.value.trim(),members};
      preferences.write('baskets15',[item,...custom().filter(g=>g.name!==item.name)]);
      state.selections.set('custom',item.name);state.theme='custom';switchTab('Thematic');
    });
    action(edit,'Delete selected basket',()=>{
      if(selected?.mode==='custom'&&confirm('Delete '+selected.name+'?')){
        preferences.write('baskets15',custom().filter(g=>g.name!==selected.name));reset();
      }
    });
    function chooseMode(value){
      const tab=thematic.includes(value)?'Thematic':'Sector';
      state[tab==='Sector'?'mode':'theme']=value;
      switchTab(tab);
    }
    function switchTab(tab){
      state.tab=tab;
      for(const [key,b] of buttons)b.setAttribute('aria-pressed',key===tab);
      const stock=tab==='Stock';
      mode.hidden=stock||tab==='Liquidity';
      sector.hidden=bench.hidden=!stock;benchmark.hidden=stock;
      const available=new Set(catalog().map(g=>g.mode));
      for(const option of mode.options){
        option.disabled=option.value!=='custom'&&!available.has(option.value);
        option.text=modes[option.value]+(option.disabled?' · N/A':'');
      }
      mode.value=tab==='Thematic'?state.theme:state.mode;
      if(tab==='Thematic'&&!available.has(mode.value)&&mode.value!=='custom')
        mode.value=thematic.find(m=>available.has(m))||'custom';
      if(stock&&state.selections.has('sector'))sector.value=state.selections.get('sector');
      state.quadrant='all';
      reset();
    }
    function reset(){
      stop();clearTimeout(timer);version++;
      state.frame=frame.value;state.window=windowSize.value;state.benchmark=bench.value;
      sectorBenchmark=null;
      const tab=state.tab;
      if(tab==='Stock'){
        const group=sectorName();
        if(group)state.selections.set('sector',group.name);
        universe=(group?.members||[]).map(s=>({name:s,mode:'stock',members:[s]}));
        sectorBenchmark=bench.value==='sector'?group:null;
        description=(group?.name||'No profile sectors')+' · '+(sectorBenchmark?'equal-weight sector benchmark':'IHSG benchmark');
      }else if(tab==='Liquidity'){
        universe=liquidity(current());
        description='Daily value proxy · Rp bn · '+date()+' · '+universe.reduce((n,g)=>n+g.members.length,0)+' current positive values · stale, missing and zero excluded';
      }else{
        universe=catalog().filter(g=>g.mode===mode.value);
        description=modes[mode.value]+(mode.value==='rrg'?' · sample baskets':'');
      }
      results=[];index=[];selected=null;cursor=0;hover=null;
      meta.textContent='Equal-weight price returns · current membership · ≥50% paired · momentum compares four bars';
      pick.replaceChildren(...universe.map(g=>new Option(g.name,g.name,false,state.selections.get(selectedKey())===g.name)));
      pick.disabled=!universe.length;
      draw();
      if(!universe.length){
        progress.textContent=description+' · No eligible membership in this snapshot';
        return;
      }
      progress.textContent=description+' · Aligning observations…';
      timer=setTimeout(calculateView,100);
    }
    async function calculateView(){
      if(!root.isConnected)return;
      const token=version,tf=frame.value;
      const names=[...new Set(universe.flatMap(g=>g.members))];
      const status=element(progress,'span');
      try{
        // Bound retained histories to one interval per snapshot. Missing data is retried.
        let stored=cache.get(screenerData);
        if(stored?.tf!==tf){stored={tf,series:new Map()};cache.set(screenerData,stored);}
        const missing=names.filter(s=>!stored.series.has(s));
        if(missing.length||!stored.index){
          const input=await load(root,tf,missing,status,()=>token===version);
          if(!input||token!==version||!root.isConnected)return;
          stored.index=input.index;
          for(const [s,bars] of input.series)stored.series.set(s,bars);
        }
        index=stored.index;
        const input={index,series:stored.series};
        results=calculate(input,universe,+windowSize.value,sectorBenchmark);
        cursor=index.length-1;
        draw();
      }catch(e){
        if(token!==version)return;
        progress.textContent=description+' · '+e.message;
        notice.hidden=false;notice.textContent='Rotation history unavailable.';
      }
    }
    function stop(){
      clearInterval(playTimer);playTimer=null;
      play.textContent='▶ Play Trail';
    }
    function togglePlay(){
      if(playTimer){stop();return;}
      if(cursor===index.length-1)cursor=Math.max(0,index.length-replayBars);
      play.textContent='Ⅱ Pause';
      playTimer=setInterval(()=>{
        if(!root.isConnected){stop();return;}
        cursor++;
        if(cursor>=index.length-1)stop();
        draw();
      },750);
      draw();
    }
    function phaseBadge(parent,g){
      const badge=element(parent,'span',g.zone||'—');
      badge.className='rrg-badge';badge.style.color=phases[g.zone]||'var(--text-muted)';
      return badge;
    }
    function draw(){
      const time=index[cursor]?.time;
      stamp.textContent=time||'—';
      latest.hidden=!time||cursor===index.length-1;
      play.disabled=index.length<2||!results.some(g=>g.points.size);
      for(const btn of filters.children)btn.setAttribute('aria-pressed',btn.dataset.phase===state.quadrant);
      for(const g of results){
        g.point=g.points.get(cursor);g.zone=g.point?RegimeStudy.zone(g.point):null;
      }
      const eligible=results.filter(g=>g.point).length;
      rows=results.filter(g=>state.quadrant==='all'||state.quadrant===g.zone)
        .sort((a,b)=>(b.point?.y??-Infinity)-(a.point?.y??-Infinity)||a.name.localeCompare(b.name));
      if(time)progress.textContent=description+' · '+eligible+'/'+universe.length+' eligible · '+windowSize.value+' bars · '+time+
        (sectorBenchmark?' · sector paired '+(rows.find(g=>g.point)?.point.sectorN??'—')+'/'+sectorBenchmark.members.length:'');
      title.textContent='Momentum ranking ('+rows.length+')';
      ranking.replaceChildren();
      const grid=element(ranking,'table');
      const row=grid.createTHead().insertRow();
      for(const label of [state.tab==='Stock'?'Stock':'Basket','Phase','RS','Mom',windowSize.value+'B %'])element(row,'th',label);
      const body=grid.createTBody();
      for(const g of rows){
        const tr=body.insertRow(),cell=tr.insertCell(),p=g.point;
        g.tr=tr;
        const label=block(cell,'rrg-name');
        const check=element(label,'input');check.type='checkbox';check.checked=!state.hidden.has(g.id);
        check.ariaLabel='Show '+g.name;check.disabled=!p;
        check.onclick=e=>e.stopPropagation();
        check.onchange=()=>{
          if(check.checked)state.hidden.delete(g.id);else state.hidden.add(g.id);
          plotData();
        };
        const dot=element(label,'i');dot.style.background=g.color;
        const choose=element(label,'button',g.name);choose.type='button';choose.title=g.name;
        tr.onclick=()=>focus(g);
        tr.onmouseenter=()=>highlight(g);tr.onmouseleave=()=>highlight(null);
        const badge=phaseBadge(tr.insertCell(),g);badge.title=g.zone||'Missing endpoints or insufficient pairs';
        badge.textContent=g.zone?.slice(0,4)||'—';
        for(const v of [p?.x,p?.y])tr.insertCell().textContent=dec(v);
        const move=tr.insertCell();move.textContent=pct(p?.change);
        if(p)move.style.color=p.change>0?'var(--bull)':p.change<0?'var(--bear)':'';
      }
      const target=rows.find(g=>g.name===pick.value)||rows[0];
      focus(target);
      plotData();
    }
    pick.onchange=()=>{
      const g=results.find(item=>item.name===pick.value);
      if(!g)return;
      if(!rows.includes(g)){state.quadrant='all';draw();}
      else focus(g);
      g.tr?.scrollIntoView({block:'nearest'});
    };
    function highlight(g){
      hover=g;
      for(const item of rows){
        item.tr.classList.toggle('rrg-current',item===selected);
        item.tr.classList.toggle('rrg-hover',item===hover);
        if(!item.node)continue;
        item.node.classList.toggle('rrg-focus',item===(hover||selected));
        item.node.classList.toggle('rrg-dim',!!hover&&item!==hover);
        item.node.setAttribute('aria-pressed',item===selected);
      }
    }
    function focus(g){
      selected=g;
      detail.replaceChildren();more.replaceChildren();highlight(null);
      if(!g)return;
      pick.value=g.name;
      state.selections.set(selectedKey(),g.name);
      if(g.mode==='custom'){name.value=g.name;codes.value=g.members.join(', ');}
      const h=block(detail,'rrg-head');
      element(h,'h3',g.name);phaseBadge(h,g);
      const p=g.point;
      const stats=element(detail,'p',p?
        p.n+'/'+g.members.length+' paired · '+pct(p.change)+' vs '+pct(p.benchmark)+' · '+Math.round(p.breadth)+'% positive':
        'Unranked · missing endpoints or below 50% paired coverage');
      stats.title='Price return over '+windowSize.value+' bars versus '+(sectorBenchmark?.name||'IHSG');
      const actions=block(detail,'rrg-actions');
      if(g.mode==='sector')action(actions,'Stock rotation →',()=>switchTab('Stock'));
      if(g.mode==='stock')action(actions,'Chart →',()=>open(g.name));
      action(actions,'Screen members ↗',()=>ResearchDesk.launch({basket:{name:g.name,members:g.members}}));
      // The detail table is explicitly dated. Never present the snapshot as a replay observation.
      if(cursor!==index.length-1){
        element(detail,'small','Historical frame · current membership');
        return;
      }
      const members=g.members.map(market.getSnapshot).filter(r=>r&&r.last_date===date()).sort((a,b)=>b.change_pct-a.change_pct);
      const preview=block(detail,'rrg-preview');
      if(members.length)element(preview,'small','1D');
      for(const row of members.slice(0,4)){
        const chip=action(preview,row.ticker+' ',()=>open(row.ticker));
        const change=element(chip,'span',pct(row.change_pct));
        change.style.color=row.change_pct>0?'var(--bull)':row.change_pct<0?'var(--bear)':'';
      }
      if(!members.length)element(preview,'small','No current members');
      actions.before(preview);
      const daily=element(more,'details');
      const summary=element(daily,'summary',g.name+' · Daily members · '+date()+' · '+members.length+'/'+g.members.length+' current · '+members.filter(r=>r.change_pct>0).length+' advancing');
      summary.title='Daily snapshot independent of chart interval';
      const missing=g.members.filter(s=>market.getSnapshot(s)?.last_date!==date());
      if(missing.length)element(daily,'p','Outside daily session · '+missing.map(s=>s+' ('+(market.getSnapshot(s)?.last_date||'no snapshot')+')').join(', '));
      daily.ontoggle=()=>{
        if(daily.open&&!daily.querySelector('table'))
          table(daily,['Members','Close','Change'],members.map(r=>[td=>action(td,r.ticker,()=>open(r.ticker)),fmt(r.close),pct(r.change_pct)]));
      };
      if(!sectorBenchmark)rotationResearch(more,g,+windowSize.value,frame.value);
      if(g.members.length>=20){
        const button=action(more,'Daily basket sentiment',async()=>{
          button.disabled=true;
          const status=element(more,'small');
          try{
            const input=frame.value==='1d'?g.history:await load(more,'1d',g.members,status);
            if(!input||!status.isConnected)return;
            const basket=g.members.map(s=>input.series.get(s)||Array(input.index.length).fill(null));
            const data=MarketMath.sentiment(input.index,basket);
            const row=data.sessions.at(-1);
            sentimentResearch(more,input.index,basket,data.sessions);
            status.textContent=row?.label?row.time+' · '+row.label+' '+fmt(row.score)+' · '+row.n+' paired · IHSG momentum & volatility':'Insufficient history or coverage';
          }catch(e){status.textContent=e.message;}
        });
      }
    }
    function plotData(){
      plot.replaceChildren();tip.hidden=true;
      const w=Math.max(240,surface.clientWidth),h=Math.max(240,surface.clientHeight);
      chartSize=w+'x'+h;
      plot.setAttribute('viewBox','0 0 '+w+' '+h);
      const left=43,top=13,right=w-16,bottom=h-29,cx=(left+right)/2,cy=(top+bottom)/2;
      const visible=rows.filter(g=>g.point&&!state.hidden.has(g.id));
      notice.hidden=visible.length>0;
      notice.textContent=!universe.length?'No matching classifications':!index.length?'Aligning observations…':
        !rows.length?'No observations in this quadrant':rows.some(g=>g.point)?'All trails hidden':'Insufficient shared observations';
      for(const [zone,color] of Object.entries(phases)){
        const east=['LEADING','WEAKENING'].includes(zone),north=['LEADING','IMPROVING'].includes(zone);
        svg(plot,'rect',{x:east?cx:left,y:north?top:cy,width:cx-left,height:cy-top,fill:color,opacity:.065});
        svg(plot,'text',{x:east?right-8:left+8,y:north?top+16:bottom-9,'text-anchor':east?'end':'start',fill:color,class:'rrg-zone'},zone);
      }
      svg(plot,'path',{d:'M'+cx+' '+top+'V'+bottom+'M'+left+' '+cy+'H'+right,stroke:'currentColor',opacity:.28,'stroke-dasharray':'4 3'});
      // Freeze the scale across playback frames. A data gap is a break, never an interpolated date.
      const values=results.flatMap(g=>[...g.points.values()]);
      const extent=key=>Math.max(.1,...values.map(p=>Math.abs(p[key]-100)))*1.1;
      const dx=extent('x'),dy=extent('y');
      const x=v=>cx+(cx-left)*(v-100)/dx,y=v=>cy-(cy-top)*(v-100)/dy;
      const steps=w<460?2:4;
      for(let i=1-steps;i<steps;i++){
        const a=100+dx*i/steps,b=100+dy*i/steps;
        svg(plot,'text',{x:x(a),y:bottom+17,'text-anchor':'middle',class:'rrg-tick'},a.toFixed(dx<1?2:1));
        svg(plot,'text',{x:left-6,y:y(b)+3,'text-anchor':'end',class:'rrg-tick'},b.toFixed(dy<1?2:1));
      }
      const occupied=[];
      for(const g of rows)g.node=null;
      for(const g of visible){
        const group=svg(plot,'g',{'data-name':g.name,role:'button',tabindex:0,'aria-label':g.name+' · '+g.zone,fill:g.color});
        g.node=group;
        const point=i=>{
          const p=g.points.get(i);
          return p&&{x:x(p.x),y:y(p.y),p};
        };
        const start=Math.max(0,cursor-Number(trail.value)+1);
        const showTip=(pt,event)=>{
          const p=pt.p;
          tip.textContent=g.name+' · '+p.date+' · RS '+dec(p.x)+' · Mom '+dec(p.y)+' · '+p.n+'/'+g.members.length+' paired';
          tip.hidden=false;
          const box=surface.getBoundingClientRect();
          const px=event?event.clientX-box.left:pt.x,py=event?event.clientY-box.top:pt.y;
          tip.style.left=Math.max(2,Math.min(w-tip.offsetWidth-4,px+12))+'px';
          tip.style.top=Math.max(2,Math.min(h-tip.offsetHeight-4,py-36))+'px';
        };
        for(let i=start;i<=cursor;i++){
          const b=point(i);if(!b)continue;
          const a=i>start&&point(i-1),opacity=.2+.8*(i-start+1)/(cursor-start+1);
          if(a){
            const prev=i-1>start&&point(i-2)||a,next=i<cursor&&point(i+1)||b;
            // Bounded cubic tangents soften joins without overshooting either observation.
            const bound=(q,v)=>Math.min(Math.max(a[q],b[q]),Math.max(Math.min(a[q],b[q]),v));
            const c=q=>bound(q,a[q]+(b[q]-prev[q])/6);
            const d=q=>bound(q,b[q]-(next[q]-a[q])/6);
            const path=svg(group,'path',{d:'M'+a.x+' '+a.y+'C'+c('x')+' '+c('y')+' '+d('x')+' '+d('y')+' '+b.x+' '+b.y,
              stroke:g.color,fill:'none',opacity,'stroke-linecap':'round',class:i===cursor&&playTimer?'rrg-advance':'',pathLength:1});
            path.onpointermove=e=>showTip(b,e);
          }
          const node=svg(group,'circle',{cx:b.x,cy:b.y,r:i===cursor?5.5:2,opacity,'data-date':b.p.date});
          node.onpointermove=e=>showTip(b,e);
        }
        const end=point(cursor),east=end.x>cx;
        svg(group,'circle',{cx:end.x,cy:end.y,r:9,stroke:'var(--accent)',fill:'none','stroke-width':2,class:'rrg-ring','pointer-events':'none'});
        svg(group,'circle',{cx:end.x,cy:end.y,r:2,fill:'var(--bg-main)','pointer-events':'none'});
        const fits=labels.value==='on'&&occupied.length<14&&!occupied.some(a=>Math.abs(a.x-end.x)<110&&Math.abs(a.y-end.y)<16);
        const label=svg(group,'text',{x:end.x+(east?-12:12),y:end.y-9,'text-anchor':east?'end':'start',class:fits?'rrg-label':'rrg-extra'},g.name.slice(0,w<460?14:22));
        if(labels.value==='off')label.remove();
        if(fits)occupied.push(end);
        group.onpointerenter=()=>highlight(g);
        group.onfocus=()=>{highlight(g);showTip(end);};
        group.onpointerleave=group.onblur=()=>{highlight(null);tip.hidden=true;};
        group.onclick=()=>{focus(g);g.tr.scrollIntoView({block:'nearest'});};
        group.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();group.onclick();}};
      }
      highlight(null);
    }
    const observer=new ResizeObserver(()=>{
      if(!root.isConnected){observer.disconnect();stop();return;}
      if(chartSize!==surface.clientWidth+'x'+surface.clientHeight)plotData();
    });
    observer.observe(surface);
    if(destination&&Object.hasOwn(modes,destination))chooseMode(destination);
    else{
      const phase=state.quadrant;
      switchTab(state.tab);state.quadrant=phase;draw();
    }
  }
  return {mount,liquidity,relative,calculate};
})();
if(typeof module!=='undefined')module.exports=RotationWorkspace;
