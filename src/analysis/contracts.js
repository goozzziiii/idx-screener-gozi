// Provider-neutral, JSON-serializable results. One instrument and closed-bar prefix per call.
const GoziAnalysis=(()=>{
  const node=typeof module!=='undefined';
  const classic=node?require('./canonical'):{classicPeriods,classicValues,mathVersion};
  const studies=node?require('./studies'):{studySpecs,studyValues};
  const swings=node?require('./swings'):{swingLevels,validSwingSeries};
  const harmonics=node?require('./harmonic'):{harmonicStream};
  const shapes=node?require('./patterns'):{detectShapes};
  const version='gozi.analysis/1.4.1';
  function indicator(id,bars,params={}){
    const simple=Object.hasOwn(classic.classicPeriods,id);
    if(!simple&&!Object.hasOwn(studies.studySpecs,id))throw RangeError('Unknown indicator');
    const period=params.period??(simple?classic.classicPeriods[id]:studies.studySpecs[id][1]);
    if(!Number.isInteger(period)||period<0||period>500||(!simple&&studies.studySpecs[id][1]&&period<2))
      throw RangeError('Invalid period');
    const plots=(simple?classic.classicValues:studies.studyValues)(id,bars,params);
    return {id,period,version:classic.mathVersion,plots};
  }
  function event(type,p){
    const last=(p.anchors||p.points)?.at(-1)??p;
    const state=p.state||'CONFIRMED';
    return {...p,typeOfEvent:type,state,occurredAt:last.time,detectedAt:p.detectedAt??p.confirmedAt,
      confirmedAt:p.confirmedAt??null,invalidatedAt:state==='INVALIDATED'?p.endedAt:null,
      expiredAt:state==='EXPIRED'?p.endedAt:null};
  }
  function analyze({symbol,timeframe,candles,volume=[],benchmark=[],source,revision=null,
    cutoff,expectedThrough,receivedAt=null,inputs={},sensitivity={},levelOptions={}}){
    if(!symbol||!timeframe||!source)throw TypeError('Instrument, timeframe and source required');
    const bars=cutoff==null?candles:candles.filter(b=>b.time<=cutoff);
    if(!bars.length||!swings.validSwingSeries(bars))throw RangeError('Invalid OHLC history');
    const asOf=bars.at(-1).time;
    const values=Object.entries(inputs).map(([id,params])=>indicator(id,bars,{...params,volume,benchmark}));
    const scales=swings.swingLevels(bars,sensitivity);
    const stream=harmonics.harmonicStream(sensitivity);
    bars.forEach(stream.push);
    const events=[];
    for(const {scale,confirmed,structure} of scales){
      for(const p of confirmed)events.push(event('pivot',{scale,...p}));
      for(const p of structure)events.push(event('structure',{scale,...p}));
    }
    for(const p of stream.results.values())events.push(event('harmonic',p));
    for(const p of shapes.detectShapes(bars,scales,sensitivity))events.push(event('chartPattern',p));
    const levels={};
    if(levelOptions.kde||levelOptions.fibonacci){
      const engine=node?require('./levels'):GoziLevels;
      if(levelOptions.kde)levels.kde=engine.kde(bars,levelOptions.kde);
      if(levelOptions.fibonacci){
        const params=levelOptions.fibonacci;
        const legs=params.percent==null?scales:swings.swingLevels(bars,{percent:params.percent});
        levels.fibonacci=engine.fibonacci(bars,legs,params);
      }
    }
    return {version,symbol,timeframe,source,revision,asOf,receivedAt,
      stale:expectedThrough==null?null:asOf<expectedThrough,
      times:bars.map(b=>b.time),inputs,sensitivity,levelOptions,values,events,levels};
  }
  return Object.freeze({version,indicator,analyze});
})();
if(typeof module!=='undefined')module.exports=GoziAnalysis;
