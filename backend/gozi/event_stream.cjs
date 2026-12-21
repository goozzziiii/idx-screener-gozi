// Offline worker. Only prefix data reaches the registered studies and pattern engines.
const analysis = require('../../src/analysis/contracts');
const {validSwingSeries} = require('../../src/analysis/swings');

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
    if (rsi.at(-2)!=null && rsi.at(-2)<=50 && rsi.at(-1)>50) emit('momentum',{rsi:rsi.at(-1)});
    if (rvol.at(-1)>=parameters.volumeRatio) emit('relativeVolume',{rvol:rvol.at(-1)});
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
if (require.main===module) {
  const {symbol,frame,segments,params}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
  process.stdout.write(JSON.stringify(segments.flatMap(bars=>replay(symbol,frame,bars,params))));
}
