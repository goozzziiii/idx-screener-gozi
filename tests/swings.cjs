const assert=require('node:assert/strict');
const {swingStream,swingLevels}=require('../src/analysis/swings');
const bars=[100,110,120,118,109,90,98,106,100,105,110].map((close,time)=>({close,time,high:close,low:close}));
for(const opts of [{percent:5},{atr:1,period:2}]) {
  const s=swingStream(opts);
  for (const [i,b] of bars.entries()){
    s.push(b);
    const prefix=swingLevels(bars.slice(0,i+1),opts)[0];
    assert.deepEqual(s.confirmed,prefix.confirmed);
    assert.deepEqual(prefix.confirmed,swingLevels(bars,opts)[0].confirmed.filter(p=>p.confirmedAt<=i));
  }
  assert.throws(()=>s.push(bars[0]));
  assert.throws(()=>s.push({...bars[0],time:30,close:NaN}));
}
const s=swingLevels(bars,{percent:5})[0];
assert.deepEqual(s.confirmed.slice(0,3).map(p=>[p.time,p.confirmedAt]),[[0,1],[2,4],[5,6]]);
assert.equal(s.structure[0].label,'LL');
const vm=require('node:vm'),fs=require('node:fs');
const ctx=vm.createContext({snapToIDXTick:x=>x,getIDXTickSize:()=>1});
for(const file of ['core/registry','features/indicators','features/backtest']){
 let code=fs.readFileSync('src/'+file+'.js','utf8').split('// 6. INDICATORS')[0];
 if(file.endsWith('backtest')) code=code.slice(code.indexOf('function evaluateStrategy'),code.indexOf('function renderBacktestResults'));
 vm.runInContext(code,ctx);
}
const strategy='function onBar({i,candles,rsi,stochK}){if([candles,rsi,stochK].some(a=>a.length!==i+1))throw Error("future data"); if(i===0)return {action:"BUY",entry:100,sl:95,tp:110}}';
const result=ctx.evaluateStrategy({candles:bars},strategy,{initCapital:1000000,riskPct:1,feeBuy:0,feeSell:0});
assert.equal(result.trades[0].exit,110);
