// Compact actions share the same callbacks as menus and keyboard commands.
const proPaths = {
  launch:'M5 19 19 5M6 5h13v13',
  watch:'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  all:'M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1',
  screener:'M3 4h18l-7 9v6l-4 2v-8z',
  DES:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  FA:'M3 3v18h18M8 17v-5m5 5V6m5 11V9',
  NEWS:'M5 5h16v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9h2zM5 9v10M9 9h8m-8 4h8m-8 4h5',
  objects:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  script:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  backtest:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l4 2',
  properties:'M3 6h4m4 0h10M3 18h10m4 0h4M3 12h10m4 0h4M7 4h4v4H7zm6 6h4v4h-4zm0 6h4v4h-4z',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
  unlock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0',
  duplicate:'M8 8h12v13H8zM4 16H3V3h12v1',
  delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  close:'M6 6l12 12M6 18L18 6', text:'M4 8V4h16v4M12 4v16m-4 0h8',
  fib:'M3 5h18M3 10h14M3 14h11M3 19h18', more:'M4 12h1m6 0h1m6 0h1'
};
function decorateAction(button, key, label) {
  button.title = label;
  button.setAttribute('aria-label',label);
  button.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${proPaths[key]}"/></svg>`;
}
function iconAction(parent,key,label,run) {
  const button = action(parent,'',run);
  decorateAction(button,key,label);
  button.dataset.action = key;
  return button;
}

for(const [key,path] of Object.entries({
  gann:'M3 21L8 2M3 21L14 2M3 21L22 2M3 21L22 11M3 21L22 17',short:'M3 3h18v18H3zM3 9h18M12 11v7m-3-3 3 3 3-3',
  impulse:'M1 21L6 13l3 4 6-13 3 5 5-8',correction:'M2 4l6 13 7-9 7 13',pitchfork:'M2 22L21 3M3 13l9-9M11 21l9-9M3 13l8 8',
  fibfan:'M22 3L2 21h20M2 21l20-9',fibtime:'M2 4v16M5 4v16M9 4v16M14 4v16M22 4v16',fibchannel:'M2 12l19-9M2 17l19-9M2 22l19-9',cycles:'M3 4v16M9 4v16M15 4v16M21 4v16',
  dateRange:'M2 6v12M22 6v12M2 12h20M6 8l-4 4 4 4M18 8l4 4-4 4',priceRange:'M6 2h12M6 22h12M12 2v20M8 6l4-4 4 4M8 18l4 4 4-4',
  extension:'M3 18L9 6l5 7M12 3h10M12 7h10M12 11h10',
  channel:'M3 13L21 3M3 21l18-10M4 16l2-1m4-2 3-2m4-2 3-2',
  extended:'M2 20L22 4M6 16h2v2H6zM16 6h2v2h-2z',
  triangle:'M3 20L11 3l10 17z',ellipse:'M2 12a10 7 0 1 0 20 0 10 7 0 1 0-20 0',
  xabcd:'M2 17L6 4l6 13 5-10 5 13M2 17h10l10 3M6 4l11 3',abcd:'M3 17L8 4l7 16 6-13M3 17l12 3M8 4l13 3'})){
  proPaths[key]=path;
  const button=iconAction(document.getElementById('left-drawing-bar'),key,drawingTypes[key],()=>setDrawTool(key));
  button.id='tool-'+key;
  if(manualPatterns[key]) button.append(drawingTypes[key]);
  button.className='tool-btn';
}

