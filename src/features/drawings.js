// ==========================================
// 8. AUTO-DRAWING RENDERER (HARMONIC, FIBO, PATTERNS, DIVERGENCE)
// ==========================================
function timeToLogicalIdx(timeStr) {
  if (!currentChartData?.candles?.length || !timeStr) return null;
  const idx = currentChartData.candles.findIndex(c => c.time === timeStr);
  return idx !== -1 ? idx : null;
}
function renderAllOverlays() {
  if (typeof renderDrawings === 'function') renderDrawings();
  renderAutoAndDivergenceOverlays();
}

function renderAutoAndDivergenceOverlays() {
  const autoSvg = document.getElementById('auto-drawing-svg');
  const rsiSvg = document.getElementById('rsi-div-svg');
  const stochSvg = document.getElementById('stoch-div-svg');
  const macdSvg = document.getElementById('macd-div-svg');
  const hudWrap = document.getElementById('auto-hud-badges');
  autoSvg.innerHTML = ''; rsiSvg.innerHTML = ''; stochSvg.innerHTML = ''; macdSvg.innerHTML = ''; hudWrap.innerHTML = '';
  if (!currentChartData?.candles?.length) return;
  const w = autoSvg.clientWidth, hudItems = [];

  if (isIndShown('autoHarmonic')) {
    const hmCfg = indConfig.autoHarmonic;
    let harmonics = Array.isArray(currentChartData.auto_harmonics) ? currentChartData.auto_harmonics : null;
    if (!harmonics || !harmonics.length) harmonics = computeClientHarmonics(currentChartData.candles, hmCfg.fibTol || 0.03, hmCfg.minScore || 60);
    else harmonics = harmonics.filter(h => h.score === undefined || (h.score || 0) >= (hmCfg.minScore || 60));

    harmonics.forEach(hm => {
      const isBull = hm.direction === 'BULLISH';
      const col = isBull ? (hmCfg.bullColor || '#4af6c3') : (hmCfg.bearColor || '#ff433d');
      const przCol = hmCfg.przColor || '#fb8b1e';
      const pts = (hm.pivot_seq || []).map(p => {
        const idx = timeToLogicalIdx(p.time);
        if (idx === null) return null;
        const x = mainChart.timeScale().logicalToCoordinate(idx);
        const y = candleSeries.priceToCoordinate(p.price);
        return (x !== null && y !== null) ? { ...p, x, y } : null;
      }).filter(Boolean);

      if (pts.length >= 5) {
        const [p0, p1, p2, p3, p4] = pts;
        autoSvg.innerHTML += `
          <polygon points="${p0.x},${p0.y} ${p1.x},${p1.y} ${p2.x},${p2.y}" fill="${col}1c" stroke="none"/>
          <polygon points="${p2.x},${p2.y} ${p3.x},${p3.y} ${p4.x},${p4.y}" fill="${col}24" stroke="none"/>
          <polyline points="${pts.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2"/>
          <line x1="${p0.x}" y1="${p0.y}" x2="${p2.x}" y2="${p2.y}" stroke="${col}" stroke-width="1" stroke-dasharray="4 3"/>
          <line x1="${p2.x}" y1="${p2.y}" x2="${p4.x}" y2="${p4.y}" stroke="${col}" stroke-width="1" stroke-dasharray="4 3"/>
        `;
        pts.forEach((pt, i) => {
          const isHigh = (isBull && (i % 2 === 1)) || (!isBull && (i % 2 === 0));
          autoSvg.innerHTML += `<circle cx="${pt.x}" cy="${pt.y}" r="3.5" fill="${col}" stroke="#000" stroke-width="1"/><text x="${pt.x}" y="${pt.y + (isHigh ? -7 : 13)}" text-anchor="middle" fill="${col}" font-size="10" font-weight="700">${pt.label}</text>`;
        });
        if (hmCfg.showPrz !== false && hm.prz) {
          const yLow = candleSeries.priceToCoordinate(hm.prz.low), yHigh = candleSeries.priceToCoordinate(hm.prz.high);
          if (yLow !== null && yHigh !== null) {
            const ry = Math.min(yLow, yHigh), rh = Math.max(4, Math.abs(yLow - yHigh));
            autoSvg.innerHTML += `<rect x="${p4.x - 10}" y="${ry}" width="85" height="${rh}" fill="${przCol}2c" stroke="${przCol}" stroke-width="1.2"/><text x="${p4.x + 78}" y="${ry + rh / 2 + 3}" fill="${przCol}" font-size="8.5" font-weight="700">PRZ ${Math.round(hm.prz.low)}-${Math.round(hm.prz.high)}</text>`;
          }
        }
        if (hmCfg.showTargets !== false && hm.levels) {
          const drawLvl = (priceVal, lbl, lCol, dash = '3 2') => {
            if (!priceVal) return;
            const yy = candleSeries.priceToCoordinate(priceVal);
            if (yy === null) return;
            autoSvg.innerHTML += `<line x1="${p4.x}" y1="${yy}" x2="${p4.x + 72}" y2="${yy}" stroke="${lCol}" stroke-width="1.1" stroke-dasharray="${dash}"/><text x="${p4.x + 75}" y="${yy + 3}" fill="${lCol}" font-size="8.5" font-weight="700">${lbl} ${Math.round(priceVal)}</text>`;
          };
          drawLvl(hm.levels.tp1, 'TP1', '#4af6c3'); drawLvl(hm.levels.tp2, 'TP2', '#4af6c3'); drawLvl(hm.levels.tp3, 'TP3', '#38bdf8'); drawLvl(hm.levels.stop_loss, 'SL', '#ff433d', '');
        }
      }
      hudItems.push(`<span class="px-2 py-0.5 rounded-xs border text-[9.5px] font-bold ${isChartFullscreen ? 'fs-transparent-hud' : 't-bg-panel/95'}" style="border-color:${col}66; color:${col}">[HARM] ${hm.name.toUpperCase()} [${hm.state}] · ${hm.score}/100</span>`);
    });
  }

  const fibo = currentChartData.auto_fibo;
  if (isIndShown('autoFibo') && fibo && fibo.p1 && fibo.p2) {
    const idx1 = timeToLogicalIdx(fibo.p1.time), idx2 = timeToLogicalIdx(fibo.p2.time);
    const x1Raw = idx1 !== null ? mainChart.timeScale().logicalToCoordinate(idx1) : 40;
    const x2Raw = idx2 !== null ? mainChart.timeScale().logicalToCoordinate(idx2) : w - 120;
    const xStart = Math.max(10, Math.min(x1Raw ?? 40, x2Raw ?? 200));
    const xEnd = Math.min(w - 75, Math.max(x1Raw ?? 200, x2Raw ?? (w - 90), xStart + 160));
    [0, 0.236, 0.382, 0.5, 0.618, 0.705, 0.786, 1].forEach(lvl => {
      const snappedP = snapToIDXTick(fibo.p1.price + (fibo.p2.price - fibo.p1.price) * lvl);
      const y = candleSeries.priceToCoordinate(snappedP);
      if (y === null) return;
      const isGolden = lvl === 0.618 || lvl === 0.5;
      const col = isGolden ? (indConfig.autoFibo.goldenColor || '#fb8b1e') : (indConfig.autoFibo.color || '#eab308');
      autoSvg.innerHTML += `<line x1="${xStart}" y1="${y}" x2="${xEnd}" y2="${y}" stroke="${col}" stroke-width="${isGolden ? 1.4 : 1}" stroke-dasharray="${isGolden ? '' : '4 3'}" stroke-opacity="0.85"/><text x="${xStart + 4}" y="${y - 2.5}" fill="${col}" font-size="9" font-weight="700">FIB ${lvl} (${fmtIDXPrice(snappedP)})</text>`;
    });
  }

  const patterns = currentChartData.auto_patterns || [];
  if (isIndShown('autoPattern') && patterns.length > 0) {
    patterns.forEach(pat => {
      const mainCol = pat.bias === 'BULL' ? (indConfig.autoPattern.bullColor || '#4af6c3') : (pat.bias === 'BEAR' ? (indConfig.autoPattern.bearColor || '#ff433d') : '#06b6d4');
      hudItems.push(`<span class="px-2 py-0.5 rounded-xs border text-[9.5px] font-bold ${isChartFullscreen ? 'fs-transparent-hud' : 't-bg-panel/95'}" style="border-color:${mainCol}66; color:${mainCol}">[PAT] ${pat.name.toUpperCase()} [${pat.status}] · ${pat.confidence}/100</span>`);
      (pat.primitives || []).forEach(prim => {
        const col = prim.color || mainCol;
        if (prim.type === 'line' && prim.p1 && prim.p2) {
          const i1 = timeToLogicalIdx(prim.p1.time), i2 = timeToLogicalIdx(prim.p2.time);
          if (i1 === null || i2 === null) return;
          const x1 = mainChart.timeScale().logicalToCoordinate(i1), y1 = candleSeries.priceToCoordinate(prim.p1.price);
          const x2 = mainChart.timeScale().logicalToCoordinate(i2), y2 = candleSeries.priceToCoordinate(prim.p2.price);
          if ([x1, y1, x2, y2].some(v => v === null)) return;
          autoSvg.innerHTML += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.8" stroke-dasharray="${prim.dash || ''}"/>`;
        } else if ((prim.type === 'polyline' || prim.type === 'polygon') && Array.isArray(prim.points)) {
          const pts = prim.points.map(pt => {
            const ii = timeToLogicalIdx(pt.time);
            if (ii === null) return null;
            const xx = mainChart.timeScale().logicalToCoordinate(ii), yy = candleSeries.priceToCoordinate(pt.price);
            return (xx !== null && yy !== null) ? `${xx},${yy}` : null;
          }).filter(Boolean);
          if (pts.length >= 2) {
            autoSvg.innerHTML += prim.type === 'polyline'
              ? `<polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="${prim.dash || ''}"/>`
              : `<polygon points="${pts.join(' ')}" fill="${col}1c" stroke="${col}" stroke-width="1.5"/>`;
          }
        }
      });
    });
  }

  const divs = currentChartData.divergences;
  if (isIndShown('divLines') && divs) {
    const drawDivPair = (divObj, paneChart, paneSeries, paneSvgEl, offsetPx = 0) => {
      if (!divObj || !divObj.p1 || !divObj.p2) return;
      const i1 = timeToLogicalIdx(divObj.p1.time), i2 = timeToLogicalIdx(divObj.p2.time);
      if (i1 === null || i2 === null) return;
      const col = divObj.is_bull ? (indConfig.divLines.bullColor || '#4af6c3') : (indConfig.divLines.bearColor || '#ff433d');
      const dash = (divObj.type || '').includes('HIDDEN') ? '5 3' : '';
      const mx1 = mainChart.timeScale().logicalToCoordinate(i1), my1 = candleSeries.priceToCoordinate(divObj.p1.price);
      const mx2 = mainChart.timeScale().logicalToCoordinate(i2), my2 = candleSeries.priceToCoordinate(divObj.p2.price);
      if ([mx1, my1, mx2, my2].every(v => v !== null)) {
        const yOff = divObj.is_bull ? (4 + offsetPx) : (-4 - offsetPx);
        autoSvg.innerHTML += `<line x1="${mx1}" y1="${my1 + yOff}" x2="${mx2}" y2="${my2 + yOff}" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}"/><circle cx="${mx1}" cy="${my1 + yOff}" r="3.5" fill="${col}"/><circle cx="${mx2}" cy="${my2 + yOff}" r="3.5" fill="${col}"/>`;
      }
      if (paneChart && paneSeries && paneSvgEl) {
        const px1 = paneChart.timeScale().logicalToCoordinate(i1), py1 = paneSeries.priceToCoordinate(divObj.p1.ind);
        const px2 = paneChart.timeScale().logicalToCoordinate(i2), py2 = paneSeries.priceToCoordinate(divObj.p2.ind);
        if ([px1, py1, px2, py2].every(v => v !== null)) {
          paneSvgEl.innerHTML += `<line x1="${px1}" y1="${py1}" x2="${px2}" y2="${py2}" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}"/>`;
        }
      }
      hudItems.push(`<span class="px-2 py-0.5 rounded-xs border text-[9.5px] font-bold ${isChartFullscreen ? 'fs-transparent-hud' : 't-bg-panel/95'}" style="border-color:${col}66; color:${col}">[DIV] ${divObj.label}</span>`);
    };
    if (divs.rsi) drawDivPair(divs.rsi, isPaneVisible('rsi') ? rsiChart : null, rsiSeries, rsiSvg, 0);
    if (divs.stoch) drawDivPair(divs.stoch, isPaneVisible('stoch') ? stochChart : null, stochKSeries, stochSvg, 4);
    if (divs.macd) drawDivPair(divs.macd, isPaneVisible('macd') ? macdChart : null, macdHistSeries, macdSvg, 8);
  }
  hudWrap.innerHTML = hudItems.join('');
}
  
