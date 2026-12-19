// Independently persisted panels. Fullscreen hides their surfaces without changing preferences.
const deskNode=id=>document.getElementById(id);
const inspector=deskNode('instrument'),tester=deskNode('quick-test');
const railSwitch=deskNode('rail-switch');
proPaths.panelRight='M3 4h18v16H3zM15 4v16';
decorateAction(railSwitch,'panelRight','Chart side tools');
function setRail(open) {
  rail.classList.toggle('rail-closed',!open);
  railSwitch.setAttribute('aria-expanded',String(open));
  preferences.write('railOpen',open);
  resizeWorkspace();
}
railSwitch.onclick=()=>setRail(rail.classList.contains('rail-closed'));
function panelToggle(id,panel,title) {
  const button=deskNode(id);
  function toggle(open) {
    panel.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
    preferences.write(panel.id,open);
    if(open && currentChartData) syncQuote();
    resizeWorkspace();
  }
  button.onclick=()=>toggle(panel.hidden);
  const header=element(panel,'header');
  element(header,'strong',title);
  const close=iconAction(header,'close','Close '+title,()=>{toggle(false);button.focus();});
  panel.hidden=preferences.read(panel.id)!==true;
  button.setAttribute('aria-expanded',String(!panel.hidden));
  return {header,close};
}
const infoHead=panelToggle('inspect-toggle',inspector,'Instrument');
const infoBody=element(inspector,'div');
const quickHead=panelToggle('tester-toggle',tester,'Quick Strategy Tester');
const quickLabel=element(quickHead.header,'span');
quickHead.close.before(quickLabel);
const controls=element(tester,'div');
controls.className='test-controls';
const preset=deskNode('bt-script-preset').cloneNode(true);
preset.id='quick-preset';
preset.removeAttribute('onchange');
preset.ariaLabel='Strategy preset';
controls.append(preset);
const fieldsQuick=['capital','risk-pct','fee-buy','fee-sell'];
for(const [idx,key] of fieldsQuick.entries()) {
  const label=element(controls,'label',['Capital Rp','Risk %','Buy %','Sell %'][idx]);
  const input=deskNode('bt-'+key).cloneNode(true);
  input.id='quick-'+key;
  input.required=true;
  if(key.startsWith('fee')) {
    input.min='0';
    input.title='Zero uses the Backtest default fee';
  }
  if(key==='capital') input.min='1000000';
  input.step='any';
  label.append(input);
}
const quickCode=()=>preset.value==='custom'?savedUserScript:SCRIPT_PRESETS[preset.value];
const runQuick=action(controls,'Run',runQuickTest);
runQuick.id='quick-run';
const full=action(controls,'Full',()=>{
  if(!validInputs()) return;
  const code=quickCode(),draft=deskNode('bt-script-code').value;
  if(draft && draft!==code && !Object.values(SCRIPT_PRESETS).includes(draft) && draft!==savedUserScript &&
      !confirm('Replace unsaved Backtest script with the selected strategy?')) return;
  const pane=paneStates[activePaneIdx];
  openBacktestStudio(true);
  deskNode('bt-script-preset').value=preset.value;
  deskNode('bt-script-code').value=code;
  deskNode('bt-ticker').value=pane.ticker;
  deskNode('bt-tf').value=pane.tf;
  for(const key of fieldsQuick) deskNode('bt-'+key).value=deskNode('quick-'+key).value;
});
full.title='Open full Backtest with these inputs and complete history';
const quickResult=element(tester,'output','Select a strategy and run on loaded history.');
quickResult.setAttribute('aria-live','polite');
let quickData,quickContext;
function clearQuick() {quickResult.textContent='Run to view results for this chart.';}
controls.oninput=clearQuick;
function validInputs() {
  for(const input of controls.querySelectorAll('input')) if(!input.reportValidity()) return false;
  return true;
}
function runQuickTest() {
  if(!validInputs() || !quickData) return;
  try {
    // Custom scripts receive an isolated copy, never live chart arrays.
    const result=evaluateStrategy(structuredClone(quickData),quickCode(),backtestInputs('quick-'));
    quickResult.replaceChildren();
    const metrics=element(quickResult,'dl');
    for(const [name,value] of [
      ['Trades',result.trades.length],['Win rate',result.winRate+'%'],
      ['Net', (result.netRp>=0?'+':'')+formatRupiahCompact(result.netRp)],['Profit factor',result.pf],
      ['Max DD','-'+result.maxDD.toFixed(2)+'%']
    ]) {
      const pair=element(metrics,'div');
      element(pair,'dt',name);
      const dd=element(pair,'dd',value);
      if(name==='Net') dd.style.color=result.netRp>=0?'var(--bull)':'var(--bear)';
    }
    const candles=result.candles;
    element(quickResult,'small',candles[0].time+' — '+candles.at(-1).time+
      (result.trades.length?'':' · No closed trades'));
  } catch(error) {quickResult.textContent=error.message;}
}
function syncDesk(pane,bars) {
  const replay=!activePaneIdx && isReplayActive;
  const context=pane.ticker+' · '+pane.tf.toUpperCase()+(replay?' · Replay':'');
  const data=activePaneIdx?pane.data:currentChartData;
  if(quickData!==data || quickContext!==context) clearQuick();
  quickData=data;quickContext=context;
  quickLabel.textContent=context;
  full.disabled=replay;
  full.title=replay?'Exit replay for full history':'Open full Backtest with these inputs and complete history';
  if(inspector.hidden) return;
  harmonicExplorer();
  const bar=bars.at(-1),row=market.getSnapshot(pane.ticker);
  infoBody.replaceChildren();
  element(infoBody,'h2',pane.ticker);
  element(infoBody,'p',row?.company_name||'');
  element(infoBody,'small',[row?.sector,row?.industry].filter(Boolean).join(' · '));
  element(infoBody,'h3',context+' · '+bar.time);
  const prices=element(infoBody,'dl');
  for(const key of ['open','high','low','close']) {
    element(prices,'dt',key);
    element(prices,'dd',chartPrice(bar[key]));
  }
  if(replay || !row) return;
  element(infoBody,'h3','Daily snapshot · '+dailyStatus(row)+' · '+dailySource());
  const stats=element(infoBody,'dl');
  for(const [key,name] of Object.entries({change_pct:'Change %',vol_ratio:'RVOL',rsi14:'RSI 14',beta:'Beta',per:'PER',pbv:'PBV',roe_pct:'ROE %'})) {
    element(stats,'dt',name);element(stats,'dd',financialNumber(row[key]));
  }
  if(row.crt_status) element(infoBody,'p',row.crt_status);
}

// Keep a restore path in the header even when the bottom bars are hidden.
function optionalBar(id,label) {
  const bar=deskNode(id);
  const trigger=action(workspaceMenu,'',()=>{apply(!bar.hidden);resizeWorkspace();});
  trigger.id='toggle-'+id;
  trigger.setAttribute('aria-controls',id);
  function apply(hidden) {
    bar.hidden=hidden;
    trigger.setAttribute('aria-expanded',String(!hidden));
    trigger.textContent=(hidden?'Show ':'Hide ')+label;
    preferences.write(id+'Hidden',hidden);
    if(hidden && id==='mobile-bottom-nav') mobileRail(false);
  }
  apply(preferences.read(id+'Hidden')===true);
}
optionalBar('chart-shortcuts','chart shortcuts');
optionalBar('mobile-bottom-nav','mobile navigation');
