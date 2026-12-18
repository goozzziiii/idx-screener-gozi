// UI state lives outside the market data and indicator pipelines.
const sidebar = document.getElementById('screener-drawer');
const workspaceMenu = document.getElementById('more-menu');
const moreButton = document.getElementById('more-toggle');

function setWorkspaceMenu(open) {
  workspaceMenu.hidden = !open;
  moreButton.setAttribute('aria-expanded', String(open));
  if (open) document.getElementById('layout-popover').classList.add('hidden');
}
moreButton.onclick = () => setWorkspaceMenu(workspaceMenu.hidden);
document.addEventListener('click', e => {
  if (!moreButton.contains(e.target) && (!workspaceMenu.contains(e.target) || e.target.closest('button'))) {
    setWorkspaceMenu(false);
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    setWorkspaceMenu(false);
    document.getElementById('layout-popover').classList.add('hidden');
  }
});

function resizeWorkspace() {
  const range = mainChart?.timeScale().getVisibleLogicalRange();
  resizeAllCharts();
  if (range) mainChart.timeScale().setVisibleLogicalRange(range);
}
function syncSidebar() {
  syncRail();
}
function openScreenerPanel() {
  if (sidebar.classList.contains('hidden')) toggleScreenerDrawer();
  else if (activeScreenerTab === 'screener') {
    toggleScreenerDrawer();
    return;
  }
  switchScreenerTab('screener');
}
function showChart() {
  if (isScreenerFullscreen) toggleScreenerFullscreen();
  if (innerWidth < 768) mobileSwitchView('chart');
  else if (!sidebar.classList.contains('hidden')) toggleScreenerDrawer();
}
function restoreWorkspace() {
  identifyLayout('Charting');
  if (isScreenerFullscreen) toggleScreenerFullscreen();
  setChartLayout('1');
  toggleTools(true);
  preferences.write('width', null);
  preferences.write('sidebar', true);
  preferences.write('legendFolded', null);
  renderActiveIndicatorsLegend();
  sidebar.style.width = '';
  for (const grip of document.querySelectorAll('.pane-resizer')) {
    const pane = document.getElementById(grip.dataset.target);
    pane.style.height = '112px';
    preferences.write(pane.id, null);
  }
  switchScreenerTab('all');
  if (innerWidth >= 768) sidebar.classList.remove('hidden');
  else mobileSwitchView('chart');
  syncSidebar();
  resizeWorkspace();
}

function initializeWorkspace() {
  if (innerWidth >= 768 && preferences.read('sidebar') === false) sidebar.classList.add('hidden');
  const tab = preferences.read('sidebarTab');
  if (['screener','watch'].includes(tab)) switchScreenerTab(tab);
  syncSidebar();
  matchMedia('(min-width:768px)').addEventListener('change', event => {
    if (isScreenerFullscreen) toggleScreenerFullscreen();
    if (event.matches) {
      document.getElementById('chart-section').classList.remove('hidden');
      sidebar.classList.toggle('hidden',isChartFullscreen || preferences.read('sidebar') === false);
    } else mobileSwitchView('chart');
    syncSidebar();
    resizeWorkspace();
  });
}

// Header and scale use the same candle. Hover affects only the dated OHLC line.
function syncQuote() {
  const pane = paneStates[activePaneIdx];
  const data = activePaneIdx ? pane.data : currentChartData;
  const bars = data?.candles;
  if (!bars?.length) return;
  syncRanges(bars);
  syncDesk(pane,bars);
  const last = bars.at(-1);
  const previous = bars.at(-2)?.close;
  const replay = !activePaneIdx && isReplayActive;
  const row = screenerData?.[pane.tf]?.all_data?.[pane.ticker];
  const pct = previous ? (last.close/previous-1)*100 : null;
  const price = 'Rp '+chartPrice(last.close);
  const change = pct == null ? '—' : (pct>0?'+':'')+pct.toFixed(2)+'%';
  const label = (id,value) => {document.getElementById(id).textContent=value;};
  for (const prefix of ['chart','fs','ftr']) {
    label(prefix==='chart'?'chart-price-lbl':prefix+'-price',price);
    const id = prefix==='chart'?'chart-chg-lbl':prefix+'-chg';
    label(id,change);
    document.getElementById(id).style.color = pct>=0?'var(--bull)':'var(--bear)';
  }
  const mismatch = row && row.close!==last.close;
  const info = (replay?'Replay · ':mismatch?'Chart · ':'')+last.time;
  const daily=market.getSnapshot(pane.ticker);
  const warning=!replay && daily && market.coverage?.excluded.includes(pane.ticker);
  label('quote-date', info+(warning?' · OHLC !':''));
  label('quote-details', pane.ticker+' · '+pane.tf.toUpperCase()+' · '+info+' · Tick '+getIDXTickSize(last.close));
  document.getElementById('quote').title = (replay?info:dailySource()+' · '+dailyStatus(daily))+(mismatch?' | Snapshot '+row.last_date+' · Rp '+chartPrice(row.close):'');
  label('fs-ticker',pane.ticker);
  label('fs-tf',pane.tf.toUpperCase());
  label('ftr-ticker',pane.ticker);
  label('ftr-beta',replay?'—':row?.beta ?? '—');
  label('ftr-rvol',replay?'—':row?.vol_ratio ?? '—');
  label('ftr-flow',replay?'—':row?.flow_score ?? '—');
  label('ftr-low','L '+chartPrice(last.low));
  label('ftr-high','H '+chartPrice(last.high));
  label('ftr-signals',replay?'Replay':row?.crt || row?.pattern_name || pane.tf.toUpperCase());
  const span = last.high-last.low;
  document.getElementById('ftr-range-fill').style.width = (span ? 100*(last.close-last.low)/span : 50)+'%';
}

const densityButton=document.getElementById('density-toggle');
function setDensity(mode) {
  document.body.dataset.density=mode;
  densityButton.textContent='Density · '+mode;
  densityButton.setAttribute('aria-pressed',String(mode==='Comfortable'));
}
setDensity(preferences.read('density2')==='Comfortable'?'Comfortable':'Compact');
densityButton.onclick=()=>{
  const mode=document.body.dataset.density==='Compact'?'Comfortable':'Compact';
  preferences.write('density2',mode);
  setDensity(mode);
  resizeWorkspace();
  showToast('Density · '+mode);
};
