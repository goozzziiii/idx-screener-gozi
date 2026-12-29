// Intent aliases share the existing command palette. Only fixed callbacks may execute.
function featureDirectory(){
  const route=path=>()=>goziShell.navigate(path);
  const chart=fn=>()=>{goziShell.navigate('chart');fn();};
  const personal=localResearchMode(),study=personal||screenerData.metadata?.scope==='demo'&&screenerData.metadata.research;
  const features=[
    ['Market','Daily Market Brief','Overview · breadth, leadership and market opportunities','market overview conditions sentiment',route('market/overview')],
    ['Market','Sector rotation','Sector Rotation · pick a basket and calculate','strongest sectors leading relative momentum',route('market/rotation')],
    ['Market','Heatmap','Overview · change, value and verified weights','treemap market map',()=>MarketDesk.jump('market/overview','equity-map')],
    ['Market','Fear & Greed','Overview · calculate historical sentiment and regimes','sentiment regime',()=>MarketDesk.jump('market/overview','sentiment')],
    ['Market','Economic calendar','Dated releases where available','macro events',route('economic-calendar')],
    ['Market','Dividend calendar','Verified distributions where available','dividends',route('dividends')],
    ['Chart','Compare symbols','Chart → Compare · add a symbol and choose a benchmark','compare stocks with ihsg relative strength excess return base 100',chart(()=>{if(!deskNode('compare-pane').closePanel)compareChart();})],
    ['Chart','Indicators & patterns','Chart → Indicators · search studies or choose Auto Harmonic','harmonic patterns technical indicators crt fvg liquidity sweep market structure',chart(openIndicatorsCatalog)],
    ['Chart','Drawings & objects','Chart → Objects · edit manual drawings','drawing tools object manager',chart(toggleObjectTreeModal)],
    ['Chart','Position size','Chart → Tools · calculate risk and size','calculators utilities lot risk reward fees average down recent symbols',chart(chartTools)],
    ['Chart','Keyboard shortcuts','Chart · customize shortcuts','keyboard help',chart(shortcutHelp)],
    ['Chart','Symbols Explorer','Find and open an instrument','tickers',route('symbols')],
    ['Chart','Watchlist','Review saved symbols','favorites watch list',route('watchlist')],
    ['Discover','Filter Builder','Advanced Screener · combine conditions and save rules','custom research rule builder filter',route('screener')],
    ['Discover','Oversold stocks','Advanced Screener · daily RSI below 30','oversold stocks rsi',()=>ResearchDesk.launch({preset:'Oversold'})],
    ['Discover','Financials','Check ratios and source warnings','fundamentals valuation financial analysis',route('financials')],
    ['Research','Factor Lab','Compare price momentum, risk and active returns against IHSG','cross section factor ranking volatility tracking error rolling drawdown beta scatter',route('research/factors')],
    ['Research','CRT strategy backtest','Workbench · simulate next-open trades after bullish CRT','crt win rate strategy robustness out of sample fees performance analytics',()=>researchIntent('trade','bull_crt')],
    ['Research','Strategy studio','Full Backtest · scripts, equity and ledger','backtesting custom script strategy testing',route('backtest')],
    ['Research','Seasonality','Workbench · compare monthly returns','calendar historical return distributions',()=>researchIntent('calendar')],
    ['Research','Correlations','Measure relationships on common sessions','correlated stocks',route('market/correlations')],
    ['Research','Market network','Inspect relationships and exclusions','clusters network',route('market/network')],
    ['Research','Research library','Workbench · restore recent inputs on this device','history presets',route('workbench')],
    ['News','Company news','News · direct tags or separately labelled market coverage','news about a company catalyst issuer headlines',route('news')],
    ['Settings','Data health','Settings · check build, observations and refresh evidence','preferences backups configuration',route('settings')]
  ];
  if(study)for(const [name,key,terms] of [
    ['CRT historical statistics','bullCRT','crt historical statistics event study bullish crt forward returns'],
    ['FVG with unusual volume','fvgVolume','fvg abnormal volume'],
    ['Harmonic event study','harmonic','confirmed harmonic research']
  ])features.push(['Research',name,'Workbench · '+(personal?'local archive':'precomputed synthetic sample'),terms,()=>researchIntent('study',key)]);
  return features;
}
function researchIntent(mode,key){
  goziShell.navigate('workbench');
  const set=(label,value)=>{
    const field=document.querySelector('.lab [aria-label="'+label+'"]');
    if(!field)return;
    field.value=value;field.onchange();
  };
  set('Study type',mode);
  if(key)set(mode==='trade'?'Strategy':'Event or saved rules',key);
  document.querySelector('.lab')?.scrollIntoView({block:'start'});
}
function directoryResults(root,query,close){
  const words=query.toLowerCase().trim().split(/\s+/);
  const list=featureDirectory().filter(row=>words.every(w=>row.slice(0,4).join(' ').toLowerCase().includes(w)));
  const box=element(root,'div');box.className='feature-list';
  for(const [group,name,help,,launch] of list){
    const button=action(box,'',()=>{close();launch();});
    element(button,'strong',group+' / '+name);
    element(button,'small',help);
  }
  if(!list.length)element(box,'p','No feature found. Try HELP or enter a ticker.');
  return box;
}
