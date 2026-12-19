const assert=require('node:assert/strict');
const {harmonicProjection:project,harmonicStream}=require('../src/analysis/harmonic');
const points=a=>a.map((price,index)=>({price,index,time:index}));
for(const [name,prices,d] of [
  ['5-0',[130,170,120,220],170],
  ['ABCD',[200,140,170],110],['Alternate ABCD',[200,140,170],90],
  ['Gartley',[100,200,138.2,172],121.4],['Bat',[100,200,150,175],111.4],
  ['Alternate Bat',[100,200,161.8,193],87],['Butterfly',[100,200,121.4,180],73],
  ['Crab',[100,200,150,194],38.2],['Deep Crab',[100,200,111.4,160],38.2],
  ['Cypher',[100,200,150,230],127.82],['Shark',[100,200,150,215],100]
]){
  for(const sign of [1,-1]){
    const mirror=p=>sign===1?p:400-p;
    const zone=project(name,points(prices.map(mirror)));
    assert.ok(zone,name);assert.equal(zone.sign,sign);
    assert.ok(zone.evaluate(mirror(d)),name);
    assert.ok(!zone.evaluate(mirror(d+50)));
    const stream=harmonicStream({percent:2});
    [...prices,d,d+12].map(mirror).forEach((close,time)=>stream.push({time,close,high:close,low:close}));
    const matches=[...stream.results.values()].filter(p=>p.name===name);
    assert.equal(matches.length,1,name);
    assert.equal(matches[0].state,"CONFIRMED",name);
  }
}
assert.ok(!project('Gartley',points([100,200,200,170])));
assert.ok(!project('Cypher',points([100,200,150,175])));
const a=points([200,140,170]);a[2].index=1;
assert.ok(!project('ABCD',a));
const bars=[100,200,138.2,172,160,121.4,133,105,100].map((close,time)=>({time,close,high:close,low:close}));
const stream=harmonicStream();
for(const [i,b] of bars.entries()){
  stream.push(b);
  const match=[...stream.results.values()].filter(p=>p.name==='Gartley');
  if(i>=4){
    assert.equal(match.length,1);
    assert.equal(match[0].state,i===4?'FORMING':i===5?'PRZ_REACHED':'CONFIRMED');
    if(i>=6)assert.equal(match[0].confirmedAt,6);
  }
  const prefix=harmonicStream();bars.slice(0,i+1).forEach(prefix.push);
  assert.deepEqual(prefix.results,stream.results);
}
const broken=harmonicStream();bars.slice(0,5).forEach(broken.push);broken.push(bars[7]);
assert.equal([...broken.results.values()].find(p=>p.name==='Gartley').state,'INVALIDATED');
const expired=harmonicStream({maxBars:1});
bars.slice(0,5).forEach(expired.push);
expired.push({time:5,high:159,low:159,close:159});
assert.equal([...expired.results.values()].find(p=>p.name==='Gartley').state,'EXPIRED');
