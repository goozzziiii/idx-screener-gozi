async function loadHTFChart(ticker, tf, targetPane = activePaneIdx) {
  if (['screener','symbols','watchlist'].includes(window.goziShell?.route)) goziShell.navigate('chart');
  const tkr = ticker.toUpperCase();
  if (typeof isReplayActive !== 'undefined' && isReplayActive && targetPane === 0 && typeof exitReplayMode === 'function') {
    exitReplayMode();
  }

  if (window.innerWidth < 768) {
    const scrDrawer = document.getElementById('screener-drawer');
    if (!scrDrawer.classList.contains('hidden') && typeof mobileSwitchView === 'function') mobileSwitchView('chart', true);
  }

  if (targetPane > 0 && currentLayoutMode !== '1') {
    // A linked symbol and a linked interval are independent choices.
    const master=paneStates[0];
    const mainSymbol=layoutSync.symbol?tkr:master.ticker;
    const mainFrame=layoutSync.interval?tf:master.tf;
    if(mainSymbol!==master.ticker || mainFrame!==master.tf) {
      await loadHTFChart(mainSymbol,mainFrame,0);
    }
    const target=paneStates[targetPane];
    if(target.ticker!==tkr || target.tf!==tf) await loadSubPaneChart(targetPane,tkr,tf);
    if(activePaneIdx===targetPane) setActivePane(targetPane);
    if (typeof renderStockList === 'function') renderStockList();
    return;
  }

  const json = await requestChart(0, tkr, tf);
  if (!json) return false;
  dragState = null; pendingPoint = null; measurePreview = null; menu.hidden = true;
  currentTicker = tkr;
  preferences.write("recent16",[...new Set([tkr,...(preferences.read("recent16")||[])])].slice(0,20));
  updateTab(tkr,tf);
  activeChartTF = tf;
  paneStates[0].ticker = tkr;
  paneStates[0].tf = tf;
  if (typeof deselectDrawing === 'function') deselectDrawing();
  if (typeof refreshUndoRedoButtons === 'function') refreshUndoRedoButtons();
  if (typeof updateObjectTreeBadge === 'function') updateObjectTreeBadge();

  document.querySelectorAll('.tf-btn').forEach(b => {
    b.classList.remove('t-accent-bg', 'font-bold');
    b.classList.add('t-text-muted', 'font-semibold');
  });
  const activeTfBtn = document.getElementById(`btn-tf-${tf}`);
  if (activeTfBtn) {
    activeTfBtn.classList.remove('t-text-muted', 'font-semibold');
    activeTfBtn.classList.add('t-accent-bg', 'font-bold');
  }

  if (typeof renderStockList === 'function') renderStockList();

  document.getElementById('wm-ticker-0').textContent = tkr;
  document.getElementById('wm-tf-0').textContent = tf.toUpperCase();
  document.getElementById('pane-lbl-ticker-0').textContent = tkr;
  document.getElementById('pane-lbl-tf-0').textContent = tf.toUpperCase();
  document.getElementById('top-ticker-lbl').textContent = tkr;
  document.getElementById('chart-ticker-lbl').textContent = tkr;
  document.getElementById('chart-tf-lbl').textContent = tf.toUpperCase();
  document.getElementById('fs-ticker').textContent = tkr;
  document.getElementById('fs-tf').textContent = tf.toUpperCase();

  const summary = screenerData?.[tf]?.all_data?.[tkr];
  const smcBadge = document.getElementById('chart-smc-status');
  smcBadge.classList.add('hidden');

  if (summary) {
    const pTxt = 'Rp ' + fmtIDXPrice(summary.close);
    const cTxt = `${summary.change_pct > 0 ? '+' : ''}${summary.change_pct}%`;
    const cCol = summary.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
    const tTxt = 'Tick: Rp ' + getIDXTickSize(summary.close);
    const bTxt = summary.beta !== null && summary.beta !== undefined ? `Beta: ${summary.beta}` : 'Beta: -';

    document.getElementById('chart-price-lbl').textContent = pTxt;
    document.getElementById('chart-tick-lbl').textContent = tTxt;
    document.getElementById('chart-beta-lbl').textContent = bTxt;
    const chgEl = document.getElementById('chart-chg-lbl');
    chgEl.textContent = cTxt; chgEl.style.color = cCol;

    const p0Chg = document.getElementById('pane-lbl-chg-0');
    p0Chg.textContent = cTxt; p0Chg.style.color = cCol;

    document.getElementById('fs-price').textContent = pTxt;
    const fsChg = document.getElementById('fs-chg');
    fsChg.textContent = cTxt; fsChg.style.color = cCol;
    document.getElementById('fs-tick').textContent = tTxt;
    document.getElementById('fs-beta').textContent = bTxt;

    const tags = [summary.fvg, summary.ifvg, summary.sweep, summary.mss_choch, summary.ob_tap, summary.cisd].filter(Boolean);
    if (summary.vol_ratio >= 2.0) tags.push(`RVOL ${summary.vol_ratio}x`);
    if (tags.length) {
      smcBadge.textContent = tags.slice(0, 3).join(' | ');
      smcBadge.classList.remove('hidden');
    }
  }

  const linked = [];
  if (currentLayoutMode !== '1') {
    [1, 2, 3].forEach(idx => {
      if (idx < Number(currentLayoutMode[0]) && (layoutSync.symbol || layoutSync.interval)) {
        const nextSym = layoutSync.symbol ? tkr : paneStates[idx].ticker;
        const nextTf = layoutSync.interval ? tf : paneStates[idx].tf;
        const pane=paneStates[idx];
        if(!pane.data || nextSym!==pane.ticker || nextTf!==pane.tf)
          linked.push(loadSubPaneChart(idx, nextSym, nextTf));
      }
    });
  }

  try {

    fullTickerJson = json;
    const data = fullTickerJson[tf];
    if (!data?.candles) return;
    currentChartData = data;
    paneStates[0].data = data;
    candleSeries.setData(data.candles);
    volumeSeries.setData(data.volume.map(v => ({ time: v.time, value: v.value, color: v.isUp ? appearance.bodyUp + '55' : appearance.bodyDown + '55' })));
    flowProxySeries.setData(Array.isArray(data.flow_proxy) ? data.flow_proxy : []);

    if(!activePaneIdx)ResearchDesk.sync(tkr);
    recomputeIndicators();
    zoomChart(tf === '1m' ? 48 : (tf === '1w' ? 75 : 85), switching ? activeTab().range : null);
    await Promise.all(linked);
    return true;
  } catch (err) { console.error(err); }
}

