// ==========================================
// 14. BOOTSTRAP
// ==========================================
async function bootstrapTerminal() {
  const desktop = matchMedia('(min-width: 768px)');
  function restoreWidth() {
    sidebar.style.width=desktop.matches?panelWidth(activeScreenerTab):'';
  }
  desktop.addEventListener('change', restoreWidth);
  restoreWidth();
  restoreComparison();
  initCharts();
  setRail(preferences.read('railOpen')!==false);
  if (preferences.read('tools')===false) toggleTools(false);
  for (const button of document.querySelectorAll('button[title]')) {
    if (!button.textContent.trim()) button.setAttribute('aria-label',button.title);
  }
  const data = await fetchJsonWithFallback('screener_idx.json') || await fetchJsonWithFallback('data/screener_idx.json');
  if (data) {
    screenerData = normalizeSnapshotFields(data);
    market.syncVersion();
    syncSyariahToggleUI();
    const stamp=document.getElementById('last-updated');
    stamp.textContent=market.getSnapshot('IHSG')?.last_date||'—';
    const freshness=snapshotFreshness();
    const label=stamp.previousElementSibling;
    if(freshness.stale){
      label.textContent=stamp.textContent==='—'?'No date':'Stale';
      label.style.color='var(--accent)';
    }
    stamp.title=dailySource()+' · '+freshness.status+' · Last successful import '+(freshness.refreshed||'unavailable');
    const mb = data['1d']?.market_breadth || {};
    document.getElementById('brd-ihsg').textContent = mb.ihsg_close ? `${fmtIDXPrice(mb.ihsg_close)} (${mb.ihsg_chg > 0 ? '+' : ''}${mb.ihsg_chg}%)` : '-';
    const fields={up:'up',down:'down',flat:'flat',ma20:'above_ma20_pct',ma50:'above_ma50_pct','bear-crt':'bear_crt_count'};
    function updateBreadth(coverage){
      for(const [id,key] of Object.entries(fields)){
        const n=coverage?.breadth?.[key];
        document.getElementById('brd-'+id).textContent=Number.isFinite(n)?n+(key.endsWith('_pct')?'%':''):'—';
      }
      document.getElementById('market-breadth-strip').title=coverage?
        coverage.as_of+' · '+coverage.eligible.length+' / '+coverage.universe+' equities':'Aligned breadth unavailable';
    }
    updateBreadth(null);
    market.loadCoverage().then(coverage=>{
      updateBreadth(coverage);
      if(coverage && currentChartData) syncQuote();
    });
    renderStockList();
  }
  if(!data){
    const failure=element(document.body,'section');failure.id='startup-error';failure.role='alert';
    element(failure,'h2','Snapshot unavailable');
    element(failure,'p','Check the dataset and server connection. Your saved settings are unchanged.');
    action(failure,'Retry',()=>location.reload());
    return false;
  }
  buildIdentity();
  evaluateAlerts();
  initializeWorkspace();
  await restoreTab();
  const layout = preferences.read('layout');
  if (desktop.matches && ['2v','2h','3v','3h','3l','4'].includes(layout)) setChartLayout(layout);
  if (window.innerWidth < 768) {
    mobileSwitchView('chart', true);
  }
}
bootstrapTerminal().then(ok=>{if(ok!==false)initShell();});

const personalMode = document.querySelector('meta[name="gozi-local"]');
if (personalMode) {
  const button = document.createElement('button');
  button.textContent = 'Refresh Data';
  button.id='refresh-local';button.hidden=personalMode.content==='Historical validation';
  button.title = personalMode.content;
  const stamp = document.querySelector('.freshness');
  stamp.querySelector('span').textContent = personalMode.content;
  stamp.after(button);
  stamp.querySelector('span').replaceChildren();
  action(stamp.querySelector('span'),personalMode.content+' · Data',validationDialog);
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = 'Checking…';
    try {
      const res = await fetch('/refresh', {method:'POST',headers:{'X-Gozi-Refresh':'1'}});
      if (res.ok) return location.reload();
    } catch {}
    button.textContent = 'Retry refresh';
    button.disabled = false;
  };
}
if(document.querySelector('meta[name="gozi-demo"]')){
  const banner=element(document.body,'div','SYNTHETIC DEMO · ALL DATA SIMULATED');
  banner.id='simulation-notice';
  document.title='GOZI · Synthetic demo';
}
