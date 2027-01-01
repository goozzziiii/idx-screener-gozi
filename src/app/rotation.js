// Rotation adapters only. All returns and four-bar comparisons come from MarketMath.rotation.
const RotationWorkspace=(()=>{
  const math=typeof module==='undefined'?MarketMath:require('../analysis/breadth');
  const phases={LEADING:'#32bdad',WEAKENING:'#dfb955',LAGGING:'#ef6872',IMPROVING:'#68acff'};
  const palette=['#39caba','#70acff','#e4b652','#ef7985','#b799f5','#64cf87','#e88f53','#60d1ec','#eb92ce','#b3ce65','#989ffc'];
  // Presentation catalog mirrors backend/gozi/membership.py KNOWN. Never infer its members.
  const broad=['IDX30','LQ45','IDX80','KOMPAS100'];
  const thematicCodes=['ISSI','JII','JII70','IDX-MES BUMN 17','IDXSHAGROW','IDXHIDIV20','IDXESGL','IDXV30','IDXG30','IDXQ30','IDXBUMN20'];
  const state={tab:'Sector',mode:'sector',theme:'theme',liquidity:'liquidity',stockGroup:'',limits:{Stock:'10',Thematic:'10',industry:'10',sector:'all',rrg:'all'},
    selections:new Map(),hidden:new Set(),
    frame:'1d',window:'20',trail:'10',labels:'on',quadrant:'all',benchmark:'sector'};
  // One bounded set of computed paths per shared benchmark. Entries never hold DOM nodes.
  let cache=new WeakMap();
  const replayBars=12,maxTrail=20;
  // Monotone display coordinates: keep ordinary moves linear and reserve the outer
  // quarter for genuinely extreme observations. Axis labels use the exact inverse.
  function axisScale(values){
    const deviations=values.map(v=>Math.abs(v-100)).filter(v=>v>0).sort((a,b)=>a-b);
    const max=Math.max(.1,deviations.at(-1)||0);
    const knee=Math.max(.05,deviations[Math.floor(deviations.length*.85)]||max);
    const compressed=max>knee*2.5;
    const split=compressed ? .75 : 1;
    const core=compressed?knee:max;
    const signed=(x,n)=>Math.sign(x)*n;
    return {
      compressed,
      project(value){
        const d=Math.abs(value-100);
        return signed(value-100,d<=core?split*d/core:split+(1-split)*(d-core)/(max-core));
      },
      value(t){
        const d=Math.abs(t);
        return 100+signed(t,d<=split?core*d/split:core+(max-core)*(d-split)/(1-split));
      }
    };
  }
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
  function calculate(input,universe,window,sector,paths){
    const {index,series}=input;
    const dates=new Map(index.map((b,i)=>[b.time,i]));
    function points(members){
      const key=window+'/'+members.join(',');
      if(paths?.has(key))return paths.get(key);
      const result=math.rotation(index,series,members,window,replayBars+maxTrail-1).filter(p=>{
        const i=dates.get(p.date);
        return [i,i-window,i-4,i-window-4].every(k=>index[k]?.close>0)&&
          Number.isFinite(p.x)&&Number.isFinite(p.y);
      });
      const entry={points:result};
      if(paths&&members.every(s=>series.has(s))){
        paths.set(key,entry);
        if(paths.size>1024)paths.delete(paths.keys().next().value);
      }
      return entry;
    }
    const bench=sector&&new Map(points(sector.members).points.map(p=>[p.date,p]));
    return universe.map((g,i)=>{
      const study=points(g.members),raw=study.points;
      const path=bench?relative(raw,bench):raw;
      return {...g,study,history:input,color:palette[i%palette.length],id:g.mode+'/'+g.name,
        points:new Map(path.map(p=>[dates.get(p.date),p]))};
    });
  }

  // Keep the existing selection models and callbacks, including lazily mounted research tools.
  // A single top-layer list avoids clipping against the plot and the scrollable ranking.
  function themedPickers(root){
    const menu=element(root,'div');menu.className='rrg-menu';menu.popover='auto';
    let trigger;
    menu.ontoggle=()=>trigger?.setAttribute('aria-expanded',menu.matches(':popover-open'));
    function show(model,button){
      if(menu.matches(':popover-open'))menu.hidePopover();
      trigger=button;menu.replaceChildren();
      const search=model.options.length>10?element(menu,'input'):null;
      if(search){search.type='search';search.placeholder='Search…';search.ariaLabel='Search '+model.ariaLabel;}
      const list=element(menu,'div');list.role='listbox';list.ariaLabel=model.ariaLabel;
      function options(){
        list.replaceChildren();
        const term=search?.value.trim().toLowerCase()||'';
        let heading='';
        for(const entry of model.options){
          const section=entry.parentElement.label||'';
          if(![entry.text,section].join(' ').toLowerCase().includes(term))continue;
          if(section&&heading!==section){element(list,'small',section);heading=section;}
          const option=action(list,entry.text,()=>{
            model.value=entry.value;menu.hidePopover();button.focus({preventScroll:true});
            model.dispatchEvent(new Event('change'));sync(model);
          });
          option.role='option';option.dataset.value=entry.value;option.disabled=entry.disabled;
          option.setAttribute('aria-selected',entry.selected);
          if(entry.disabled)element(option,'small','Unavailable');
        }
        if(!list.childElementCount)element(list,'small','No matches');
      }
      options();
      if(search)search.oninput=options;
      menu.onkeydown=e=>{
        const items=[...list.querySelectorAll('button:enabled')],i=items.indexOf(document.activeElement);
        if(e.key==='Enter'&&e.target===search){e.preventDefault();items[0]?.click();}
        if(e.key==='Escape'){menu.hidePopover();button.focus({preventScroll:true});}
        if(['ArrowUp','ArrowDown'].includes(e.key)&&items.length){
          e.preventDefault();items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus();
        }
      };
      const box=button.getBoundingClientRect(),width=Math.min(innerWidth-20,Math.max(225,box.width));
      menu.style.width=width+'px';
      menu.style.left=Math.max(10,Math.min(innerWidth-width-10,box.left))+'px';
      const above=innerHeight-box.bottom<220&&box.top>innerHeight-box.bottom;
      menu.style.maxHeight=Math.max(110,Math.min(365,(above?box.top:innerHeight-box.bottom)-14))+'px';
      menu.style.top=above?'auto':box.bottom+4+'px';
      menu.style.bottom=above?innerHeight-box.top+4+'px':'auto';
      menu.showPopover();
      const chosen=list.querySelector('[aria-selected=true]:enabled')||list.querySelector('button:enabled');
      (search||chosen)?.focus({preventScroll:true});
      if(chosen)list.scrollTop=chosen.offsetTop-list.offsetTop-8;
    }
    function sync(model){
      let button=model.picker;
      if(!button){
        button=model.picker=action(model.parentElement,'',()=>show(model,button));
        model.after(button);model.classList.add('rrg-model');
        button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');
      }
      button.dataset.picker=model.ariaLabel;button.hidden=model.hidden;
      button.disabled=model.disabled||!model.options.length;
      const label=model.selectedOptions[0]?.text||'Unavailable';
      button.title=button.ariaLabel=model.ariaLabel+' · '+label;
      button.textContent=label;
    }
    return parent=>parent.querySelectorAll('select').forEach(sync);
  }

  function mount(root,data,table,svg,{groups,modes,current,custom,date,load,destination}){
    const {block,select,open,fmt}=ResearchDesk;
    const pct=x=>Number.isFinite(x)?(x>0?'+':'')+x.toFixed(2)+'%':'—';
    const dec=x=>Number.isFinite(x)?x.toFixed(1):'—';
    const names={...modes,sector:'Profile Sectors',industry:'Industries',rrg:'IDX Sector Proxies',
      liquidity:'Value Proxy Groups',theme:'Industry Themes',rrg_konglo:'Business Groups',custom:'Custom Baskets'};
    const catalog=()=>groups(data);
    const master=catalog(),official=master.filter(g=>g.mode==='index');
    const profiles=master.filter(g=>['sector','industry'].includes(g.mode));
    const sectorName=()=>profiles.find(g=>g.mode+'/'+g.name===sector.value);
    const selectedKey=()=>state.tab==='Stock'?'stock/'+sector.value:mode.value;
    const enhance=themedPickers(root);
    function section(model,label,choices){
      const optgroup=element(model,'optgroup');optgroup.label=label;
      for(const [key,title,disabled] of choices){
        const option=new Option(title,key);option.disabled=!!disabled;optgroup.append(option);
      }
    }
    let universe=[],results=[],index=[],cursor=0,version=0,playTimer,selected,rows=[],hover;
    let sectorBenchmark=null,description='',chartSize;
    root.className='rotation-workspace';
    const tabs=element(root,'nav');tabs.className='market-tabs rotation-tabs';
    goziShell.attachTabs(root,tabs);
    const mobile=tabs.cloneNode();root.prepend(mobile);
    const buttons=[];
    for(const nav of [tabs,mobile]){
      nav.setAttribute('aria-label','Rotation views');
      for(const title of ['Sector','Stock','Liquidity','Thematic']){
        buttons.push([title,action(nav,title,()=>switchTab(title))]);
      }
    }
    const bar=block(root,'rrg-controls');
    const mode=select(bar,'Universe',{},'',chooseMode);
    const sector=select(bar,'Stock group',{},'',reset);
    for(const key of ['sector','industry'])section(sector,names[key],profiles.filter(g=>g.mode===key)
      .map(g=>[key+'/'+g.name,g.name]).sort((a,b)=>a[1].localeCompare(b[1])));
    const bench=select(bar,'Stock benchmark',{sector:'vs Sector',ihsg:'vs IHSG'},state.benchmark,reset);
    const frame=select(bar,'Interval',{'1d':'Daily','1w':'Weekly'},state.frame,reset);
    const length=element(bar,'label','Tail');
    const slider=element(length,'input');slider.type='range';slider.min=4;slider.max=maxTrail;slider.value=state.trail;
    slider.ariaLabel='Trail length';
    const trail=element(length,'output',state.trail);
    slider.oninput=()=>{state.trail=trail.textContent=slider.value;plotData();};
    const limitKey=()=>state.tab==='Sector'?mode.value:state.tab;
    const limit=select(bar,'Show trails',{10:'Top 10',20:'Top 20',all:'All'},'10',value=>{
      state.limits[limitKey()]=value;plotData();
    });
    const filters=block(root,'rrg-phases');
    for(const [phase,signal] of [['LEADING','RS↑ Mom↑'],['IMPROVING','RS↓ Mom↑'],['WEAKENING','RS↑ Mom↓'],['LAGGING','RS↓ Mom↓']]){
      const label=phase[0]+phase.slice(1).toLowerCase();
      const button=action(filters,'',()=>{
        state.quadrant=state.quadrant===phase?'all':phase;draw();
      });
      button.ariaLabel=label;button.title='Filter '+label+' · select again to clear';
      element(button,'span',label);element(button,'strong','—');element(button,'small',signal);
      button.dataset.phase=phase;button.style.setProperty('--phase',phases[phase]);
    }
    const play=action(bar,'▶ Play Trail',togglePlay);play.className='rrg-play';
    const stamp=element(bar,'time','—');
    const latest=action(bar,'Latest',()=>{stop();cursor=index.length-1;draw();});
    latest.hidden=true;

    const board=block(root,'rotation-board');
    const chart=element(board,'article'),head=block(chart,'rrg-head');
    element(head,'strong','Relative Rotation Graph');
    const progress=element(head,'div');progress.className='rrg-status';progress.role='status';
    const surface=block(chart,'rrg-surface');
    const plot=svg(surface,'svg',{class:'rotation-plot',role:'group','aria-label':'Relative strength versus momentum'});
    const tip=element(surface,'output');tip.hidden=true;
    const notice=element(surface,'p');notice.className='rotation-notice';notice.hidden=true;
    const foot=block(chart,'rrg-foot');
    element(foot,'span','Relative strength →  ·  Momentum ↑');
    const shown=element(foot,'span');
    const side=element(board,'article');side.id='rotation-matrix';
    const heading=block(side,'rrg-head'),title=element(heading,'strong','Momentum ranking');
    const pick=element(heading,'select');pick.ariaLabel='Basket';
    const ranking=block(side,'market-table');
    const detail=block(side,'rrg-inspect');
    const options=block(root,'rrg-options');
    const windowSize=select(options,'Return window',{5:'5 bars',20:'20 bars',60:'60 bars',120:'120 bars'},state.window,reset);
    const labels=select(options,'Labels',{on:'Show labels',off:'Hide labels'},state.labels,v=>{state.labels=v;plotData();});
    const meta=element(options,'span');
    const analysis=block(root,'rrg-analysis');
    const nav=element(analysis,'nav');nav.ariaLabel='Rotation analysis';
    const panes=['Members','Quadrant Transitions','Sector Dashboard'].map((title,i)=>{
      const button=action(nav,title,()=>showPanel(i));
      const panel=block(analysis,'rrg-panel');
      return {button,panel};
    });
    const [more,transitions,technical]=panes.map(p=>p.panel);
    let activePanel=0;
    function showPanel(i){
      activePanel=i;
      panes.forEach(({button,panel},j)=>{
        button.setAttribute('aria-pressed',i===j);
        panel.hidden=i!==j;
      });
      if(i===1&&selected&&!transitions.childElementCount){
        if(sectorBenchmark)element(transitions,'p','Select vs IHSG for quadrant transition research.');
        else{
          rotationResearch(transitions,selected,+windowSize.value,frame.value);
          enhance(transitions);
        }
      }
      if(i!==2||technical.querySelector('.scan-views'))return;
      const daily=current();
      element(technical,'p',date()+' · '+daily.length+' current equities · independent of rotation interval');
      const display=scanViews(technical,render,true);
      const output=element(technical,'section');
      function render(){output.replaceChildren();display(output,daily,false);}
      render();technical.append(edit);enhance(technical);
    }
    showPanel(0);
    const edit=element(technical,'details');element(edit,'summary','Manage personal baskets');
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
      if(state.tab==='Liquidity')state.liquidity=value;
      else if(state.tab==='Thematic')state.theme=value;
      else state.mode=value;
      state.quadrant='all';reset();
    }
    root.chooseRotationMode=value=>{
      if(['theme','rrg_theme','rrg_konglo','custom'].includes(value)){state.theme=value;switchTab('Thematic');}
      else{state.mode=value;switchTab('Sector');}
    };
    function switchTab(tab){
      if(tab==='Stock'&&['sector','industry'].includes(selected?.mode))state.stockGroup=selected.id;
      state.tab=tab;
      for(const [key,b] of buttons)b.setAttribute('aria-pressed',key===tab);
      const stock=tab==='Stock';
      mode.hidden=stock;sector.hidden=bench.hidden=!stock;
      const available=new Set(catalog().map(g=>g.mode));
      mode.replaceChildren();
      const keys=tab==='Sector'?['sector','industry','rrg']:tab==='Liquidity'?['liquidity']:
        ['theme','rrg_konglo','rrg_theme','custom'];
      for(const key of keys){
        const option=new Option(names[key],key);
        option.disabled=!['custom','liquidity'].includes(key)&&!available.has(key);
        mode.add(option);
      }
      if(tab==='Liquidity'||tab==='Thematic'){
        const codes=tab==='Liquidity'?broad:thematicCodes;
        section(mode,tab==='Liquidity'?'Liquidity indices':'Thematic indices',codes.map(code=>
          ['index/'+code,code,!official.some(g=>g.name===code)]));
        const other=official.filter(g=>!broad.includes(g.name)&&!thematicCodes.includes(g.name));
        if(tab==='Thematic'&&other.length)section(mode,'Other verified indices',other.map(g=>['index/'+g.name,g.name]));
      }
      const saved=tab==='Sector'?state.mode:tab==='Liquidity'?state.liquidity:state.theme;
      mode.value=[...mode.options].find(o=>!o.disabled&&o.value===saved)?.value||
        [...mode.options].find(o=>!o.disabled)?.value||keys[0];
      if(stock&&state.stockGroup)sector.value=state.stockGroup;
      state.quadrant='all';
      reset();
    }
    function reset(){
      stop();version++;
      state.frame=frame.value;state.window=windowSize.value;state.benchmark=bench.value;
      sectorBenchmark=null;
      const tab=state.tab;
      limit.hidden=!(limitKey() in state.limits);limit.value=state.limits[limitKey()]||'all';
      if(tab==='Stock'){
        const group=sectorName();
        if(group){state.stockGroup=sector.value;state.selections.set(group.mode,group.name);}
        bench.options[0].text=group?.mode==='industry'?'vs Industry':'vs Sector';
        universe=(group?.members||[]).map(s=>({name:s,mode:'stock',members:[s]}));
        sectorBenchmark=bench.value==='sector'?group:null;
        description=sectorBenchmark?(group.mode==='sector'?'vs Sector':'vs Industry'):'vs IHSG';
      }else if(mode.value.startsWith('index/')){
        const code=mode.value.slice(6);
        const family=broad.includes(code)?broad:thematicCodes.includes(code)?thematicCodes:null;
        universe=official.filter(g=>family?family.includes(g.name):!broad.includes(g.name)&&!thematicCodes.includes(g.name));
        state.selections.set(selectedKey(),code);
        description='Verified · vs IHSG';
      }else if(tab==='Liquidity'){
        universe=liquidity(current());
        description='Rp bn · vs IHSG';
      }else{
        universe=catalog().filter(g=>g.mode===mode.value);
        description=mode.value==='rrg'?'Sample · vs IHSG':'vs IHSG';
      }
      results=[];index=[];selected=null;cursor=0;hover=null;
      meta.textContent='Equal weights · ≥50% paired · current members'+(tab==='Liquidity'&&mode.value==='liquidity'?' · positive value only · '+date():'');
      pick.ariaLabel=tab==='Stock'?'Stock':'Basket';
      if(tab==='Stock')(sector.picker||sector).after(pick);
      else heading.append(pick);
      if(pick.picker)pick.after(pick.picker);
      pick.hidden=mode.value.startsWith('index/')&&tab!=='Stock';
      pick.replaceChildren(...universe.map(g=>new Option(g.name,g.name,false,state.selections.get(selectedKey())===g.name)));
      pick.disabled=!universe.length;
      enhance(root);
      draw();
      if(!universe.length){
        progress.textContent='No eligible membership';
        return;
      }
      progress.textContent=description+' · Aligning observations…';
      calculateView();
    }
    async function calculateView(){
      if(!root.isConnected)return;
      const token=version,tf=frame.value;
      const names=[...new Set(universe.flatMap(g=>g.members))];
      const status=element(progress,'span');
      try{
        const input=await load(root,tf,names,status,()=>token===version);
        if(!input||token!==version||!root.isConnected)return;
        index=input.index;
        if(!cache.has(index))cache.set(index,new Map());
        results=calculate(input,universe,+windowSize.value,sectorBenchmark,cache.get(index));
        cursor=index.length-1;
        draw();
      }catch(e){
        if(token!==version)return;
        progress.textContent=description+' · '+e.message;
        notice.hidden=false;notice.textContent='Rotation history unavailable.';
      }
    }
    root.pause=stop;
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
      for(const btn of filters.children)btn.querySelector('strong').textContent=time?results.filter(g=>g.zone===btn.dataset.phase).length:'—';
      const eligible=results.filter(g=>g.point).length;
      rows=results.filter(g=>g.point&&(state.quadrant==='all'||state.quadrant===g.zone))
        .sort((a,b)=>(b.point?.y??-Infinity)-(a.point?.y??-Infinity)||a.name.localeCompare(b.name));
      if(time)progress.textContent=description+' · '+eligible+'/'+universe.length+' eligible · '+windowSize.value+' bars';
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
        g.check=check;
        check.onchange=()=>{
          if(check.checked){state.hidden.delete(g.id);focus(g);}else state.hidden.add(g.id);
          plotData();
        };
        const dot=element(label,'i');dot.style.background=g.color;
        const choose=element(label,'button',g.name);choose.type='button';choose.title=g.name;
        tr.onclick=()=>{state.hidden.delete(g.id);focus(g);plotData();};
        tr.onmouseenter=()=>highlight(g);tr.onmouseleave=()=>highlight(null);
        const badge=phaseBadge(tr.insertCell(),g);badge.title=g.zone||'Missing endpoints or insufficient pairs';
        badge.textContent=g.zone?.slice(0,4)||'—';
        for(const v of [p?.x,p?.y])tr.insertCell().textContent=dec(v);
        const move=tr.insertCell();move.textContent=pct(p?.change);
        if(p)move.style.color=p.change>0?'var(--bull)':p.change<0?'var(--bear)':'';
      }
      const target=rows.find(g=>g.name===state.selections.get(selectedKey()))||rows[0];
      const ranked=new Set(results.filter(g=>g.point).map(g=>g.name));
      for(const option of pick.options)option.disabled=!ranked.has(option.value);
      pick.disabled=!eligible;
      focus(target);
      plotData();
    }
    pick.onchange=()=>{
      const g=results.find(item=>item.name===pick.value);
      if(!g)return;
      state.hidden.delete(g.id);state.selections.set(selectedKey(),g.name);
      if(!rows.includes(g)){state.quadrant='all';draw();}
      else{focus(g);plotData();}
      g.tr?.scrollIntoView({block:'nearest'});
    };
    function highlight(g){
      hover=g;
      for(const item of rows){
        item.tr.classList.toggle('rrg-current',item===selected);
        item.tr.classList.toggle('rrg-hover',item===hover);
        if(!item.node)continue;
        item.node.classList.toggle('rrg-focus',item===(hover||selected));
        item.node.classList.toggle('rrg-dim',!!hover?.node&&item!==hover);
        item.node.setAttribute('aria-pressed',item===selected);
      }
    }
    function focus(g){
      selected=g;
      detail.replaceChildren();more.replaceChildren();transitions.replaceChildren();highlight(null);
      if(!g)element(more,'p','No selected observation');
      if(!g)element(transitions,'p','No selected observation');
      if(!g){enhance(pick.parentElement);return;}
      pick.value=g.name;enhance(pick.parentElement);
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
      if(['sector','industry'].includes(g.mode))action(actions,'Stock rotation →',()=>{
        state.stockGroup=g.id;switchTab('Stock');
      });
      if(g.mode==='stock')action(actions,'Chart →',()=>open(g.name));
      action(actions,'Screen members ↗',()=>ResearchDesk.launch({basket:{name:g.name,members:g.members}}));
      // The detail table is explicitly dated. Never present the snapshot as a replay observation.
      if(cursor!==index.length-1){
        element(detail,'small','Historical frame · current membership');
        for(const panel of [more,transitions])element(panel,'p','Return to Latest for snapshot analysis.');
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
      const summary=element(more,'p',g.name+' · Daily members · '+date()+' · '+members.length+'/'+g.members.length+' current · '+members.filter(r=>r.change_pct>0).length+' advancing');
      summary.title='Daily snapshot independent of chart interval';
      const missing=g.members.filter(s=>market.getSnapshot(s)?.last_date!==date());
      if(missing.length)element(more,'p','Outside daily session · '+missing.map(s=>s+' ('+(market.getSnapshot(s)?.last_date||'no snapshot')+')').join(', '));
      table(more,['Members','Close','Change'],members.map(r=>[td=>action(td,r.ticker,()=>open(r.ticker)),fmt(r.close),pct(r.change_pct)]));
      showPanel(activePanel);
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
            sentimentResearch(more,input.index,basket,data.sessions);enhance(more);
            status.textContent=row?.label?row.time+' · '+row.label+' '+fmt(row.score)+' · '+row.n+' paired · IHSG momentum & volatility':'Insufficient history or coverage';
          }catch(e){status.textContent=e.message;}
        });
        summary.after(button);
      }
    }
    function plotData(){
      plot.replaceChildren();tip.hidden=true;
      const w=Math.max(210,surface.clientWidth),h=Math.max(160,surface.clientHeight);
      chartSize=w+'x'+h;
      plot.setAttribute('viewBox','0 0 '+w+' '+h);
      const left=47,top=8,right=w-12,bottom=h-26,cx=(left+right)/2,cy=(top+bottom)/2;
      const cap=limit.hidden||limit.value==='all'?Infinity:Number(limit.value);
      const visible=rows.filter(g=>!state.hidden.has(g.id)).slice(0,cap);
      // Selecting a lower-ranked instrument pins it within the cap, without changing ranking.
      if(selected&&rows.includes(selected)&&visible.indexOf(selected)===-1&&!state.hidden.has(selected.id)){
        if(visible.length===cap)visible.pop();
        visible.push(selected);
      }
      for(const g of rows)g.check.checked=visible.includes(g);
      shown.textContent=visible.length+' / '+rows.length+' trails';
      notice.hidden=visible.length>0;
      notice.textContent=!universe.length?'No matching classifications':!index.length?'Aligning observations…':
        !rows.length?(state.quadrant==='all'?'Insufficient shared observations':'No observations in this quadrant'):'All trails hidden';
      for(const [zone,color] of Object.entries(phases)){
        const east=['LEADING','WEAKENING'].includes(zone),north=['LEADING','IMPROVING'].includes(zone);
        svg(plot,'rect',{x:east?cx:left,y:north?top:cy,width:cx-left,height:cy-top,fill:color,opacity:.065});
        svg(plot,'text',{x:east?right-8:left+8,y:north?top+16:bottom-9,'text-anchor':east?'end':'start',fill:color,class:'rrg-zone'},zone);
      }
      svg(plot,'path',{d:'M'+cx+' '+top+'V'+bottom+'M'+left+' '+cy+'H'+right,stroke:'currentColor',opacity:.28,'stroke-dasharray':'4 3'});
      // Freeze playback bounds but fit only the visible tail at the latest frame.
      const replay=playTimer||cursor!==index.length-1;
      const start=cursor-Number(slider.value)+1;
      const values=(replay?results:visible).flatMap(g=>[...g.points].filter(([i])=>replay||i>=start&&i<=cursor).map(([,p])=>p));
      const horizontal=axisScale(values.map(p=>p.x)),vertical=axisScale(values.map(p=>p.y));
      const rx=cx-left-12,ry=cy-top-22;
      const x=v=>cx+rx*horizontal.project(v),y=v=>cy-ry*vertical.project(v);
      if(horizontal.compressed||vertical.compressed)shown.textContent+=' · Compressed outer scale';
      const tick=(scale,t)=>scale.value(t).toFixed(Math.abs(scale.value(.5)-100)<.5?2:1);
      for(const t of (w<460?[-1,0,1]:[-1,-.75,-.5,-.25,0,.25,.5,.75,1])){
        svg(plot,'text',{x:cx+rx*t,y:bottom+17,'text-anchor':'middle',class:'rrg-tick'},tick(horizontal,t));
      }
      for(const t of (ry<90?[-1,-.5,0,.5,1]:[-1,-.75,-.5,-.25,0,.25,.5,.75,1])){
        svg(plot,'text',{x:left-5,y:cy-ry*t+3,'text-anchor':'end',class:'rrg-tick'},tick(vertical,t));
      }
      // Reserve space for every head, then place the inspected label first.
      const occupied=visible.map(g=>({x:x(g.point.x)-8,y:y(g.point.y)-8,w:16,h:16}));
      function placeLabel(g,end){
        const text=g.name.length>23?g.name.slice(0,22)+'…':g.name;
        const width=Math.ceil(text.length*(w<460?5.6:6.55))+4;
        const sides=end.x>cx?[-1,1]:[1,-1];
        for(const off of [-10,16,3,-25,31])for(const side of sides){
          const a=end.x+(side>0?10:-10-width),b=end.y+off-11;
          if(a<left||a+width>right||b<top+19||b+15>bottom-17)continue;
          if(occupied.some(r=>a<r.x+r.w&&a+width>r.x&&b<r.y+r.h&&b+15>r.y))continue;
          occupied.push({x:a,y:b,w:width,h:15});
          svg(g.node,'text',{x:a+2,y:b+11,class:'rrg-label'},text);
          return;
        }
      }
      for(const g of rows)g.node=null;
      for(const g of visible){
        const group=svg(plot,'g',{'data-name':g.name,role:'button',tabindex:0,'aria-label':g.name+' · '+g.zone,fill:g.color});
        g.node=group;
        const point=i=>{
          const p=g.points.get(i);
          return p&&{x:x(p.x),y:y(p.y),p};
        };
        const start=Math.max(0,cursor-Number(slider.value)+1);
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
        const end=point(cursor);
        svg(group,'circle',{cx:end.x,cy:end.y,r:9,stroke:'var(--accent)',fill:'none','stroke-width':2,class:'rrg-ring','pointer-events':'none'});
        svg(group,'circle',{cx:end.x,cy:end.y,r:2,fill:'var(--bg-main)','pointer-events':'none'});
        group.onpointerenter=()=>highlight(g);
        group.onfocus=()=>{highlight(g);showTip(end);};
        group.onpointerleave=group.onblur=()=>{highlight(null);tip.hidden=true;};
        group.onclick=()=>{focus(g);g.tr.scrollIntoView({block:'nearest'});};
        group.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();group.onclick();}};
      }
      if(labels.value==='on'){
        const priority=visible.slice().sort((a,b)=>Number(b===selected)-Number(a===selected));
        for(const g of priority.slice(0,w<460?9:22))placeLabel(g,{x:x(g.point.x),y:y(g.point.y)});
      }
      highlight(null);
    }
    const observer=new ResizeObserver(()=>{
      if(!root.isConnected){observer.disconnect();stop();return;}
      if(!surface.clientWidth)return;
      if(chartSize!==surface.clientWidth+'x'+surface.clientHeight)plotData();
    });
    observer.observe(surface);
    if(destination&&Object.hasOwn(modes,destination))root.chooseRotationMode(destination);
    else{
      const phase=state.quadrant;
      switchTab(state.tab);state.quadrant=phase;draw();
    }
  }
  function reset(){
    cache=new WeakMap();
    state.selections.clear();state.hidden.clear();state.stockGroup='';
  }
  return {mount,liquidity,relative,calculate,axisScale,reset};
})();
if(typeof module!=='undefined')module.exports=RotationWorkspace;