// ==========================================
// 9. APPEARANCE (#HEX + SAVE / SAVE AS) & DRAWING ENGINE + UNDO/REDO + OBJECT TREE
// ==========================================
const APPEARANCE_FIELDS = [
  ['body-up', 'bodyUp'], ['body-down', 'bodyDown'],
  ['wick-up', 'wickUp'], ['wick-down', 'wickDown'],
  ['bdr-up', 'bdrUp'], ['bdr-down', 'bdrDown'],
  ['crt-conf', 'crtConf'], ['crt-pot', 'crtPot']
];

function syncAppearanceInputs() {
  APPEARANCE_FIELDS.forEach(([domId, prop]) => {
    const val = (appearance[prop] || '#ffffff').toUpperCase();
    const colEl = document.getElementById(`col-${domId}`);
    const hexEl = document.getElementById(`hex-${domId}`);
    if (colEl) colEl.value = val;
    if (hexEl) hexEl.value = val;
  });
  const borderChk = document.getElementById('chk-candle-border');
  if (borderChk) borderChk.checked = Boolean(appearance.showBorder);
}

function syncHexFromPicker(domId) {
  const colEl = document.getElementById(`col-${domId}`);
  const hexEl = document.getElementById(`hex-${domId}`);
  if (colEl && hexEl) hexEl.value = colEl.value.toUpperCase();
}

