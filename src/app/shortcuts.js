// Favorites share the catalog and existing drawing commands.
const drawingChoices = Object.entries({...drawingTypes,measure:'Measure'});
const indicatorChoices = INDICATOR_CATALOG_META.map(({key,title})=>[key,title]);
const indicatorLabels = {
  instVwap:'VWAP',autoHarmonic:'Auto Harmonic',divLines:'Divergence',
  autoPattern:'Auto Patterns',autoFibo:'Auto Fib'
};
const savedTools = preferences.read('favoriteTools');
let favoriteTools = Array.isArray(savedTools) ? savedTools : ['trendline','hline','fib'];
const shortcuts = document.getElementById('favorites');
function manageFavorites() {
  const draft = Object.fromEntries([
    ...drawingChoices.map(([key])=>[key,favoriteTools.includes(key)]),
    ...indicatorChoices.map(([key])=>[key,favoriteIndicators.includes(key)])
  ]);
  const selected = choices=>choices.map(([key])=>key).filter(key=>draft[key]);
  editor('favorite-editor','Pin to chart',{
    Drawings:body=>fields(body,draft,drawingChoices),
    Indicators:body=>fields(body,draft,indicatorChoices)
  },()=>{
    favoriteTools = selected(drawingChoices);
    preferences.write('favoriteTools',favoriteTools);
    favoriteIndicators = selected(indicatorChoices);
    localStorage.setItem('gozi_fav_indicators',JSON.stringify(favoriteIndicators));
    renderFavorites();
  });
}
function syncFavoriteStates() {
  for (const button of shortcuts.children) {
    const {tool,indicator} = button.dataset;
    button.setAttribute('aria-pressed',String(tool ? activeDrawTool===tool : isIndShown(indicator)));
  }
}
function renderFavorites() {
  shortcuts.replaceChildren();
  for (const [key,title] of drawingChoices) {
    if (!favoriteTools.includes(key)) continue;
    const button = action(shortcuts,'',async()=>{
      if(activePaneIdx) {
        const {ticker,tf}=paneStates[activePaneIdx];
        await newChartTab(ticker,tf);
      }
      setDrawTool(activeDrawTool===key?'cursor':key);
    });
    button.dataset.tool = key;
    button.title = button.ariaLabel = title;
    button.append(document.querySelector('#tool-'+key+' svg').cloneNode(true));
  }
  for (const [key,title] of indicatorChoices) {
    if (!favoriteIndicators.includes(key)) continue;
    const button = action(shortcuts,indicatorLabels[key] || key.toUpperCase(),()=>{
      if (indConfig[key].active) toggleIndicatorVisibility(key);
      else setIndicatorActive(key,true);
    });
    button.title = button.ariaLabel = title;
    button.dataset.indicator = key;
  }
  syncFavoriteStates();
}
document.getElementById('manage-favorites').onclick = manageFavorites;
renderFavorites();

// Calculate calendar boundaries from the active pane, including replay cutoffs.
function rangeStart(last,months) {
  if (!months) return last.slice(0,4)+'-01-01';
  const date = new Date(last+'T00:00:00Z');
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth()-months+1,0);
  date.setUTCDate(Math.min(day,date.getUTCDate()));
  return date.toISOString().slice(0,10);
}
const rangeGroup = document.getElementById('date-ranges');
function syncRanges(bars) {
  const last = bars.at(-1).time;
  for (const button of rangeGroup.children) {
    const months = button.dataset.months;
    button.hidden = months!==undefined && bars[0].time>rangeStart(last,+months);
  }
}
for (const [label,months] of [['1M',1],['3M',3],['6M',6],['YTD',0],['1Y',12],['All']]) {
  const button = action(rangeGroup,label,()=>{
    const bars = (activePaneIdx ? paneStates[activePaneIdx].data : currentChartData)?.candles;
    const chart = activePaneIdx ? subChartsMulti[activePaneIdx]?.chart : mainChart;
    if (!chart || !bars?.length) return;
    const start = months===undefined ? bars[0].time : rangeStart(bars.at(-1).time,months);
    const from = bars.findIndex(bar=>bar.time>=start);
    chart.timeScale().setVisibleLogicalRange(chartTail(bars.length,from));
  });
  if (months!==undefined) button.dataset.months = months;
  button.title = months===undefined ? 'All available history' : months ? 'Last '+months+' month(s)' : 'Year to date';
}
