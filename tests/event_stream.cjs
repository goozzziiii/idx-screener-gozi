const assert=require('node:assert/strict');
const replay=require('../backend/gozi/event_stream.cjs');
const prices=[100,200,138.2,172,160,121.4,133,105,100];
const scan=values=>replay('FIX','1d',values.map((close,i)=>({
  time:i+1,open:close,close,low:close,high:close,volume:i===20?300:100
})),{levels:true,swing:4,volumeRatio:2});
const events=scan(prices);
for(let i=1;i<=prices.length;i++)assert.deepEqual(scan(prices.slice(0,i)),events.filter(e=>e.observed<=i));
const g=events.filter(e=>e.name==='Gartley');
assert.deepEqual(g.map(e=>e.state),['FORMING','PRZ_REACHED','CONFIRMED']);
assert.deepEqual(g.map(e=>e.confirmedAt),[null,null,7]);
assert.equal(scan([...prices.slice(0,5),105]).find(e=>e.name==='Gartley'&&e.state==='INVALIDATED').invalidatedAt,6);
const extended=scan([...prices,...Array(20).fill(110)]);
assert.equal(extended.find(e=>e.type==='relativeVolume').observed,21);
assert.ok(extended.filter(e=>e.levelAt).every(e=>e.levelAt<e.observed));
const sample = [...prices,...Array.from({length:48},(_,i)=>i%2?145:100)].map((close,i)=>({
  time:i+1,open:close,high:close,low:close,close,volume:i===20?300:100
}));
const full=replay('TEST','1d',sample,{levels:false,swing:4,volumeRatio:2});
for (const type of ['momentum','relativeVolume']) {
  const days = replay.study({TEST:[sample]},type).TEST;
  assert.ok(days.length);
  assert.deepEqual(days,full.filter(e=>e.type===type).map(e=>e.observed));
  for(let i=1;i<sample.length;i++)
    assert.deepEqual(replay.study({TEST:[sample.slice(0,i)]},type).TEST,days.filter(d=>d<=i));
}
