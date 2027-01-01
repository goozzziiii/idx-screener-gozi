// One live view per fixed route. Chart, Backtest and the shared Screener keep their own mounts.
function initShell() {
  Object.assign(proPaths,{
    menu:'M3 6h18M3 12h18M3 18h18', rotation:'M4 12a8 8 0 1 1 3 6M4 5v7h7',
    matrix:'M3 3h18v18H3zM9 3v18m6 0V3M3 9h18M3 15h18',
    network:'M10 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4zM12 7l-7 10h14L12 7',
    calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-14 5h4',
    chart:'M5 4v16m7-17v11m7-7v14M3 8h4v8H3zM10 5h4v6h-4zM17 10h4v7h-4z',
    portfolio:'M3 7h18v13H3zM8 7V4h8v3M3 12l9 2 9-2',
    shield:'M12 3l8 3v6q0 5-8 9-8-4-8-9V6z', collapse:'M15 6l-6 6 6 6'
  });
  const groups={
    MARKET:[['market/overview','Market Overview','DES'],['market/rotation','Sector Rotation','rotation'],
      ['market/heatmap','Sector Heatmap','matrix']],
    CHART:[['chart','Chart','chart']],
    DISCOVER:[['screener','Advanced Screener','screener'],['financials','Financials','FA']],
    RESEARCH:[['research/factors','Factor Lab','matrix'],['workbench','Strategy Lab','script'],
      ['market/correlations','Correlations','matrix'],['market/network','Market Network','network']],
    NEWS:[['news','News','NEWS']],
    // Preserve bookmarked routes without advertising them in navigation or search.
    SYSTEM:[['settings','Settings','properties']]
  };
  const body=document.body, chart=deskNode('terminal-workspace'), bt=deskNode('backtest-workspace');
  const nav=element(body,'nav'), head=element(body,'header'), page=element(body,'main');
  nav.id='global-nav';nav.ariaLabel='Global navigation';head.id='shell-head';page.id='shell-page';
  body.insertBefore(head,bt);
  const phone=matchMedia('(max-width:767px)');
  const backdrop=action(body,'',()=>mode('hidden'));
  backdrop.id='nav-backdrop';backdrop.ariaLabel='Close navigation';
  const brand=element(nav,'div');element(brand,'strong','GOZI');
  const collapse=iconAction(brand,'collapse','Collapse navigation',()=>mode(body.dataset.nav==='icons'?'expanded':'icons'));
  const switches=[deskNode('global-toggle'),action(head,'',null)];
  const heading=element(head,'h1');
  let route,restoreDrawer,range;
  function mode(value,save=true){
    body.dataset.nav=value;
    if(save) preferences.write(phone.matches?'mobileNav':'desktopNav',value);
    for(const button of switches) button.setAttribute('aria-expanded',value!=='hidden');
    collapse.title=collapse.ariaLabel=value==='icons'?'Expand navigation':'Collapse navigation';
    if(route==='chart') resizeWorkspace();
    if(route==='backtest') resizeBacktestCharts();
  }
  function restoreMode(){
    const saved=preferences.read(phone.matches?'mobileNav':'desktopNav');
    mode(['expanded','icons','hidden'].includes(saved)?saved:phone.matches?'hidden':innerWidth<1150?'icons':'expanded',false);
  }
  phone.addEventListener('change',restoreMode);
  for(const button of switches){
    decorateAction(button,'menu','Global navigation');
    button.setAttribute('aria-controls',nav.id);
    button.onclick=()=>mode(body.dataset.nav==='hidden'?'expanded':'hidden');
  }
  const provenance=element(head,'small');provenance.className='pro-source';
  provenance.textContent=[dailySource(),market.getSnapshot('IHSG')?.last_date].filter(Boolean).join('  ·  ');
  const instrument=action(head,'',()=>navigate('chart'));
  instrument.className='desk-context';
  const theme=action(head,'◐',toggleTheme);
  theme.className='desk-theme';theme.title=theme.ariaLabel='Switch color theme';
  const search=action(head,'Features',()=>showFeatures());search.className='feature-open';
  const shortcuts=deskNode('chart-shortcuts');
  deskNode('chart-tools-button').textContent='Position size';
  deskNode('inspect-toggle').textContent='Setup info';
  deskNode('tester-toggle').textContent='Strategy tester';
  deskNode('favorites').before(deskNode('btn-replay-mode'),deskNode('btn-syariah-toggle'));
  for(const [label,open] of [['Script',openScriptModal],['Objects',toggleObjectTreeModal]]){
    deskNode('favorites').before(action(shortcuts,label,open));
  }
  const dock=deskNode('mobile-bottom-nav');
  for(const key of ['mob-nav-search','mob-nav-ind','rail-toggle']){
    const tool=deskNode(key);
    tool.classList.add('md:hidden');
    deskNode('favorites').before(tool);
  }
  const marketButton=action(dock,'Market',()=>navigate('market/overview'));
  dock.prepend(marketButton);
  const newsButton=action(dock,'News',()=>navigate('news'));
  deskNode('mob-nav-screener').after(newsButton);
  deskNode('mob-nav-screener').querySelector('span').textContent='Discover';
  deskNode('mob-nav-chart').onclick=()=>route==='chart'?mobileSwitchView('chart'):navigate('chart');
  deskNode('mob-nav-screener').onclick=()=>route==='chart'?mobileSwitchView('screener'):navigate('screener');
  const dockHome=document.createComment('Chart dock');
  dock.before(dockHome);
  const links=new Map(),scrollPositions=new Map();
  const archived=new Map([['research','Research Center'],['backtest','Strategy Lab'],['dividends','Dividend Calendar'],['economic-calendar','Economic Calendar'],['trading-journal','Trading Journal'],['portfolio','Portfolio'],['risk','Risk Management']]);
  function link(path,title,icon){
    const planned=path!=='dividends' && (analyticsRoute(path)?.available===false||path==='risk');
    const a=element(nav,'a');
    a.href='#/'+path;
    a.title=a.ariaLabel=title+(planned?' · Planned':'');
    if(icon) decorateAction(a,icon,a.title);
    else a.className='nav-group';
    element(a,'span',title);
    if(planned)element(a,'small','Planned');
    links.set(path,a);
  }
  for(const [group,items] of Object.entries(groups)){
    element(nav,'div',group).className='nav-group';
    for(const item of items) link(...item);
  }
  const directory=action(nav,'Find features',()=>{if(phone.matches)mode('hidden');showFeatures();});
  directory.className='feature-open';directory.ariaLabel='Find features';
  nav.addEventListener('click',e=>{
    if(phone.matches && e.target.closest('a')) mode('hidden');
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && phone.matches && body.dataset.nav!=='hidden') mode('hidden');
  });
  const strategy=element(head,'nav');
  strategy.className='strategy-switch';
  for(const [name,path] of [['Studies','workbench'],['Backtest','backtest']]){
    action(strategy,name,()=>navigate(path)).dataset.path=path;
  }
  // Park inactive views outside document selectors without cancelling their in-flight work.
  // No price data or rendered results are serialized. The router only admits fixed paths.
  const parking=element(body,'div');parking.hidden=true;
  const inactive=parking.attachShadow({mode:'closed'}),views=new Map();
  function invalidate(path){
    views.get(path)?.remove();views.delete(path);
  }
  function dependencies(path,parent){
    const symbol=paneStates[activePaneIdx]?.ticker;
    if(['financials','research','news'].includes(path))return symbol;
    if(path==='research/factors'&&parent.querySelector('[aria-label="Study universe"]')?.value==='selected')
      return JSON.stringify([symbol,pinnedTickers]);
    if(path==='market/rotation')return JSON.stringify(preferences.read('baskets15'));
    if(path==='workbench'){
      const watching=parent.querySelector('[aria-label="Universe"]')?.value==='watch';
      return JSON.stringify([preferences.read('filters15'),preferences.read('baskets15'),watching&&pinnedTickers]);
    }
    if(path==='market/correlations'||path==='market/network')
      return JSON.stringify([parent.querySelector('.relations')?.inputs,preferences.read('baskets15')]);
    return '';
  }
  function attachTabs(root,tabs){
    const host=root.parentElement;
    if(host===page)heading.after(tabs);
    else if(host)host.tabs=tabs;
  }
  function refreshNews(){
    datasets.delete('market_news.json');
    invalidate('news');
    const home=route==='market/overview'?page:views.get('market/overview');
    home?.querySelector('.market-home')?.refreshHeadlines?.();
  }
  function navigate(path,run=false){
    if(route!==path) history.pushState(null,'','#/'+path);
    render(run);
  }
  function render(run=false){
    const requested=location.hash.replace(/^#\/?/,'');
    if(['symbols','watchlist'].includes(requested)){
      history.replaceState(null,'','#/chart');
      render();
      if(innerWidth<768)mobileSwitchView('screener');
      else if(sidebar.classList.contains('hidden'))toggleScreenerDrawer();
      switchScreenerTab(requested==='symbols'?'all':'watch');
      return;
    }
    const path=links.has(requested)||archived.has(requested)?requested:'chart';
    const changed=market.syncVersion();
    if(route===path&&!changed)return;
    if(changed){
      inactive.replaceChildren();views.clear();scrollPositions.clear();
      Intelligence.reset();ResearchDesk.reset();FactorLab.reset();
      MarketDesk.reset();RotationWorkspace.reset();relationshipReturns=new WeakMap();
      restoreDrawer=null;
      provenance.textContent=[dailySource(),market.getSnapshot('IHSG')?.last_date].filter(Boolean).join('  ·  ');
    }else if(route&&!page.hidden){
      scrollPositions.set(route,page.scrollTop);
      if(route!=='screener'){
        const holder=element(inactive,'div');
        holder.tabs=head.querySelector('.market-tabs');
        holder.key=dependencies(route,page);
        // Moving a subtree can reset inner scrolling independently of the page.
        holder.offsets=[...page.querySelectorAll('div,article,section,ul,textarea,pre')]
          .filter(el=>el.scrollTop||el.scrollLeft).map(el=>[el,el.scrollTop,el.scrollLeft]);
        page.querySelector('.rotation-workspace')?.pause?.();
        holder.append(...page.childNodes);
        views.set(route,holder);
      }
    }
    if(route==='chart') {
      deskNode('compare-pane').closePanel?.();
      range=mainChart.timeScale().getVisibleLogicalRange();
      menu.hidden=true;
      mobileRail(false);
    }
    restoreDrawer?.();restoreDrawer=null;
    route=body.dataset.route=path;
    strategy.hidden=!['workbench','backtest'].includes(path);
    for(const b of strategy.children)b.setAttribute('aria-pressed',String(b.dataset.path===path));
    for(const [key,a] of links) {
      if(key===(path==='backtest'?'workbench':path)) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    heading.textContent=archived.get(path)||links.get(path).querySelector('span').textContent;
    chart.classList.toggle('hidden',path!=='chart');
    bt.classList.toggle('hidden',path!=='backtest');
    if(path==='chart')dockHome.after(dock);else body.append(dock);
    for(const [key,button] of [['market/overview',marketButton],['news',newsButton],['screener',deskNode('mob-nav-screener')],['chart',deskNode('mob-nav-chart')]]){
      if(key===path)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    }
    head.hidden=path==='chart';
    const active=paneStates[activePaneIdx];
    instrument.title='Return to the active chart';
    instrument.textContent=[active?.ticker||currentTicker,active?.tf?.toUpperCase(),'Chart'].filter(Boolean).join('  ·  ');
    page.hidden=path==='chart'||path==='backtest';
    head.querySelector(".market-tabs")?.remove();
    page.replaceChildren();page.scrollTop=0;
    const restore=()=>{if(route===path&&scrollPositions.has(path))page.scrollTop=scrollPositions.get(path);};
    if(!page.hidden)requestAnimationFrame(restore);
    const prior=views.get(path);
    if(prior){
      const shared=path==='market/correlations'||path==='market/network';
      const inputs=shared?JSON.stringify(relationshipState.get(market.version)):null;
      const valid=prior.key===dependencies(path,prior)&&(!shared||prior.querySelector('.relations')?.inputs===inputs);
      invalidate(path);
      if(valid){
        if(prior.tabs)heading.after(prior.tabs);
        page.append(...prior.childNodes);restore();
        for(const [el,top,left] of prior.offsets)el.scrollTo(left,top);
        return;
      }
    }
    if(path==='chart'){
      if(activeScreenerTab==='screener')ResearchDesk.mount(sidebar);
      if(phone.matches && deskNode('chart-section').classList.contains('hidden')) mobileSwitchView('chart');
      resizeWorkspace();
      if(range) mainChart.timeScale().setVisibleLogicalRange(range);
    } else if(path==='backtest') openBacktestStudio(run,true);
    else if(path==='screener'){
      ResearchDesk.mount(page);
      restoreDrawer=()=>ResearchDesk.mount(sidebar);
    } else if(path==='market/heatmap'){
      MarketDesk.map(page);
    } else if(['news','research','financials'].includes(path)){
      if(path==='research'){
        const center=element(page,'article');element(center,'h2','Research Center');
        const bar=ResearchDesk.block(center,'research-links');
        const questions={
          'Factor Lab':'Which names led at what risk?',
          'Strategy studio':'Is the result robust?',
          'CRT historical statistics':'What happens after a pattern?',
          'CRT strategy backtest':'How did a strategy perform?',
          'Correlations':'How are assets related?',
          'Seasonality':'When were returns strongest?',
          'Filter Builder':'How can I test a custom hypothesis?',
          'Harmonic event study':'What followed confirmed harmonics?',
          'FVG with unusual volume':'What happened after a volume spike?'
        };
        for(const [group,name,help,,launch] of featureDirectory())if(group==='Research'||name==='Compare symbols'||name==='Filter Builder'){
          const entry=action(bar,'',launch);
          element(entry,'strong',questions[name]||name);
          element(entry,'small',name==='Strategy studio'?'Backtest → Performance → Robustness':questions[name]?name+' · '+help:help);
        }
      }
      const select=element(page,'select');select.ariaLabel='Instrument';
      for(const symbol of market.getSymbols().sort()) select.add(new Option(symbol,symbol));
      select.value=paneStates[activePaneIdx].ticker;
      const content=element(page,'article');
      select.onchange=()=>{
        content.replaceChildren();
        const row=market.getSnapshot(select.value);
        if(!row) return element(content,'p','Instrument unavailable');
        if(path!=='news')element(content,'h2',row.ticker+' · '+(row.company_name||''));
        renderResearchPage(element(content,'section'),row,path);
      };
      select.onchange();
    } else if(path==='settings'){
      const group=label=>{const box=element(page,'section');element(box,'h2',label);return box;};
      const center=element(page,'div');center.className='system-center';
      const tabs=element(center,'nav');tabs.ariaLabel='System Control Center';
      const sections=['Data Health','Appearance','Workspace','Storage','About','Methodology & Disclosures'].map(group);
      function show(i){
        sections.forEach((s,j)=>{s.hidden=i!==j;tabs.children[j].setAttribute('aria-pressed',i===j);});
      }
      sections.forEach((s,i)=>{action(tabs,s.firstChild.textContent,()=>show(i));center.append(s);});
      const [health,appearance,workspace,storage,about,methods]=sections;
      MarketDesk.methodology(methods);
      dataHealth(health);transferSettings(storage);buildIdentity(element(about,'article'));
      action(workspace,'Open chart',()=>navigate('chart'));
      action(workspace,'Keyboard shortcuts',shortcutHelp);
      action(workspace,'Manage favorites',()=>{navigate('chart');deskNode('manage-favorites').click();});
      show(0);
      action(appearance,'Toggle theme',toggleTheme);
      action(appearance,'Toggle density',()=>deskNode('density-toggle').click());
    } else if(path==='dividends') renderMarketView(element(page,'section'),path);
    else if(path==='trading-journal'){
      if(localResearchMode())return tradingJournal(page);
      const view=element(page,'article');view.id='personal-journal';
      element(view,'h2','Journal Lite · Personal only');
      element(view,'p','Open GOZI.cmd on your computer and choose Trading Journal at 127.0.0.1. The public demo cannot read or write personal trades.');
      element(view,'p','Use the same local address and browser profile to see saved entries.');
      action(view,'Return to chart',()=>navigate('chart'));
    }
    else if(path==='research/factors')FactorLab.mount(page);
    else if(path==='workbench')researchWorkbench(page);
    else if(path==='market/network')relationshipDesk(page,true);
    else if(path==='market/correlations')relationshipDesk(page);
    else if(analyticsRoute(path)?.available===false||path==='risk'){
      const view=element(page,'article');view.id='planned-view';
      analyticsHost(view,analyticsRenderers).show(analyticsRoute(path)||{title:heading.textContent,available:false});
      action(view,'Return to chart',()=>navigate('chart'));
    } else renderMarketView(element(page,'section'),path).then(restore);
  }
  window.goziShell={navigate,mode,invalidate,attachTabs,refreshNews,get route(){return route;}};
  restoreMode();
  for(const event of ['popstate','hashchange']) window.addEventListener(event,()=>render());
  render();
}
