// ==========================================
// 5. INDICATOR MATH (MA, RSI, STOCH, MACD, VWAP, HARMONIC)
// ==========================================
registerIndicator({
  id: 'ma', label: 'Moving Average', category: 'trend', renderType: 'line',
  defaultParams: {type: 'SMA', period: 20},
  validate: ({period}) => Number.isInteger(Number(period)) && Number(period) > 0,
  compute: (candles, {type, period}) => movingAverage(candles, type, Number(period))
});

function calcMA(candles, type, period) {
  return computeIndicator('ma', candles, {type, period});
}

function movingAverage(candles, type, period) {
  const res = [];
  if (type === 'EMA') {
    const k = 2 / (period + 1); let ema = candles[0]?.close || 0;
    candles.forEach((c, i) => {
      ema = i === 0 ? c.close : c.close * k + ema * (1 - k);
      if (i >= period - 1) res.push({ time: c.time, value: Math.round(ema) });
    });
  } else {
    for (let i = period - 1; i < candles.length; i++) {
      let sum = 0; for (let j = 0; j < period; j++) sum += candles[i - j].close;
      res.push({ time: candles[i].time, value: Math.round(sum / period) });
    }
  }
  return res;
}

function calcRSIArray(candles, period) {
  const rsi = new Array(candles.length).fill(null);
  if (candles.length <= period) return rsi;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) { const d = candles[i].close - candles[i-1].close; if (d >= 0) gains += d; else losses -= d; }
  let avgG = gains / period, avgL = losses / period;
  rsi[period] = avgL === 0 ? 100 : 100 - (100 / (1 + avgG / avgL));
  for (let i = period + 1; i < candles.length; i++) {
    const d = candles[i].close - candles[i-1].close;
    avgG = (avgG * (period - 1) + (d > 0 ? d : 0)) / period;
    avgL = (avgL * (period - 1) + (d < 0 ? -d : 0)) / period;
    rsi[i] = avgL === 0 ? 100 : 100 - (100 / (1 + avgG / avgL));
  }
  return rsi;
}

function calcStochRSI(candles, rsiLen, stochLen, smoothK, smoothD) {
  const rsi = calcRSIArray(candles, rsiLen);
  const rawK = new Array(candles.length).fill(null);
  for (let i = 0; i < candles.length; i++) {
    if (rsi[i] === null) continue;
    let minR = Infinity, maxR = -Infinity, cnt = 0;
    for (let j = 0; j < stochLen; j++) { if (i - j >= 0 && rsi[i-j] !== null) { minR = Math.min(minR, rsi[i-j]); maxR = Math.max(maxR, rsi[i-j]); cnt++; } }
    if (cnt === stochLen) rawK[i] = maxR === minR ? 50 : ((rsi[i] - minR) / (maxR - minR)) * 100;
  }
  const smaArr = (arr, len) => arr.map((_, i) => {
    let s = 0, c = 0;
    for (let j = 0; j < len; j++) { if (i - j >= 0 && arr[i-j] !== null) { s += arr[i-j]; c++; } }
    return c === len ? s / len : null;
  });
  const kArr = smaArr(rawK, smoothK), dArr = smaArr(kArr, smoothD);
  const kSeries = [], dSeries = [];
  for (let i = 0; i < candles.length; i++) {
    kSeries.push(kArr[i] !== null ? { time: candles[i].time, value: Number(kArr[i].toFixed(2)) } : { time: candles[i].time });
    dSeries.push(dArr[i] !== null ? { time: candles[i].time, value: Number(dArr[i].toFixed(2)) } : { time: candles[i].time });
  }
  return { kSeries, dSeries, kArr, dArr };
}

function calcMACD(candles, fast = 12, slow = 26, sig = 9) {
  const emaArr = (vals, p) => {
    const k = 2 / (p + 1); const out = []; let prev = vals[0] || 0;
    vals.forEach((v, i) => { prev = i === 0 ? v : v * k + prev * (1 - k); out.push(prev); });
    return out;
  };
  const closes = candles.map(c => c.close);
  const eFast = emaArr(closes, fast), eSlow = emaArr(closes, slow);
  const macdRaw = closes.map((_, i) => eFast[i] - eSlow[i]);
  const sigRaw = emaArr(macdRaw, sig);
  const macdLine = [], sigLine = [], histSeries = [];
  candles.forEach((c, i) => {
    if (i < slow - 1) {
      macdLine.push({ time: c.time }); sigLine.push({ time: c.time }); histSeries.push({ time: c.time });
    } else {
      const m = macdRaw[i], s = sigRaw[i], h = m - s;
      macdLine.push({ time: c.time, value: Number(m.toFixed(2)) });
      sigLine.push({ time: c.time, value: Number(s.toFixed(2)) });
      histSeries.push({ time: c.time, value: Number(h.toFixed(2)), color: h >= 0 ? '#4af6c399' : '#ff433d99' });
    }
  });
  return { macdLine, sigLine, histSeries };
}

