function pixelToChartCoord(x, y, applyTickSnap = false) {
  if (!currentChartData?.candles?.length || !mainChart || !candleSeries) return null;
  const logical = mainChart.timeScale().coordinateToLogical(x);
  const rawPrice = candleSeries.coordinateToPrice(y);
  if (logical === null || rawPrice === null) return null;
  const exactLogical = Math.round(logical);
  const barIdx = Math.round(logical);
  let finalPrice = Number(rawPrice.toFixed(+chartStyle.precision));
  if (isMagnetOn && barIdx >= 0 && barIdx < currentChartData.candles.length) {
    const c = currentChartData.candles[barIdx];
    finalPrice = Math.round([c.open, c.high, c.low, c.close].reduce((p, cur) => Math.abs(cur - rawPrice) < Math.abs(p - rawPrice) ? cur : p));
  } else if (applyTickSnap) finalPrice = snapToIDXTick(rawPrice);
  const timeVal = (barIdx >= 0 && barIdx < currentChartData.candles.length) ? currentChartData.candles[barIdx].time : null;
  return { logical: exactLogical, time: timeVal, price: finalPrice };
}

function chartCoordToPixel(pt) {
  if (!currentChartData?.candles?.length || !pt || !mainChart || !candleSeries) return null;
  const targetLogical = resolveIndex(pt);
  if (targetLogical === undefined || targetLogical === null) return null;
  const x = mainChart.timeScale().logicalToCoordinate(targetLogical);
  const y = candleSeries.priceToCoordinate(pt.price);
  return (x === null || y === null) ? null : { x, y };
}

