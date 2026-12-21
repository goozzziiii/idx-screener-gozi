// Evaluate the existing declarative builder on closed history only.
const screen=require('../../src/analysis/screen');
const supported=new Set(['close','volume','compression',...Object.keys(screen.studies),
  ...'structure kde fib shape kind stage breakout harmonic direction state score confirmed low high distance tp1 tp2 tp3'.split(' ')]);
function historyMatches(group, symbol, frames, reference, preset){
  const comparison=preset==='sma'||preset==='relativeStrength';
  const rules=comparison?[group]:screen.leaves(screen.validate(group));
  if(!rules.length||rules.some(r=>!supported.has(r.key)))throw RangeError('Requires historical study fields');
  const days=new Map();
  for(const tf of new Set(rules.map(r=>r.tf))){
    const keys=[...new Set(rules.filter(r=>r.tf===tf).map(r=>r.key))];
    const ref=reference[tf].flat();
    const changes=new Map();
    for(const segment of frames[tf]){
      const candles=[],volume=[];
      for(const bar of segment){
        candles.push(bar);volume.push({time:bar.time,value:bar.volume});
        changes.set(bar.time,screen.metrics(symbol,tf,{candles,volume},ref.filter(r=>r.time<=bar.time),keys));
      }
    }
    for(const {time} of ref){
      if(!days.has(time))days.set(time,{});
      days.get(time)[tf]=changes.get(time)??{};
    }
  }
  const result=[], latest={};
  for(const time of [...days.keys()].sort((a,b)=>a<b?-1:a>b?1:0)){
    Object.assign(latest,days.get(time));
    // match may bind a different candidate to the same frame for each trial.
    const rows=Object.fromEntries(Object.entries(latest).map(([k,v])=>[k,{...v}]));
    const row=rows[rules[0].tf];
    if(preset==='sma'){
      if(Number.isFinite(row?.sma)&&row.close>row.sma)result.push(time);
    }else if(preset==='relativeStrength'){
      if(Number.isFinite(row?.previous?.relativeIHSG)&&row.relativeIHSG>row.previous.relativeIHSG)result.push(time);
    }else if(screen.match(group,rows)===true)result.push(time);
  }
  return result;
}
module.exports=historyMatches;
if(require.main===module){
  const {group,symbol,frames,reference,preset}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(historyMatches(group,symbol,frames,reference,preset)));
}
