// ==========================================
// 3. MULTI-CHART LAYOUT (MAX 4 EMITEN) & SYNC IN LAYOUT
// ==========================================
let currentLayoutMode = '1';
let activePaneIdx = 0;
let layoutSync = { symbol: false, interval: true, daterange: true, crosshair: true };
let paneStates = [
  { ticker: 'BBCA', tf: '1d', data: null },
  { ticker: 'BUMI', tf: '1d', data: null },
  { ticker: 'DEWA', tf: '1d', data: null }
];
let subChartsMulti = { 1: null, 2: null };

// Whitespace is a logical offset, never a placeholder candle or assumed session.
const tailOptions=[0,5,10,20,30];
let futureBars=preferences.read('futureBars');
if(!tailOptions.includes(futureBars))futureBars=5;
function chartTail(total,from){
  return {from:Math.max(0,Math.min(from,total-2)),to:Math.max(1,total-1+futureBars)};
}
function paneBars(idx){
  return (idx?paneStates[idx].data:currentChartData)?.candles;
}
function installFutureSpace(){
  const label=element(document.getElementById('layout-popover'),'label','Future space');
  label.className='flex items-center justify-between t-text-main';
  const select=element(label,'select');
  select.id='future-bars';
  select.className='p-2 border t-border rounded-xs t-bg-sub';
  for(const n of tailOptions)select.add(new Option(n+' bars',String(n)));
  select.value=String(futureBars);
  select.title='Blank chart space after the latest candle. Returns each pane to the latest bars.';
  select.onchange=()=>{
    futureBars=Number(select.value);
    preferences.write('futureBars',futureBars);
    for(let i=0;i<Number(currentLayoutMode[0]);i++){
      const bars=paneBars(i),scale=chartAt(i)?.timeScale();
      if(!bars?.length || !scale)continue;
      const range=scale.getVisibleLogicalRange();
      const count=range?Math.max(2,Math.min(range.to,bars.length-1)-range.from+1):85;
      scale.setVisibleLogicalRange(chartTail(bars.length,bars.length-count));
    }
  };
}

function toggleLayoutPopover(e) {
  setWorkspaceMenu(false);
  e.stopPropagation();
  document.getElementById('layout-popover').classList.toggle('hidden');
}
window.addEventListener('click', () => {
  document.getElementById('layout-popover')?.classList.add('hidden');
});

function updateLayoutSync() {
  layoutSync.symbol = document.getElementById('sync-symbol').checked;
  layoutSync.interval = document.getElementById('sync-interval').checked;
  layoutSync.daterange = document.getElementById('sync-daterange').checked;
  if(layoutSync.crosshair && !document.getElementById('sync-crosshair').checked){
    syncPointer(-1,null);
  }
  layoutSync.crosshair = document.getElementById('sync-crosshair').checked;
  persistComparison();
  for (let idx = 1; idx < Number(currentLayoutMode[0]); idx++) {
    const pane = paneStates[idx];
    const ticker = layoutSync.symbol ? paneStates[0].ticker : pane.ticker;
    const tf = layoutSync.interval ? paneStates[0].tf : pane.tf;
    if (ticker !== pane.ticker || tf !== pane.tf) loadSubPaneChart(idx, ticker, tf);
  }
  if(layoutSync.daterange) syncDates(activePaneIdx,chartAt(activePaneIdx)?.timeScale().getVisibleRange());
}

