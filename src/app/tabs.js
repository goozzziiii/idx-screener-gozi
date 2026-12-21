// Only the selected tab owns the live chart. Drawings keep their symbol archive.
const tabList = document.getElementById('chart-tabs');
const session = preferences.read('tabs2') || {active:0,tabs:[{ticker:'BBCA',tf:'1d'}]};
const activeTab = ()=>session.tabs[session.active];
let switching=false;
function snapshotTab() {
  if (!currentChartData || switching || isReplayActive || currentTicker!==activeTab().ticker) return;
  Object.assign(activeTab(),structuredClone({range:mainChart.timeScale().getVisibleLogicalRange(),
    indConfig,appearance,style:chartStyle,theme:isDark}));
  preferences.write('tabs2',session);
}
window.addEventListener('pagehide',snapshotTab);
function updateTab(ticker,tf) {
  const tab=activeTab();
  if(tab.ticker!==ticker || tab.tf!==tf) delete tab.range;
  Object.assign(tab,{ticker,tf});
  renderTabs();
}
async function restoreTab() {
  const tab=activeTab();
  if (['personal','demo'].includes(screenerData?.metadata?.scope) && !market.getSnapshot(tab.ticker)) {
    delete tab.range;
    tab.ticker = Object.keys(screenerData['1d'].all_data).find(s=>s!=='IHSG');
    tab.tf = '1d';
  }
  switching=true;
  try {
    setActivePane(0);
    if(innerWidth<768) mobileSwitchView('chart');
    if(tab.indConfig) {
      indConfig=structuredClone(tab.indConfig);
      if(tab.theme===isDark) {
        chartStyle={...tab.style};
        appearance={...tab.appearance};
      }
      syncAllIndicatorStates();
    }
    if(!await loadHTFChart(tab.ticker,tab.tf,0)) {
      if(!currentChartData) await loadHTFChart('BBCA','1d',0);
      else updateTab(currentTicker,activeChartTF);
    }
    await new Promise(requestAnimationFrame);
    renderTabs();
  } finally { switching=false; }
}
async function activateTab(index) {
  if(switching) return;
  if(isReplayActive) exitReplayMode();
  snapshotTab();
  session.active=index;
  await restoreTab();
}
function newChartTab(ticker=currentTicker,tf=activeChartTF,source=null) {
  if (['screener','symbols','watchlist'].includes(window.goziShell?.route)) goziShell.navigate('chart');
  if(switching) return;
  snapshotTab();
  session.tabs.push(source?structuredClone(source):{ticker,tf});
  return activateTab(session.tabs.length-1);
}
function moveItem(items,from,to) {
  items.splice(to,0,items.splice(from,1)[0]);
}
function moveTab(from,to) {
  const current=activeTab();
  moveItem(session.tabs,from,to);
  session.active=session.tabs.indexOf(current);
  renderTabs();
}
function closeTab(index) {
  if(session.tabs.length===1 || switching) return;
  if(isReplayActive && index===session.active) exitReplayMode();
  const current=activeTab();
  session.tabs.splice(index,1);
  session.active=session.tabs.indexOf(current);
  if(session.active<0) {
    session.active=Math.min(index,session.tabs.length-1);
    restoreTab();
  } else renderTabs();
}
function tabOptions(index) {
  const tab=session.tabs[index],draft={name:tab.name||''};
  const {dialog,tools}=editor('tab-editor',tab.ticker+' · '+tab.tf,{
    Tab:body=>fields(body,draft,[['name','Name','text',{maxLength:32}]])
  },()=>{tab.name=draft.name.trim();renderTabs();});
  const option=(label,fn)=>action(tools,label,()=>{dialog.remove();fn();});
  option('Duplicate',()=>newChartTab(tab.ticker,tab.tf,tab));
  if(index) option('←',()=>moveTab(index,index-1));
  if(index<session.tabs.length-1) option('→',()=>moveTab(index,index+1));
  if(session.tabs.length>1) option('Close tab',()=>closeTab(index));
}
function renderTabs() {
  preferences.write('tabs2',session);
  tabList.replaceChildren();
  session.tabs.forEach(({ticker,tf,name},i)=>{
    const tab=action(tabList,(name?name+' · ':'')+ticker+' '+tf.toUpperCase(),()=>activateTab(i));
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-selected',String(i===session.active));
    tab.title=tab.textContent+' · Right click for options';
    tab.tabIndex=i===session.active?0:-1;
    tab.draggable=true;
    tab.ondragstart=e=>e.dataTransfer.setData('gozi-tab',String(i));
    tab.ondragover=e=>e.preventDefault();
    tab.ondrop=e=>{
      const from=e.dataTransfer.getData('gozi-tab');
      if(from) moveTab(+from,i);
    };
    tab.oncontextmenu=e=>{e.preventDefault();tabOptions(i);};
    tab.onkeydown=async e=>{
      e.stopPropagation();
      const step={ArrowLeft:-1,ArrowRight:1}[e.key];
      if(!step) return;
      e.preventDefault();
      await activateTab((i+step+session.tabs.length)%session.tabs.length);
      tabList.children[session.active].focus();
    };
  });
  tabList.children[session.active].scrollIntoView({block:'nearest',inline:'nearest'});
}
document.getElementById('add-chart').onclick=()=>newChartTab();
document.getElementById('tab-options').onclick=()=>tabOptions(session.active);
