const assert=require('node:assert/strict'),study=require('../src/analysis/calendar');
const bars=Array.from({length:370},(_,i)=>({time:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),close:100+i,high:101+i,low:99+i}));
assert.equal(study.range(bars,bars).newHigh,true);
assert.equal(study.range(bars.slice(0,364),bars.slice(0,364)),null);
const r=study.measure(bars,bars);
assert.equal(r.n,369);assert.equal(r.relative,0);assert.equal(r.beta,1);
assert.ok(Math.abs(r.months['2024-02']-(159/130-1))<1e-12);
const missing=bars.map((b,i)=>i===40?null:b);
assert.equal(study.range(bars,missing),null);
assert.equal(study.measure(bars,missing).months['2024-02'],null);
assert.equal(study.measure(bars,missing).beta,null);

for(const sample of r.days){
  if(sample.n<10)assert.equal(sample.interval,null);
  else {
    assert.ok(Math.abs(sample.interval[0]-sample.n/(sample.n+3.841458820694124))<1e-12);
    assert.ok(Math.abs(sample.interval[1]-1)<1e-12);
  }
}
assert(r.monthly.every(m=>m.interval===null));