function setActivePane(idx) {
  activePaneIdx = idx;
  [0, 1, 2, 3].forEach(i => {
    document.getElementById(`chart-slot-${i}`)?.classList.toggle('pane-active', i === idx);
  });
  const st = paneStates[idx];
  ResearchDesk.sync(st.ticker);
  document.getElementById('compare-pane')?.refresh?.();
  comparisonAction.hidden=!idx;
  if(idx) comparisonAction.textContent=st.ticker+' · Open in a tab for drawing and full indicators';
  document.getElementById('left-drawing-bar').inert=idx!==0;
  if(idx && activeDrawTool!=='cursor') setDrawTool('cursor');
  if(idx && selectedDrawId) deselectDrawing();
  requestAnimationFrame(resizeAllCharts);
  document.getElementById('active-pane-badge').textContent = `PANE ${idx + 1}`;
  document.getElementById('top-ticker-lbl').textContent = st.ticker;
  document.getElementById('chart-ticker-lbl').textContent = st.ticker;
  document.getElementById('chart-tf-lbl').textContent = st.tf.toUpperCase();
  document.getElementById('sym-search-pane-target').textContent = `Pane ${idx + 1}`;

  document.querySelectorAll('.tf-btn').forEach(b => {
    b.classList.remove('t-accent-bg', 'font-bold');
    b.classList.add('t-text-muted', 'font-semibold');
  });
  const tfBtn = document.getElementById(`btn-tf-${st.tf}`);
  if (tfBtn) { tfBtn.classList.remove('t-text-muted', 'font-semibold'); tfBtn.classList.add('t-accent-bg', 'font-bold'); }

  syncQuote();
  const summary = screenerData?.[st.tf]?.all_data?.[st.ticker];
  if (summary) {
    document.getElementById('chart-tick-lbl').textContent = 'Tick: Rp ' + getIDXTickSize(summary.close);
    document.getElementById('chart-beta-lbl').textContent = summary.beta !== null && summary.beta !== undefined ? `Beta: ${summary.beta}` : 'Beta: -';
  }
}

function setChartLayout(mode) {
  if (activePaneIdx>=Number(mode[0])) setActivePane(0);
  currentLayoutMode = mode;
  preferences.write('layout', mode);
  document.body.dataset.layout=mode;
  document.getElementById('layout-mode-badge').textContent = mode[0];
  document.querySelectorAll('.lay-opt-btn').forEach(btn => {
    btn.classList.toggle('border-[#fb8b1e]', btn.id === `lay-opt-${mode}`);
    btn.classList.toggle('t-accent-text', btn.id === `lay-opt-${mode}`);
  });

  const fourth = document.getElementById('chart-slot-3');
  fourth.classList.toggle('hidden',mode!=='4');
  const wrap = document.getElementById('pane-main-wrap');
  const s0 = document.getElementById('chart-slot-0');
  const s1 = document.getElementById('chart-slot-1');
  const s2 = document.getElementById('chart-slot-2');
  const miniHdr0 = document.getElementById('pane-mini-hdr-0');

  s0.style.gridRow = '';
  s1.classList.add('hidden');
  s2.classList.add('hidden');
  miniHdr0.classList.toggle('hidden', mode === '1');

  if (mode === '1') {
    wrap.className = 'relative w-full overflow-hidden grid grid-cols-1 grid-rows-1';
    setActivePane(0);
  } else if (mode === '2v') {
    wrap.className = 'relative w-full overflow-hidden grid grid-cols-2 grid-rows-1';
    s1.classList.remove('hidden');
  } else if (mode === '2h') {
    wrap.className = 'relative w-full overflow-hidden grid grid-cols-1 grid-rows-2';
    s1.classList.remove('hidden');
  } else if (mode === '3v') {
    wrap.className = 'relative w-full overflow-hidden grid grid-cols-3 grid-rows-1';
    s1.classList.remove('hidden');
    s2.classList.remove('hidden');
  } else if (mode === '3h') {
    wrap.className = 'relative w-full overflow-hidden grid grid-cols-1 grid-rows-3';
    s1.classList.remove('hidden');
    s2.classList.remove('hidden');
  } else if (mode === '3l' || mode==='4') {
    wrap.className = 'relative w-full overflow-hidden grid grid-cols-2 grid-rows-2';
    if(mode==='3l') s0.style.gridRow = 'span 2 / span 2';
    s1.classList.remove('hidden');
    s2.classList.remove('hidden');
  }

  for(let idx=1;idx<4;idx++) {
    if(idx<Number(mode[0])) {
      ensureSubPaneChart(idx);
      loadSubPaneChart(idx,layoutSync.symbol?paneStates[0].ticker:paneStates[idx].ticker,
        layoutSync.interval?paneStates[0].tf:paneStates[idx].tf);
    } else if(subChartsMulti[idx]) {
      requests.delete(idx);
      subChartsMulti[idx].chart.remove();
      subChartsMulti[idx]=null;
      paneStates[idx].data=null;
    }
  }

  setTimeout(resizeAllCharts, 40);
}

