// Read-only adapters. One active snapshot per page load, no cross-session storage.
const Intelligence=(()=>{
  const node=typeof module!=='undefined';
  const api=node?require('./contracts'):GoziAnalysis;
  const targets=node?require('./harmonic').harmonicTargets:harmonicTargets;
  const fields={
    marketRank:'Market percentile',sectorRank:'Sector percentile',excess:'vs IHSG (pp)',sectorExcess:'vs sector (pp)',
    rel_ihsg:'Relative change vs IHSG',close:'Price',change_pct:'Change %',volume:'Volume',tx_miliar:'Value · Rp bn',market_cap_t:'Cap · Rp tn',
    vol_ratio:'RVOL · snapshot',beta:'Beta',sector:'Sector',industry:'Industry',crt:'CRT',fvg:'FVG',ifvg:'iFVG',sweep:'Sweep',
    mss_choch:'MSS / CHoCH',ob_tap:'Order block',rsi_div:'RSI divergence',macd_div:'MACD divergence',
    pattern_name:'Legacy pattern',flow_score:'Flow',confluence:'Confluence',structure:'Structure',
    kde:'Nearest KDE',fib:'Nearest Fib cluster',compression:'Squeeze flag',
    shape:'Chart pattern',kind:'Pattern group',stage:'Pattern state',breakout:'Breakout date',
    harmonic:'Harmonic',direction:'Direction',state:'Harmonic state',score:'Conformity',confirmed:'Confirmed',
    low:'PRZ low',high:'PRZ high',distance:'PRZ distance %',tp1:'TP1',tp2:'TP2',tp3:'TP3'
  };
  const specs=node?require('./studies').studySpecs:studySpecs;
  const studies={sma:'SMA 20',ema:'EMA 20',rsi:'RSI 14',macd:'MACD',stochRSI:'Stoch RSI'};
  for(const [id,[title]] of Object.entries(specs))studies[id]=title;
  Object.assign(fields,studies);
  const text='sector industry crt fvg ifvg sweep mss_choch ob_tap rsi_div macd_div pattern_name structure shape kind stage breakout harmonic direction state confirmed'.split(' ');
  const operators=['>=','<=','>','<','=','between','cross above','cross below'];
  const frames=['1d','1w','1m'];
  function validate(group,depth=0){
    if(!group||depth>2||!['AND','OR'].includes(group.join)||!Array.isArray(group.rules)||group.rules.length>16)
      throw Error('Invalid filter group');
    for(const r of group.rules){
      if(r?.rules){validate(r,depth+1);continue;}
      if(!r||!frames.includes(r.tf)||!Object.hasOwn(fields,r.key)||typeof r.value!=='string'||!r.value.trim()||r.value.length>120)
        throw Error('Choose a field, timeframe and value');
      const nums=r.value.split(',').map(x=>x.trim()?Number(x):NaN);
      if(['marketRank','sectorRank','excess','sectorExcess'].includes(r.key)&&r.tf!=='1d')throw Error('Relative ranks require Daily');
      if(text.includes(r.key)?!['is','contains'].includes(r.op):
        !operators.includes(r.op)||nums.length!==(r.op==='between'?2:1)||!nums.every(Number.isFinite)||nums[0]>nums[1])
        throw Error('Use a number or ordered range (low,high)');
    }
    return group;
  }
  const leaves=g=>g.rules.flatMap(r=>r.rules?leaves(r):r);
  function test(r,row){
    const v=row[r.key];
    if(v==null||v===''||v==='—'||v==='-')return null;
    if(text.includes(r.key)){
      const s=String(v).toLowerCase(),query=r.value.trim().toLowerCase();
      return r.op==='is'?s===query:s.includes(query);
    }
    if(!Number.isFinite(v))return null;
    const [a,b]=r.value.split(',').map(Number),prev=row.previous?.[r.key];
    switch(r.op){
      case '>':return v>a;
      case '<':return v<a;
      case '=':return v===a;
      case '>=':return v>=a;
      case '<=':return v<=a;
      case 'between':return v>=a&&v<=b;
      case 'cross above':return Number.isFinite(prev)?prev<=a&&v>a:null;
      case 'cross below':return Number.isFinite(prev)?prev>=a&&v<a:null;
    }
  }
  function evaluate(g,rows){
    const checks=g.rules.map(r=>r.rules?evaluate(r,rows):test(r,rows[r.tf]||{}));
    const pass=g.join==='OR';
    return checks.includes(pass)?pass:checks.includes(null)?null:!pass;
  }
  // Bind all criteria for a given event type and frame to one occurrence.
  // Collapse equivalent truth vectors before searching for a satisfying tuple.
  function match(group,rows){
    const slots=[],rules=leaves(group);
    for(const [tf,row] of Object.entries(rows)){
      for(const list of [row.harmonics,row.patterns]){
        if(!list?.length)continue;
        const checks=rules.filter(r=>r.tf===tf&&Object.hasOwn(list[0],r.key));
        if(!checks.length)continue;
        const seen=new Set();
        const candidates=list.filter(event=>{
          const key=checks.map(r=>String(test(r,event))).join('/');
          if(seen.has(key))return false;
          seen.add(key);return true;
        });
        slots.push({tf,candidates});
      }
    }
    let remaining=4096;
    function visit(i){
      if(!remaining)return null;
      if(i===slots.length){remaining--;return evaluate(group,rows);}
      const {tf,candidates}=slots[i];
      let verdict=false;
      for(const event of candidates){
        Object.assign(rows[tf],event);
        const value=visit(i+1);
        if(value)return true;
        if(value===null)verdict=null;
        if(!remaining)break;
      }
      return verdict;
    }
    return visit(0);
  }
  function metrics(symbol,tf,series,benchmark,keys){
    const {candles,volume=[]}=series;
    const bar=candles.at(-1),row={close:bar.close,previous:{close:candles.at(-2)?.close}};
    const volumes=new Map(volume.map(v=>[v.time,v.value]));
    row.volume=volumes.get(bar.time);
    row.previous.volume=volumes.get(candles.at(-2)?.time);
    const params={benchmark,volume};
    for(const key of keys){
      if(!Object.hasOwn(studies,key)&&key!=='compression')continue;
      const data=api.indicator(key==='compression'?'squeeze':key,candles,params).plots[Number(key==='compression')];
      row[key]=data.at(-1);row.previous[key]=data.at(-2);
    }
    if(!keys.some(k=>'structure kde fib shape kind stage breakout harmonic direction state score confirmed low high distance tp1 tp2 tp3'.split(' ').includes(k)))return row;
    const result=api.analyze({symbol,timeframe:tf,candles,source:'snapshot',levelOptions:{
      kde:keys.includes('kde')?{}:null,fibonacci:keys.includes('fib')?{lookback:150}:null}});
    const recent=type=>result.events.filter(e=>e.typeOfEvent===type&&
      (type!=='structure'||e.scale===1)&&e.detectedAt>=candles[Math.max(0,candles.length-250)].time)
      .sort((a,b)=>a.detectedAt===b.detectedAt?0:a.detectedAt>b.detectedAt?-1:1);
    row.structure=recent('structure')[0]?.label;
    row.patterns=recent('chartPattern').map(p=>({shape:p.name,kind:p.family,stage:p.state,breakout:p.confirmedAt}));
    row.harmonics=recent('harmonic').map(h=>{
      const {low,high,projected}=h.prz;
      const event={harmonic:h.name,state:h.state,direction:h.direction,confirmed:h.confirmedAt,score:h.score,low,high,
        distance:100*Math.max(0,low-row.close,row.close-high)/row.close};
      targets(h.state==='CONFIRMED'?h.anchors:[...h.anchors,{price:projected}]).forEach(t=>event[t.id.toLowerCase()]=t.price);
      return event;
    });
    Object.assign(row,row.patterns[0],row.harmonics[0]);
    for(const [key,levels] of Object.entries(result.levels)){
      row[key==='kde'?'kde':'fib']=levels.sort((a,b)=>Math.abs(a.price-row.close)-Math.abs(b.price-row.close))[0]?.price;
    }
    return row;
  }
  const histories=new Map(),computed=new Map();
  // Keep one archive-sized set of stripped OHLCV only. Cap long histories by bar count too.
  let retained=0;
  function reset(){
    histories.clear();computed.clear();retained=0;
  }
  function trim(){
    while(histories.size>1024||retained>1200000){
      const keys=histories.keys(),first=keys.next().value;
      const victim=first==='IHSG'&&histories.size>1?keys.next().value:first;
      retained-=histories.get(victim).bars||0;
      histories.delete(victim);
    }
  }
  async function history(symbol){
    // Bound retained OHLCV payloads during universe scans. Keep the benchmark hot.
    if(histories.has(symbol)){
      const item=histories.get(symbol);
      histories.delete(symbol);histories.set(symbol,item);return item;
    }
    const pending=market.getCandles(symbol).then(data=>{
      // An empty or malformed success response must not poison retries.
      const daily=data?.['1d']?.candles;
      if(!Array.isArray(daily)||!daily.length||daily.some(b=>typeof b?.time!=='string'))return null;
      return Object.fromEntries(frames.map(tf=>[tf,{candles:data[tf]?.candles||[],volume:data[tf]?.volume||[]}]));
    }).catch(()=>null);
    histories.set(symbol,pending);trim();
    const result=await pending;
    if(histories.get(symbol)===pending){
      if(!result)histories.delete(symbol);
      else{
        pending.bars=frames.reduce((sum,tf)=>sum+result[tf].candles.length,0);
        retained+=pending.bars;trim();
      }
    }
    return result;
  }
  function period(label,day,tf){
    if(!label||!day)return null;
    if(tf==='1m'&&label.slice(0,7)>day.slice(0,7))return null;
    const partial=label>day;
    return {asOf:partial?day:label,partial,periodLabel:tf==='1m'?label.slice(0,7):label};
  }
  function validMonth(data,day){
    const daily=data?.['1d']?.candles,bar=data?.['1m']?.candles?.at(-1);
    if(!bar||daily?.at(-1)?.time!==day||bar.time.slice(0,7)>day.slice(0,7))return false;
    if(bar.time<=day)return true;
    const bars=daily.filter(b=>b.time.slice(0,7)===day.slice(0,7));
    const volume=data['1m'].volume?.at(-1);
    if(volume){
      const values=data['1d'].volume?.filter(b=>b.time.slice(0,7)===day.slice(0,7))||[];
      if(volume.time!==bar.time||values.length!==bars.length||
          values.some((b,i)=>b.time!==bars[i].time||!Number.isFinite(b.value)||b.value<0)||
          values.reduce((sum,b)=>sum+b.value,0)!==volume.value)return false;
    }
    return bars.length>0&&bars.every(b=>b.time<=day)&&
      bar.open===bars[0].open&&bar.close===bars.at(-1).close&&
      bar.high===Math.max(...bars.map(b=>b.high))&&bar.low===Math.min(...bars.map(b=>b.low));
  }
  function snapshot(symbol,tf){
    const base=screenerData[tf]?.all_data?.[symbol];
    const day=screenerData['1d']?.all_data?.[symbol]?.last_date;
    const stamp=period(base?.last_date,day,tf);
    return stamp&&{...base,...stamp,confluence:getConfluenceScore(base).score};
  }
  async function enrich(symbol,tf,keys){
    const version=market.version,id=symbol+'/'+tf;
    const cached=computed.get(id)||{previous:{}};
    const need=keys.filter(k=>!Object.hasOwn(cached,k));
    if(need.length){
      const [data,index]=await Promise.all([history(symbol),history('IHSG')]);
      const series=data?.[tf];
      if(!series?.candles.length||series.candles.at(-1).time!==snapshot(symbol,tf)?.last_date)throw Error('Missing or unaligned series');
      const stamp=snapshot(symbol,tf);
      if(tf==='1m'&&!validMonth(data,snapshot(symbol,'1d').last_date))throw Error('Unverified monthly bar');
      const observed=bars=>bars.map(b=>b.time>stamp.asOf?{...b,time:stamp.asOf}:b);
      const extra=metrics(symbol,tf,stamp.partial?{candles:observed(series.candles),volume:observed(series.volume)}:series,
        stamp.partial?observed((index?.[tf]?.candles||[]).filter(b=>b.time<=stamp.last_date)):index?.[tf]?.candles||[],need);
      Object.assign(cached,extra,{previous:{...cached.previous,...extra.previous}});
      for(const k of need)cached[k]??=null;
      if(version===market.version)computed.set(id,cached);
    }
    return cached;
  }
  return {reset,period,validMonth,fields,text,operators,frames,validate,leaves,test,evaluate,match,metrics,history,snapshot,enrich,studies};
})();
if(typeof module!=='undefined')module.exports=Intelligence;