function getCalendarAnchorKey(dateStr, anchorMode) {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (anchorMode === 'YTD') return `${y}`;
  if (anchorMode === 'QTD') return `${y}-Q${Math.floor((m - 1) / 3) + 1}`;
  if (anchorMode === 'WTD') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
    return `${dt.getUTCFullYear()}-W${weekNo}`;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function computeClientInstitutionalVWAP(candles, volumes, anchorMode = 'MTD') {
  const volMap = new Map((volumes || []).map(v => [v.time, v.value]));
  let cumPV = 0, cumVol = 0, cumPV2 = 0, prevPeriod = null;
  return candles.map(c => {
    const pKey = getCalendarAnchorKey(c.time, anchorMode);
    if (pKey !== prevPeriod) { cumPV = 0; cumVol = 0; cumPV2 = 0; prevPeriod = pKey; }
    const tp = (c.high + c.low + c.close) / 3.0;
    const v = Math.max(volMap.get(c.time) || 1, 1);
    cumPV += tp * v; cumVol += v; cumPV2 += (tp * tp) * v;
    const vwap = cumPV / cumVol;
    const std = Math.sqrt(Math.max(0, (cumPV2 / cumVol) - (vwap * vwap)));
    return {
      time: c.time,
      vwap: Math.round(vwap),
      u1: Math.round(vwap + std), l1: Math.round(vwap - std),
      u2: Math.round(vwap + 2 * std), l2: Math.round(vwap - 2 * std),
      u3: Math.round(vwap + 3 * std), l3: Math.round(vwap - 3 * std)
    };
  });
}

function computeClientHarmonics(candles, fibTol = 0.03, minScore = 60) {
  if (!candles || candles.length < 45) return [];
  const sub = candles.slice(-260);
  const left = 5, right = 5, raw = [];
  for (let i = left; i < sub.length - right; i++) {
    let isH = true, isL = true;
    for (let k = 1; k <= left; k++) { if (sub[i].high < sub[i - k].high) isH = false; if (sub[i].low > sub[i - k].low) isL = false; }
    for (let k = 1; k <= right; k++) { if (sub[i].high <= sub[i + k].high) isH = false; if (sub[i].low >= sub[i + k].low) isL = false; }
    if (isH) raw.push({ kind: 'H', idx: i, time: sub[i].time, price: sub[i].high });
    if (isL) raw.push({ kind: 'L', idx: i, time: sub[i].time, price: sub[i].low });
  }
  const pivots = [];
  raw.forEach(p => {
    if (!pivots.length) { pivots.push(p); return; }
    const last = pivots[pivots.length - 1];
    if (p.kind === last.kind) {
      if ((p.kind === 'H' && p.price > last.price) || (p.kind === 'L' && p.price < last.price)) pivots[pivots.length - 1] = p;
    } else if (p.idx - last.idx >= 3) pivots.push(p);
  });
  if (pivots.length < 5) return [];

  const SPECS = [
    { type: 'GARTLEY', name: 'Gartley', ab: [0.618, 0.618], bc: [0.382, 0.886], cd: [1.272, 1.618], ad: [0.786, 0.786], przXa: [0.786], przBc: [1.272, 1.618] },
    { type: 'BAT', name: 'Bat', ab: [0.382, 0.500], bc: [0.382, 0.886], cd: [1.618, 2.618], ad: [0.886, 0.886], przXa: [0.886], przBc: [1.618, 2.618] },
    { type: 'BUTTERFLY', name: 'Butterfly', ab: [0.786, 0.786], bc: [0.382, 0.886], cd: [1.618, 2.618], ad: [1.272, 1.618], przXa: [1.272, 1.618], przBc: [1.618, 2.618] },
    { type: 'CRAB', name: 'Crab', ab: [0.382, 0.618], bc: [0.382, 0.886], cd: [2.240, 3.618], ad: [1.618, 1.618], przXa: [1.618], przBc: [2.240, 3.618] },
    { type: 'CYPHER', name: 'Cypher', ab: [0.382, 0.618], bc: [1.272, 2.000], xcXa: [1.272, 1.414], cdXc: [0.786, 0.786], przXc: [0.786], przBc: [1.272, 2.000] },
    { type: 'SHARK', name: 'Shark (OXABC)', labels: ['O', 'X', 'A', 'B', 'C'], ab: [1.130, 1.618], bc: [1.618, 2.240], ad: [0.886, 1.130], przXa: [0.886, 1.130], przBc: [1.618, 2.240] }
  ];
  const checkR = (v, [lo, hi]) => (v >= lo - fibTol && v <= hi + fibTol);
  const lastBar = sub[sub.length - 1], found = [];

  for (let i = Math.max(0, pivots.length - 9); i <= pivots.length - 5; i++) {
    const [X, A, B, C, D] = pivots.slice(i, i + 5);
    const seq = [X.kind, A.kind, B.kind, C.kind, D.kind].join('');
    const isBull = seq === 'LHLHL', isBear = seq === 'HLHLH';
    if (!isBull && !isBear) continue;
    const xa = Math.abs(A.price - X.price), ab = Math.abs(B.price - A.price);
    const bc = Math.abs(C.price - B.price), cd = Math.abs(D.price - C.price);
    const ad = Math.abs(D.price - X.price), xc = Math.abs(C.price - X.price);
    if (Math.min(xa, ab, bc, cd, xc) <= 1e-6) continue;
    const abXa = ab / xa, bcAb = bc / ab, cdBc = cd / bc, adXa = ad / xa, xcXa = xc / xa, cdXc = cd / xc;
    const sign = isBull ? 1 : -1;

    for (const sp of SPECS) {
      let ok = true;
      if (sp.ab && !checkR(abXa, sp.ab)) ok = false;
      if (sp.bc && !checkR(bcAb, sp.bc)) ok = false;
      if (sp.cd && !checkR(cdBc, sp.cd)) ok = false;
      if (sp.ad && !checkR(adXa, sp.ad)) ok = false;
      if (sp.xcXa && !checkR(xcXa, sp.xcXa)) ok = false;
      if (sp.cdXc && !checkR(cdXc, sp.cdXc)) ok = false;
      if (!ok) continue;

      const projs = [];
      (sp.przXa || []).forEach(r => projs.push(X.price + sign * (1 - r) * xa));
      (sp.przXc || []).forEach(r => projs.push(X.price + sign * (1 - r) * xc));
      (sp.przBc || []).forEach(r => projs.push(C.price - sign * r * bc));
      if (!projs.length) projs.push(D.price);

      const przLow = snapToIDXTick(Math.min(...projs));
      const przHigh = snapToIDXTick(Math.max(...projs));
      const przCenter = snapToIDXTick((przLow + przHigh) / 2);
      const isConf = (isBull && lastBar.close > D.price && lastBar.close > lastBar.open) || (isBear && lastBar.close < D.price && lastBar.close < lastBar.open);
      const score = isConf ? 86 : 76;
      if (score < minScore) continue;
      const adDist = Math.abs(A.price - D.price);
      const lbls = sp.labels || ['X', 'A', 'B', 'C', 'D'];
      const pts = [X, A, B, C, D];

      found.push({
        id: `hm_${sp.type}_${D.idx}`, type: sp.type,
        name: `${isBull ? 'Bullish' : 'Bearish'} ${sp.name}`,
        direction: isBull ? 'BULLISH' : 'BEARISH',
        state: isConf ? 'CONFIRMED' : 'COMPLETED',
        score, grade: score >= 80 ? 'High' : 'Good',
        pivot_seq: pts.map((pt, k) => ({ label: lbls[k], time: pt.time, price: snapToIDXTick(pt.price) })),
        ratios: { AB_XA: Number(abXa.toFixed(3)), BC_AB: Number(bcAb.toFixed(3)), CD_BC: Number(cdBc.toFixed(3)) },
        prz: { low: przLow, high: przHigh, center: przCenter },
        levels: {
          entry: isConf ? snapToIDXTick(lastBar.close) : przCenter,
          stop_loss: snapToIDXTick(isBull ? Math.min(X.price, D.price) * 0.985 : Math.max(X.price, D.price) * 1.015),
          tp1: snapToIDXTick(D.price + sign * 0.382 * adDist),
          tp2: snapToIDXTick(D.price + sign * 0.618 * adDist),
          tp3: snapToIDXTick(A.price)
        }
      });
      break;
    }
  }
  return found.slice(-2);
}

// ==========================================
// 6. INDICATORS CATALOG & ACTIVE LEGEND
// ==========================================
function openIndicatorsCatalog() {
  document.getElementById('indicators-catalog-modal').classList.remove('hidden');
  document.getElementById('ind-catalog-search').value = '';
  renderIndicatorsCatalogList();
  setTimeout(() => document.getElementById('ind-catalog-search').focus(), 40);
}
function closeIndicatorsCatalog() { document.getElementById('indicators-catalog-modal').classList.add('hidden'); }
function setCatalogCategory(cat) {
  activeCatalogCategory = cat;
  document.querySelectorAll('.cat-btn').forEach(btn => {
    const isSel = btn.id === `cat-btn-${cat}`;
    btn.className = isSel ? 'cat-btn px-2.5 py-1.5 rounded-xs text-left font-bold t-accent-bg' : 'cat-btn px-2.5 py-1.5 rounded-xs text-left font-semibold t-text-muted hover:text-white';
  });
  renderIndicatorsCatalogList();
}
function toggleFavoriteIndicator(e, key) {
  e.stopPropagation();
  if (favoriteIndicators.includes(key)) favoriteIndicators = favoriteIndicators.filter(k => k !== key);
  else favoriteIndicators.push(key);
  localStorage.setItem('gozi_fav_indicators', JSON.stringify(favoriteIndicators));
  renderFavorites();
  renderIndicatorsCatalogList();
}
function renderIndicatorsCatalogList() {
  const q = (document.getElementById('ind-catalog-search').value || '').trim().toLowerCase();
  const wrap = document.getElementById('ind-catalog-list');
  let items = INDICATOR_CATALOG_META.filter(item => {
    if (activeCatalogCategory === 'FAV' && !favoriteIndicators.includes(item.key)) return false;
    if (!['ALL', 'FAV'].includes(activeCatalogCategory) && item.cat !== activeCatalogCategory) return false;
    if (q && !item.title.toLowerCase().includes(q) && !item.desc.toLowerCase().includes(q)) return false;
    return true;
  });
  if (!items.length) { wrap.innerHTML = `<div class="p-8 text-center text-xs t-text-muted">Indikator tidak ditemukan.</div>`; return; }
  wrap.innerHTML = items.map(item => {
    const isFav = favoriteIndicators.includes(item.key);
    const isAct = Boolean(indConfig[item.key]?.active);
    return `
    <div onclick="toggleIndicatorActiveFromCatalog('${item.key}')" class="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer t-row ${isAct ? 'bg-[#fb8b1e]/10' : ''}">
      <div class="flex items-start space-x-2.5 min-w-0">
        <button onclick="toggleFavoriteIndicator(event, '${item.key}')" class="mt-0.5 text-xs font-bold ${isFav ? 'text-[#4af6c3]' : 't-text-muted hover:text-white'}">${isFav ? '[FAV]' : '[+]'}</button>
        <div class="min-w-0">
          <div class="font-bold text-xs t-text-main flex items-center space-x-2">
            <span>${item.title}</span>
            ${isAct ? '<span class="px-1.5 py-0.2 text-[9px] font-bold rounded-xs t-accent-bg">ACTIVE</span>' : ''}
          </div>
          <div class="text-[10px] t-text-muted truncate mt-0.5">${item.desc}</div>
        </div>
      </div>
      <div class="flex items-center space-x-2 shrink-0">
        <span class="text-[10px] t-text-muted hidden sm:inline">${item.author}</span>
        <button onclick="event.stopPropagation(); openIndSettingsModal('${item.key}')" class="px-1.5 py-1 rounded-xs t-bg-sub border t-border text-[10px] font-bold t-text-muted hover:text-white" title="Settings">CFG</button>
      </div>
    </div>`;
  }).join('');
}
function toggleIndicatorActiveFromCatalog(key) { setIndicatorActive(key, !indConfig[key]?.active); renderIndicatorsCatalogList(); }
function setIndicatorActive(key, isActive) {
  if (!indConfig[key]) return;
  indConfig[key].active = isActive;
  if (isActive) indConfig[key].visible = true;
  localStorage.setItem('gozi_bbg_ind_v6', JSON.stringify(indConfig));
  syncAllIndicatorStates();
  recomputeIndicators();
  if (['rsi', 'stoch', 'macd'].includes(key)) setTimeout(() => { resizeAllCharts(); zoomChart(85); }, 35);
}
function toggleIndicatorVisibility(key) {
  if (!indConfig[key]) return;
  indConfig[key].visible = !indConfig[key].visible;
  localStorage.setItem('gozi_bbg_ind_v6', JSON.stringify(indConfig));
  syncAllIndicatorStates();
  recomputeIndicators();
  if (['rsi', 'stoch', 'macd'].includes(key)) setTimeout(() => { resizeAllCharts(); zoomChart(85); }, 35);
}
function getIndicatorSummaryLabel(key) {
  if(studySpecs[key])return studySpecs[key][0]+(indConfig[key].period?' '+indConfig[key].period:'');
  const c = indConfig[key];
  if (key === 'instVwap') {
    const devs = [c.showDev1 ? '+-1s' : '', c.showDev2 ? '+-2s' : '', c.showDev3 ? '+-3s' : ''].filter(Boolean).join('/');
    return `Inst. VWAP [${c.anchor}${devs ? ' · ' + devs : ''}]`;
  }
  if (key === 'autoHarmonic') return `Auto Harmonic (Min ${c.minScore})`;
  if (key === 'ma1' || key === 'ma2') return `${c.type} ${c.period}`;
  if (key === 'crt') return 'CRT Dynamic';
  if (key === 'divLines') return 'Divergence Lines';
  if (key === 'autoPattern') return 'Auto Chart Patterns';
  if (key === 'autoFibo') return 'Auto-Fibo (IDX)';
  if (key === 'flow') return 'Volume Flow Proxy';
  if (key === 'rsi') return c.showMa ? `RSI ${c.period} + SMA ${c.maPeriod}` : `RSI ${c.period}`;
  if (key === 'stoch') return `StochRSI ${c.rsiLen},${c.stochLen},${c.smoothK},${c.smoothD}`;
  if (key === 'macd') return `MACD (${c.fast || 12},${c.slow || 26},${c.sig || 9})`;
  return key;
}
function getIndicatorDotColor(key) {
  if(studySpecs[key])return indConfig[key].color;
  const c = indConfig[key];
  if (key === 'instVwap') return c.colorVwap;
  if (key === 'autoHarmonic') return c.bullColor;
  if (key === 'ma1' || key === 'ma2') return c.color;
  if (key === 'crt') return appearance.crtConf;
  if (key === 'divLines') return c.bullColor || '#ec4899';
  if (key === 'autoPattern') return c.bullColor || '#06b6d4';
  if (key === 'autoFibo') return c.goldenColor || '#eab308';
  if (key === 'flow') return c.color || '#a855f7';
  if (key === 'rsi') return c.color;
  if (key === 'stoch') return c.colorK;
  if (key === 'macd') return c.colorLine || '#0068ff';
  return '#fb8b1e';
}
function renderActiveIndicatorsLegend() {
  const wrap = document.getElementById('active-indicators-legend');
  const activeKeys = activeLayers();
  document.getElementById('active-ind-badge').textContent = activeKeys.length;
  const collapsed = preferences.read('legendFolded') ?? (innerWidth<768);
  wrap.classList.toggle('folded',collapsed);
  wrap.innerHTML = activeKeys.map(key => {
    const isVis = indConfig[key].visible !== false;
    const dotCol = getIndicatorDotColor(key);
    const title = getIndicatorSummaryLabel(key);
    const hasLiveVal = studySpecs[key] || ['instVwap', 'ma1', 'ma2'].includes(key);
    const valSpan = hasLiveVal ? `<b id="leg-val-${key}" class="font-normal t-text-muted tabular-nums ml-1">-</b>` : '';
    return `
    <div ondblclick="openIndSettingsModal('${key}')" class="legend-row-item flex items-center space-x-1.5 px-2 py-0.5 rounded-xs border text-[10.5px] cursor-pointer transition ${
      isChartFullscreen ? 'fs-transparent-hud' : 't-bg-panel/85 t-border hover:border-[#fb8b1e]/70'
    }">
      <span class="w-2 h-2 rounded-full shrink-0" style="background-color:${dotCol}; opacity:${isVis ? '1' : '0.35'}"></span>
      <span class="font-semibold ${isVis ? 't-text-main' : 't-text-muted line-through'}">${title}</span>
      ${valSpan}
      <div class="legend-actions flex items-center space-x-1 pl-1.5 ml-1 border-l t-border opacity-85">
        <button onclick="event.stopPropagation(); toggleIndicatorVisibility('${key}')" class="px-1 py-0.2 text-[9px] font-bold t-text-muted hover:text-white" title="Hide/Show">${isVis ? 'VIS' : 'HID'}</button>
        <button onclick="event.stopPropagation(); openIndSettingsModal('${key}')" class="px-1 py-0.2 text-[9px] font-bold t-text-muted hover:text-white" title="Settings">CFG</button>
        <button onclick="event.stopPropagation(); setIndicatorActive('${key}', false)" class="px-1 py-0.2 text-[9px] font-bold t-text-muted hover:text-red-400" title="Remove">X</button>
      </div>
    </div>`;
  }).join('');
  if (activeKeys.length) {
    const toggle=action(wrap,collapsed ? '+ Indicators · '+activeKeys.length : '− Indicators',()=>{
      preferences.write('legendFolded',!collapsed);
      renderActiveIndicatorsLegend();
    });
    toggle.title='Collapse or expand indicator legend';
    toggle.setAttribute('aria-expanded',String(!collapsed));
    wrap.prepend(toggle);
  }
}
function syncAllIndicatorStates() {
  for(const key of Object.keys(studySpecs))indConfig[key]??={...DEFAULT_IND_CONFIG[key]};
  syncFavoriteStates();
  renderActiveIndicatorsLegend();
  if (ma1Series) ma1Series.applyOptions({ color: indConfig.ma1.color, lineWidth: indConfig.ma1.width || 1.5, visible: isIndShown('ma1') });
  if (ma2Series) ma2Series.applyOptions({ color: indConfig.ma2.color, lineWidth: indConfig.ma2.width || 1.5, visible: isIndShown('ma2') });
  [1, 2, 3].forEach(idx => {
    if (subChartsMulti[idx]) {
      subChartsMulti[idx].ma1.applyOptions({ color: indConfig.ma1.color, visible: isIndShown('ma1') });
      subChartsMulti[idx].ma2.applyOptions({ color: indConfig.ma2.color, visible: isIndShown('ma2') });
    }
  });
  const vw = indConfig.instVwap, vwShow = isIndShown('instVwap');
  if (vwapMainSeries) {
    vwapMainSeries.applyOptions({ color: vw.colorVwap, lineWidth: vw.widthVwap || 2, visible: vwShow });
    vwapU1Series.applyOptions({ color: vw.colorDev1, visible: vwShow && vw.showDev1 });
    vwapL1Series.applyOptions({ color: vw.colorDev1, visible: vwShow && vw.showDev1 });
    vwapU2Series.applyOptions({ color: vw.colorDev2, visible: vwShow && vw.showDev2 });
    vwapL2Series.applyOptions({ color: vw.colorDev2, visible: vwShow && vw.showDev2 });
    vwapU3Series.applyOptions({ color: vw.colorDev3, visible: vwShow && vw.showDev3 });
    vwapL3Series.applyOptions({ color: vw.colorDev3, visible: vwShow && vw.showDev3 });
  }
  const flowShow = isIndShown('flow');
  document.getElementById('flow-proxy-badge').classList.toggle('hidden', !flowShow);
  if (flowProxySeries) flowProxySeries.applyOptions({ color: indConfig.flow.color || '#a855f7', visible: flowShow });
  if (mainChart) mainChart.applyOptions({ leftPriceScale: { visible: flowShow } });

  document.getElementById('pane-rsi-len').textContent = indConfig.rsi.period;
  document.getElementById('pane-rsi-wrap').classList.toggle('hidden', !isPaneVisible('rsi'));
  document.getElementById('pane-stoch-params').textContent = `${indConfig.stoch.rsiLen},${indConfig.stoch.stochLen},${indConfig.stoch.smoothK},${indConfig.stoch.smoothD}`;
  document.getElementById('pane-stoch-wrap').classList.toggle('hidden', !isPaneVisible('stoch'));
  document.getElementById('pane-macd-wrap').classList.toggle('hidden', !isPaneVisible('macd'));
  refreshStudyHeaders();
}

// INDICATOR SETTINGS MODAL
let editingIndKey = null;
function openIndSettingsModal(key) {
  editingIndKey = key;
  const title = document.getElementById('ind-modal-title');
  const body = document.getElementById('ind-modal-body');
  const c = indConfig[key];
  if(studySpecs[key]){
    title.textContent=studySpecs[key][0];studySettings(key,body,c);
  } else if (key === 'instVwap') {
    title.textContent = 'Institutional Anchored VWAP Settings';
    body.innerHTML = `
      <div class="flex items-center justify-between"><span>Calendar Anchor Basis</span>
        <select id="inp-vw-anchor" class="px-2.5 py-1 rounded-xs font-bold">
          <option value="WTD" ${c.anchor==='WTD'?'selected':''}>Weekly (WTD)</option>
          <option value="MTD" ${c.anchor==='MTD'?'selected':''}>Monthly (MTD)</option>
          <option value="QTD" ${c.anchor==='QTD'?'selected':''}>Quarterly (QTD)</option>
          <option value="YTD" ${c.anchor==='YTD'?'selected':''}>Yearly (YTD)</option>
        </select>
      </div>
      <div class="flex items-center justify-between border-t t-border pt-2"><span>VWAP Color &amp; Width</span><div class="flex items-center space-x-2"><input type="number" id="inp-vw-width" value="${c.widthVwap || 2}" min="1" max="4" step="0.5" class="w-14 px-1.5 py-0.5 rounded-xs text-right"><input type="color" id="inp-vw-col" value="${c.colorVwap}"></div></div>
      <div class="flex items-center justify-between border-t t-border pt-2"><label class="flex items-center space-x-2"><input type="checkbox" id="inp-vw-d1" ${c.showDev1?'checked':''}><span>Show +-1 sigma</span></label><input type="color" id="inp-vw-cold1" value="${c.colorDev1}"></div>
      <div class="flex items-center justify-between"><label class="flex items-center space-x-2"><input type="checkbox" id="inp-vw-d2" ${c.showDev2?'checked':''}><span>Show +-2 sigma</span></label><input type="color" id="inp-vw-cold2" value="${c.colorDev2}"></div>
      <div class="flex items-center justify-between"><label class="flex items-center space-x-2"><input type="checkbox" id="inp-vw-d3" ${c.showDev3?'checked':''}><span>Show +-3 sigma</span></label><input type="color" id="inp-vw-cold3" value="${c.colorDev3}"></div>
    `;
  } else if (key === 'autoHarmonic') {
    title.textContent = 'Auto Harmonic Patterns & PRZ Settings';
    body.innerHTML = `
      <div class="flex items-center justify-between"><span>Minimum Pattern Score</span><input type="number" id="inp-hm-score" value="${c.minScore}" min="50" max="95" class="w-20 px-2 py-1 rounded-xs text-right"></div>
      <div class="flex items-center justify-between"><span>Fib Tolerance</span><input type="number" id="inp-hm-tol" value="${c.fibTol}" min="0.01" max="0.08" step="0.005" class="w-20 px-2 py-1 rounded-xs text-right"></div>
      <div class="flex items-center justify-between border-t t-border pt-2"><span>Bull / Bear / PRZ Color</span><div class="space-x-1"><input type="color" id="inp-hm-bull" value="${c.bullColor}"><input type="color" id="inp-hm-bear" value="${c.bearColor}"><input type="color" id="inp-hm-prz" value="${c.przColor}"></div></div>
      <div class="flex items-center justify-between border-t t-border pt-2"><label class="flex items-center space-x-2"><input type="checkbox" id="inp-hm-showprz" ${c.showPrz!==false?'checked':''}><span>Show PRZ</span></label><label class="flex items-center space-x-2"><input type="checkbox" id="inp-hm-showtp" ${c.showTargets!==false?'checked':''}><span>Show TP/SL</span></label></div>
    `;
  } else if (key === 'ma1' || key === 'ma2') {
    title.textContent = `Moving Average (${key.toUpperCase()})`;
    body.innerHTML = `
      <div class="flex items-center justify-between"><span>Type</span><select id="inp-ma-type" class="px-2 py-1 rounded-xs"><option value="SMA" ${c.type==='SMA'?'selected':''}>SMA</option><option value="EMA" ${c.type==='EMA'?'selected':''}>EMA</option></select></div>
      <div class="flex items-center justify-between"><span>Period</span><input type="number" id="inp-ma-period" value="${c.period}" min="2" max="250" class="w-20 px-2 py-1 rounded-xs text-right"></div>
      <div class="flex items-center justify-between"><span>Line Width</span><input type="number" id="inp-ma-width" value="${c.width || 1.5}" min="1" max="4" step="0.5" class="w-20 px-2 py-1 rounded-xs text-right"></div>
      <div class="flex items-center justify-between"><span>Color</span><input type="color" id="inp-ma-color" value="${c.color}"></div>
    `;
  } else if (key === 'rsi') {
    title.textContent = 'RSI & RSI-MA Settings';
    body.innerHTML = `
      <div class="flex items-center justify-between"><span>RSI Period</span><input type="number" id="inp-rsi-len" value="${c.period}" min="2" max="100" class="w-20 px-2 py-1 rounded-xs text-right"></div>
      <div class="flex items-center justify-between"><span>RSI Color</span><input type="color" id="inp-rsi-col" value="${c.color}"></div>
      <div class="flex items-center justify-between border-t t-border pt-2"><span>Show RSI SMA</span><input type="checkbox" id="inp-rsi-showma" ${c.showMa !== false ? 'checked' : ''}></div>
      <div class="flex items-center justify-between"><span>SMA Period / Color</span><div class="flex items-center space-x-1"><input type="number" id="inp-rsi-malen" value="${c.maPeriod || 14}" class="w-16 px-1.5 py-0.5 rounded-xs text-right"><input type="color" id="inp-rsi-macol" value="${c.maColor || '#fb8b1e'}"></div></div>
    `;
  } else if (key === 'stoch') {
    title.textContent = 'StochRSI Settings';
    body.innerHTML = `
      <div class="flex items-center justify-between"><span>RSI / Stoch Len</span><div class="space-x-1"><input type="number" id="inp-st-rsi" value="${c.rsiLen}" class="w-16 px-1.5 py-0.5 rounded-xs text-right"><input type="number" id="inp-st-stoch" value="${c.stochLen}" class="w-16 px-1.5 py-0.5 rounded-xs text-right"></div></div>
      <div class="flex items-center justify-between"><span>Smooth K / D</span><div class="space-x-1"><input type="number" id="inp-st-k" value="${c.smoothK}" class="w-16 px-1.5 py-0.5 rounded-xs text-right"><input type="number" id="inp-st-d" value="${c.smoothD}" class="w-16 px-1.5 py-0.5 rounded-xs text-right"></div></div>
      <div class="flex items-center justify-between"><span>%K / %D Color</span><div class="space-x-1"><input type="color" id="inp-st-colk" value="${c.colorK}"><input type="color" id="inp-st-cold" value="${c.colorD}"></div></div>
    `;
  } else if (key === 'macd') {
    title.textContent = 'MACD Settings';
    body.innerHTML = `
      <div class="flex items-center justify-between"><span>Fast / Slow / Sig</span><div class="space-x-1"><input type="number" id="inp-mc-fast" value="${c.fast||12}" class="w-12 px-1 py-0.5 rounded-xs text-right"><input type="number" id="inp-mc-slow" value="${c.slow||26}" class="w-12 px-1 py-0.5 rounded-xs text-right"><input type="number" id="inp-mc-sig" value="${c.sig||9}" class="w-12 px-1 py-0.5 rounded-xs text-right"></div></div>
      <div class="flex items-center justify-between"><span>MACD / Sig Color</span><div class="space-x-1"><input type="color" id="inp-mc-col1" value="${c.colorLine||'#0068ff'}"><input type="color" id="inp-mc-col2" value="${c.colorSig||'#fb8b1e'}"></div></div>
    `;
  } else if (key === 'divLines' || key === 'autoPattern') {
    title.textContent = `${getIndicatorSummaryLabel(key)} Colors`;
    body.innerHTML = `<div class="flex items-center justify-between"><span>Bull / Bear Color</span><div class="space-x-1"><input type="color" id="inp-gen-bull" value="${c.bullColor || '#4af6c3'}"><input type="color" id="inp-gen-bear" value="${c.bearColor || '#ff433d'}"></div></div>`;
  } else if (key === 'autoFibo') {
    title.textContent = 'Auto-Fibonacci Colors';
    body.innerHTML = `<div class="flex items-center justify-between"><span>Std / Golden Color</span><div class="space-x-1"><input type="color" id="inp-fb-std" value="${c.color || '#eab308'}"><input type="color" id="inp-fb-gold" value="${c.goldenColor || '#fb8b1e'}"></div></div>`;
  } else if (key === 'flow') {
    title.textContent = 'Volume Flow Proxy Color';
    body.innerHTML = `<div class="flex items-center justify-between"><span>Line Color</span><input type="color" id="inp-fl-col" value="${c.color || '#a855f7'}"></div>`;
  } else if (key === 'crt') {
    title.textContent = 'CRT Dynamic Colors';
    body.innerHTML = `<div class="flex items-center justify-between"><span>Confirmed / Potential</span><div class="space-x-1"><input type="color" id="inp-crt-c1" value="${appearance.crtConf}"><input type="color" id="inp-crt-c2" value="${appearance.crtPot}"></div></div>`;
  }
  document.getElementById('indicator-modal').classList.remove('hidden');
}
function closeIndSettingsModal() { document.getElementById('indicator-modal').classList.add('hidden'); }
function resetSingleIndDefault() {
  if (!editingIndKey || !DEFAULT_IND_CONFIG[editingIndKey]) return;
  const wasActive = indConfig[editingIndKey].active;
  indConfig[editingIndKey] = JSON.parse(JSON.stringify(DEFAULT_IND_CONFIG[editingIndKey]));
  indConfig[editingIndKey].active = wasActive;
  saveIndSettingsModal(false);
  openIndSettingsModal(editingIndKey);
}
function saveIndSettingsModal(shouldClose = true) {
  const k = editingIndKey;
  if (!k) return;
  if(studySpecs[k])saveStudySettings(indConfig[k]);
  else if (k === 'instVwap') {
    indConfig.instVwap.anchor = document.getElementById('inp-vw-anchor').value;
    indConfig.instVwap.widthVwap = parseFloat(document.getElementById('inp-vw-width').value) || 2;
    indConfig.instVwap.colorVwap = document.getElementById('inp-vw-col').value;
    indConfig.instVwap.showDev1 = document.getElementById('inp-vw-d1').checked;
    indConfig.instVwap.colorDev1 = document.getElementById('inp-vw-cold1').value;
    indConfig.instVwap.showDev2 = document.getElementById('inp-vw-d2').checked;
    indConfig.instVwap.colorDev2 = document.getElementById('inp-vw-cold2').value;
    indConfig.instVwap.showDev3 = document.getElementById('inp-vw-d3').checked;
    indConfig.instVwap.colorDev3 = document.getElementById('inp-vw-cold3').value;
  } else if (k === 'autoHarmonic') {
    indConfig.autoHarmonic.minScore = Math.max(50, parseInt(document.getElementById('inp-hm-score').value) || 60);
    indConfig.autoHarmonic.fibTol = Math.max(0.01, parseFloat(document.getElementById('inp-hm-tol').value) || 0.03);
    indConfig.autoHarmonic.bullColor = document.getElementById('inp-hm-bull').value;
    indConfig.autoHarmonic.bearColor = document.getElementById('inp-hm-bear').value;
    indConfig.autoHarmonic.przColor = document.getElementById('inp-hm-prz').value;
    indConfig.autoHarmonic.showPrz = document.getElementById('inp-hm-showprz').checked;
    indConfig.autoHarmonic.showTargets = document.getElementById('inp-hm-showtp').checked;
  } else if (k === 'ma1' || k === 'ma2') {
    indConfig[k].type = document.getElementById('inp-ma-type').value;
    indConfig[k].period = Math.max(2, parseInt(document.getElementById('inp-ma-period').value) || 20);
    indConfig[k].width = parseFloat(document.getElementById('inp-ma-width').value) || 1.5;
    indConfig[k].color = document.getElementById('inp-ma-color').value;
  } else if (k === 'rsi') {
    indConfig.rsi.period = Math.max(2, parseInt(document.getElementById('inp-rsi-len').value) || 14);
    indConfig.rsi.color = document.getElementById('inp-rsi-col').value;
    indConfig.rsi.showMa = document.getElementById('inp-rsi-showma').checked;
    indConfig.rsi.maPeriod = Math.max(2, parseInt(document.getElementById('inp-rsi-malen').value) || 14);
    indConfig.rsi.maColor = document.getElementById('inp-rsi-macol').value;
    rsiSeries.applyOptions({ color: indConfig.rsi.color });
    rsiMaSeries.applyOptions({ color: indConfig.rsi.maColor, visible: indConfig.rsi.showMa });
  } else if (k === 'stoch') {
    indConfig.stoch.rsiLen = Math.max(2, parseInt(document.getElementById('inp-st-rsi').value) || 10);
    indConfig.stoch.stochLen = Math.max(2, parseInt(document.getElementById('inp-st-stoch').value) || 10);
    indConfig.stoch.smoothK = Math.max(1, parseInt(document.getElementById('inp-st-k').value) || 5);
    indConfig.stoch.smoothD = Math.max(1, parseInt(document.getElementById('inp-st-d').value) || 5);
    indConfig.stoch.colorK = document.getElementById('inp-st-colk').value;
    indConfig.stoch.colorD = document.getElementById('inp-st-cold').value;
    stochKSeries.applyOptions({ color: indConfig.stoch.colorK });
    stochDSeries.applyOptions({ color: indConfig.stoch.colorD });
  } else if (k === 'macd') {
    indConfig.macd.fast = Math.max(2, parseInt(document.getElementById('inp-mc-fast').value) || 12);
    indConfig.macd.slow = Math.max(4, parseInt(document.getElementById('inp-mc-slow').value) || 26);
    indConfig.macd.sig = Math.max(2, parseInt(document.getElementById('inp-mc-sig').value) || 9);
    indConfig.macd.colorLine = document.getElementById('inp-mc-col1').value;
    indConfig.macd.colorSig = document.getElementById('inp-mc-col2').value;
    macdLineSeries.applyOptions({ color: indConfig.macd.colorLine });
    macdSigSeries.applyOptions({ color: indConfig.macd.colorSig });
  } else if (k === 'divLines' || k === 'autoPattern') {
    indConfig[k].bullColor = document.getElementById('inp-gen-bull').value;
    indConfig[k].bearColor = document.getElementById('inp-gen-bear').value;
  } else if (k === 'autoFibo') {
    indConfig.autoFibo.color = document.getElementById('inp-fb-std').value;
    indConfig.autoFibo.goldenColor = document.getElementById('inp-fb-gold').value;
  } else if (k === 'flow') {
    indConfig.flow.color = document.getElementById('inp-fl-col').value;
  } else if (k === 'crt') {
    appearance.crtConf = document.getElementById('inp-crt-c1').value;
    appearance.crtPot = document.getElementById('inp-crt-c2').value;
    localStorage.setItem('gozi_bbg_appearance_v3', JSON.stringify(appearance));
  }
  localStorage.setItem('gozi_bbg_ind_v6', JSON.stringify(indConfig));
  syncAllIndicatorStates();
  recomputeIndicators();
  if (shouldClose) { closeIndSettingsModal(); showToast('Pengaturan indikator disimpan.'); }
}