const svgCanvas = document.getElementById('drawing-svg');
const menu = element(document.body,'div');
menu.className = 'draw-menu';
menu.hidden = true;
function duplicateSelectedDrawing() {
  const list = loadDrawingsList();
  const obj = list.find(o=>o.id===selectedDrawId);
  if (!obj) return;
  const copy = structuredClone(obj);
  copy.id = 'obj_'+Date.now();
  copy.locked = false;
  const tick = getIDXTickSize(copy.p1.price);
  for (const p of drawingAnchors(copy)) {
    Object.assign(p,pointAt((resolveIndex(p) ?? p.logical)+2,p.price+tick));
  }
  if (obj.type==='rr') for (const key of ['entryPrice','tpPrice','slPrice']) copy[key]+=tick;
  saveDrawingsList([...list,copy],true);
  selectDrawing(copy.id);
}
function toggleDrawingLock() {
  const obj = loadDrawingsList().find(o=>o.id===selectedDrawId);
  if (!obj) return;
  updateSelectedObjProp('locked', !obj.locked);
  selectDrawing(obj.id);
}
function drawingMenu(id,x,y) {
  selectDrawing(id);
  const list = loadDrawingsList();
  const obj = list.find(o=>o.id===id);
  if (!obj) return;
  menu.replaceChildren();
  function choice(title, fn, disabled=false) {
    action(menu,title,()=>{menu.hidden=true;fn();}).disabled = disabled;
  }
  choice('Properties',openUniversalDrawingModal,obj.locked);
  choice('Templates & defaults',drawingStyles,obj.locked);
  choice('Name & group',()=>editObject(id),obj.locked);
  choice('Duplicate', duplicateSelectedDrawing);
  choice(obj.locked?'Unlock':'Lock', toggleDrawingLock);
  choice(obj.hidden?'Show':'Hide',()=>toggleSingleDrawingVisibility(id));
  choice('Delete',()=>deleteDrawingById(id),obj.locked);
  menu.hidden = false;
  menu.style.left = Math.max(0,Math.min(innerWidth-menu.offsetWidth,x))+'px';
  menu.style.top = Math.max(0,Math.min(innerHeight-menu.offsetHeight,y))+'px';
}
window.addEventListener('pointerdown',e=>{if (!menu.contains(e.target)) menu.hidden=true;},true);
window.addEventListener('keydown',e=>{if (e.key==='Escape') menu.hidden=true;});
svgCanvas.addEventListener('contextmenu',e=>{
  e.preventDefault();
  const id = e.target.closest('[data-object]')?.dataset.object || selectedDrawId;
  if (id) drawingMenu(id,e.clientX,e.clientY);
});
function resolveIndex(point) {
  const bars = currentChartData.candles;
  if (!point.time) return point.logical;
  const index = bars.findIndex(c=>c.time>=point.time);
  if (index < 0 || (index===0 && bars[0].time>point.time && activeChartTF==='1d')) return null;
  // Weekly/monthly bars are stamped at period end. On a daily chart,
  // weekend period ends belong to the last preceding session.
  return activeChartTF==='1d' && bars[index].time!==point.time ? index-1 : index;
}
function pointAt(logical,price) {
  const index = Math.round(logical);
  return {logical:index,time:currentChartData.candles[index]?.time ?? null,price};
}
let lastPress;
function handleObjPointerDown(e,id,mode) {
  e.stopPropagation();
  if (activeDrawTool!=='cursor' || e.button!==0) return;
  const list = loadDrawingsList();
  const obj = list.find(o=>o.id===id);
  if (!obj) return;
  selectDrawing(id);
  if (obj.locked) return;
  // Selecting an SVG replaces its nodes, so native dblclick can lose its target.
  if (lastPress?.id===id && e.timeStamp-lastPress.time<400 &&
      Math.hypot(e.clientX-lastPress.x,e.clientY-lastPress.y)<6) {
    lastPress=null;
    openUniversalDrawingModal();
    return;
  }
  lastPress={id,time:e.timeStamp,x:e.clientX,y:e.clientY};
  dragState={mode,list,obj,original:structuredClone(obj),key:getDrawStorageKey(),
    x:e.clientX,y:e.clientY,pointer:e.pointerId};
  svgCanvas.setPointerCapture(e.pointerId);
}
window.addEventListener('pointermove',e=>{
  if (!dragState && !(activeDrawTool==='measure' && pendingPoint)) return;
  const rect=svgCanvas.getBoundingClientRect();
  const x=e.clientX-rect.left, y=e.clientY-rect.top;
  if (activeDrawTool==='measure') {
    const p2=pixelToChartCoord(x,y);
    if (p2) {measurePreview={p1:pendingPoint,p2};renderDrawings();}
    return;
  }
  const d=dragState;
  if (d.pointer!==e.pointerId || d.key!==getDrawStorageKey()) return;
  const dx=e.clientX-d.x, dy=e.clientY-d.y;
  if (!d.moved && Math.hypot(dx,dy)<3) return;
  lastPress=null;
  const {obj,original,mode}=d;
  const rr=obj.type==='rr';
  const p=pixelToChartCoord(x,y,rr || obj.type==='hline');
  if (!p) return;
  d.moved=true;
  if (mode==='move') {
    const first=chartCoordToPixel(original.p1);
    if (!first) return;
    const target=pixelToChartCoord(first.x+dx,first.y+dy,rr);
    if (!target) return;
    const delta=Math.round(target.logical-resolveIndex(original.p1));
    const change=target.price-original.p1.price;
    if(rr && Math.min(original.tpPrice,original.slPrice)+change<=0)return;
    for (const key of anchorKeys) {
      const anchor=original[key];
      if (anchor) obj[key]=pointAt(resolveIndex(anchor)+delta,anchor.price+change);
    }
    if (rr) for (const key of ['entryPrice','tpPrice','slPrice']) obj[key]=original[key]+change;
  } else if (rr) {
    const tick=getIDXTickSize(obj.entryPrice), side=obj.side==='short'?-1:1;
    if(p.price<=0)return;
    if (mode==='rr_entry') {
      if (Math.abs(obj.tpPrice-obj.slPrice)<2*tick) return;
      obj.entryPrice=side*Math.min(side*obj.tpPrice-tick,Math.max(side*obj.slPrice+tick,side*p.price));
      obj.p1=pointAt(Math.min(p.logical,resolveIndex(obj.p2)-1),obj.entryPrice);
    } else {
      if (mode==='rr_tp') obj.tpPrice=side*Math.max(side*obj.entryPrice+tick,side*p.price);
      else obj.slPrice=side*Math.min(side*obj.entryPrice-tick,side*p.price);
      obj.p2=pointAt(Math.max(p.logical,resolveIndex(obj.p1)+1),obj.tpPrice);
    }
  } else {
    if (e.shiftKey && ['trendline','extline','extended'].includes(obj.type)) p.price=obj[mode==='p1'?'p2':'p1'].price;
    obj[mode]=p;
  }
  renderDrawings();
});
function finishDrag(e) {
  const d=dragState;
  if (!d || e.pointerId!==d.pointer) return;
  dragState=null;
  if (d.moved && e.type==='pointerup' && d.key===getDrawStorageKey()) saveDrawingsList(d.list,true);
  renderDrawings();
}
window.addEventListener('pointerup',finishDrag);
window.addEventListener('pointercancel',finishDrag);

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
  const rect = svgCanvas.getBoundingClientRect(), useTickSnap = ['hline', 'rr','short'].includes(activeDrawTool);
  const pt = pixelToChartCoord(e.clientX - rect.left, e.clientY - rect.top, useTickSnap);
  if (!pt) return;
  if (activeDrawTool === 'measure') { if (!pendingPoint) pendingPoint = pt; else { pendingPoint = null; measurePreview = null; setDrawTool('cursor'); } return; }
  const list = loadDrawingsList(), newId = 'obj_' + Date.now();
  if (pointTools[activeDrawTool]) return addToolAnchor(pt,list,newId);
  if (activeDrawTool === 'hline' || activeDrawTool === 'vline') { list.push({ id: newId, type: activeDrawTool, p1: pt, color: defaultDrawColor, width: 1.5, dash: '5 3' }); createDrawing(list); setDrawTool('cursor'); selectDrawing(newId); return; }
  if (activeDrawTool === 'text') { const txt = prompt('Catatan analisis:'); if (txt && txt.trim()) { list.push({ id: newId, type: 'text', p1: pt, text: txt.trim(), color: defaultDrawColor, width: 1.5, dash: '' }); createDrawing(list); setDrawTool('cursor'); selectDrawing(newId); } else setDrawTool('cursor'); return; }
  if (!pendingPoint) { pendingPoint = pt; }
  else {
    if (e.shiftKey && ['trendline', 'extline', 'extended'].includes(activeDrawTool)) pt.price = pendingPoint.price;
    if (['rr','short'].includes(activeDrawTool)) {
      const side=activeDrawTool==='short'?-1:1;
      const entryP = snapToIDXTick(pendingPoint.price), tick = getIDXTickSize(entryP), clickedP = snapToIDXTick(pt.price);
      let initSl = side*(clickedP-entryP)<0 ? clickedP : snapToIDXTick(entryP * (1-.04*side));
      if (side*(initSl-entryP)>=0) initSl = entryP - side*tick * 2;
      const initTp = side*(clickedP-entryP)>0 ? clickedP : snapToIDXTick(entryP + side*Math.max(tick * 2, Math.abs(entryP - initSl)) * 2.5);
      if(Math.min(initSl,initTp,entryP)<=0){pendingPoint=null;showToast('Select positive price levels');return;}
      list.push({ id: newId, type: 'rr', side:side===1?'long':'short', p1: pointAt(Math.min(pendingPoint.logical, pt.logical),entryP), p2: pointAt(Math.max(pendingPoint.logical + 6, pt.logical),initTp), entryPrice: entryP, tpPrice: initTp, slPrice: initSl, color: '#fb8b1e', width: 1.5, dash: '' });
    } else list.push({ id: newId, type: activeDrawTool, p1: pendingPoint, p2: pt, color: defaultDrawColor, width: 1.5, dash: activeDrawTool === 'fib' ? '4 3' : '' });
    if (activeDrawTool==='extended') Object.assign(list.at(-1),{extendLeft:true,extendRight:true});
    if (activeDrawTool==='fib') Object.assign(list.at(-1), preferences.read('fibDefault') || {levels:legacyRatios});
    pendingPoint = null; createDrawing(list); setDrawTool('cursor'); selectDrawing(newId);
  }
});

