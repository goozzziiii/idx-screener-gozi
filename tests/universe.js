// Explicit local-only benchmark. Outputs aggregate timings and counts, never quotes.
const fs=require('node:fs'),path=require('node:path');
const {analyze}=require('../src/analysis/contracts');
const {classicPeriods}=require('../src/analysis/canonical');
const {studySpecs}=require('../src/analysis/studies');
const assert=require('node:assert/strict');
const data=process.argv[2];
const read=name=>JSON.parse(fs.readFileSync(path.join(data,name+'.json')));
const screen=read('screener_idx');
assert.equal(screen.metadata.source,'idx_archive');
const inputs=Object.fromEntries([...Object.keys(studySpecs),...Object.keys(classicPeriods)].map(id=>[id,{}]));
const files=fs.readdirSync(path.join(data,'charts')).filter(f=>f.endsWith('.json'));
assert.equal(files.length,Object.keys(screen['1d'].all_data).length);
const bench=read('charts/IHSG');
for(const timeframe of ['1d','1w','1m']){
  const times=[];
  let count=0,events=0;
  const start=performance.now();
  for(const f of files){
    const symbol=f.slice(0,-5),series=read('charts/'+symbol)[timeframe];
    if(!series?.candles?.length)continue;
    const clock=performance.now();
    const result=analyze({symbol,timeframe,...series,benchmark:bench[timeframe].candles,
      inputs,source:'idx_archive',levelOptions:{kde:{},fibonacci:{}}});
    times.push(performance.now()-clock);
    assert.equal(result.values.length,39);
    for(const v of result.values)for(const a of v.plots){
      assert.equal(a.length,series.candles.length);
      assert.ok(a.every(x=>x==null||Number.isFinite(x)));
    }
    count+=series.candles.length;
    events+=result.events.length;
  }
  times.sort((a,b)=>a-b);
  console.log(JSON.stringify({timeframe,symbols:times.length,count,events,
    elapsedMs:Math.round(performance.now()-start),median:times[Math.floor(times.length/2)],
    p95:times[Math.floor(times.length*.95)],peakRSSKiB:process.resourceUsage().maxRSS}));
}
