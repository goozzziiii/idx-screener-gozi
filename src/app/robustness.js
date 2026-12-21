// Explicit opt-in. Only the unchanged built-in template from the completed run is eligible.
function robustnessSection(panel,{options,result,code,tf,series},fmt){
  const box=element(panel,'section');
  box.id='bt-validation';
  element(box,'h3','Chronological validation');
  if(options.mode!=='next'||!Object.values(SCRIPT_PRESETS).includes(code)){
    element(box,'p','Select a built-in preset and Next open, then run Backtest again to enable validation.');
    return;
  }
  element(box,'p','Fixed settings · split 60 / 20 / 20 · one embargo bar · fresh capital and warm-up in every window. Any prior inspection of the full sample compromises a true holdout.');
  const button=action(box,'Run robustness checks',()=>{
    button.disabled=true;
    try{
      const indicators=typeof precisionMode!=='undefined'&&precisionMode?mathVersion:'legacy';
      if(indicators!==result.indicatorVersion)throw Error('Indicator mode changed. Run Backtest again.');
      const report=Robustness.validate(series,options,tf,(data,inputs)=>evaluateStrategy(data,code,inputs));
      const table=element(box,'table');
      const head=element(table,'tr');
      for(const label of ['Window','First','Last','Trades','Return','Drawdown'])element(head,'th',label);
      function row(name,r){
        const tr=element(table,'tr');
        for(const v of [name,r.first,r.last,r.trades,fmt(r.total,true),fmt(r.dd,true)])element(tr,'td',v);
      }
      row('Train',report.train);row('Validation',report.validation);row('Final test',report.test);
      report.folds.forEach((fold,i)=>{
        row('Past '+(i+1),fold.past);
        row('Forward '+(i+1),fold.future);
      });
      element(box,'h3','Training sensitivity · net return');
      element(box,'p','Risk multiplier × fee and slippage shocks per side. Parameters are never selected by the final test.');
      const grid=element(box,'table'),header=element(grid,'tr');
      for(const k of ['Risk','Base','Fee +10 bp','Slip +10 bp','Both'])element(header,'th',k);
      for(const {risk,values} of report.sensitivity){
        const tr=element(grid,'tr');
        element(tr,'th',risk+'×');
        for(const v of values){
          const cell=element(tr,'td',fmt(v,true));
          if(v)cell.style.background='color-mix(in srgb,var(--'+(v>0?'bull':'bear')+') '+Math.min(70,12+Math.abs(v)*400)+'%,transparent)';
        }
      }
      const s=report.simulation;
      element(box,'h3','Training · block bootstrap');
      if(s){
        element(box,'p','1,000 resampled paths · seed '+s.seed+' · '+s.block+' bars per block · 2.5th / median / 97.5th percentiles');
        for(const [name,v] of [['Return',s.returnCI],['Max drawdown',s.drawdown]])
          element(box,'div',name+' · '+v.map(x=>fmt(x,true)).join(' / '));
      }else element(box,'p','Insufficient training sample. Requires 100 bars and 10 nonzero realized returns.');
    }catch(error){element(box,'p',error.message);}
  });
}