function ensureSubPaneChart(idx) {
  if (subChartsMulti[idx]) return;
  const el = document.getElementById(`sub-chart-container-${idx}`);
  const chart = LightweightCharts.createChart(el, getBaseChartOptions(true));
  const cSeries = chart.addCandlestickSeries({
    upColor: appearance.bodyUp, downColor: appearance.bodyDown, wickUpColor: appearance.wickUp, wickDownColor: appearance.wickDown,
    borderVisible: appearance.showBorder, borderUpColor: appearance.bdrUp, borderDownColor: appearance.bdrDown,
    priceFormat: { type: 'price', precision: 0, minMove: 1 }
  });
  const ma1 = chart.addLineSeries({ color: indConfig.ma1.color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
  const ma2 = chart.addLineSeries({ color: indConfig.ma2.color, lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });

  chart.timeScale().subscribeVisibleLogicalRangeChange(()=>syncDates(idx,chart.timeScale().getVisibleRange()));
  chart.subscribeCrosshairMove(event=>syncPointer(idx,event.time));
  subChartsMulti[idx] = { chart, cSeries, ma1, ma2 };
}

async function loadSubPaneChart(idx, ticker, tf) {
  const tkr = ticker.toUpperCase();
  const json = await requestChart(idx, tkr, tf);
  if (!json) return;
  paneStates[idx].ticker = tkr;
  paneStates[idx].tf = tf;

  document.getElementById(`wm-ticker-${idx}`).textContent = tkr;
  document.getElementById(`wm-tf-${idx}`).textContent = tf.toUpperCase();
  document.getElementById(`pane-lbl-ticker-${idx}`).textContent = tkr;
  document.getElementById(`pane-lbl-tf-${idx}`).textContent = tf.toUpperCase();

  const summary = screenerData?.[tf]?.all_data?.[tkr];
  if (summary) {
    document.getElementById(`pane-lbl-price-${idx}`).textContent = fmtIDXPrice(summary.close);
    const cEl = document.getElementById(`pane-lbl-chg-${idx}`);
    cEl.textContent = `${summary.change_pct > 0 ? '+' : ''}${summary.change_pct}%`;
    cEl.style.color = summary.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
  }

  ensureSubPaneChart(idx);

  const candles = json[tf].candles;
  paneStates[idx].data = json[tf];
  stylePane(idx);
  subChartsMulti[idx].ma1.setData(calcMA(candles, indConfig.ma1.type, indConfig.ma1.period));
  subChartsMulti[idx].ma2.setData(calcMA(candles, indConfig.ma2.type, indConfig.ma2.period));
  const total = candles.length;
  if (total > 0) subChartsMulti[idx].chart.timeScale().setVisibleLogicalRange(chartTail(total,total-75));
  if (activePaneIdx === idx) setActivePane(idx);
  persistComparison();
  requestAnimationFrame(()=>syncDates(activePaneIdx,chartAt(activePaneIdx)?.timeScale().getVisibleRange()));
}

// ==========================================
// 4. MAIN CHARTS & RESIZERS
// ==========================================
let mainChart, candleSeries, volumeSeries, ma1Series, ma2Series, flowProxySeries;
let vwapMainSeries, vwapU1Series, vwapL1Series, vwapU2Series, vwapL2Series, vwapU3Series, vwapL3Series;
let rsiChart, rsiSeries, rsiMaSeries;
let stochChart, stochKSeries, stochDSeries;
let macdChart, macdLineSeries, macdSigSeries, macdHistSeries;
let crtPriceLines = [];

function getBaseChartOptions(showTimeScale = false) {
  return {
    layout: { background: { color: isDark ? '#0d1117' : '#f5f7fa' }, textColor: isDark ? '#9aa5b4' : '#475569', fontFamily: "Inter, system-ui, sans-serif", fontSize: 12 },
    grid: { vertLines: { color: isDark ? '#1a212c' : '#e2e8f0' }, horzLines: { color: isDark ? '#1a212c' : '#e2e8f0' } },
    crosshair: { mode: LightweightCharts.CrosshairMode.Normal, vertLine: { color: '#fb8b1e', width: 1, style: 2 }, horzLine: { color: '#fb8b1e', width: 1, style: 2 } },
    rightPriceScale: { borderColor: isDark ? '#29313d' : '#cbd5e1', minimumWidth: 54 },
    timeScale: { borderColor: isDark ? '#29313d' : '#cbd5e1', visible: showTimeScale, rightOffset: futureBars, barSpacing: 9 },
    localization: {
      priceFormatter: (price) => Math.round(price).toLocaleString('id-ID')
    }
  };
}

function initCharts() {
  installFutureSpace();
  const mainEl = document.getElementById('htf-chart-container');
  mainChart = LightweightCharts.createChart(mainEl, {
    ...getBaseChartOptions(true),
    leftPriceScale: { visible: false, borderColor: isDark ? '#29313d' : '#cbd5e1' }
  });
  candleSeries = mainChart.addCandlestickSeries({
    upColor: appearance.bodyUp, downColor: appearance.bodyDown, wickUpColor: appearance.wickUp, wickDownColor: appearance.wickDown,
    borderVisible: appearance.showBorder, borderUpColor: appearance.bdrUp, borderDownColor: appearance.bdrDown,
    priceFormat: { type: 'price', precision: 0, minMove: 1 }
  });
  volumeSeries = mainChart.addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'vol', priceLineVisible:false, lastValueVisible:false });
  mainChart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } });

  vwapMainSeries = mainChart.addLineSeries({ color: indConfig.instVwap.colorVwap, lineWidth: indConfig.instVwap.widthVwap || 2, priceLineVisible: false, lastValueVisible: true, title: 'VWAP' });
  vwapU1Series = mainChart.addLineSeries({ color: indConfig.instVwap.colorDev1, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
  vwapL1Series = mainChart.addLineSeries({ color: indConfig.instVwap.colorDev1, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
  vwapU2Series = mainChart.addLineSeries({ color: indConfig.instVwap.colorDev2, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
  vwapL2Series = mainChart.addLineSeries({ color: indConfig.instVwap.colorDev2, lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
  vwapU3Series = mainChart.addLineSeries({ color: indConfig.instVwap.colorDev3, lineWidth: 1, lineStyle: 3, priceLineVisible: false, lastValueVisible: false });
  vwapL3Series = mainChart.addLineSeries({ color: indConfig.instVwap.colorDev3, lineWidth: 1, lineStyle: 3, priceLineVisible: false, lastValueVisible: false });

  ma1Series = mainChart.addLineSeries({ color: indConfig.ma1.color, lineWidth: indConfig.ma1.width || 1.5, priceLineVisible: false, lastValueVisible: false });
  ma2Series = mainChart.addLineSeries({ color: indConfig.ma2.color, lineWidth: indConfig.ma2.width || 1.5, priceLineVisible: false, lastValueVisible: false });
  flowProxySeries = mainChart.addLineSeries({ color: indConfig.flow.color || '#a855f7', lineWidth: 1.5, priceScaleId: 'left', priceLineVisible: false, lastValueVisible: false, visible: false });

  const oscOpts = {
    ...getBaseChartOptions(false),
    localization: { priceFormatter: (p) => Number(p).toFixed(1) }
  };

  const rsiEl = document.getElementById('rsi-chart-container');
  rsiChart = LightweightCharts.createChart(rsiEl, oscOpts);
  rsiSeries = rsiChart.addLineSeries({ color: indConfig.rsi.color, lineWidth: 1.5, priceLineVisible: false });
  rsiMaSeries = rsiChart.addLineSeries({ color: indConfig.rsi.maColor || '#fb8b1e', lineWidth: 1.2, priceLineVisible: false, lastValueVisible: false });
  rsiSeries.createPriceLine({ price: 70, color: '#ff433d', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
  rsiSeries.createPriceLine({ price: 50, color: '#475569', lineWidth: 1, lineStyle: 3, axisLabelVisible: false });
  rsiSeries.createPriceLine({ price: 30, color: '#4af6c3', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });

  const stochEl = document.getElementById('stoch-chart-container');
  stochChart = LightweightCharts.createChart(stochEl, oscOpts);
  stochKSeries = stochChart.addLineSeries({ color: indConfig.stoch.colorK, lineWidth: 1.5, priceLineVisible: false });
  stochDSeries = stochChart.addLineSeries({ color: indConfig.stoch.colorD, lineWidth: 1.3, priceLineVisible: false });
  stochKSeries.createPriceLine({ price: 80, color: '#ff433d', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });
  stochKSeries.createPriceLine({ price: 20, color: '#4af6c3', lineWidth: 1, lineStyle: 2, axisLabelVisible: false });

  const macdEl = document.getElementById('macd-chart-container');
  macdChart = LightweightCharts.createChart(macdEl, oscOpts);
  macdHistSeries = macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
  macdLineSeries = macdChart.addLineSeries({ color: indConfig.macd.colorLine || '#0068ff', lineWidth: 1.5, priceLineVisible: false });
  macdSigSeries = macdChart.addLineSeries({ color: indConfig.macd.colorSig || '#fb8b1e', lineWidth: 1.3, priceLineVisible: false });

  window._syncingRange = false;
  const subCharts = [rsiChart, stochChart, macdChart];
  mainChart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
    renderAllOverlays();
    if (window._syncingRange || !range) return;
    window._syncingRange = true;
    subCharts.forEach(sc => sc && sc.timeScale().setVisibleLogicalRange(range));
    window._syncingRange = false;
  });
  subCharts.forEach(sc => {
    sc.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      renderAllOverlays();
      if (window._syncingRange || !range) return;
      window._syncingRange = true;
      mainChart.timeScale().setVisibleLogicalRange(range);
      subCharts.forEach(other => { if (other !== sc) other.timeScale().setVisibleLogicalRange(range); });
      window._syncingRange = false;
    });
  });

  mainChart.timeScale().subscribeVisibleLogicalRangeChange(()=>syncDates(0,mainChart.timeScale().getVisibleRange()));
  mainChart.subscribeCrosshairMove((param) => {
    syncStudyPointer(mainChart,param.time);
    updateStatus(param?.time);
    syncPointer(0,param?.time);
    if (!param?.time) return;
    const vwVal = param.seriesData.get(vwapMainSeries);
    if (vwVal && document.getElementById('leg-val-instVwap')) document.getElementById('leg-val-instVwap').textContent = fmtIDXPrice(vwVal.value);
    const m1 = param.seriesData.get(ma1Series);
    if (m1 && document.getElementById('leg-val-ma1')) document.getElementById('leg-val-ma1').textContent = fmtIDXPrice(m1.value);
    const m2 = param.seriesData.get(ma2Series);
    if (m2 && document.getElementById('leg-val-ma2')) document.getElementById('leg-val-ma2').textContent = fmtIDXPrice(m2.value);
    const fl = param.seriesData.get(flowProxySeries);
    if (fl) document.getElementById('leg-flow').textContent = fl.value;
  });

  // Double-click pada chart membuka Chart Settings
  mainEl.addEventListener('dblclick', () => {
    openChartSettingsModal('symbol');
  });

  renderAppearancePresetDropdown();
  syncAppearanceInputs();
  syncAllIndicatorStates();
  wireOscillators();
  initPaneResizers();
  initScreenerDrawerResizer();
  initPriceScaleSyncLoop();
  let resizeFrame;
  window.addEventListener('resize',()=>{
    cancelAnimationFrame(resizeFrame);
    resizeFrame=requestAnimationFrame(resizeAllCharts);
  });
  setTimeout(resizeAllCharts, 60);
}

function initScreenerDrawerResizer() {
  const resizer = document.getElementById('screener-drawer-resizer');
  const drawer = document.getElementById('screener-drawer');
  if (!resizer || !drawer) return;

  resizer.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    resizer.classList.add('dragging');
    const startX = e.clientX;
    const startW = drawer.getBoundingClientRect().width;
    const onMove = (mv) => {
      const nextW = Math.max(300, Math.min(window.innerWidth * 0.65, startW - (mv.clientX - startX)));
      drawer.style.width = `${nextW}px`;
      resizeWorkspace();
    };
    const onUp = () => {

      preferences.write('width-'+activeScreenerTab,drawer.offsetWidth);
      resizer.classList.remove('dragging');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  });
}

// Price Scale Y-Sync via requestAnimationFrame + priceToCoordinate probe
let _lastPriceCoordProbe = null;
function initPriceScaleSyncLoop() {
  const probeStep = () => {
    if (candleSeries && currentChartData?.candles?.length) {
      const lastBar = currentChartData.candles[currentChartData.candles.length - 1];
      const coord = candleSeries.priceToCoordinate(lastBar.close);
      if (coord !== null && coord !== _lastPriceCoordProbe) {
        _lastPriceCoordProbe = coord;
        if (typeof renderDrawings === 'function') renderDrawings();
      }
    }
    requestAnimationFrame(probeStep);
  };
  requestAnimationFrame(probeStep);
}

function resizeAllCharts() {
  const mWrap = document.getElementById('chart-slot-0');
  if (mainChart && mWrap && mWrap.clientWidth > 0) mainChart.resize(mWrap.clientWidth, mWrap.clientHeight);
  [1, 2, 3].forEach(idx => {
    const sWrap = document.getElementById(`chart-slot-${idx}`);
    if (subChartsMulti[idx] && sWrap && !sWrap.classList.contains('hidden') && sWrap.clientWidth > 0) {
      subChartsMulti[idx].chart.resize(sWrap.clientWidth, sWrap.clientHeight);
    }
  });
  const rWrap = document.getElementById('pane-rsi-wrap');
  if (!rWrap.classList.contains("folded") && rsiChart && isPaneVisible('rsi') && rWrap.clientHeight > 0) rsiChart.resize(rWrap.clientWidth, rWrap.clientHeight);
  const stWrap = document.getElementById('pane-stoch-wrap');
  if (!stWrap.classList.contains("folded") && stochChart && isPaneVisible('stoch') && stWrap.clientHeight > 0) stochChart.resize(stWrap.clientWidth, stWrap.clientHeight);
  const mcWrap = document.getElementById('pane-macd-wrap');
  if (!mcWrap.classList.contains("folded") && macdChart && isPaneVisible('macd') && mcWrap.clientHeight > 0) macdChart.resize(mcWrap.clientWidth, mcWrap.clientHeight);
  renderAllOverlays();
}

function initPaneResizers() {
  document.querySelectorAll('.pane-resizer').forEach(resizer => {
    const pane=document.getElementById(resizer.dataset.target);
    const height=preferences.read(pane.id);
    if (height && innerWidth>=768) pane.style.height=Math.min(280,height,innerHeight*.24)+'px';
    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      resizer.classList.add('dragging');
      const targetEl = document.getElementById(resizer.dataset.target);
      const startY = e.clientY;
      const startH = targetEl.getBoundingClientRect().height;
      const onMove = (mv) => {
        const newH = Math.max(58, Math.min(280, startH - (mv.clientY - startY)));
        targetEl.style.height = `${newH}px`;
        resizeAllCharts();
      };
      const onUp = () => {
        preferences.write(targetEl.id, targetEl.offsetHeight);
        resizer.classList.remove('dragging');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
  });
}

function zoomChart(bars, restoredRange=null) {
  if (!currentChartData?.candles) return;
  const total = currentChartData.candles.length;
  if (total === 0) return;
  mainChart.priceScale('right').applyOptions({ autoScale: chartStyle.auto });
  if (isPaneVisible('rsi')) rsiChart.priceScale('right').applyOptions({ autoScale: true });
  if (isPaneVisible('stoch')) stochChart.priceScale('right').applyOptions({ autoScale: true });
  if (isPaneVisible('macd')) macdChart.priceScale('right').applyOptions({ autoScale: true });

  requestAnimationFrame(() => {
    const range = restoredRange || chartTail(total,total-bars);
    mainChart.timeScale().setVisibleLogicalRange(range);
    if (isPaneVisible('rsi')) rsiChart.timeScale().setVisibleLogicalRange(range);
    if (isPaneVisible('stoch')) stochChart.timeScale().setVisibleLogicalRange(range);
    if (isPaneVisible('macd')) macdChart.timeScale().setVisibleLogicalRange(range);
    renderAllOverlays();
  });
}
