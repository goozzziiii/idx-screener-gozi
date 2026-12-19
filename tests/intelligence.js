// Offline benchmark. Only print aggregate coverage and timings.
const fs=require('node:fs'),assert=require('node:assert/strict'),api=require('../src/analysis/screen');
const read=f=>JSON.parse(fs.readFileSync(process.argv[2]+'/'+f+'.json'));
const screen=read('screener_idx'),bench=read('charts/IHSG');
const symbols=Object.keys(screen['1d'].all_data).filter(s=>s!=='IHSG');
const keys=[...Object.keys(api.studies),'compression','kde','fib','harmonic','shape','structure'];
const rules=api.validate({join:'AND',rules:api.frames.map(tf=>({tf,key:'rsi',op:'between',value:'0,100'}))});
let eligible=0,matched=0;
const start=performance.now(),counts={};
for(const symbol of symbols){
  const data=read('charts/'+symbol),rows={};
  for(const tf of api.frames){
    const candles=data[tf]?.candles;
    if(!candles?.length)continue;
    const row=api.metrics(symbol,tf,data[tf],bench[tf].candles,keys);
    assert.equal(row.close,candles.at(-1).close);
    assert.ok(Object.values(row).every(x=>typeof x!=='number'||Number.isFinite(x)));
    counts[tf]=(counts[tf]||0)+1;
    if(candles.at(-1).time===bench[tf].candles.at(-1).time)rows[tf]=row;
  }
  if(Object.keys(rows).length===3)eligible++;
  if(api.evaluate(rules,rows))matched++;
}
console.log({counts,eligible,matched,ms:Math.round(performance.now()-start),peakKiB:process.resourceUsage().maxRSS});
