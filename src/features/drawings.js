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

  const layers={autoHarmonic:'',autoFibo:'',autoPattern:'',divLines:''};
  for(const key of Object.keys(levelCatalog))layers[key]=paintLevels(key,w);
  if (isIndShown('autoHarmonic')) layers.autoHarmonic=harmonicOverlay();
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
      layers.autoFibo += `<line x1="${xStart}" y1="${y}" x2="${xEnd}" y2="${y}" stroke="${col}" stroke-width="${isGolden ? 1.4 : 1}" stroke-dasharray="${isGolden ? '' : '4 3'}" stroke-opacity="0.85"/><text x="${xStart + 4}" y="${y - 2.5}" fill="${col}" font-size="9" font-weight="700">FIB ${lvl} (${fmtIDXPrice(snappedP)})</text>`;
    });
  }

  const patterns = (indConfig.autoPattern.legacy ? currentChartData.auto_patterns : null) || [];
  if(isIndShown('autoPattern') && !indConfig.autoPattern.legacy) layers.autoPattern=shapeOverlay();
  if (isIndShown('autoPattern') && !layers.autoPattern && patterns.length > 0 && !isReplayActive) {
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
          layers.autoPattern += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.8" stroke-dasharray="${prim.dash || ''}"/>`;
        } else if ((prim.type === 'polyline' || prim.type === 'polygon') && Array.isArray(prim.points)) {
          const pts = prim.points.map(pt => {
            const ii = timeToLogicalIdx(pt.time);
            if (ii === null) return null;
            const xx = mainChart.timeScale().logicalToCoordinate(ii), yy = candleSeries.priceToCoordinate(pt.price);
            return (xx !== null && yy !== null) ? `${xx},${yy}` : null;
          }).filter(Boolean);
          if (pts.length >= 2) {
            layers.autoPattern += prim.type === 'polyline'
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
        layers.divLines += `<line x1="${mx1}" y1="${my1 + yOff}" x2="${mx2}" y2="${my2 + yOff}" stroke="${col}" stroke-width="2" stroke-dasharray="${dash}"/><circle cx="${mx1}" cy="${my1 + yOff}" r="3.5" fill="${col}"/><circle cx="${mx2}" cy="${my2 + yOff}" r="3.5" fill="${col}"/>`;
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
  autoSvg.innerHTML=activeLayers().reverse().map(key=>layers[key]||'').join('');
  arrangeSignalLabels(autoSvg);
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

  refreshStyle();
  recomputeIndicators();
}

function resetAppearance() {
  selectAppearancePreset('Bloomberg Mint/Red');
}

function renderDrawings() {
  if (!svgCanvas || !mainChart || !candleSeries) return;
  svgCanvas.innerHTML = ''; if (hideAllDrawings) return;
  const list = dragState?.list ?? loadDrawingsList(), w = svgCanvas.clientWidth, h = svgCanvas.clientHeight, pe = activeDrawTool === 'cursor' ? 'auto' : 'none';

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
    if (pointTools[item.type] || item.hidden || (item.frames && !item.frames[activeChartTF])) return;
    const isSel = item.id === selectedDrawId, col = item.color || '#fb8b1e', sw = item.width || 1.5, dashAttr = item.dash ? `stroke-dasharray="${item.dash}"` : '';
    const px1 = item.type==='hline'
      ? {x:8,y:candleSeries.priceToCoordinate(item.p1.price)}
      : chartCoordToPixel(item.p1);
    if (!px1 || px1.y===null) return;

    if (item.type === 'rr') {
      const px2 = chartCoordToPixel(item.p2);
      const yEntry = candleSeries.priceToCoordinate(item.entryPrice), yTp = candleSeries.priceToCoordinate(item.tpPrice), ySl = candleSeries.priceToCoordinate(item.slPrice);
      if (yEntry === null || yTp === null || ySl === null) return;
      const xLeft = px1.x, xRight = px2 ? Math.max(px1.x + 1, px2.x) : px1.x + 125, boxW = xRight - xLeft;
      const tpH = Math.max(2, Math.abs(yEntry-yTp)), slH = Math.max(2, Math.abs(ySl-yEntry));
      const short=item.side==='short', tpLabel=Math.max(4,yTp+(short?2:-17)), slLabel=Math.max(4,ySl+(short?-17:2));
      const riskPerShare = Math.abs(item.entryPrice-item.slPrice), rewardPerShare = Math.abs(item.tpPrice-item.entryPrice);
      if(!riskPerShare || item.entryPrice<=0)return;
      const rrRatio = (rewardPerShare / riskPerShare).toFixed(2), shares = tradeLotSize * 100;
      svgCanvas.innerHTML += `
        <g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')">
          <rect x="${xLeft}" y="${Math.min(yTp,yEntry)}" width="${boxW}" height="${tpH}" fill="rgba(74, 246, 195, 0.16)" stroke="#4af6c3" stroke-width="1"/>
          <rect x="${xLeft}" y="${Math.min(ySl,yEntry)}" width="${boxW}" height="${slH}" fill="rgba(255, 67, 61, 0.16)" stroke="#ff433d" stroke-width="1"/>
          <line x1="${xLeft}" y1="${yEntry}" x2="${xRight}" y2="${yEntry}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/>
          <rect x="${xLeft}" y="${tpLabel}" width="${Math.max(boxW, 200)}" height="16" rx="2" fill="#062b21" stroke="#4af6c3" stroke-width="0.8"/>
          <text x="${xLeft + 5}" y="${tpLabel+12}" fill="#4af6c3" font-size="9.5" font-weight="700">TP: ${fmtIDXPrice(item.tpPrice)} (+${((rewardPerShare/item.entryPrice)*100).toFixed(1)}% | +${formatRupiahCompact(rewardPerShare * shares)})</text>
          <rect x="${xLeft}" y="${yEntry - 8}" width="${Math.max(boxW, 185)}" height="16" rx="2" fill="#10141c" stroke="#94a3b8" stroke-width="0.8"/>
          <text x="${xLeft + 5}" y="${yEntry + 3.5}" fill="#f0f4f8" font-size="9.5" font-weight="700">${short?'SHORT':'LONG'}: ${fmtIDXPrice(item.entryPrice)} | R:R 1:${rrRatio} (${tradeLotSize} Lot)</text>
          <rect x="${xLeft}" y="${slLabel}" width="${Math.max(boxW, 200)}" height="16" rx="2" fill="#2b0909" stroke="#ff433d" stroke-width="0.8"/>
          <text x="${xLeft + 5}" y="${slLabel+12}" fill="#ff433d" font-size="9.5" font-weight="700">SL: ${fmtIDXPrice(item.slPrice)} (-${((riskPerShare/item.entryPrice)*100).toFixed(1)}% | -${formatRupiahCompact(riskPerShare * shares)})</text>
        </g>`;
      if (isSel && !item.locked) {
        svgCanvas.innerHTML += `<circle cx="${xRight}" cy="${yTp}" r="5.5" fill="#4af6c3" stroke="#000" stroke-width="1.5" style="pointer-events:auto; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'rr_tp')"/><circle cx="${xLeft}" cy="${yEntry}" r="5.5" fill="#f0f4f8" stroke="#000" stroke-width="1.5" style="pointer-events:auto; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'rr_entry')"/><circle cx="${xRight}" cy="${ySl}" r="5.5" fill="#ff433d" stroke="#000" stroke-width="1.5" style="pointer-events:auto; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'rr_sl')"/>`;
      }
      return;
    }

    if (item.type === 'hline') {
      svgCanvas.innerHTML += `<g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:ns-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p1')"><line x1="0" y1="${px1.y}" x2="${w}" y2="${px1.y}" stroke="transparent" stroke-width="12"/><line x1="0" y1="${px1.y}" x2="${w}" y2="${px1.y}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/><text x="6" y="${px1.y - 3}" fill="${col}" font-size="10" font-weight="bold">Rp ${fmtIDXPrice(item.p1.price)}</text></g>`;
    } else if (item.type === 'vline') {
      svgCanvas.innerHTML += `<g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:ew-resize;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p1')"><line x1="${px1.x}" y1="0" x2="${px1.x}" y2="${h}" stroke="transparent" stroke-width="12"/><line x1="${px1.x}" y1="0" x2="${px1.x}" y2="${h}" stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
    } else if (item.type === 'text') {
      svgCanvas.innerHTML += `<g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')"><rect x="${px1.x - 4}" y="${px1.y - 14}" width="${item.text.length * 7.2 + 12}" height="20" rx="2" fill="#090b0f" stroke="${isSel ? '#fff' : col}" stroke-width="${sw}" ${dashAttr}/><text x="${px1.x + 2}" y="${px1.y}" fill="${col}" font-size="11" font-weight="bold">${escapeLabel(item.text)}</text></g>`;
    } else if (item.p2) {
      const px2 = chartCoordToPixel(item.p2); if (!px2) return;
      if (['trendline','extline','extended'].includes(item.type)) {
        const [a,b] = lineEnds(px1,px2,w,item.extendLeft ?? (item.type==='extline' && px2.x<px1.x),
          item.extendRight ?? (item.type==='extline' && px2.x>=px1.x));
        const coords = `x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"`;
        svgCanvas.innerHTML += `<g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')">
          <line ${coords} stroke="transparent" stroke-width="14"/>
          <line ${coords} stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
      } else if (item.type === 'rect') {
        svgCanvas.innerHTML += `<g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')"><rect x="${item.extendLeft?0:Math.min(px1.x, px2.x)}" y="${Math.min(px1.y, px2.y)}" width="${(item.extendRight?w:Math.max(px1.x,px2.x))-(item.extendLeft?0:Math.min(px1.x,px2.x))}" height="${Math.abs(px2.y - px1.y)}" fill="${col}22" stroke="${col}" stroke-width="${sw}" ${dashAttr}/></g>`;
      } else if (item.type === 'fib') {
        svgCanvas.innerHTML += `<g data-object="${item.id}" class="${isSel?'chosen':''}" style="pointer-events:${pe}; cursor:move;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'move')">
          ${fibMarkup(item,px1,px2,w)}</g>`;
      }
      if (isSel && !item.locked) svgCanvas.innerHTML += `<circle cx="${px1.x}" cy="${px1.y}" r="5.5" fill="#fff" stroke="${col}" stroke-width="2" style="pointer-events:auto; cursor:grab;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p1')"/><circle cx="${px2.x}" cy="${px2.y}" r="5.5" fill="#fff" stroke="${col}" stroke-width="2" style="pointer-events:auto; cursor:grab;" onpointerdown="handleObjPointerDown(event, '${item.id}', 'p2')"/>`;
    }
  });
  for(const item of list) {
    if(pointTools[item.type] && !item.hidden && (!item.frames||item.frames[activeChartTF]))
      paintPointTool(item,drawingAnchors(item));
  }
  if(pointTools[activeDrawTool] && Array.isArray(pendingPoint))
    paintPointTool({type:activeDrawTool,color:defaultDrawColor},pendingPoint,true);
  const objects = new Map(list.map(obj=>[obj.id,obj]));
  positionDrawingBar(objects.get(selectedDrawId));
  for (const group of svgCanvas.querySelectorAll('[data-object]')) {
    const obj = objects.get(group.dataset.object);
    group.style.opacity = (obj.opacity ?? 100)/100;
    if (obj.locked) group.style.cursor = 'default';
    if (obj.showLabel===false && ['hline','rr'].includes(obj.type)) {
      group.querySelectorAll('text,rect[rx]').forEach(n=>n.remove());
    }
    if (obj.showLabel!==false && obj.label) {
      const pt=obj.type==='hline' ? {x:72,y:candleSeries.priceToCoordinate(obj.p1.price)} : chartCoordToPixel(obj.p1);
      const text=document.createElementNS(svgCanvas.namespaceURI,'text');
      text.setAttribute('x',pt.x+6);
      text.setAttribute('y',pt.y-10);
      text.setAttribute('fill',obj.color);
      text.setAttribute('font-size',12);
      text.textContent=obj.label;
      group.append(text);
    }
  }
}

