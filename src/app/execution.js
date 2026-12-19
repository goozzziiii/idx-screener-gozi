const executionPolicy={mode:'legacy',bps:0,...preferences.read('execution141')};
function configureExecution(){
  const draft={...executionPolicy};
  editor('execution-options','Backtest execution',{
    Model(body){
      fields(body,draft,[['mode','Fill model',{legacy:'Legacy · strategy price',next:'Next open · stop first'}],
        ['bps','Next open · slippage bps per side','number',{min:0,max:1000,step:.1,required:true}]]);
      element(body,'p','Shared by Quick and Full. Next open skips entries outside the stop and target. Gap stops fill at open. Slippage applies as a cost on both fills. Zero fees use defaults in Legacy only.');
    }
  },()=>{
    Object.assign(executionPolicy,draft);preferences.write('execution141',draft);
    labelExecution();clearQuick();
  });
}
const quickExecution=action(controls,'',configureExecution);
const fullExecution=action(deskNode('bt-fee-sell').parentElement.parentElement,'',configureExecution);
fullExecution.className='text-xs t-accent-text';
function labelExecution(){
  for(const button of [quickExecution,fullExecution]){
    button.title='Execution assumptions';
    button.textContent=executionPolicy.mode==='next'?'Next · '+executionPolicy.bps+' bp':'Legacy';
  }
}
labelExecution();