function syncPickerFromHex(domId) {
  const colEl = document.getElementById(`col-${domId}`);
  const hexEl = document.getElementById(`hex-${domId}`);
  if (!colEl || !hexEl) return;
  let val = hexEl.value.trim();
  if (val && !val.startsWith('#')) { val = '#' + val; hexEl.value = val; }
  if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
    colEl.value = val.toUpperCase();
    applyAppearance();
  }
}

function toggleAppearanceModal() {
  const modal = document.getElementById('appearance-modal');
  modal.classList.toggle('hidden');
  if (!modal.classList.contains('hidden')) {
    renderAppearancePresetDropdown();
    syncAppearanceInputs();
  }
}

function applyAppearance() {
  APPEARANCE_FIELDS.forEach(([domId, prop]) => {
    const colEl = document.getElementById(`col-${domId}`);
    if (colEl) appearance[prop] = colEl.value.toUpperCase();
  });
  const borderChk = document.getElementById('chk-candle-border');
  if (borderChk) appearance.showBorder = borderChk.checked;
  localStorage.setItem('gozi_bbg_appearance_v3', JSON.stringify(appearance));

  const cOpts = {
    upColor: appearance.bodyUp, downColor: appearance.bodyDown,
    wickUpColor: appearance.wickUp, wickDownColor: appearance.wickDown,
    borderVisible: appearance.showBorder, borderUpColor: appearance.bdrUp, borderDownColor: appearance.bdrDown
  };
  if (candleSeries) candleSeries.applyOptions(cOpts);
  [1, 2].forEach(idx => subChartsMulti[idx]?.cSeries.applyOptions(cOpts));
  recomputeIndicators();
}

function resetAppearance() {
  selectAppearancePreset('Bloomberg Mint/Red');
}

