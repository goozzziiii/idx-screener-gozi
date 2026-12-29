function fitChart() {
  const bars=paneBars(activePaneIdx);
  if(bars?.length)chartAt(activePaneIdx)?.timeScale().setVisibleLogicalRange(chartTail(bars.length,0));
}
const keyActions=[
  ['Duplicate drawing','d',()=>{if(selectedDrawId) duplicateSelectedDrawing();}],
  ['Lock drawing','l',()=>{if(selectedDrawId) toggleDrawingLock();}],
  ['Fit history','f',fitChart],
  ['Reset main chart','r',()=>zoomChart(85)],
  ['Chart focus','m',toggleChartFullscreen],
  ['New tab','n',()=>newChartTab()],
  ['Indicators','i',openIndicatorsCatalog]
];
let keyMap=preferences.read('keys2')||Object.fromEntries(keyActions.map(([name,key])=>[name,key]));
function shortcutHelp() {
  const draft={...keyMap};
  const {error}=editor('keyboard-help','Keyboard shortcuts',{
    Chart:body=>{
      element(body,'p','Alt + letter · Use a different letter for each action.');
      fields(body,draft,keyActions.map(([name])=>[name,name,'text',{maxLength:1,required:true,pattern:'[a-zA-Z]'}]));
    },
    Reference:body=>{
      for(const line of ['?  Shortcuts','Ctrl / ⌘ K  Commands','Ctrl / ⌘ Z / Y  Undo / redo',
        'Delete  Remove selected drawing','Esc  Close or deselect','← / →  Switch focused tab',
        '↑ / ↓  Navigate rail','Type  Search symbols','Shift + drag  Measure']) element(body,'p',line);
    }
  },()=>{
    const values=Object.values(draft).map(v=>v.toLowerCase());
    if(values.some(v=>!/^[a-z]$/.test(v)) || new Set(values).size!==values.length) {
      error.textContent='Each action needs a unique letter.';return false;
    }
    keyMap=Object.fromEntries(keyActions.map(([name],i)=>[name,values[i]]));
    preferences.write('keys2',keyMap);
  });
}
window.addEventListener('keydown',event=>{
  if(window.goziShell && goziShell.route!=="chart") return;
  if(event.ctrlKey || event.metaKey || event.repeat || event.target.closest('input,textarea,select,[contenteditable]') ||
    document.querySelector('dialog[open],#backtest-workspace:not(.hidden),[id$="-modal"]:not(.hidden)')) return;
  const run=event.key==='?'?shortcutHelp:event.altKey && keyActions.find(([name])=>keyMap[name]===event.key.toLowerCase())?.[2];
  if(run) {event.preventDefault();run();}
});
