const assert=require('node:assert/strict');
const {simulate,split,validate}=require('../src/analysis/robustness');
const path=Array.from({length:200},(_,i)=>[.01,-.02,.015,0][i%4]);
const sample=simulate(path);
assert.deepEqual(sample,simulate(path));
assert.notDeepEqual(sample,simulate(path,2));
assert.equal(simulate(path.map(()=>0)),null);
assert.equal(simulate([.1]),null);
assert.ok(sample.drawdown.every(v=>v<=0));
assert.throws(()=>split(200));
const candles=Array.from({length:320},(_,i)=>({time:new Date(Date.UTC(2020,0,1+i)).toISOString().slice(0,10),close:100,low:99,high:101}));
const volume=candles.map(b=>({time:b.time,value:1})),calls=[];
const opts={mode:'next',riskPct:.01,feeBuy:.001,feeSell:.002,bps:10,initCapital:1e6};
function execute({candles,volume},params){
  assert.deepEqual(candles.map(b=>b.time),volume.map(b=>b.time));
  calls.push({params,first:candles[0].time,last:candles.at(-1).time});
  return {candles,trades:[]};
}
const r=validate({candles,volume},opts,'1d',execute);
assert.equal(r.folds.length,3);
for(const f of r.folds)assert.ok(f.past.last<f.future.first);
assert.deepEqual(calls.at(-1).params,opts);
assert.ok(calls.slice(0,-1).every(c=>c.last<r.test.first));
assert.ok(calls.filter(c=>c.params.bps>10||c.params.feeBuy>.001||c.params.riskPct!==.01).every(c=>c.last<=r.train.last));
assert.equal(r.test.bars,63);
assert.throws(()=>validate({candles,volume},{...opts,mode:'legacy'},'1d',execute));
