// Comparison panes share MA settings. Promote a comparison to a tab for full tools.
const fourthSlot=document.getElementById('chart-slot-2').cloneNode(true);
for(const el of [fourthSlot,...fourthSlot.querySelectorAll('[id]')]) el.id=el.id.replace(/-2$/,'-3');
for(const el of [fourthSlot,...fourthSlot.querySelectorAll('[onclick]')])
  el.setAttribute('onclick',el.getAttribute('onclick').replace('Pane(2)','Pane(3)'));
fourthSlot.querySelector('span').textContent='4';
document.getElementById('chart-slot-2').after(fourthSlot);
paneStates.push({ticker:'TLKM',tf:'1d',data:null});
for(let i=1;i<=3;i++) {
  const label=document.getElementById('pane-lbl-ticker-'+i);
  iconAction(label.parentNode,'launch','Open in full chart tab',()=>newChartTab(paneStates[i].ticker,paneStates[i].tf));
}
const comparisonAction=document.getElementById('edit-comparison');
comparisonAction.onclick=()=>{
  const {ticker,tf}=paneStates[activePaneIdx];
  newChartTab(ticker,tf);
};
const chartAt=i=>i?subChartsMulti[i]?.chart:mainChart;
let linking=false;
// Candle times are sorted ISO session labels. Exact matching avoids projecting
// a later weekly/monthly close backwards onto a daily crosshair.
function candleLowerBound(bars,time) {
  let lo=0,hi=bars.length;
  while(lo<hi){
    const mid=Math.floor((lo+hi)/2);
    if(bars[mid].time<time)lo=mid+1;
    else hi=mid;
  }
  return lo;
}
function syncDates(source,range) {
  if(!range || linking || !layoutSync.daterange || currentLayoutMode==='1' || source!==activePaneIdx) return;
  linking=true;
  try {
    const logical=chartAt(source)?.timeScale().getVisibleLogicalRange();
    const sourceBars=paneBars(source);
    if(!logical || !sourceBars?.length)return;
    // The chart scale can include projected study points beyond a replay cut.
    if(range.to>sourceBars.at(-1).time)range={...range,to:sourceBars.at(-1).time};
    if(range.from>range.to)return;
    const blank=Math.max(0,logical.to-sourceBars.length+1);
    paneStates.forEach((_,i)=>{
      const bars=paneBars(i),scale=chartAt(i)?.timeScale();
      if(i===source || !scale || !bars?.length || bars[0].time>range.to || bars.at(-1).time<range.from) return;
      const first=candleLowerBound(bars,range.from);
      const end=candleLowerBound(bars,range.to);
      const last=bars[end]?.time===range.to?end:end-1;
      if(last<first)return;
      // Preserve trailing room only on a shared endpoint. Do not reveal
      // later observations when a pane is in replay or has an older cutoff.
      const to=last+(last===bars.length-1 && bars[last].time===range.to?blank:0);
      scale.setVisibleLogicalRange({from:Math.min(first,to-1),to});
    });
  } finally {linking=false;}
}
function syncPointer(source,time) {
  if(linking || !layoutSync.crosshair || currentLayoutMode==='1') return;
  if(time && source>=0){
    const bars=paneBars(source);
    if(!bars?.length || bars[candleLowerBound(bars,time)]?.time!==time)time=null;
  }
  linking=true;
  try {
    paneStates.forEach((_,i)=>{
      const chart=chartAt(i);
      if(i===source || !chart) return;
      const bars=paneBars(i);
      const bar=time && bars?.length?bars[candleLowerBound(bars,time)]:null;
      if(bar && bar.time===time) chart.setCrosshairPosition(bar.close,time,i?subChartsMulti[i].cSeries:candleSeries);
      else chart.clearCrosshairPosition();
    });
  } finally {linking=false;}
}
const layoutButton=document.getElementById('layouts');
const presets=[
  {name:'Charting',mode:'1',tab:'all',tools:true},
  {name:'Research',mode:'1',tab:'screener',tools:false,width:520},
  {name:'Multi-chart',mode:'2v',tools:true},
  {name:'Focus',mode:'1',tools:false}
];
const layouts=preferences.read('layouts2')||[];
function identifyLayout(name) {
  preferences.write('layoutName',name);
  layoutButton.textContent='Workspace · '+name;
  document.getElementById('workspace-label').textContent=name;
  document.getElementById('btn-layout-menu').title=layoutButton.textContent;
}
identifyLayout(preferences.read('layoutName')||'Charting');
function captureLayout(name) {
  return {name,mode:currentLayoutMode,tools:preferences.read('tools')!==false,
    tab:sidebar.classList.contains('hidden')?null:activeScreenerTab,width:sidebar.clientWidth,
    panes:paneStates.map(({ticker,tf})=>({ticker,tf})),sync:{...layoutSync},
    sizes:[...document.querySelectorAll('.pane-resizer')].map(g=>preferences.read(g.dataset.target))};
}
async function applyLayout(item) {
  if(item.name==='Focus') window.goziShell?.mode('hidden');
  identifyLayout(item.name);
  if(item.sync) Object.assign(layoutSync,item.sync);
  persistComparison();
  for(const [key,val] of Object.entries(layoutSync)) document.getElementById('sync-'+key).checked=val;
  if(item.panes) {
    item.panes.slice(1).forEach((pane,i)=>Object.assign(paneStates[i+1],pane));
    await loadHTFChart(item.panes[0].ticker,item.panes[0].tf,0);
  }
  document.querySelectorAll('.pane-resizer').forEach((g,i)=>{
    const h=item.sizes?.[i]||112;
    document.getElementById(g.dataset.target).style.height=h+'px';
    preferences.write(g.dataset.target,h);
  });
  toggleTools(item.tools);
  setChartLayout(innerWidth<768?'1':item.mode);
  if(item.tab) switchScreenerTab(item.tab);
  if(innerWidth>=768) {
    sidebar.style.width=item.width?Math.min(innerWidth*.65,item.width)+'px':'';
    preferences.write('width',item.width||null);
    if(item.tab)preferences.write('width-'+item.tab,item.width||null);
    if(Boolean(item.tab)===sidebar.classList.contains('hidden')) toggleScreenerDrawer();
  }
  resizeWorkspace();
  showToast('Workspace · '+item.name);
}
function namedAction(label,value,save) {
  const draft={name:value};
  editor('name-editor',label,{Name:body=>fields(body,draft,[['name','Name','text',{required:true,maxLength:32,pattern:'.*\\S.*'}]])},
    ()=>{save(draft.name.trim());showToast('Saved · '+draft.name.trim());});
}
layoutButton.onclick=()=>{
  document.getElementById('layout-popover').classList.add('hidden');
  const {dialog}=actionManager('layout-editor','Workspaces',{Layouts:body=>{
    const save=()=>{preferences.write('layouts2',layouts);dialog.remove();};
    for(const item of [...presets,...layouts]) {
      const row=element(body,'div'); row.className='mini-row';
      action(row,item.name,()=>{dialog.remove();applyLayout(item);});
      if(layouts.includes(item)) {
        action(row,'Save',()=>{Object.assign(item,captureLayout(item.name));save();identifyLayout(item.name);});
        action(row,'Rename',()=>namedAction('Rename',item.name,name=>{
          if(preferences.read('layoutName')===item.name) identifyLayout(name);
          item.name=name;save();
        }));
        action(row,'Delete',()=>{layouts.splice(layouts.indexOf(item),1);save();});
      }
      action(row,'Duplicate',()=>namedAction('Duplicate',item.name+' copy',name=>{
        layouts.push({...structuredClone(item),name});save();
      }));
    }
    action(body,'Save current layout',()=>namedAction('Save layout','',name=>{
      layouts.push(captureLayout(name));save();identifyLayout(name);
    }));
    action(body,'Restore defaults',()=>{dialog.remove();restoreWorkspace();identifyLayout('Charting');});
  }});
};
const lists=preferences.read('watchlists2')||{index:0,items:[{name:'Favorites',symbols:[...pinnedTickers]}]};
const listBar=document.getElementById('lists');
function saveLists() {
  lists.items[lists.index].symbols=pinnedTickers;
  preferences.write('watchlists2',lists);
  if(window.goziShell)ResearchDesk.watchChanged();
}
function chooseList(index) {
  lists.index=index;
  pinnedTickers=lists.items[index].symbols;
  saveLists();
  listBar.replaceChildren();
  const select=element(listBar,'select');
  select.ariaLabel='Watchlist';
  lists.items.forEach(({name},i)=>select.add(new Option(name,i,false,i===index)));
  select.onchange=()=>chooseList(select.selectedIndex);
  for(const label of ['New','Rename','Duplicate']) action(listBar,label,()=>{
    namedAction(label+' watchlist',label==='New'?'':select.selectedOptions[0].text,name=>{
      if(label==='Rename') {lists.items[index].name=name;chooseList(index);}
      else chooseList(lists.items.push({name,symbols:label==='New'?[]:[...pinnedTickers]})-1);
    });
  });
  if(lists.items.length>1) action(listBar,'Delete',()=>{
    if(confirm('Delete watchlist?')) {lists.items.splice(index,1);chooseList(0);}
  });
  if(screenerData) {tablePage=0;renderStockList();}
}
chooseList(lists.index);
const stockRows=document.getElementById('stock-list');
function enableListDrag() {
  if(tableState.sort || activeScreenerTab!=='watch' || document.getElementById('all-sort').value!=='CUSTOM') return;
  [...stockRows.children].forEach((row,i)=>{
    row.draggable=true;
    row.ondragstart=e=>e.dataTransfer.setData('gozi-symbol',renderedTickersList[tablePage*pageSize+i]);
    row.ondragover=e=>e.preventDefault();
    row.ondrop=e=>{
      const from=pinnedTickers.indexOf(e.dataTransfer.getData('gozi-symbol'));
      if(from<0) return;
      moveItem(pinnedTickers,from,pinnedTickers.indexOf(renderedTickersList[tablePage*pageSize+i]));
      saveLists();renderStockList();
    };
  });
}
new MutationObserver(enableListDrag).observe(stockRows,{childList:true});

function persistComparison() {
  preferences.write('comparison2',{
    sync:layoutSync,
    panes:paneStates.slice(1).map(({ticker,tf})=>({ticker,tf}))
  });
}
function restoreComparison() {
  const saved=preferences.read('comparison2');
  if(!saved) return;
  Object.assign(layoutSync,saved.sync);
  for(const [key,val] of Object.entries(layoutSync)) document.getElementById('sync-'+key).checked=val;
  saved.panes.forEach((pane,i)=>Object.assign(paneStates[i+1],pane));
}
