// Emit detached observations before the next bar mutates the stream.
const {harmonicStream,harmonicTargets}=require('../../src/analysis/harmonic');
const {validSwingSeries}=require('../../src/analysis/swings');
function transitions(bars){
  if(!validSwingSeries(bars))throw RangeError('Invalid price or chronology');
  const stream=harmonicStream(), states=new Map(), events=[];
  for(const bar of bars){
    stream.push(bar);
    for(const p of stream.results.values()){
      if(states.get(p.id)===p.state)continue;
      states.set(p.id,p.state);
      const points=p.state==='CONFIRMED'?p.anchors:[...p.anchors,{price:p.prz.projected}];
      events.push({id:p.id, name:p.name, direction:p.direction, score:p.score,
        state:p.state, observed:bar.time, detected:p.detectedAt,
        boundary:p.prz.invalidation, targets:harmonicTargets(points).map(t=>t.price)});
    }
  }
  return events;
}
module.exports=transitions;
if(require.main===module){
  const groups=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  for(const symbol of Object.keys(groups))groups[symbol]=groups[symbol].flatMap(transitions);
  process.stdout.write(JSON.stringify(groups));
}
