// Independent bar arithmetic against the real next-open engine. No network or market data.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {windows,validate}=require('../src/analysis/robustness');
const settings={pastBars:63,forwardBars:50,gap:5,targetShock:.25};
const plan=windows(500,settings);
assert.deepEqual(plan.train,[0,300]);
assert.deepEqual(plan.validation,[305,400]);
assert.deepEqual(plan.test,[405,500]);
assert.deepEqual(plan.folds.map(f=>f.future[0]),[75,130,185,240,295,350]);
for(const {past,future} of plan.folds){
  assert.equal(past[1]-past[0],63);
  assert.equal(future[0]-past[1],5);
  assert.equal(future[1]-future[0],50);
}
assert.equal(windows(5000,settings).folds.length,12);
for(const pastBars of [-1,1,NaN,63.5,500])assert.throws(()=>windows(500,{pastBars}));
const ctx=vm.createContext({snapToIDXTick:Math.round,getIDXTickSize:()=>1});
for(const file of ['core/registry','features/indicators','features/backtest']){
  let js=fs.readFileSync('src/'+file+'.js','utf8').split('// 6. INDICATORS')[0];
  if(file.endsWith('backtest')){
    ctx.breakout=vm.runInContext(js.split('let savedUserScript')[0]+';SCRIPT_PRESETS.breakout_rvol',ctx);
    js=js.slice(js.indexOf('function evaluateStrategy'),js.indexOf('function renderBacktestResults'));
  }
  vm.runInContext(js,ctx);
}
const candles=Array.from({length:500},(_,i)=>({
  time:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),open:100,high:130,low:99,close:105
}));
const volume=candles.map(({time})=>({time,value:1e6}));
const options={mode:'next',initCapital:1e6,riskPct:.01,feeBuy:.001,feeSell:.002,bps:0};
const strategy='function onBar({i}){if(!i)return {action:"BUY",entry:100,sl:90,tp:120}}';
const execute=(data,opts)=>ctx.evaluateStrategy(data,strategy,opts);
const calls=[];
const result=validate({candles,volume},options,'1d',(data,opts)=>{
  calls.push({opts,last:data.candles.at(-1).time});
  return execute(data,opts);
},settings);
assert.ok(calls.filter(c=>c.opts.targetScale).every(c=>c.last<=result.train.last));
assert.deepEqual(calls.at(-1).opts,options);
assert.equal(result.forward.active,6);
assert.equal(result.forward.trades,6);
assert.equal(result.forward.worst,0);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12);
near(result.forward.median,.01966);
assert.equal(result.targets.length,3);
// 10 lots of 100 shares each. Entry 100 plus 0.1%, TP minus 0.2%.
[115,120,125].forEach((tp,i)=>near(result.targets[i].total,(tp*.998-100.1)*1000/1e6));
const changed=candles.map((bar,i)=>i<405?bar:{...bar,low:80});
const rerun=validate({candles:changed,volume},options,'1d',execute,settings);
assert.deepEqual(rerun.folds,result.folds);
assert.deepEqual(rerun.targets,result.targets);
near(rerun.test.total,-.01028);
assert.throws(()=>validate({candles,volume},options,'1d',execute,{targetShock:2}));
// A warm-up null used to coerce to zero in the breakout comparison.
const run=new Function('ctx',ctx.breakout+';return onBar(ctx)');
const bars=Array(51).fill(candles[0]);
function breakout(i,ma){
  return run({i,candles:bars,highest:()=>101,sma50:{[i]:ma},rvol:{[i]:2},snapTick:Math.round,tickSize:()=>1});
}
assert.equal(breakout(22,null),null);
assert.equal(breakout(49,100).action,'BUY');
console.log('Walk-forward boundaries, holdout isolation, training sensitivity, fees and SMA warm-up passed');
assert.throws(()=>validate({candles,volume},{mode:'next'},'1d',null,{...settings,minimumBars:51}),/warm-up/);
