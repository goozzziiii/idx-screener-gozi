const assert=require('node:assert/strict');
const engine=require('../src/analysis/contracts');
const candles=[100,200,138.2,172,160,121.4,133,105,100].map((close,time)=>({time,open:close,close,high:close,low:close}));
const spec={symbol:'DEMO',timeframe:'1d',candles,source:'fixture',inputs:{ema:{period:2}},expectedThrough:8};
for(const bar of candles){
  const partial=engine.analyze({...spec,cutoff:bar.time});
  assert.deepEqual(partial,engine.analyze({...spec,candles:candles.slice(0,bar.time+1)}));
  assert.deepEqual(partial,JSON.parse(JSON.stringify(partial)));
  assert.equal(partial.stale,bar.time<8);
  for(const e of partial.events)for(const k of ['detectedAt','confirmedAt','invalidatedAt','expiredAt'])
    if(e[k]!=null)assert.ok(e[k]<=bar.time);
}
const full=engine.analyze(spec);
assert.equal(full.events.find(e=>e.name==='Gartley').confirmedAt,6);
assert.equal(full.values[0].plots[0][1],150);
assert.throws(()=>engine.analyze({...spec,candles:candles.reverse()}));