// Resolve only automatic labels. Preserve marker arrows, anchors and hit targets.
function arrangeSignalLabels(svg){
  const placed=[],width=svg.clientWidth-8,height=svg.clientHeight;
  if(width<=0||!height)return;
  const occupied=(x,y,w)=>placed.some(r=>x<r.x+r.w+5&&x+w+5>r.x&&Math.abs(y-r.y)<16);
  for(const t of svg.querySelectorAll('text[data-level],text:not([data-pattern])')){
    const w=t.textContent.length*7;
    const offset=({'end':1,'middle':.5})[t.getAttribute('text-anchor')]||0;
    placed.push({x:+t.getAttribute('x')-offset*w,y:+t.getAttribute('y'),w});
  }
  function fit(t,x,y){
    const w=t.textContent.length*7;
    if(w>width||x<0||x>width||y<0||y>height)return false;
    x=Math.max(1,Math.min(width-w,x-w/2));
    for(const step of [0,-18,18,-36,36]){
      const top=y+step;
      if(top<13||top>height-6||occupied(x,top,w))continue;
      placed.push({x,y:top,w});
      t.setAttribute('x',x);t.setAttribute('y',top);t.setAttribute('text-anchor','start');
      return true;
    }
    return false;
  }
  for(const t of svg.querySelectorAll('text[data-pattern]')){
    if(!fit(t,+t.getAttribute('x'),+t.getAttribute('y')))t.setAttribute('visibility','hidden');
  }
  if(!isIndShown('crt'))return;
  for(const m of (currentChartData.crt?.markers||[]).slice(-60).reverse()){
    const x=mainChart.timeScale().timeToCoordinate(m.time);
    if(x==null||x<0||x>width)continue;
    const bar=currentChartData.candles[timeToLogicalIdx(m.time)];
    if(!bar)continue;
    const below=m.position==='belowBar',y=candleSeries.priceToCoordinate(below?bar.low:bar.high);
    const t=document.createElementNS(svg.namespaceURI,'text');
    t.textContent=m.text;
    if(y==null||!fit(t,x,y+(below?29:-22)))continue;
    t.dataset.crt=m.time;
    t.setAttribute('fill',m.text.includes('POTENTIAL')?appearance.crtPot:below?appearance.crtConf:'#ff433d');
    t.setAttribute('font-size','11');t.setAttribute('stroke','var(--bg-panel)');
    t.setAttribute('paint-order','stroke');t.setAttribute('stroke-width','3');svg.append(t);
  }
}
