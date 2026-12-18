// MANUAL DRAWING + UNDO/REDO STACK + OBJECT TREE
let activeDrawTool = 'cursor', defaultDrawColor = '#fb8b1e', hideAllDrawings = false, isMagnetOn = false;
let pendingPoint = null, measurePreview = null, selectedDrawId = null, dragState = null;
let drawUndoStacks = {}, drawRedoStacks = {};

const frames = ['1d','1w','1m'];
function getDrawStorageKey() { return 'gozi_draw_v2_'+currentTicker; }
function drawingArchive() {
  const saved = localStorage.getItem(getDrawStorageKey());
  if (saved) return JSON.parse(saved);
  // Non-destructive import. The original per-timeframe lists stay available for rollback.
  return frames.flatMap(tf=>{
    const legacy = JSON.parse(localStorage.getItem('gozi_bbg_draw_'+currentTicker+'_'+tf) || '[]');
    for (const obj of legacy) {
      obj.owner=tf;
      obj.frames={[tf]:true};
      for (const p of [obj.p1,obj.p2].filter(Boolean)) {
        p.time ??= fullTickerJson?.[tf]?.candles[Math.round(p.logical)]?.time;
      }
    }
    return legacy;
  });
}
function belongsHere(obj) {
  return obj.owner===activeChartTF || obj.frames?.[activeChartTF];
}
function loadDrawingsList() { return drawingArchive().filter(belongsHere); }
function saveDrawingsList(l, recordHistory = false) {
  const key = getDrawStorageKey();
  if (recordHistory) {
    if (!drawUndoStacks[key]) drawUndoStacks[key] = [];
    drawUndoStacks[key].push(JSON.stringify(drawingArchive()));
    if (drawUndoStacks[key].length > 30) drawUndoStacks[key].shift();
    drawRedoStacks[key] = [];
  }
  const untouched = drawingArchive().filter(obj=>!belongsHere(obj));
  for (const obj of l) {
    obj.owner ??= activeChartTF;
    obj.frames ??= {[activeChartTF]:true};
  }
  localStorage.setItem(key, JSON.stringify([...untouched,...l]));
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
  drawRedoStacks[key].push(JSON.stringify(drawingArchive()));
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
  drawUndoStacks[key].push(JSON.stringify(drawingArchive()));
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
    const isVis = !obj.hidden && obj.frames[activeChartTF];
    const isSel = obj.id === selectedDrawId;
    const desc = obj.type === 'text' ? obj.text : (obj.type === 'rr' ? `Entry ${fmtIDXPrice(obj.entryPrice)} / TP ${fmtIDXPrice(obj.tpPrice)}` : `Rp ${fmtIDXPrice(obj.p1?.price)}`);
    return `
    <div onclick="selectDrawing('${obj.id}'); renderObjectTree();" class="px-4 py-2.5 flex items-center justify-between cursor-pointer t-row ${isSel ? 't-row-active' : ''}">
      <div class="flex items-center space-x-2.5 min-w-0">
        <span class="w-2.5 h-2.5 rounded-xs shrink-0" style="background-color:${obj.color || '#fb8b1e'}"></span>
        <div class="min-w-0">
          <div class="font-bold uppercase text-[11px] ${isVis ? 't-text-main' : 't-text-muted line-through'}">#${idx + 1} ${obj.type}</div>
          <div class="text-[10px] t-text-muted truncate">${escapeLabel(desc)}</div>
        </div>
      </div>
      <div class="flex items-center space-x-1.5 shrink-0">
        <button onclick="event.stopPropagation(); drawingMenu('${obj.id}',event.clientX,event.clientY)">${obj.locked?'Unlock':'•••'}</button>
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
    if (!l[idx].frames[activeChartTF]) {
      l[idx].frames[activeChartTF]=true;
      l[idx].hidden=false;
    } else l[idx].hidden = !l[idx].hidden;
    if (selectedDrawId===id) deselectDrawing();
    saveDrawingsList(l, true);
    renderDrawings();
  }
}

function deleteDrawingById(id) {
  if (loadDrawingsList().find(o=>o.id===id)?.locked) return;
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
  for (const control of bar.querySelectorAll('input,select,button:not([data-always])')) control.disabled=!!obj.locked;
  delBtn.disabled=!!obj.locked;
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
function clearAllDrawings() { saveDrawingsList(loadDrawingsList().filter(o=>o.locked || !o.frames[activeChartTF]), true); deselectDrawing(); }

