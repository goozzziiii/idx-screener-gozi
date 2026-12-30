// Explicit opt-in. Only a built-in template from the completed run is eligible.
function robustnessSection(panel,{options,result,code,tf,series},fmt){
  const box=element(panel,'section');
  box.id='bt-validation';
  element(box,'h3','Walk-forward validation');
  if(options.mode!=='next'||!Object.values(SCRIPT_PRESETS).includes(code)){
    element(box,'p','Select a built-in preset and Next open, then run Backtest again to enable validation.');
    return;
  }
  element(box,'p','60 / 20 / 20 chronological split · fresh capital and warm-up per window. Fixed strategy, no fitting. Inspecting or rerunning the final test compromises its independence.');
  const controls=element(box,'div');
  controls.className='intel-bar';
  function choose(name,title,values){
    const label=element(controls,'label',title+' ');
    const select=element(label,'select');
    select.name=name;
    select.className='px-2 py-1 rounded-xs t-bg-sub';
    select.style.minHeight='44px';
    for(const [value,text] of values)element(select,'option',text).value=value;
    return select;
  }
  const sizes=[50,63,126,252,504].map(n=>[n,n+' bars']);
  const past=choose('pastBars','Past',[[0,'Expanding'],...sizes]);
  const ahead=choose('forwardBars','Forward',[[0,'Validation length'],...sizes]);
  const embargo=choose('gap','Embargo',[[1,'1 bar'],[5,'5 bars'],[10,'10 bars']]);
  const shock=choose('targetShock','Target distance',[[.25,'±25%'],[.1,'±10%'],[.5,'±50%']]);
  action(box,'Run robustness checks',()=>{
    output.replaceChildren();
    try{
      const indicators=typeof precisionMode!=='undefined'&&precisionMode?mathVersion:'legacy';
      if(indicators!==result.indicatorVersion)throw Error('Indicator mode changed. Run Backtest again.');
      const settings={minimumBars:code===SCRIPT_PRESETS.breakout_rvol?51:50,pastBars:+past.value,forwardBars:+ahead.value,gap:+embargo.value,targetShock:+shock.value};
      const report=Robustness.validate(series,options,tf,(data,inputs)=>evaluateStrategy(data,code,inputs),settings);
      const f=report.forward;
      element(output,'h3', (settings.pastBars?'Rolling':'Expanding')+' · '+f.count+' forward windows');
      const metrics=element(output,'dl');
      for(const [name,value] of [['Windows with trades',f.active+' / '+f.count],['Forward trades',f.trades],
        ['Median net return',fmt(f.median,true)],['Worst drawdown',fmt(f.worst,true)]]){
        const item=element(metrics,'div');
        element(item,'dt',name);element(item,'dd',value);
      }
      element(output,'p','Latest 12 complete development windows at most. Forward windows exclude the final test and do not overlap each other. Median includes idle windows. Drawdowns reset per window.');
      if(!f.active)element(output,'strong','No forward trades. The sample cannot establish trading performance.');
      function makeTable(title,columns){
        const region=element(output,'section');
        region.tabIndex=0;
        region.className='wide-report';
        element(region,'small','↔ Scroll to inspect scenarios').className='scroll-note';
        region.setAttribute('aria-label',title);
        const table=element(region,'table');
        table.setAttribute('aria-label',title);
        const head=element(element(table,'thead'),'tr');
        for(const k of columns)element(head,'th',k).scope='col';
        return element(table,'tbody');
      }
      const body=makeTable('Chronological windows and training scenarios',['Window','First','Last','Bars','Trades','Net return','Drawdown']);
      function row(name,r){
        const tr=element(body,'tr');
        element(tr,'th',name).scope='row';
        for(const v of [r.first,r.last,r.bars,r.trades,fmt(r.total,true),fmt(r.dd,true)])element(tr,'td',v);
      }
      row('Train',report.train);row('Validation',report.validation);row('Final test',report.test);
      report.folds.forEach((fold,i)=>{
        row('Past '+(i+1),fold.past);
        row('Forward '+(i+1),fold.future);
      });
      for(const target of report.targets)row('Train · TP '+fmt(target.scale,true),target);
      element(output,'h3','Training sensitivity · net return');
      element(output,'p','TP scales the signal’s entry-to-target distance before tick rounding. The grid varies risk and trading costs per side at the original TP. Neither probe selects parameters.');
      const grid=makeTable('Risk and execution cost sensitivity',['Risk','Base','Fee +10 bp','Slip +10 bp','Both']);
      for(const {risk,values} of report.sensitivity){
        const tr=element(grid,'tr');
        element(tr,'th',risk+'×').scope='row';
        for(const v of values){
          const cell=element(tr,'td',fmt(v,true));
          if(v)cell.style.background='color-mix(in srgb,var(--'+(v>0?'bull':'bear')+') '+Math.min(70,12+Math.abs(v)*400)+'%,transparent)';
        }
      }
      const s=report.simulation;
      element(output,'h3','Training · block bootstrap');
      if(s){
        element(output,'p','1,000 resampled paths · seed '+s.seed+' · '+s.block+' bars per block · 2.5th / median / 97.5th percentiles');
        for(const [name,v] of [['Return',s.returnCI],['Max drawdown',s.drawdown]])
          element(output,'div',name+' · '+v.map(x=>fmt(x,true)).join(' / '));
      }else element(output,'p','Insufficient training sample. Requires 100 bars and 10 nonzero realized returns.');
    }catch(error){output.replaceChildren();element(output,'p',error.message);}
  });
  const output=element(box,'div');
  output.setAttribute('aria-live','polite');
  controls.onchange=()=>output.replaceChildren();
}