const rail = document.getElementById('workspace-rail');
const railToggle = document.getElementById('rail-toggle');
function mobileRail(open) {
  rail.classList.toggle('expanded',open);
  railToggle.setAttribute('aria-expanded',String(open));
}
railToggle.onclick = () => mobileRail(!rail.classList.contains('expanded'));
function toggleRailPanel(tab) {
  if (activeScreenerTab===tab && !sidebar.classList.contains('hidden')) {
    toggleScreenerDrawer();
    return;
  }
  if (sidebar.classList.contains('hidden')) toggleScreenerDrawer();
  switchScreenerTab(tab);
}
const railItems = [
  ['watch','Watchlist'], ['all','Symbols Explorer'], ['screener','Compact Screener'],
  ['DES','Instrument overview'], ['FA','Financials preview'], ['NEWS','News preview'],
  ['objects','Object manager',toggleObjectTreeModal],
  ['script','Script',openScriptModal]
];
for (const [key,title,run] of railItems) {
  const research = document.querySelector(`#more-menu [data-research="${key}"]`);
  const button = iconAction(rail,key,title,()=>{
    mobileRail(false);
    if (run) run();
    else if (research) research.click();
    else toggleRailPanel(key);
  });
  if (!run && !research) button.setAttribute('aria-controls',sidebar.id);
}
function syncRail() {
  const visible = !sidebar.classList.contains('hidden');
  for (const button of rail.querySelectorAll('[aria-controls]')) {
    button.setAttribute('aria-expanded',String(visible && activeScreenerTab===button.dataset.action));
  }
}
new MutationObserver(syncRail).observe(sidebar,{attributes:true,attributeFilter:['class']});
rail.onkeydown = e=>{
  const buttons = [...rail.children];
  const index = buttons.indexOf(document.activeElement);
  const next = {ArrowUp:index-1,ArrowDown:index+1,Home:0,End:buttons.length-1}[e.key];
  if (typeof next==='number') {
    e.preventDefault();
    e.stopPropagation();
    buttons[(next+buttons.length)%buttons.length].focus();
  }
};
document.addEventListener('pointerdown',e=>{
  if (!rail.contains(e.target) && !railToggle.contains(e.target)) mobileRail(false);
});
document.addEventListener('keydown',e=>{if (e.key==='Escape') mobileRail(false);});

const drawingBar = document.getElementById('floating-draw-toolbar');
const widthSelect = document.getElementById('sel-obj-width');
for (let w=.5;w<=8;w+=.5) widthSelect.add(new Option(w+' px',w));
for (const [value,label] of Object.entries(strokeStyles)) {
  document.getElementById('sel-obj-dash').add(new Option(label,value));
}
iconAction(drawingBar,'text','Edit text',editSelectedObjText).id='sel-obj-edit-text';
iconAction(drawingBar,'fib','Fibonacci levels',()=>openUniversalDrawingModal('Levels')).id='sel-obj-edit-fib';
iconAction(drawingBar,'properties','Properties',()=>openUniversalDrawingModal());
const lockButton = iconAction(drawingBar,'lock','Lock',toggleDrawingLock);
function setLockButton(locked) {
  decorateAction(lockButton,locked?'lock':'unlock',locked?'Unlock':'Lock');
  lockButton.setAttribute('aria-pressed',String(!!locked));
}
lockButton.dataset.always='';
iconAction(drawingBar,'duplicate','Duplicate',duplicateSelectedDrawing).dataset.always='';
iconAction(drawingBar,'delete','Delete',deleteSelectedDrawing);
iconAction(drawingBar,'more','Object menu',e=>drawingMenu(selectedDrawId,e.clientX,e.clientY)).dataset.always='';
iconAction(drawingBar,'close','Deselect',deselectDrawing).dataset.always='';

// Choose a free band around the selected handles, including the SL on R:R boxes.
function positionDrawingBar(obj) {
  if (!obj || drawingBar.classList.contains('hidden')) return;
  const stack = drawingBar.parentElement.getBoundingClientRect();
  const plot = svgCanvas.getBoundingClientRect();
  const height = drawingBar.offsetHeight;
  const width = drawingBar.offsetWidth;
  const points = drawingAnchors(obj);
  if (obj.type==='rr') points.push({...obj.p2,price:obj.slPrice});
  const anchors = points.map(chartCoordToPixel).filter(Boolean);
  const clamp = (value,max) => Math.max(4,Math.min(value,max-4));
  const center = anchors.length ? anchors.reduce((sum,p)=>sum+p.x,0)/anchors.length : plot.width/2;
  const x = clamp(plot.left-stack.left+center-width/2,stack.width-width);
  const ys = anchors.map(p=>p.y+plot.top-stack.top);
  const candidates = [Math.min(...ys)-height-26, Math.max(...ys)+26, 6, plot.height-height-6, stack.height-height-6];
  const free = y=>ys.every(py=>py<y-14 || py>y+height+14);
  const y = candidates.filter(Number.isFinite).map(v=>clamp(v,stack.height-height)).find(free) ?? 6;
  drawingBar.style.left = x+'px';
  drawingBar.style.top = y+'px';
}