// CHART SETTINGS MODAL (SYMBOL, STATUS LINE, SCALES, TRADING, EVENTS, TEMPLATE)
let activeChartSettingsTab = 'symbol';
function openChartSettingsModal(tab = 'symbol') {
  const modal = document.getElementById('chart-settings-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  switchChartSettingsTab(tab);
}
function closeChartSettingsModal() {
  document.getElementById('chart-settings-modal')?.classList.add('hidden');
}
function switchChartSettingsTab(tab) {
  activeChartSettingsTab = tab;
  document.querySelectorAll('.cs-tab-btn').forEach(btn => {
    const isSel = btn.dataset.csTab === tab;
    btn.className = isSel
      ? 'cs-tab-btn px-3 py-1.5 text-left text-[11px] font-bold rounded-xs t-accent-bg'
      : 'cs-tab-btn px-3 py-1.5 text-left text-[11px] font-semibold rounded-xs t-text-muted hover:text-white';
  });
  renderChartSettingsBody();
}
function renderChartSettingsBody() {
  const body = document.getElementById('chart-settings-body');
  if (!body) return;
  if (activeChartSettingsTab === 'symbol') {
    body.innerHTML = `
      <div class="space-y-2.5 text-[11px]">
        <div class="font-bold t-accent-text uppercase tracking-wider">Candlestick &amp; Wick</div>
        <div class="flex items-center justify-between"><span>Body Up / Down</span><div class="flex items-center space-x-2"><input type="color" value="${appearance.bodyUp}" onchange="appearance.bodyUp=this.value.toUpperCase(); syncAppearanceInputs(); applyAppearance();"><input type="color" value="${appearance.bodyDown}" onchange="appearance.bodyDown=this.value.toUpperCase(); syncAppearanceInputs(); applyAppearance();"></div></div>
        <div class="flex items-center justify-between"><span>Wick Up / Down</span><div class="flex items-center space-x-2"><input type="color" value="${appearance.wickUp}" onchange="appearance.wickUp=this.value.toUpperCase(); syncAppearanceInputs(); applyAppearance();"><input type="color" value="${appearance.wickDown}" onchange="appearance.wickDown=this.value.toUpperCase(); syncAppearanceInputs(); applyAppearance();"></div></div>
        <div class="flex items-center justify-between border-t t-border pt-2"><label class="flex items-center space-x-2"><input type="checkbox" ${appearance.showBorder ? 'checked' : ''} onchange="appearance.showBorder=this.checked; syncAppearanceInputs(); applyAppearance();"><span>Show Candle Border</span></label><div class="flex items-center space-x-2"><input type="color" value="${appearance.bdrUp}" onchange="appearance.bdrUp=this.value.toUpperCase(); syncAppearanceInputs(); applyAppearance();"><input type="color" value="${appearance.bdrDown}" onchange="appearance.bdrDown=this.value.toUpperCase(); syncAppearanceInputs(); applyAppearance();"></div></div>
      </div>`;
  } else if (activeChartSettingsTab === 'status') {
    const ohlcVis = !document.getElementById('ohlc-legend-box')?.classList.contains('hidden');
    const indVis = !document.getElementById('active-indicators-legend')?.classList.contains('hidden');
    body.innerHTML = `
      <div class="space-y-2.5 text-[11px]">
        <div class="font-bold t-accent-text uppercase tracking-wider">Status Line &amp; HUD</div>
        <label class="flex items-center justify-between cursor-pointer"><span>OHLC &amp; Bar Values</span><input type="checkbox" ${ohlcVis ? 'checked' : ''} onchange="document.getElementById('ohlc-legend-box')?.classList.toggle('hidden', !this.checked)"></label>
        <label class="flex items-center justify-between cursor-pointer"><span>Active Indicators Legend</span><input type="checkbox" ${indVis ? 'checked' : ''} onchange="document.getElementById('active-indicators-legend')?.classList.toggle('hidden', !this.checked)"></label>
      </div>`;
  } else if (activeChartSettingsTab === 'scales') {
    const leftVis = Boolean(isIndShown('flow'));
    body.innerHTML = `
      <div class="space-y-2.5 text-[11px]">
        <div class="font-bold t-accent-text uppercase tracking-wider">Scales &amp; Precision</div>
        <div class="flex items-center justify-between"><span>IDX Price Precision</span><span class="font-bold t-text-main">Integer (0 Decimals, Tick Snap)</span></div>
        <label class="flex items-center justify-between cursor-pointer"><span>Left Price Scale (Flow Proxy)</span><input type="checkbox" ${leftVis ? 'checked' : ''} onchange="mainChart?.applyOptions({ leftPriceScale: { visible: this.checked } })"></label>
      </div>`;
  } else if (activeChartSettingsTab === 'trading') {
    body.innerHTML = `
      <div class="space-y-2.5 text-[11px]">
        <div class="font-bold t-accent-text uppercase tracking-wider">IDX Execution Lot Size</div>
        <div class="flex items-center justify-between"><span>Default Lot (1 Lot = 100 Lembar)</span><input type="number" min="1" value="${tradeLotSize}" onchange="updateLotSize(this.value)" class="w-24 px-2 py-1 rounded-xs text-right font-bold"></div>
      </div>`;
  } else if (activeChartSettingsTab === 'events') {
    const crtVis = Boolean(isIndShown('crt'));
    body.innerHTML = `
      <div class="space-y-2.5 text-[11px]">
        <div class="font-bold t-accent-text uppercase tracking-wider">CRT &amp; Signal Markers</div>
        <label class="flex items-center justify-between cursor-pointer"><span>Show CRT Levels &amp; Markers</span><input type="checkbox" ${crtVis ? 'checked' : ''} onchange="setIndicatorActive('crt', this.checked)"></label>
      </div>`;
  } else {
    body.innerHTML = `
      <div class="space-y-2.5 text-[11px]">
        <div class="font-bold t-accent-text uppercase tracking-wider">Theme &amp; Layout Template</div>
        <div class="flex items-center justify-between"><span>Active Theme</span><span class="font-bold t-text-main">${activeAppearancePresetName}</span></div>
        <div class="flex flex-wrap gap-2 pt-1">
          <button onclick="saveGlobalPresetAsDefault()" class="px-3 py-1.5 rounded-xs t-accent-bg font-bold">Simpan Default Global</button>
          <button onclick="resetAppearance()" class="px-3 py-1.5 rounded-xs t-bg-sub border t-border font-semibold">Reset Bloomberg Mint/Red</button>
        </div>
      </div>`;
  }
}

// MANUAL DRAWING + UNDO/REDO STACK + OBJECT TREE
let activeDrawTool = 'cursor', defaultDrawColor = '#fb8b1e', hideAllDrawings = false, isMagnetOn = false;
let pendingPoint = null, measurePreview = null, selectedDrawId = null, dragState = null;
let drawUndoStacks = {}, drawRedoStacks = {};

function getDrawStorageKey() { return `gozi_bbg_draw_${currentTicker}_${activeChartTF}`; }
function loadDrawingsList() { return JSON.parse(localStorage.getItem(getDrawStorageKey())) || []; }
function saveDrawingsList(l, recordHistory = false) {
  const key = getDrawStorageKey();
  if (recordHistory) {
    if (!drawUndoStacks[key]) drawUndoStacks[key] = [];
    drawUndoStacks[key].push(JSON.stringify(loadDrawingsList()));
    if (drawUndoStacks[key].length > 30) drawUndoStacks[key].shift();
    drawRedoStacks[key] = [];
  }
  localStorage.setItem(key, JSON.stringify(l));
  refreshUndoRedoButtons();
  updateObjectTreeBadge();
  const objModal = document.getElementById('object-tree-modal');
  if (objModal && !objModal.classList.contains('hidden')) renderObjectTree();
}

function refreshUndoRedoButtons() {
  const key = getDrawStorageKey();
  const uBtn = document.getElementById('btn-undo');
  const rBtn = document.getElementById('btn-redo');
  if (uBtn) uBtn.disabled = !(drawUndoStacks[key]?.length);
  if (rBtn) rBtn.disabled = !(drawRedoStacks[key]?.length);
}

function undoDrawing() {
  const key = getDrawStorageKey();
  if (!drawUndoStacks[key]?.length) return;
  if (!drawRedoStacks[key]) drawRedoStacks[key] = [];
  drawRedoStacks[key].push(JSON.stringify(loadDrawingsList()));
  const prev = JSON.parse(drawUndoStacks[key].pop());
  localStorage.setItem(key, JSON.stringify(prev));
  deselectDrawing();
  refreshUndoRedoButtons();
  updateObjectTreeBadge();
}

function redoDrawing() {
  const key = getDrawStorageKey();
  if (!drawRedoStacks[key]?.length) return;
  if (!drawUndoStacks[key]) drawUndoStacks[key] = [];
  drawUndoStacks[key].push(JSON.stringify(loadDrawingsList()));
  const next = JSON.parse(drawRedoStacks[key].pop());
  localStorage.setItem(key, JSON.stringify(next));
  deselectDrawing();
  refreshUndoRedoButtons();
  updateObjectTreeBadge();
}

function updateObjectTreeBadge() {
  const cnt = loadDrawingsList().length;
  const el = document.getElementById('obj-tree-count');
  if (el) el.textContent = cnt;
}

function toggleObjectTreeModal() {
  const modal = document.getElementById('object-tree-modal');
  modal.classList.toggle('hidden');
  if (!modal.classList.contains('hidden')) renderObjectTree();
}

function renderObjectTree() {
  document.getElementById('obj-tree-subtitle').textContent = `${currentTicker} · ${activeChartTF.toUpperCase()}`;
  const list = loadDrawingsList();
  const wrap = document.getElementById('object-tree-list');
  if (!list.length) {
    wrap.innerHTML = `<div class="p-8 text-center text-xs t-text-muted">Belum ada objek gambar di chart ${currentTicker}.</div>`;
    return;
  }
  wrap.innerHTML = list.map((obj, idx) => {
    const isVis = obj.hidden !== true;
    const isSel = obj.id === selectedDrawId;
    const desc = obj.type === 'text' ? obj.text : (obj.type === 'rr' ? `Entry ${fmtIDXPrice(obj.entryPrice)} / TP ${fmtIDXPrice(obj.tpPrice)}` : `Rp ${fmtIDXPrice(obj.p1?.price)}`);
    return `
    <div onclick="selectDrawing('${obj.id}'); renderObjectTree();" class="px-4 py-2.5 flex items-center justify-between cursor-pointer t-row ${isSel ? 't-row-active' : ''}">
      <div class="flex items-center space-x-2.5 min-w-0">
        <span class="w-2.5 h-2.5 rounded-xs shrink-0" style="background-color:${obj.color || '#fb8b1e'}"></span>
        <div class="min-w-0">
          <div class="font-bold uppercase text-[11px] ${isVis ? 't-text-main' : 't-text-muted line-through'}">#${idx + 1} ${obj.type}</div>
          <div class="text-[10px] t-text-muted truncate">${desc}</div>
        </div>
      </div>
      <div class="flex items-center space-x-1.5 shrink-0">
        <button onclick="event.stopPropagation(); toggleSingleDrawingVisibility('${obj.id}')" class="px-1.5 py-0.5 text-[9px] font-bold t-text-muted hover:text-white" title="Hide/Show">${isVis ? 'VIS' : 'HID'}</button>
        <button onclick="event.stopPropagation(); deleteDrawingById('${obj.id}')" class="px-1.5 py-0.5 text-[9px] font-bold text-red-400 hover:text-red-300" title="Hapus">DEL</button>
      </div>
    </div>`;
  }).join('');
}

function toggleSingleDrawingVisibility(id) {
  const l = loadDrawingsList();
  const idx = l.findIndex(x => x.id === id);
  if (idx !== -1) {
    l[idx].hidden = !l[idx].hidden;
    saveDrawingsList(l, true);
    renderDrawings();
  }
}

function deleteDrawingById(id) {
  saveDrawingsList(loadDrawingsList().filter(x => x.id !== id), true);
  if (selectedDrawId === id) deselectDrawing();
  else renderDrawings();
}

function toggleMagnetMode() {
  isMagnetOn = !isMagnetOn;
  document.getElementById('tool-magnet').classList.toggle('blue-active', isMagnetOn);
  showToast(isMagnetOn ? 'Magnet Mode: ON (Snap ke OHLC)' : 'Magnet Mode: OFF');
}

function setDrawTool(t) {
  activeDrawTool = t; pendingPoint = null; measurePreview = null;
  if (t !== 'cursor') deselectDrawing();
  document.querySelectorAll('.tool-btn').forEach(b => { if (b.id !== 'tool-magnet') b.classList.remove('active'); });
  document.getElementById(`tool-${t}`)?.classList.add('active');
  const svg = document.getElementById('drawing-svg'), hint = document.getElementById('draw-hint-bar');
  if (t === 'cursor') { svg.style.pointerEvents = 'none'; svg.style.cursor = 'default'; hint.classList.add('hidden'); }
  else {
    svg.style.pointerEvents = 'auto'; svg.style.cursor = 'crosshair'; hint.classList.remove('hidden');
    document.getElementById('draw-hint-text').textContent = t === 'measure' ? 'Penggaris Ukur: Klik titik awal, lalu arahkan ke tujuan.' : 'Klik pada area chart (tahan Shift pada garis untuk horizontal)...';
  }
  renderDrawings();
}

function updateDefaultDrawColor(hex) { defaultDrawColor = hex; document.getElementById('draw-color-dot').style.backgroundColor = hex; }
function toggleHideDrawings() { hideAllDrawings = !hideAllDrawings; document.getElementById('tool-hide-draw').style.opacity = hideAllDrawings ? '0.4' : '1'; if (hideAllDrawings) deselectDrawing(); renderDrawings(); }

function selectDrawing(id) {
  selectedDrawId = id;
  const obj = loadDrawingsList().find(x => x.id === id);
  const bar = document.getElementById('floating-draw-toolbar'), delBtn = document.getElementById('tool-del-selected');
  if (!obj) { deselectDrawing(); return; }
  bar.classList.remove('hidden'); delBtn.classList.remove('hidden');
  document.getElementById('flt-obj-type').textContent = obj.type === 'rr' ? 'LONG R:R' : obj.type.toUpperCase();
  document.getElementById('sel-obj-color').value = obj.color || '#fb8b1e';
  document.getElementById('sel-obj-width').value = String(obj.width || 1.5);
  document.getElementById('sel-obj-dash').value = obj.dash || '';
  document.getElementById('sel-obj-edit-text').classList.toggle('hidden', obj.type !== 'text');
  document.getElementById('sel-obj-edit-fib').classList.toggle('hidden', obj.type !== 'fib');
  renderDrawings();
}
function deselectDrawing() { selectedDrawId = null; document.getElementById('floating-draw-toolbar').classList.add('hidden'); document.getElementById('tool-del-selected').classList.add('hidden'); renderDrawings(); }
function updateSelectedObjProp(prop, val) { if (!selectedDrawId) return; const l = loadDrawingsList(); const idx = l.findIndex(x => x.id === selectedDrawId); if (idx !== -1) { l[idx][prop] = val; saveDrawingsList(l, true); renderDrawings(); } }
const DEFAULT_FIB_LEVELS = JSON.parse(localStorage.getItem('gozi_default_fib_levels_v1')) || [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

function parseFibLevelsInput(raw) {
  const nums = String(raw || '')
    .split(',')
    .map(s => parseFloat(s.trim()))
    .filter(n => !isNaN(n) && isFinite(n));
  return nums.length ? Array.from(new Set(nums)).sort((a, b) => a - b) : [...DEFAULT_FIB_LEVELS];
}

function openFibObjModal() {
  if (!selectedDrawId) return;
  const obj = loadDrawingsList().find(x => x.id === selectedDrawId);
  if (!obj || obj.type !== 'fib') return;
  const lvls = Array.isArray(obj.levels) && obj.levels.length ? obj.levels : DEFAULT_FIB_LEVELS;
  document.getElementById('inp-fib-levels').value = lvls.join(', ');
  document.getElementById('chk-fib-save-default').checked = false;
  document.getElementById('fib-settings-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('inp-fib-levels').focus(), 30);
}

function closeFibObjModal() {
  document.getElementById('fib-settings-modal').classList.add('hidden');
}

function saveFibObjLevels() {
  if (!selectedDrawId) return;
  const levels = parseFibLevelsInput(document.getElementById('inp-fib-levels').value);
  if (document.getElementById('chk-fib-save-default').checked) {
    localStorage.setItem('gozi_default_fib_levels_v1', JSON.stringify(levels));
  }
  const list = loadDrawingsList();
  const idx = list.findIndex(x => x.id === selectedDrawId);
  if (idx !== -1) {
    list[idx].levels = levels;
    saveDrawingsList(list, true);
    renderDrawings();
  }
  closeFibObjModal();
  showToast(`Level Fib diperbarui: ${levels.join(', ')}`);
}
function editSelectedObjText() { if (!selectedDrawId) return; const l = loadDrawingsList(); const idx = l.findIndex(x => x.id === selectedDrawId); if (idx !== -1 && l[idx].type === 'text') { const t = prompt('Edit catatan:', l[idx].text); if (t && t.trim()) { l[idx].text = t.trim(); saveDrawingsList(l, true); renderDrawings(); } } }
function deleteSelectedDrawing() { if (!selectedDrawId) return; deleteDrawingById(selectedDrawId); }
function clearAllDrawings() { saveDrawingsList([], true); deselectDrawing(); }

function pixelToChartCoord(x, y, applyTickSnap = false) {
  if (!currentChartData?.candles?.length || !mainChart || !candleSeries) return null;
  const logical = mainChart.timeScale().coordinateToLogical(x);
  const rawPrice = candleSeries.coordinateToPrice(y);
  if (logical === null || rawPrice === null) return null;
  const exactLogical = Number(logical.toFixed(2));
  const barIdx = Math.round(logical);
  let finalPrice = Math.round(rawPrice);
  if (isMagnetOn && barIdx >= 0 && barIdx < currentChartData.candles.length) {
    const c = currentChartData.candles[barIdx];
    finalPrice = Math.round([c.open, c.high, c.low, c.close].reduce((p, cur) => Math.abs(cur - rawPrice) < Math.abs(p - rawPrice) ? cur : p));
  } else if (applyTickSnap) finalPrice = snapToIDXTick(rawPrice);
  const timeVal = (barIdx >= 0 && barIdx < currentChartData.candles.length) ? currentChartData.candles[barIdx].time : null;
  return { logical: exactLogical, time: timeVal, price: finalPrice };
}

function chartCoordToPixel(pt) {
  if (!currentChartData?.candles?.length || !pt || !mainChart || !candleSeries) return null;
  let targetLogical = pt.logical;
  if (pt.time) { const idx = currentChartData.candles.findIndex(c => c.time === pt.time); if (idx !== -1) targetLogical = idx; }
  if (targetLogical === undefined || targetLogical === null) return null;
  const x = mainChart.timeScale().logicalToCoordinate(targetLogical);
  const y = candleSeries.priceToCoordinate(pt.price);
  return (x === null || y === null) ? null : { x, y };
}

const svgCanvas = document.getElementById('drawing-svg');

function handleObjPointerDown(e, id, mode) {
  e.stopPropagation();
  if (activeDrawTool !== 'cursor') return;
  selectDrawing(id);
  const rect = svgCanvas.getBoundingClientRect();
  const list = loadDrawingsList();
  const obj = list.find(x => x.id === id);
  if (!obj) return;
  const key = getDrawStorageKey();
  if (!drawUndoStacks[key]) drawUndoStacks[key] = [];
  drawUndoStacks[key].push(JSON.stringify(list));
  dragState = { id, mode, startX: e.clientX - rect.left, startY: e.clientY - rect.top, origP1: { ...obj.p1 }, origP2: obj.p2 ? { ...obj.p2 } : null, origEntry: obj.entryPrice, origTp: obj.tpPrice, origSl: obj.slPrice };
  svgCanvas.style.pointerEvents = 'auto';
}

window.addEventListener('pointermove', (e) => {
  const rect = svgCanvas.getBoundingClientRect();
  const curX = e.clientX - rect.left, curY = e.clientY - rect.top;
  if (activeDrawTool === 'measure' && pendingPoint) {
    const curPt = pixelToChartCoord(curX, curY, false);
    if (curPt) { measurePreview = { p1: pendingPoint, p2: curPt }; renderDrawings(); }
    return;
  }
  if (!dragState) return;
  const list = loadDrawingsList(), idx = list.findIndex(x => x.id === dragState.id);
  if (idx === -1) return;
  const item = list[idx], useTickSnap = ['hline', 'rr'].includes(item.type);

  if (item.type === 'rr') {
    const pt = pixelToChartCoord(curX, curY, true);
    if (!pt) return;
    const tick = getIDXTickSize(item.entryPrice);
    if (dragState.mode === 'rr_tp') { item.tpPrice = Math.max(item.entryPrice + tick, pt.price); item.p2.logical = pt.logical; }
    else if (dragState.mode === 'rr_sl') { item.slPrice = Math.min(item.entryPrice - tick, pt.price); item.p2.logical = pt.logical; }
    else if (dragState.mode === 'rr_entry') { item.entryPrice = Math.min(item.tpPrice - tick, Math.max(item.slPrice + tick, pt.price)); }
    else if (dragState.mode === 'move') {
      const sPt = pixelToChartCoord(dragState.startX, dragState.startY, false), cPt = pixelToChartCoord(curX, curY, false);
      if (sPt && cPt) {
        const dL = cPt.logical - sPt.logical, dP = cPt.price - sPt.price;
        item.p1.logical = Number((dragState.origP1.logical + dL).toFixed(2)); item.p2.logical = Number((dragState.origP2.logical + dL).toFixed(2));
        item.entryPrice = snapToIDXTick(dragState.origEntry + dP); item.tpPrice = snapToIDXTick(dragState.origTp + dP); item.slPrice = snapToIDXTick(dragState.origSl + dP);
      }
    }
    saveDrawingsList(list, false); renderDrawings(); return;
  }

  if (dragState.mode === 'p1') { const pt = pixelToChartCoord(curX, curY, useTickSnap); if (pt) { if (e.shiftKey && ['trendline', 'extline'].includes(item.type) && item.p2) pt.price = item.p2.price; item.p1 = pt; } }
  else if (dragState.mode === 'p2') { const pt = pixelToChartCoord(curX, curY, useTickSnap); if (pt) { if (e.shiftKey && ['trendline', 'extline'].includes(item.type) && item.p1) pt.price = item.p1.price; item.p2 = pt; } }
  else if (dragState.mode === 'move') {
    const sPt = pixelToChartCoord(dragState.startX, dragState.startY, false), cPt = pixelToChartCoord(curX, curY, false);
    if (sPt && cPt) {
      const dL = cPt.logical - sPt.logical, dP = cPt.price - sPt.price;
      const nl1 = Number((dragState.origP1.logical + dL).toFixed(2)), b1 = Math.round(nl1), rp1 = dragState.origP1.price + dP;
      item.p1 = { logical: nl1, time: (b1 >= 0 && b1 < currentChartData.candles.length) ? currentChartData.candles[b1].time : null, price: useTickSnap ? snapToIDXTick(rp1) : Math.round(rp1) };
      if (dragState.origP2) {
        const nl2 = Number((dragState.origP2.logical + dL).toFixed(2)), b2 = Math.round(nl2), rp2 = dragState.origP2.price + dP;
        item.p2 = { logical: nl2, time: (b2 >= 0 && b2 < currentChartData.candles.length) ? currentChartData.candles[b2].time : null, price: useTickSnap ? snapToIDXTick(rp2) : Math.round(rp2) };
      }
    }
  }
  saveDrawingsList(list, false); renderDrawings();
});

window.addEventListener('pointerup', () => {
  if (dragState) {
    dragState = null;
    refreshUndoRedoButtons();
    if (activeDrawTool === 'cursor') svgCanvas.style.pointerEvents = 'none';
  }
});

document.getElementById('htf-chart-container').addEventListener('click', (e) => {
  if (isReplayActive && isPickingReplayPoint && replayFullSnapshot?.candles) {
    const rect = document.getElementById('htf-chart-container').getBoundingClientRect();
    const logical = mainChart.timeScale().coordinateToLogical(e.clientX - rect.left);
    if (logical !== null) {
      replayCursorIdx = Math.max(1, Math.min(replayFullSnapshot.candles.length - 1, Math.round(logical)));
      isPickingReplayPoint = false;
      document.getElementById('btn-replay-pick').classList.remove('ring-2', 'ring-white');
      applyReplaySlice();
      showToast('Titik replay diatur. Tekan Play atau langkah maju untuk memutar.');
    }
    return;
  }
  if (e.shiftKey && activeDrawTool === 'cursor') { setDrawTool('measure'); const rect = svgCanvas.getBoundingClientRect(); pendingPoint = pixelToChartCoord(e.clientX - rect.left, e.clientY - rect.top, false); return; }
  if (activeDrawTool === 'cursor' && selectedDrawId) deselectDrawing();
});

svgCanvas.addEventListener('click', (e) => {
  if (activeDrawTool === 'cursor') return;
  const rect = svgCanvas.getBoundingClientRect(), useTickSnap = ['hline', 'rr'].includes(activeDrawTool);
  const pt = pixelToChartCoord(e.clientX - rect.left, e.clientY - rect.top, useTickSnap);
  if (!pt) return;
  if (activeDrawTool === 'measure') { if (!pendingPoint) pendingPoint = pt; else { pendingPoint = null; measurePreview = null; setDrawTool('cursor'); } return; }
  const list = loadDrawingsList(), newId = 'obj_' + Date.now();
  if (activeDrawTool === 'hline' || activeDrawTool === 'vline') { list.push({ id: newId, type: activeDrawTool, p1: pt, color: defaultDrawColor, width: 1.5, dash: '5 3' }); saveDrawingsList(list, true); setDrawTool('cursor'); selectDrawing(newId); return; }
  if (activeDrawTool === 'text') { const txt = prompt('Catatan analisis:'); if (txt && txt.trim()) { list.push({ id: newId, type: 'text', p1: pt, text: txt.trim(), color: defaultDrawColor, width: 1.5, dash: '' }); saveDrawingsList(list, true); setDrawTool('cursor'); selectDrawing(newId); } else setDrawTool('cursor'); return; }
  if (!pendingPoint) { pendingPoint = pt; }
  else {
    if (e.shiftKey && ['trendline', 'extline'].includes(activeDrawTool)) pt.price = pendingPoint.price;
    if (activeDrawTool === 'rr') {
      const entryP = snapToIDXTick(pendingPoint.price), tick = getIDXTickSize(entryP), clickedP = snapToIDXTick(pt.price);
      let initSl = clickedP < entryP ? clickedP : snapToIDXTick(entryP * 0.96);
      if (initSl >= entryP) initSl = entryP - tick * 2;
      const initTp = clickedP > entryP ? clickedP : snapToIDXTick(entryP + Math.max(tick * 2, entryP - initSl) * 2.5);
      list.push({ id: newId, type: 'rr', p1: { logical: Math.min(pendingPoint.logical, pt.logical), price: entryP }, p2: { logical: Math.max(pendingPoint.logical + 6, pt.logical), price: initTp }, entryPrice: entryP, tpPrice: initTp, slPrice: initSl, color: '#fb8b1e', width: 1.5, dash: '' });
    } else list.push({ id: newId, type: activeDrawTool, p1: pendingPoint, p2: pt, color: defaultDrawColor, width: 1.5, dash: activeDrawTool === 'fib' ? '4 3' : '' });
    pendingPoint = null; saveDrawingsList(list, true); setDrawTool('cursor'); selectDrawing(newId);
  }
});

function renderDrawings() {
  if (!svgCanvas || !mainChart || !candleSeries) return;
  svgCanvas.innerHTML = ''; if (hideAllDrawings) return;
  const list = loadDrawingsList(), w = svgCanvas.clientWidth, h = svgCanvas.clientHeight, pe = activeDrawTool === 'cursor' ? 'auto' : 'none';

  if (measurePreview?.p1 && measurePreview?.p2) {
    const px1 = chartCoordToPixel(measurePreview.p1), px2 = chartCoordToPixel(measurePreview.p2);
    if (px1 && px2) {
      const rx = Math.min(px1.x, px2.x), ry = Math.min(px1.y, px2.y), rw = Math.abs(px2.x - px1.x), rh = Math.abs(px2.y - px1.y);
      const diffP = measurePreview.p2.price - measurePreview.p1.price, pctP = ((diffP / measurePreview.p1.price) * 100).toFixed(2);
      const diffBars = Math.round(measurePreview.p2.logical - measurePreview.p1.logical), isUp = diffP >= 0, col = isUp ? '#4af6c3' : '#ff433d';
      svgCanvas.innerHTML += `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${col}22" stroke="${col}" stroke-width="1.2" stroke-dasharray="3 2"/><rect x="${rx}" y="${Math.max(4, ry - 22)}" width="215" height="19" rx="2" fill="#090b0f" stroke="${col}"/><text x="${rx + 6}" y="${Math.max(16, ry - 9)}" fill="${col}" font-size="10" font-weight="700">${isUp ? '+' : ''}${Math.round(diffP)} (${isUp ? '+' : ''}${pctP}%) | ${diffBars} bars</text>`;
    }
  }

  list.forEach(item => {
    if (item.hidden) return;
    const isSel = item.id === selectedDrawId, col = item.color || '#fb8b1e', sw = item.width || 1.5, dashAttr = item.dash ? `stroke-dasharray="${item.dash}"` : '';
    const px1 = chartCoordToPixel(item.p1); if (!px1) return;

    if (item.type === 'rr') {
      const px2 = chartCoordToPixel(item.p2);
      const yEntry = candleSeries.priceToCoordinate(item.entryPrice), yTp = candleSeries.priceToCoordinate(item.tpPrice), ySl = candleSeries.priceToCoordinate(item.slPrice);
      if (yEntry === null || yTp === null || ySl === null) return;
      const xLeft = px1.x, xRight = px2 ? Math.max(px1.x + 65, px2.x) : px1.x + 125, boxW = xRight - xLeft;
      const tpH = Math.max(2, yEntry - yTp), slH = Math.max(2, ySl - yEntry);
      const riskPerShare = Math.max(1, item.entryPrice - item.slPrice), rewardPerShare = Math.max(0, item.tpPrice - item.entryPrice);
      const rrRatio = (rewardPerShare / riskPerShare).toFixed(2), shares = tradeLotSize * 100;
      svgCanvas.innerHTML += `
        <g style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')">
          <rect x="${xLeft}" y="${yTp}" width="${boxW}" height="${tpH}" fill="rgba(74, 246, 195, 0.16)" stroke="#4af6c3" stroke-width="1"/>
          <rect x="${xLeft}" y="${yEntry}" width="${boxW}" height="${slH}" fill="rgba(255, 67, 61, 0.16)" stroke="#ff433d" stroke-width="1"/>
          <line x1="${xLeft}" y1="${yEntry}" x2="${xRight}" y2="${yEntry}" stroke="#f0f4f8" stroke-width="1.5"/>
          <rect x="${xLeft}" y="${Math.max(4, yTp - 17)}" width="${Math.max(boxW, 200)}" height="16" rx="2" fill="#062b21" stroke="#4af6c3" stroke-width="0.8"/>
          <text x="${xLeft + 5}" y="${Math.max(15, yTp - 5)}" fill="#4af6c3" font-size="9.5" font-weight="700">TP: ${fmtIDXPrice(item.tpPrice)} (+${((rewardPerShare/item.entryPrice)*100).toFixed(1)}% | +${formatRupiahCompact(rewardPerShare * shares)})</text>
          <rect x="${xLeft}" y="${yEntry - 8}" width="${Math.max(boxW, 185)}" height="16" rx="2" fill="#10141c" stroke="#94a3b8" stroke-width="0.8"/>
          <text x="${xLeft + 5}" y="${yEntry + 3.5}" fill="#f0f4f8" font-size="9.5" font-weight="700">ENTRY: ${fmtIDXPrice(item.entryPrice)} | R:R 1:${rrRatio} (${tradeLotSize} Lot)</text>
          <rect x="${xLeft}" y="${ySl + 2}" width="${Math.max(boxW, 200)}" height="16" rx="2" fill="#2b0909" stroke="#ff433d" stroke-width="0.8"/>
          <text x="${xLeft + 5}" y="${ySl + 13.5}" fill="#ff433d" font-size="9.5" font-weight="700">SL: ${fmtIDXPrice(item.slPrice)} (-${((riskPerShare/item.entryPrice)*100).toFixed(1)}% | -${formatRupiahCompact(riskPerShare * shares)})</text>
        </g>`;
      if (isSel) {
        svgCanvas.innerHTML += `<circle cx="${xRight}" cy="${yTp}" r="5.5" fill="#4af6c3" stroke="#000" stroke-width="1.5" style="pointer-events:auto; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'rr_tp')"/><circle cx="${xLeft}" cy="${yEntry}" r="5.5" fill="#f0f4f8" stroke="#000" stroke-width="1.5" style="pointer-events:auto; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'rr_entry')"/><circle cx="${xRight}" cy="${ySl}" r="5.5" fill="#ff433d" stroke="#000" stroke-width="1.5" style="pointer-events:auto; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'rr_sl')"/>`;
      }
      return;
    }

    if (item.type === 'hline') {
      svgCanvas.innerHTML += `<g style="pointer-events:${pe}; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p1')"><line x1="0" y1="${px1.y}" x2="${w}" y2="${px1.y}" stroke="transparent" stroke-width="12"/><line x1="0" y1="${px1.y}" x2="${w}" y2="${px1.y}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/><text x="6" y="${px1.y - 3}" fill="${col}" font-size="10" font-weight="bold">Rp ${fmtIDXPrice(item.p1.price)}</text></g>`;
    } else if (item.type === 'vline') {
      svgCanvas.innerHTML += `<g style="pointer-events:${pe}; cursor:ew-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p1')"><line x1="${px1.x}" y1="0" x2="${px1.x}" y2="${h}" stroke="transparent" stroke-width="12"/><line x1="${px1.x}" y1="0" x2="${px1.x}" y2="${h}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
    } else if (item.type === 'text') {
      svgCanvas.innerHTML += `<g style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')"><rect x="${px1.x - 4}" y="${px1.y - 14}" width="${item.text.length * 7.2 + 12}" height="20" rx="2" fill="#090b0f" stroke="${isSel ? '#fff' : col}"/><text x="${px1.x + 2}" y="${px1.y}" fill="${col}" font-size="11" font-weight="bold">${item.text}</text></g>`;
    } else if (item.p2) {
      const px2 = chartCoordToPixel(item.p2); if (!px2) return;
      if (item.type === 'trendline') {
        svgCanvas.innerHTML += `<g style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')"><line x1="${px1.x}" y1="${px1.y}" x2="${px2.x}" y2="${px2.y}" stroke="transparent" stroke-width="14"/><line x1="${px1.x}" y1="${px1.y}" x2="${px2.x}" y2="${px2.y}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
      } else if (item.type === 'extline') {
        const dx = px2.x - px1.x, dy = px2.y - px1.y, endX = dx >= 0 ? w : 0, endY = dx !== 0 ? px1.y + (dy / dx) * (endX - px1.x) : px2.y;
        svgCanvas.innerHTML += `<g style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')"><line x1="${px1.x}" y1="${px1.y}" x2="${endX}" y2="${endY}" stroke="transparent" stroke-width="14"/><line x1="${px1.x}" y1="${px1.y}" x2="${endX}" y2="${endY}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
      } else if (item.type === 'rect') {
        svgCanvas.innerHTML += `<g style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')"><rect x="${Math.min(px1.x, px2.x)}" y="${Math.min(px1.y, px2.y)}" width="${Math.abs(px2.x - px1.x)}" height="${Math.abs(px2.y - px1.y)}" fill="${col}22" stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
      } else if (item.type === 'fib') {
        const diff = item.p2.price - item.p1.price, xMin = Math.min(px1.x, px2.x), xMax = Math.max(px1.x, px2.x, xMin + 120);
        let fg = `<g style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')">`;
        (Array.isArray(item.levels) && item.levels.length ? item.levels : DEFAULT_FIB_LEVELS).forEach(lvl => {
          const fp = snapToIDXTick(item.p1.price + diff * lvl), fy = candleSeries.priceToCoordinate(fp);
          if (fy !== null) fg += `<line x1="${xMin}" y1="${fy}" x2="${xMax}" y2="${fy}" stroke="${col}" stroke-width="${lvl === 0.618 || lvl === 0.5 ? sw + 0.5 : 1}" ${dashAttr}/><text x="${xMin + 4}" y="${fy - 2}" fill="${col}" font-size="9.5" font-weight="bold">${lvl} (${fmtIDXPrice(fp)})</text>`;
        });
        svgCanvas.innerHTML += fg + `</g>`;
      }
      if (isSel) svgCanvas.innerHTML += `<circle cx="${px1.x}" cy="${px1.y}" r="5.5" fill="#fff" stroke="${col}" stroke-width="2" style="pointer-events:auto; cursor:grab;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p1')"/><circle cx="${px2.x}" cy="${px2.y}" r="5.5" fill="#fff" stroke="${col}" stroke-width="2" style="pointer-events:auto; cursor:grab;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p2')"/>`;
    }
  });
}
