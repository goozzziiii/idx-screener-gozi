// Offline worker. Only prefix data reaches the registered studies and pattern engines.
const analysis = require('../../src/analysis/contracts');
const {validSwingSeries} = require('../../src/analysis/swings');

function signal(type, series, i, minimum=2) {
  if(type==='momentum')return series[i-1]!=null && series[i-1]<=50 && series[i]>50;
  if(type==='relativeVolume')return series[i]>=minimum;
  throw RangeError("Unknown study");
}
function replay(symbol, timeframe, bars, parameters) {
  if (!validSwingSeries(bars)) throw RangeError('Invalid candle order or price');
  const events = [], seen = new Set(), candles = [], volume = [];
  let prior;
  for (const bar of bars) {
    candles.push(bar);
    volume.push({time:bar.time, value:bar.volume});
    const view = analysis.analyze({symbol,timeframe,candles,volume,source:'personal',
      inputs:{rsi:{period:14},rvol:{period:20}},sensitivity:{percent:parameters.swing},
      levelOptions:parameters.levels ? {kde:{},fibonacci:{}} : {}});
    const emit = (type, details) => events.push({observed:bar.time, detectedAt:bar.time,
      confirmedAt:bar.time, invalidatedAt:null, state:'CONFIRMED', close:bar.close, ...details, type});
    for (const event of view.events) {
      if (event.typeOfEvent==='pivot') continue;
      const key = JSON.stringify([event.typeOfEvent,event.scale,event.id||event.time,event.state]);
      if (seen.has(key)) continue;
      seen.add(key);
      emit(event.typeOfEvent,event);
      if (event.typeOfEvent==='chartPattern' && event.state==='CONFIRMED') emit('breakout',event);
    }
    const [rsi,rvol] = view.values.map(v=>v.plots[0]);
    if (signal('momentum',rsi,rsi.length-1)) emit('momentum',{rsi:rsi.at(-1)});
    if (signal('relativeVolume',rvol,rvol.length-1,parameters.volumeRatio)) emit('relativeVolume',{rvol:rvol.at(-1)});
    // Compare this candle only with levels already visible at the previous close.
    for (const [type,levels] of Object.entries(prior||{})) {
      const touched = levels.filter(l=>bar.low<=(l.high??l.price) && bar.high>=(l.low??l.price));
      if (touched.length) emit(type,{levels:touched, levelAt:candles.at(-2).time});
    }
    prior=view.levels;
  }
  return events;
}
module.exports = replay;
function study(groups, kind) {
  const result={};
  for(const [s, segments] of Object.entries(groups)){
    result[s]=segments.flatMap(bars=>{
      if(!validSwingSeries(bars))throw RangeError('Invalid series');
      const volume=bars.map(b=>({time:b.time,value:b.volume}));
      const series=analysis.indicator(kind==='momentum'?'rsi':'rvol', bars, {volume}).plots[0];
      return bars.filter((_,i)=>signal(kind,series,i)).map(b=>b.time);
    });
  }
  return result;
}
module.exports.study=study;
if (require.main===module && process.argv[2]==='--study'){
  process.stdout.write(JSON.stringify(study(JSON.parse(require('node:fs').readFileSync(0,'utf8')),process.argv[3])));
} else if (require.main===module) {
  const {symbol,frame,segments,params}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(segments.flatMap(bars=>replay(symbol,frame,bars,params))));
}
