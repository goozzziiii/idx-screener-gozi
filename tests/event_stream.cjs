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
const transitions=require('../backend/gozi/harmonic_replay.cjs');
const {harmonicTargets}=require('../src/analysis/harmonic');
for(const [name,pivots] of Object.entries({
  '5-0':[130,170,120,220,170],ABCD:[200,140,170,110],'Alternate ABCD':[200,140,170,90],
  Gartley:[100,200,138.2,172,121.4],Bat:[100,200,150,175,111.4],
  'Alternate Bat':[100,200,161.8,193,87],Butterfly:[100,200,121.4,180,73],
  Crab:[100,200,150,194,38.2],'Deep Crab':[100,200,111.4,160,38.2],
  Cypher:[100,200,150,230,127.82],Shark:[100,200,150,215,100]
})){
  for (const bull of [true,false]){
    const bars=[...pivots,pivots.at(-1)+18].map((p,time)=>{
      const close=bull?p:400-p;
      return {time,open:close,low:close,high:close,close};
    });
    const observations=transitions(bars);
    const hit=observations.find(e=>e.name===name&&e.state==='CONFIRMED');
    assert.ok(hit,name);
    assert.equal(hit.direction,bull?'Bullish':'Bearish');
    assert.deepEqual(hit.targets,harmonicTargets(bars.slice(0,-1).map(b=>({price:b.close}))).map(t=>t.price));
    assert.deepEqual(observations.filter(e=>e.observed<bars.length-1),transitions(bars.slice(0,-1)));
  }
}
const matchDays=require('../backend/gozi/rules.cjs');
const group={join:'AND',rules:[
  {key:'close',op:'>',value:'90',tf:'1d'},
  {join:'OR',rules:[{key:'close',op:'>',value:'140',tf:'1w'}]}
]};
const frames={'1d':[sample],'1w':[[sample[1],sample[5]]]};
assert.deepEqual(matchDays(group,'TEST',frames,frames),[2,3,4,5]);
assert.throws(()=>matchDays({join:'AND',rules:[{key:'sector',op:'is',value:'now',tf:'1d'}]},'X',frames,frames));
assert.throws(()=>matchDays({join:'AND',rules:[{key:'close',op:'>',value:'eval(1)',tf:'1d'}]},'X',frames,frames));