function recomputeIndicators() {
  document.getElementById('compare-pane')?.refresh?.();
  if (!currentChartData?.candles) return;
  const candles = currentChartData.candles;

  const m1 = calcMA(candles, indConfig.ma1.type, indConfig.ma1.period);
  const m2 = calcMA(candles, indConfig.ma2.type, indConfig.ma2.period);
  ma1Series.setData(m1); ma2Series.setData(m2);
  if (m1.length && document.getElementById('leg-val-ma1')) document.getElementById('leg-val-ma1').textContent = fmtIDXPrice(m1[m1.length-1].value);
  if (m2.length && document.getElementById('leg-val-ma2')) document.getElementById('leg-val-ma2').textContent = fmtIDXPrice(m2[m2.length-1].value);

  const anchorMode = indConfig.instVwap.anchor || 'MTD';
  let vwRows = currentChartData.inst_vwap?.[anchorMode];
  if (!Array.isArray(vwRows) || !vwRows.length) vwRows = computeClientInstitutionalVWAP(candles, currentChartData.volume, anchorMode);
  vwapMainSeries.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.vwap) })));
  vwapU1Series.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.u1) })));
  vwapL1Series.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.l1) })));
  vwapU2Series.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.u2) })));
  vwapL2Series.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.l2) })));
  vwapU3Series.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.u3) })));
  vwapL3Series.setData(vwRows.map(r => ({ time: r.time, value: Math.round(r.l3) })));
  if (vwRows.length && document.getElementById('leg-val-instVwap')) document.getElementById('leg-val-instVwap').textContent = fmtIDXPrice(vwRows[vwRows.length - 1].vwap);

  const rsiRaw = calcRSIArray(candles, indConfig.rsi.period);
  const rsiData = [], rsiMaData = [];
  const maLen = indConfig.rsi.maPeriod || 14;
  for (let i = 0; i < candles.length; i++) {
    rsiData.push(rsiRaw[i] !== null ? { time: candles[i].time, value: Number(rsiRaw[i].toFixed(2)) } : { time: candles[i].time });
    let sumMa = 0, countMa = 0;
    for (let j = 0; j < maLen; j++) { if (i - j >= 0 && rsiRaw[i - j] !== null) { sumMa += rsiRaw[i - j]; countMa++; } }
    rsiMaData.push(countMa === maLen ? { time: candles[i].time, value: Number((sumMa / maLen).toFixed(2)) } : { time: candles[i].time });
  }
  rsiSeries.setData(rsiData);
  rsiMaSeries.setData(rsiMaData);
  const validRsi = rsiData.filter(d => d.value !== undefined);
  const validRsiMa = rsiMaData.filter(d => d.value !== undefined);
  if (validRsi.length) {
    const lastR = validRsi[validRsi.length - 1].value;
    const lastM = validRsiMa.length ? validRsiMa[validRsiMa.length - 1].value : '-';
    const maHtml = (indConfig.rsi.showMa !== false) ? ` <span class="t-accent-text ml-1">SMA(${maLen}): ${lastM}</span>` : '';
    document.getElementById('pane-rsi-val').innerHTML = `${lastR}${maHtml}`;
  }

  const { kSeries, dSeries } = calcStochRSI(candles, indConfig.stoch.rsiLen, indConfig.stoch.stochLen, indConfig.stoch.smoothK, indConfig.stoch.smoothD);
  stochKSeries.setData(kSeries); stochDSeries.setData(dSeries);
  const validK = kSeries.filter(d => d.value !== undefined), validD = dSeries.filter(d => d.value !== undefined);
  if (validK.length && validD.length) document.getElementById('pane-stoch-val').textContent = `K ${validK[validK.length-1].value} / D ${validD[validD.length-1].value}`;

  const { macdLine, sigLine, histSeries } = calcMACD(candles, indConfig.macd.fast || 12, indConfig.macd.slow || 26, indConfig.macd.sig || 9);
  macdHistSeries.setData(histSeries); macdLineSeries.setData(macdLine); macdSigSeries.setData(sigLine);
  const validM = macdLine.filter(d => d.value !== undefined), validH = histSeries.filter(d => d.value !== undefined);
  if (validM.length && validH.length) document.getElementById('pane-macd-val').textContent = `Line ${validM[validM.length-1].value} / Hist ${validH[validH.length-1].value}`;

  crtPriceLines.forEach(l => candleSeries.removePriceLine(l)); crtPriceLines = []; candleSeries.setMarkers([]);
  const badge = document.getElementById('chart-crt-status'); badge.classList.add('hidden');
  const fsCrt = document.getElementById('fs-crt'); fsCrt.classList.add('hidden');

  if (isIndShown('crt') && currentChartData.crt) {
    if (currentChartData.crt.markers?.length) {
      candleSeries.setMarkers(currentChartData.crt.markers.map(m => ({
        ...m, text:"", color: m.text.includes('POTENTIAL') ? appearance.crtPot : (m.position === 'belowBar' ? appearance.crtConf : '#ff433d')
      })));
    }
    const s = currentChartData.crt.latest_setup;
    if (s && !s.is_broken) {
      const isPot = s.status === 'POTENTIAL', col = isPot ? appearance.crtPot : (s.dir === 1 ? appearance.crtConf : '#ff433d');
      const warnPrefix = s.dir === -1 ? '[BEAR] AVOID: ' : '';
      const fullCrtTxt = `${warnPrefix}${s.signal} [${s.status}]`;

      badge.textContent = fullCrtTxt;
      badge.className = 'px-2 py-0.5 rounded-xs text-[10px] font-bold tracking-wide shrink-0';
      badge.style.backgroundColor = col + '26'; badge.style.color = col;

      fsCrt.textContent = fullCrtTxt; fsCrt.style.color = col; fsCrt.classList.remove('hidden');

      crtPriceLines.push(candleSeries.createPriceLine({ price: Math.round(s.crth), color: col, lineWidth: 2, lineStyle: isPot ? 2 : 0, axisLabelVisible: true, title: 'CRTH' }));
      crtPriceLines.push(candleSeries.createPriceLine({ price: Math.round(s.mid50), color: col, lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '50%' }));
      crtPriceLines.push(candleSeries.createPriceLine({ price: Math.round(s.crtl), color: col, lineWidth: 2, lineStyle: isPot ? 2 : 0, axisLabelVisible: true, title: 'CRTL' }));
    }
  }

  refreshExtraStudies();
  harmonicExplorer();
  stylePane(0);
  renderAllOverlays();
}
