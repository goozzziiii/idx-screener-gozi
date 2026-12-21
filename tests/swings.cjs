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
const prices=[[100,102,98,101],[102,108,101,106],[90,120,89,101]];
function execute(rows,bps=0,fee=0){
  const candles=rows.map(([open,high,low,close],time)=>({time,open,high,low,close}));
  return ctx.evaluateStrategy({candles,volume:candles.map(b=>({time:b.time,value:2000}))},strategy,
   {initCapital:1000000,riskPct:.01,feeBuy:fee,feeSell:fee,mode:'next',bps}).trades;
}
const gap=execute(prices)[0];
assert.deepEqual([gap.signalTime,gap.entryDate,gap.entry,gap.exit,gap.status],[0,1,102,90,'SL GAP']);
assert.equal(execute(prices,100)[0].entry,103.02);
assert.equal(execute(prices,100)[0].exit,89.1);
assert.equal(execute([prices[0],[100,120,88,110]])[0].exit,95);
assert.equal(execute([prices[0],[112,120,98,110]]).length,0);
assert.ok(execute(prices,0,.01)[0].netPnL<gap.netPnL);
assert.throws(()=>execute([prices[0],[0,0,0,0]]));
assert.equal(execute([prices[0],[94,120,90,110]],500).length,0);
assert.equal(execute([prices[0],prices[1],[115,119,90,100]])[0].status,'TP GAP');
assert.equal(execute(prices,1)[0].entry,102*1.0001);
assert.equal(execute(prices,0,.001)[0].netPnL,(-12-.192)*gap.lots*100);
// Zero denominators and warm-up periods must not masquerade as neutral next-open RVOL.
const zero=Array.from({length:22},(_,time)=>({time,open:100,high:102,low:99,close:100}));
ctx.evaluateStrategy({candles:zero,volume:zero.map(({time})=>({time,value:time===20?200:0}))},
  'function onBar({rvol,i}){ if(rvol[i]!==null)throw Error("undefined RVOL"); }',
  {initCapital:1e6,riskPct:.01,feeBuy:0,feeSell:0,mode:'next'});
