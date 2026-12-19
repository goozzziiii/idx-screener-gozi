const assert=require('node:assert/strict');
const {kde,fibonacci}=require('../src/analysis/levels');
const {analyze}=require('../src/analysis/contracts');
const bars=[100,150,100,150,100,150,100,150,100].map((close,time)=>({time,open:close,close,high:close,low:close}));
const peaks=kde(bars);
assert.equal(peaks.length,2);
assert.ok(Math.abs(peaks[0].price-100)<1e-4);
assert.equal(peaks[0].nearby,5);
assert.equal(kde(bars.map(b=>({...b,close:12})))[0].price,12);
const spec={symbol:'DEMO',timeframe:'1d',source:'fixture',candles:bars,
  levelOptions:{kde:{},fibonacci:{retracements:[.5],extensions:[]}}};
const levels=analyze(spec).levels;
assert.equal(levels.fibonacci[0].low,125);
assert.equal(levels.fibonacci[0].swings,7);
assert.equal(levels.fibonacci[0].sources.length,7);
assert.deepEqual(analyze({...spec,cutoff:5}),analyze({...spec,candles:bars.slice(0,6)}));
assert.throws(()=>fibonacci(bars,[],{retracements:'bad'}));
assert.throws(()=>kde(bars,{bandwidth:0}));
assert.deepEqual(analyze({...spec,levelOptions:{fibonacci:{...spec.levelOptions.fibonacci,percent:80}}}).levels.fibonacci,[]);
const {projectionLines}=require('../src/core/geometry');
for(const dy of [-10,10]){
  const rays=projectionLines('gann',[{x:10,y:50},{x:20,y:50+dy}],100,100);
  assert.equal(rays.length,9);
  rays.forEach(([a,b],i)=>assert.ok(Math.abs((b.y-a.y)/(b.x-a.x)-dy/10*[1/8,1/4,1/3,.5,1,2,3,4,8][i])<1e-10));
}
