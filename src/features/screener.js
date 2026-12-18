// ==========================================
// 12. SCREENSHOT, GLOBAL SYMBOL SEARCH & SCREENER
// ==========================================
async function captureChartScreenshot() {
  try {
    const mainCanvas = mainChart.takeScreenshot();
    const out = document.createElement('canvas');
    out.width = mainCanvas.width;
    out.height = mainCanvas.height + 34;
    const ctx = out.getContext('2d');
    ctx.fillStyle = isDark ? '#090b0f' : '#ffffff';
    ctx.fillRect(0, 0, out.width, 34);
    ctx.fillStyle = '#fb8b1e';
    ctx.font = 'bold 13px JetBrains Mono, monospace';
    ctx.fillText(`GOZI IDX TERMINAL · ${currentTicker} [${activeChartTF.toUpperCase()}] · ${document.getElementById('chart-price-lbl').textContent}`, 12, 22);
    ctx.drawImage(mainCanvas, 0, 34);
    out.toBlob(async (blob) => {
      if (!blob) return showToast('Gagal mengambil screenshot.');
      if (navigator.clipboard && window.ClipboardItem) {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          return showToast('Screenshot chart disalin ke Clipboard.');
        } catch { /* Clipboard permission is optional. */ }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${currentTicker}_${activeChartTF}.png`;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      showToast('Screenshot chart diunduh.');
    });
  } catch (e) { showToast('Gagal mengambil screenshot.'); }
}

let symSearchCat = 'ALL', symSearchSelectedIndex = 0, symSearchMatches = [];
function openSymbolSearch(initialText = '') {
  const modal = document.getElementById('symbol-search-modal');
  const inp = document.getElementById('sym-search-input');
  document.getElementById('sym-search-pane-target').textContent = `Pane ${activePaneIdx + 1}`;
  modal.classList.remove('hidden');
  inp.value = initialText.trim().toUpperCase();
  symSearchSelectedIndex = 0;
  renderSymbolSearchList();
  setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 30);
}
function closeSymbolSearch() { document.getElementById('symbol-search-modal').classList.add('hidden'); }
function setSymSearchCat(cat) {
  symSearchCat = cat; symSearchSelectedIndex = 0;
  document.querySelectorAll('.sym-cat-btn').forEach(btn => {
    const isSel = btn.id === `sym-cat-${cat}`;
    btn.className = isSel ? 'sym-cat-btn px-2.5 py-1 rounded-xs font-bold t-accent-bg shrink-0' : 'sym-cat-btn px-2.5 py-1 rounded-xs font-semibold t-bg-sub t-text-muted hover:text-white shrink-0';
  });
  renderSymbolSearchList();
}
function onSymbolSearchInput() { symSearchSelectedIndex = 0; renderSymbolSearchList(); }
function onSymbolSearchKeydown(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeSymbolSearch(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); if (symSearchMatches.length) { symSearchSelectedIndex = (symSearchSelectedIndex + 1) % symSearchMatches.length; renderSymbolSearchList(); } return; }
  if (e.key === 'ArrowUp') { e.preventDefault(); if (symSearchMatches.length) { symSearchSelectedIndex = (symSearchSelectedIndex - 1 + symSearchMatches.length) % symSearchMatches.length; renderSymbolSearchList(); } return; }
  if (e.key === 'Enter') {
    e.preventDefault();
    const chosen = symSearchMatches[symSearchSelectedIndex]?.ticker || document.getElementById('sym-search-input').value.trim().toUpperCase();
    if (chosen) { closeSymbolSearch(); loadHTFChart(chosen, paneStates[activePaneIdx].tf, activePaneIdx); }
  }
}
function renderSymbolSearchList() {
  const wrap = document.getElementById('sym-search-list');
  const q = (document.getElementById('sym-search-input').value || '').trim().toUpperCase();
  const tfData = screenerData?.[activeChartTF] || screenerData?.['1d'];
  if (!tfData?.all_data) { wrap.innerHTML = `<div class="p-8 text-center text-xs t-text-muted">Memuat database emiten BEI...</div>`; return; }
  let items = Object.values(tfData.all_data);
  if (syariahOnly) items = items.filter(s => isSyariahTicker(s));
  if (symSearchCat === 'PIN') items = items.filter(s => pinnedTickers.includes(s.ticker));
  else if (symSearchCat === 'LIQUID') items = items.filter(s => (s.tx_value_m || 0) >= 10);
  else if (symSearchCat === 'CRT') items = items.filter(s => (s.crt || '').includes('BULL CRT'));
  else if (symSearchCat === 'SMC') items = items.filter(s => s.fvg || s.ifvg || s.sweep || s.mss_choch || s.ob_tap || s.cisd);
  else if (symSearchCat === 'PATTERN') items = items.filter(s => Boolean(s.pattern_name));

  if (q) {
    items = items.filter(s => s.ticker.includes(q) || s.company_name?.toUpperCase().includes(q));
    items.sort((a, b) => {
      const aStarts = a.ticker.startsWith(q) ? 0 : 1, bStarts = b.ticker.startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return (b.tx_value_m || 0) - (a.tx_value_m || 0);
    });
  } else items.sort((a, b) => (b.tx_value_m || 0) - (a.tx_value_m || 0));

  symSearchMatches = items.slice(0, 60);
  if (!symSearchMatches.length) {
    wrap.innerHTML = q
      ? `<div onclick="closeSymbolSearch(); loadHTFChart('${q}', '${paneStates[activePaneIdx].tf}', ${activePaneIdx})" class="p-4 text-center cursor-pointer t-row"><div class="text-xs t-text-main">Tekan <b>Enter</b> untuk membuka chart <span class="t-accent-text font-bold">${q}</span></div></div>`
      : `<div class="p-8 text-center text-xs t-text-muted">Tidak ada emiten pada kategori ini.</div>`;
    return;
  }

  wrap.innerHTML = symSearchMatches.map((s, idx) => {
    const isSel = idx === symSearchSelectedIndex;
    const isPin = pinnedTickers.includes(s.ticker);
    const isSyr = isSyariahTicker(s);
    const chgCol = s.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
    const tags = [s.crt, s.pattern_name, s.ifvg || s.fvg, s.cisd].filter(Boolean).slice(0, 2);
    return `
    <div onclick="closeSymbolSearch(); loadHTFChart('${s.ticker}', '${paneStates[activePaneIdx].tf}', ${activePaneIdx})"
      class="px-4 py-2 flex items-center justify-between gap-2 cursor-pointer t-row ${isSel ? 't-row-active' : ''}">
      <div class="flex items-center space-x-2.5 min-w-0">
        <button title="Pin / unpin" onclick="togglePinTicker(event, '${s.ticker}')" class="text-xs font-bold ${isPin ? 'text-[#4af6c3]' : 't-text-muted hover:text-white'}">${isPin ? '★' : '☆'}</button>
        <span class="font-bold text-xs t-text-main w-14 shrink-0">${s.ticker}</span>
        ${isSyr ? '<span class="px-1 py-0.2 rounded-xs bg-[#4af6c3]/15 text-[#4af6c3] text-[9px] font-bold">SYR</span>' : ''}
        <div class="flex flex-wrap gap-1 truncate">
          ${tags.map(t => `<span class="px-1.5 py-0.2 rounded-xs bg-white/5 border t-border text-[9px] t-text-muted">${t}</span>`).join('')}
        </div>
      </div>
      <div class="flex items-center space-x-3 shrink-0 tabular-nums text-right">
        <span class="text-[10px] t-text-muted hidden sm:inline">${s.tx_value_m}M</span>
        <span class="font-bold text-xs t-text-main w-16">Rp ${fmtIDXPrice(s.close)}</span>
        <span class="font-bold text-xs w-14" style="color:${chgCol}">${s.change_pct > 0 ? '+' : ''}${s.change_pct}%</span>
      </div>
    </div>`;
  }).join('');
}

window.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toUpperCase();
  const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
  if ((e.ctrlKey || e.metaKey) && !isTyping && e.key.toLowerCase() === 'z') { e.preventDefault(); undoDrawing(); return; }
  if ((e.ctrlKey || e.metaKey) && !isTyping && e.key.toLowerCase() === 'y') { e.preventDefault(); redoDrawing(); return; }
  if (e.key === 'Escape') {
    if (!document.getElementById('symbol-search-modal').classList.contains('hidden')) { closeSymbolSearch(); return; }
    if (!document.getElementById('indicators-catalog-modal').classList.contains('hidden')) { closeIndicatorsCatalog(); return; }
    if (!document.getElementById('indicator-modal').classList.contains('hidden')) { closeIndSettingsModal(); return; }
    if (!document.getElementById('appearance-modal').classList.contains('hidden')) { toggleAppearanceModal(); return; }
    if (!document.getElementById('object-tree-modal').classList.contains('hidden')) { toggleObjectTreeModal(); return; }
    if (!document.getElementById('script-quick-modal').classList.contains('hidden')) { closeScriptModal(); return; }
    if (isChartFullscreen) { toggleChartFullscreen(); return; }
    if (activeDrawTool !== 'cursor') { setDrawTool('cursor'); return; }
    if (selectedDrawId) { deselectDrawing(); return; }
  }
  if (!isTyping && (e.key === 'Delete' || e.key === 'Backspace') && selectedDrawId) { e.preventDefault(); deleteSelectedDrawing(); return; }
  if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;
  if (!document.getElementById('backtest-workspace').classList.contains('hidden')) return;
  if (!document.getElementById('symbol-search-modal').classList.contains('hidden')) return;
  if (!document.getElementById('indicators-catalog-modal').classList.contains('hidden')) return;
  if (!document.getElementById('indicator-modal').classList.contains('hidden')) return;
  if (/^[a-zA-Z0-9]$/.test(e.key)) { e.preventDefault(); openSymbolSearch(e.key); }
});

// ==========================================
// 13. SCREENER TABLE & MULTI-SECTION FILTERING
// ==========================================
function togglePinTicker(e, ticker) {
  e.stopPropagation();
  if (pinnedTickers.includes(ticker)) pinnedTickers = pinnedTickers.filter(t => t !== ticker);
  else pinnedTickers.push(ticker);
  saveLists();
  renderStockList();
  if (!document.getElementById('symbol-search-modal').classList.contains('hidden')) renderSymbolSearchList();
}

function toggleScreenerDrawer() {
  if (isScreenerFullscreen) toggleScreenerFullscreen();
  const drawer = document.getElementById('screener-drawer');
  const resizer = document.getElementById('screener-drawer-resizer');
  if (drawer.classList.contains('hidden')) {
    drawer.classList.remove('hidden');
    resizer?.classList.remove('hidden');
    if (window.innerWidth < 768) mobileSwitchView('screener', true);
  } else {
    drawer.classList.add('hidden');
    resizer?.classList.add('hidden');
    if (window.innerWidth < 768) mobileSwitchView('chart', true);
  }
  if (innerWidth>=768) preferences.write('sidebar',!drawer.classList.contains('hidden'));
  syncSidebar();
  resizeWorkspace();
}

function mobileSwitchView(view, skipToggle = false) {
  if (window.innerWidth >= 768) return;
  const chartSec = document.getElementById('chart-section');
  const scrDrawer = document.getElementById('screener-drawer');
  const navChart = document.getElementById('mob-nav-chart');
  const navScr = document.getElementById('mob-nav-screener');
  const backBtn = document.getElementById('mobile-back-screener-btn');

  if (view === 'screener') {
    chartSec.classList.add('hidden');
    scrDrawer.classList.remove('hidden');
    backBtn.classList.add('hidden');
    navScr.classList.add('t-accent-text', 'font-bold'); navScr.classList.remove('t-text-muted');
    navChart.classList.remove('t-accent-text', 'font-bold'); navChart.classList.add('t-text-muted');
  } else {
    scrDrawer.classList.add('hidden');
    chartSec.classList.remove('hidden');
    backBtn.classList.remove('hidden');
    const activeSecLabel = document.getElementById(`sec-btn-${activeSection}`)?.textContent?.replace(/^\d+\.\s*/, '') || 'Screener';
    document.getElementById('mob-back-scr-badge').textContent = activeScreenerTab === 'all' ? 'All' : activeSecLabel;
    navChart.classList.add('t-accent-text', 'font-bold'); navChart.classList.remove('t-text-muted');
    navScr.classList.remove('t-accent-text', 'font-bold'); navScr.classList.add('t-text-muted');
    setTimeout(resizeAllCharts, 30);
  }
}

function toggleScreenerFullscreen() {
  isScreenerFullscreen = !isScreenerFullscreen;
  const drawer = document.getElementById('screener-drawer');
  const chartSec = document.getElementById('chart-section');
  const lbl = document.getElementById('lbl-scr-full');
  if (isScreenerFullscreen) {
    chartSec.classList.add('hidden');
    drawer.dataset.splitWidth = drawer.style.width;
    drawer.style.width = '100%';
    drawer.classList.remove('sm:w-[540px]');
    drawer.classList.add('w-full');
    lbl.textContent = 'Split View';
  } else {
    chartSec.classList.remove('hidden');
    drawer.classList.remove('w-full');
    drawer.style.width = drawer.dataset.splitWidth || '';
    drawer.classList.add('sm:w-[540px]');
    lbl.textContent = 'Full';
  }
  renderStockList();
  syncSidebar();
  resizeWorkspace();
}

function selectTimeframe(tf) {
  loadHTFChart(paneStates[activePaneIdx].ticker, tf, activePaneIdx);
}

function switchScreenerTab(tab) {
  activeScreenerTab = tab;
  document.getElementById('lists').hidden=tab!=='watch';
  if(tab==='watch') document.getElementById('all-sort').value='CUSTOM';
  document.getElementById('watch-only').setAttribute('aria-pressed',String(tab==='watch'));
  syncRail();
  preferences.write('sidebarTab',tab);
  document.getElementById('tab-all').className = tab !== 'screener' ? 'px-2.5 py-1 text-[11px] font-bold border-b-2 border-[#fb8b1e] t-accent-text' : 'px-2.5 py-1 text-[11px] font-semibold border-b-2 border-transparent t-text-muted';
  document.getElementById('tab-screener').className = tab === 'screener' ? 'px-2.5 py-1 text-[11px] font-bold border-b-2 border-[#fb8b1e] t-accent-text' : 'px-2.5 py-1 text-[11px] font-semibold border-b-2 border-transparent t-text-muted';
  document.getElementById('panel-all-search').classList.toggle('hidden', tab === 'screener');
  document.getElementById('panel-screener-filters').classList.toggle('hidden', tab !== 'screener');
  if (tab === 'screener') renderSubPills();
  renderStockList();
}

function setScreenerTF(tf) {
  screenerTF = tf;
  ['1d', '1w', '1m'].forEach(t => {
    const b = document.getElementById(`scr-tf-${t}`);
    b.className = t === tf ? 'px-2 py-0.5 text-[11px] font-bold rounded-xs t-accent-bg' : 'px-2 py-0.5 text-[11px] font-semibold rounded-xs t-text-muted';
  });
  renderStockList();
}

function getConfluenceScore(s) {
  let bull = 0, bear = 0;
  const reasons = [];
  const crt = String(s.crt || '');
  if (crt.includes('BULL CRT')) { bull++; reasons.push('BULL CRT'); }
  if (crt.includes('BEAR CRT')) { bear++; reasons.push('BEAR CRT'); }

  const divs = [s.rsi_div, s.macd_div, s.stoch_div, s.obv_div].filter(Boolean).join(' ');
  if (divs.includes('BULL')) { bull++; reasons.push('BULL DIV'); }
  if (divs.includes('BEAR')) { bear++; reasons.push('BEAR DIV'); }

  if (s.fvg || s.ifvg || s.ob_tap || s.cisd || s.mss_choch) {
    if (String(s.mss_choch || '').includes('BEAR') || String(s.cisd || '').includes('BEAR')) bear++;
    else bull++;
    reasons.push(s.ifvg || s.fvg || s.cisd || s.mss_choch || s.ob_tap);
  }
  if (s.sweep) { bull++; reasons.push('SWEEP'); }
  if (s.vol_spike || s.breakout_rvol || s.dip_absorption || s.acc_div) { bull++; reasons.push('VOL FLOW'); }
  if (s.perfect_ma || s.golden_cross || s.pattern_name) {
    if (String(s.pattern_name || '').toUpperCase().includes('BEAR') || String(s.pattern_name || '').toUpperCase().includes('TOP')) bear++;
    else bull++;
    reasons.push(s.pattern_name || 'TREND');
  }

  const score = Math.max(bull, bear);
  const bias = bull > bear ? 'BULL' : (bear > bull ? 'BEAR' : (score > 0 ? 'NEUTRAL' : 'NONE'));
  return { score, bull, bear, bias, reasons };
}

function selectSection(sec) {
  activeSection = sec; activeSubFilter = 'ALL';
  document.querySelectorAll('.sec-btn').forEach(b => {
    const isSel = b.id === `sec-btn-${sec}`;
    b.className = isSel ? 'sec-btn px-2 py-1.5 text-[10px] font-bold rounded-xs t-accent-bg text-left truncate' : 'sec-btn px-2 py-1.5 text-[10px] font-semibold rounded-xs t-bg-sub t-text-muted text-left truncate';
  });
  document.getElementById('flt-sort').value = SECTION_CONFIG[sec]?.defaultSort || 'TX_DESC';
  document.getElementById('vol-proxy-note').classList.toggle('hidden', sec !== 'vol');
  document.getElementById('confluence-filter-bar')?.classList.toggle('hidden', sec !== 'confluence');
  renderSubPills();
  renderStockList();
}

function setConfluenceFilter(minScore, bias) {
  if (typeof minScore === 'number') confluenceMinScore = minScore;
  if (typeof bias === 'string') confluenceBiasFilter = bias;
  document.querySelectorAll('.conf-min-btn').forEach(btn => {
    const v = parseInt(btn.id.slice(9), 10);
    btn.className = v === confluenceMinScore
      ? 'conf-min-btn px-2 py-0.5 text-[10px] font-bold rounded-xs t-accent-bg'
      : 'conf-min-btn px-2 py-0.5 text-[10px] font-semibold rounded-xs t-bg-sub t-text-muted hover:text-white';
  });
  document.querySelectorAll('.conf-bias-btn').forEach(btn => {
    const v = btn.id.slice(10);
    btn.className = v === confluenceBiasFilter
      ? 'conf-bias-btn px-2 py-0.5 text-[10px] font-bold rounded-xs t-accent-bg'
      : 'conf-bias-btn px-2 py-0.5 text-[10px] font-semibold rounded-xs t-bg-sub t-text-muted hover:text-white';
  });
  renderStockList();
}

function renderSubPills() {
  const wrap = document.getElementById('section-sub-pills');
  const pills = SECTION_CONFIG[activeSection]?.pills || [];
  wrap.innerHTML = pills.map(p => {
    const isAct = activeSubFilter === p.id;
    const isBear = p.id.includes('BEAR');
    let cls = 'px-2 py-0.5 text-[10px] rounded-xs font-semibold ';
    if (isAct) cls += isBear ? 'bg-red-600 text-white font-bold' : 't-accent-bg font-bold';
    else cls += isBear ? 'bg-red-950/40 text-red-400 border border-red-900/50' : 't-bg-sub t-text-muted hover:text-white';
    return `<button onclick="activeSubFilter='${p.id}'; renderSubPills(); renderStockList();" class="${cls}">${p.label}</button>`;
  }).join('');
}

function matchScreenerSection(s) {
  if (activeSection === 'confluence') {
    const cf = getConfluenceScore(s);
    if (cf.score < confluenceMinScore) return false;
    if (confluenceBiasFilter !== 'ALL' && cf.bias !== confluenceBiasFilter) return false;
    return true;
  }
  if (activeSection === 'crt') {
    const c = s.crt || '';
    if (!c) return false;
    if (activeSubFilter === 'ALL') return true;
    if (activeSubFilter === 'BULL_CRT') return c.includes('BULL CRT');
    if (activeSubFilter === 'BEAR_CRT') return c.includes('BEAR CRT');
    if (activeSubFilter === 'POTENTIAL') return c.includes('POTENTIAL');
    if (activeSubFilter === 'CONFIRMED') return c.includes('CONFIRMED');
    if (activeSubFilter === 'MID50_RECLAIM') return Boolean(s.crt_50_reclaim);
  }
  if (activeSection === 'div') {
    const dAll = [s.rsi_div, s.macd_div, s.stoch_div, s.obv_div].filter(Boolean).join(' ');
    if (!dAll) return false;
    if (activeSubFilter === 'ALL') return true;
    if (activeSubFilter === 'RSI_DIV') return Boolean(s.rsi_div);
    if (activeSubFilter === 'MACD_DIV') return Boolean(s.macd_div);
    if (activeSubFilter === 'STOCH_DIV') return Boolean(s.stoch_div);
    if (activeSubFilter === 'OBV_DIV') return Boolean(s.obv_div);
    if (activeSubFilter === 'BULL_DIV') return dAll.includes('BULL');
    if (activeSubFilter === 'BEAR_DIV') return dAll.includes('BEAR');
  }
  if (activeSection === 'smc') {
    const hasSmc = s.sweep || s.fvg || s.ifvg || s.mss_choch || s.ob_tap || s.cisd;
    if (!hasSmc) return false;
    if (activeSubFilter === 'ALL') return true;
    if (activeSubFilter === 'SWEEP') return Boolean(s.sweep);
    if (activeSubFilter === 'FVG') return Boolean(s.fvg);
    if (activeSubFilter === 'IFVG') return Boolean(s.ifvg);
    if (activeSubFilter === 'MSS') return Boolean(s.mss_choch);
    if (activeSubFilter === 'OB_TAP') return Boolean(s.ob_tap);
    if (activeSubFilter === 'CISD') return Boolean(s.cisd);
  }
  if (activeSection === 'vol') {
    const hasVol = s.vol_spike || (s.tx_value_m || 0) >= 10 || s.low_vol_pullback || s.breakout_rvol || s.dip_absorption || s.acc_div;
    if (!hasVol) return false;
    if (activeSubFilter === 'ALL') return true;
    if (activeSubFilter === 'VOL_SPIKE') return Boolean(s.vol_spike);
    if (activeSubFilter === 'HIGH_TX') return (s.tx_value_m || 0) >= 10;
    if (activeSubFilter === 'LOW_VOL_PB') return Boolean(s.low_vol_pullback);
    if (activeSubFilter === 'BO_RVOL') return Boolean(s.breakout_rvol);
    if (activeSubFilter === 'DIP_ABSORP') return Boolean(s.dip_absorption);
    if (activeSubFilter === 'ACC_DIV') return Boolean(s.acc_div);
  }
  if (activeSection === 'trend') {
    const hasTrend = s.pattern_name || s.perfect_ma || s.golden_cross || s.pb_ma20 || s.os_uptrend;
    if (!hasTrend) return false;
    if (activeSubFilter === 'ALL') return true;
    if (activeSubFilter === 'HAS_PATTERN') return Boolean(s.pattern_name);
    if (activeSubFilter === 'PERFECT') return Boolean(s.perfect_ma);
    if (activeSubFilter === 'GOLDEN') return Boolean(s.golden_cross);
    if (activeSubFilter === 'PB_MA20') return Boolean(s.pb_ma20);
    if (activeSubFilter === 'OS_UP') return Boolean(s.os_uptrend);
  }
  if (activeSection === 'hedge') {
    const b = s.beta;
    if (b === null || b === undefined) return false;
    if (activeSubFilter === 'ALL') return b <= 0.5 || Boolean(s.outperform_ihsg);
    if (activeSubFilter === 'NEG_BETA') return b < 0;
    if (activeSubFilter === 'LOW_BETA') return b >= 0 && b <= 0.5;
    if (activeSubFilter === 'OUT_IHSG') return Boolean(s.outperform_ihsg);
  }
  return false;
}

function renderStockList() {
  const hdr = document.getElementById('table-header-row');
  const listEl = document.getElementById('stock-list');
  if (!hdr || !listEl || !screenerData?.[screenerTF]) return;
  const tfData = screenerData[screenerTF];
  const allArr = Object.values(tfData.all_data || {});
  const visibleAllArr = syariahOnly ? allArr.filter(s => isSyariahTicker(s)) : allArr;
  document.getElementById('count-all').textContent = visibleAllArr.length;

  if (activeScreenerTab!=='screener') {
    document.getElementById('count-filtered').textContent = '';
  }
  const isWide = document.getElementById('screener-drawer').clientWidth>=455;
  hdr.parentElement.dataset.columns = activeScreenerTab!=='screener' ? (isWide?'wide':'compact') : 'filters';

  if (activeScreenerTab !== 'screener') {
    hdr.innerHTML = isWide
      ? `<div class="col-span-2">EMITEN</div><div class="col-span-2 text-right">HARGA</div><div class="col-span-1 text-right">%CHG</div><div class="col-span-2 text-right">TX (M)</div><div class="col-span-1 text-right">RVOL</div><div class="col-span-4 pl-2">SIGNALS</div>`
      : `<div class="col-span-3">EMITEN</div><div class="col-span-3 text-right">HARGA</div><div class="col-span-2 text-right">%CHG</div><div class="col-span-4 text-right">TX / RVOL</div>`;

    const q = (document.getElementById('all-quick-search').value || '').trim().toUpperCase();
    const sortMode = document.getElementById('all-sort').value;
    const watch = activeScreenerTab === 'watch';
    const pool = watch ? visibleAllArr.filter(s=>pinnedTickers.includes(s.ticker)) : visibleAllArr;
    document.getElementById('count-all').textContent = pool.length;
    let items = pool.filter(s => !q || s.ticker.includes(q));
    if (!items.length) {
      renderedTickersList = [];
      listEl.textContent = watch ? 'No matching pins. Use ★ in Symbols to pin a stock.' : 'No matches.';
      return;
    }
    items.sort((a, b) => {
      if(watch && sortMode==='CUSTOM') return pinnedTickers.indexOf(a.ticker)-pinnedTickers.indexOf(b.ticker);
      const aP = pinnedTickers.includes(a.ticker) ? 1 : 0, bP = pinnedTickers.includes(b.ticker) ? 1 : 0;
      if (aP !== bP) return bP - aP;
      if (sortMode === 'TX_DESC') return (b.tx_value_m || 0) - (a.tx_value_m || 0);
      if (sortMode === 'VOL_DESC') return (b.vol_ratio || 0) - (a.vol_ratio || 0);
      if (sortMode === 'CHG_DESC') return (b.change_pct || 0) - (a.change_pct || 0);
      return a.ticker.localeCompare(b.ticker);
    });
    renderedTickersList = items.map(s => s.ticker);
    listEl.innerHTML = items.slice(0, 260).map(s => {
      const isAct = s.ticker === paneStates[activePaneIdx].ticker, isPin = pinnedTickers.includes(s.ticker);
      const isSyr = isSyariahTicker(s);
      const chgCol = s.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
      const tags = [s.crt, s.pattern_name, s.ifvg || s.fvg, s.sweep, s.cisd].filter(Boolean);
      if (isWide) {
        return `<div onclick="loadHTFChart('${s.ticker}', '${screenerTF}', ${activePaneIdx})" class="grid grid-cols-12 px-3 py-1.5 items-center cursor-pointer t-row ${isAct ? 't-row-active' : ''}">
          <div class="col-span-2 flex items-center space-x-1"><button title="Pin / unpin" onclick="togglePinTicker(event, '${s.ticker}')" class="text-[10px] font-bold ${isPin ? 'text-[#4af6c3]' : 't-text-muted'}">${isPin ? '★' : '☆'}</button><span class="font-bold t-text-main">${s.ticker}</span>${isSyr ? '<span class="text-[9px] text-[#4af6c3]">SYR</span>' : ''}</div>
          <div class="col-span-2 text-right font-semibold tabular-nums">${fmtIDXPrice(s.close)}</div>
          <div class="col-span-1 text-right font-bold tabular-nums" style="color:${chgCol}">${s.change_pct > 0 ? '+' : ''}${s.change_pct}%</div>
          <div class="col-span-2 text-right text-[10px] t-text-muted tabular-nums">${s.tx_value_m}M</div>
          <div class="col-span-1 text-right text-[10px] ${s.vol_ratio >= 2 ? 't-accent-text font-bold' : 't-text-muted'} tabular-nums">${s.vol_ratio}x</div>
          <div class="col-span-4 pl-2 flex flex-wrap gap-1">${tags.slice(0, 2).map(t => `<span class="px-1 py-0.2 rounded-xs bg-white/5 border t-border text-[9px] t-text-main truncate">${t}</span>`).join('')}</div>
        </div>`;
      }
      return `<div onclick="loadHTFChart('${s.ticker}', '${screenerTF}', ${activePaneIdx})" class="grid grid-cols-12 px-3 py-1.5 items-center cursor-pointer t-row ${isAct ? 't-row-active' : ''}">
        <div class="col-span-3 flex items-center space-x-1"><button title="Pin / unpin" onclick="togglePinTicker(event, '${s.ticker}')" class="text-[10px] font-bold ${isPin ? 'text-[#4af6c3]' : 't-text-muted'}">${isPin ? '★' : '☆'}</button><span class="font-bold t-text-main">${s.ticker}</span>${isSyr ? '<span class="text-[9px] text-[#4af6c3]">SYR</span>' : ''}</div>
        <div class="col-span-3 text-right font-semibold tabular-nums">${fmtIDXPrice(s.close)}</div>
        <div class="col-span-2 text-right font-bold tabular-nums" style="color:${chgCol}">${s.change_pct > 0 ? '+' : ''}${s.change_pct}%</div>
        <div class="col-span-4 text-right text-[10px] t-text-muted tabular-nums">${s.tx_value_m}M · <b class="${s.vol_ratio >= 2 ? 't-accent-text' : ''}">${s.vol_ratio}x</b></div>
      </div>`;
    }).join('');
    return;
  }

  hdr.innerHTML = `<div class="col-span-3">EMITEN</div><div class="col-span-2 text-right">HARGA</div><div class="col-span-2 text-right">%CHG</div><div class="col-span-5 pl-2">SIGNAL &amp; METRICS</div>`;
  const qTkr = (document.getElementById('flt-ticker').value || '').trim().toUpperCase();
  const minP = parseFloat(document.getElementById('flt-min-price').value) || 0;
  const minTx = parseFloat(document.getElementById('flt-min-tx').value) || 0;
  const sortMode = document.getElementById('flt-sort').value;

  let filtered = visibleAllArr.filter(s => {
    if (!matchScreenerSection(s)) return false;
    if (qTkr && !s.ticker.includes(qTkr)) return false;
    if (minP > 0 && s.close < minP) return false;
    if (minTx > 0 && (s.tx_value_m || 0) < minTx) return false;
    return true;
  });

  filtered.sort((a, b) => {
    if (sortMode === 'CONF_DESC') return getConfluenceScore(b).score - getConfluenceScore(a).score || (b.tx_value_m || 0) - (a.tx_value_m || 0);
    if (sortMode === 'TX_DESC') return (b.tx_value_m || 0) - (a.tx_value_m || 0);
    if (sortMode === 'VOL_DESC') return (b.vol_ratio || 0) - (a.vol_ratio || 0);
    if (sortMode === 'FLOW_DESC') return (b.flow_score || 0) - (a.flow_score || 0);
    if (sortMode === 'BETA_ASC') return (a.beta ?? 99) - (b.beta ?? 99);
    return (b.tx_value_m || 0) - (a.tx_value_m || 0);
  });

  document.getElementById('count-filtered').textContent = filtered.length;
  renderedTickersList = filtered.map(s => s.ticker);

  if (!filtered.length) {
    listEl.innerHTML = `<div class="p-6 text-center text-xs t-text-muted">Tidak ada emiten yang cocok dengan filter ini.</div>`;
    return;
  }

  listEl.innerHTML = filtered.map(s => {
    const isAct = s.ticker === paneStates[activePaneIdx].ticker, isPin = pinnedTickers.includes(s.ticker);
    const isSyr = isSyariahTicker(s);
    const chgCol = s.change_pct >= 0 ? 'var(--bull)' : 'var(--bear)';
    let badges = [];
    if (activeSection === 'confluence') {
      const cf = getConfluenceScore(s);
      const bCol = cf.bias === 'BEAR' ? 'bg-red-500/20 text-red-400' : 'bg-[#4af6c3]/20 text-[#4af6c3]';
      badges.push(`<span class="px-1.5 py-0.2 rounded-xs font-bold text-[9px] ${bCol}">SCORE ${cf.score} [${cf.bias}]</span>`);
      cf.reasons.slice(0, 2).forEach(r => badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-white/5 border t-border text-[9px] t-text-main">${r}</span>`));
    } else if (activeSection === 'crt' && s.crt) {
      const isBear = s.crt.includes('BEAR');
      badges.push(`<span class="px-1.5 py-0.2 rounded-xs font-bold text-[9px] ${isBear ? 'bg-red-500/20 text-red-400' : 'bg-[#4af6c3]/20 text-[#4af6c3]'}">${s.crt}</span>`);
    } else if (activeSection === 'div') {
      [s.rsi_div, s.macd_div, s.stoch_div, s.obv_div].filter(Boolean).forEach(d => {
        const isBear = d.includes('BEAR');
        badges.push(`<span class="px-1.5 py-0.2 rounded-xs font-bold text-[9px] ${isBear ? 'bg-red-500/20 text-red-400' : 'bg-[#4af6c3]/20 text-[#4af6c3]'}">${d}</span>`);
      });
    } else if (activeSection === 'smc') {
      [s.sweep, s.ifvg, s.fvg, s.mss_choch, s.ob_tap, s.cisd].filter(Boolean).forEach(m => badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-blue-500/20 text-blue-300 font-bold text-[9px]">${m}</span>`));
    } else if (activeSection === 'vol') {
      badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-purple-500/20 text-purple-300 font-bold text-[9px]">RVOL ${s.vol_ratio}x · Tx ${s.tx_value_m}M</span>`);
      if (s.dip_absorption) badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-[#4af6c3]/20 text-[#4af6c3] text-[9px]">ABSORP</span>`);
    } else if (activeSection === 'trend') {
      if (s.pattern_name) badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-cyan-500/20 text-cyan-300 font-bold text-[9px]">[PAT] ${s.pattern_name}</span>`);
      if (s.perfect_ma) badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-[#4af6c3]/20 text-[#4af6c3] text-[9px]">MA20>50>200</span>`);
      if (s.golden_cross) badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-amber-500/20 text-amber-300 text-[9px]">GOLDEN X</span>`);
      if (s.pb_ma20) badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-blue-500/20 text-blue-300 text-[9px]">PB MA20</span>`);
    } else if (activeSection === 'hedge') {
      badges.push(`<span class="px-1.5 py-0.2 rounded-xs bg-emerald-500/20 text-emerald-300 font-bold text-[9px]">Beta: ${s.beta} | Rel IHSG: ${s.rel_ihsg > 0 ? '+' : ''}${s.rel_ihsg}%</span>`);
    }

    return `<div onclick="loadHTFChart('${s.ticker}', '${screenerTF}', ${activePaneIdx})" class="grid grid-cols-12 px-3 py-2 items-center cursor-pointer t-row ${isAct ? 't-row-active' : ''}">
      <div class="col-span-3 flex items-center space-x-1">
        <button title="Pin / unpin" onclick="togglePinTicker(event, '${s.ticker}')" class="text-[10px] font-bold ${isPin ? 'text-[#4af6c3]' : 't-text-muted'}">${isPin ? '★' : '☆'}</button>
        <div>
          <div class="font-bold t-text-main flex items-center space-x-1"><span>${s.ticker}</span>${isSyr ? '<span class="text-[9px] text-[#4af6c3]">SYR</span>' : ''}</div>
          <div class="text-[9px] t-text-muted">Tx ${s.tx_value_m}M</div>
        </div>
      </div>
      <div class="col-span-2 text-right font-semibold tabular-nums">${fmtIDXPrice(s.close)}</div>
      <div class="col-span-2 text-right font-bold tabular-nums" style="color:${chgCol}">${s.change_pct > 0 ? '+' : ''}${s.change_pct}%</div>
      <div class="col-span-5 pl-2 flex flex-wrap gap-1">${badges.slice(0, 3).join('')}</div>
    </div>`;
  }).join('');
}
