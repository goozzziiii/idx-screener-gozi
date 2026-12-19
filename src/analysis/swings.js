// Directional changes observed at bar close. Extremes and confirmations have separate clocks.
function swingStream({percent=4,atr=0,period=14,minBars=1}={}) {
  if (!(percent>0 && percent<100 && atr>=0 && Number.isInteger(period) && period>0 &&
        Number.isInteger(minBars) && minBars>0)) throw new RangeError('Swing settings');
  const confirmed=[],structure=[];
  let hi,lo,seek=0,last,range=0,index=-1;
  function push(bar) {
    const {time,high,low,close}=bar;
    if (![high,low,close].every(Number.isFinite) || low<=0 || low>close || high<close ||
        time==null || (last && time<=last.time)) throw new RangeError('Unordered or invalid bar');
    const i=++index;
    const tr=Math.max(high,last?.close??high)-Math.min(low,last?.close??low);
    range+= (tr-range)/Math.min(i+1,period);
    last=bar;
    const top={index:i,time,price:high,type:1},bottom={index:i,time,price:low,type:-1};
    if (!hi || high>hi.price) hi=top;
    if (!lo || low<lo.price) lo=bottom;
    if (atr && i+1<period) return;
    const qualifies=p=>i>p.index && (!confirmed.length || p.index-confirmed.at(-1).index>=minBars)
      && p.type*(p.price-close)>=(atr?range*atr:p.price*percent/100) && p.price!==close;
    const possible=[hi,lo].filter(p=>(!seek||seek===p.type) && qualifies(p));
    if (!possible.length) return;
    const p=possible.sort((a,b)=>a.index-b.index)[0];
    const prev=confirmed.at(-1);
    if (prev && (p.price-prev.price)*p.type<=0) return;
    const pivot=Object.freeze({...p,confirmedAt:time,confirmationIndex:i});
    const prior=confirmed.at(-2);
    if (prior) structure.push({...pivot,label:p.price===prior.price?(p.type>0?'EQH':'EQL'):
      (p.price>prior.price?'H':'L')+(p.type>0?'H':'L')});
    confirmed.push(pivot);
    seek=-p.type;
    hi=top;
    lo=bottom;
    return pivot;
  }
  return {push,confirmed,structure,get provisional(){return seek===1?hi:seek===-1?lo:null;}};
}
function swingLevels(bars,options={}) {
  return [1,2].map(scale=>{
    const s=swingStream({...options,percent:Math.min(99,scale*(options.percent??4)),atr:scale*(options.atr||0)});
    bars.forEach(s.push);
    return {scale,confirmed:s.confirmed,structure:s.structure,provisional:s.provisional};
  });
}
if(typeof module!=='undefined') module.exports={swingStream,swingLevels,validSwingSeries};

// Invalid legacy candles must not interrupt rendering or bridge a missing observation.
function validSwingSeries(bars) {
  return bars.every((b,i)=>b&&b.time!=null&&(!i||b.time>bars[i-1].time)
    && [b.low,b.high,b.open,b.close].every(Number.isFinite)&&b.low>0
    && b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close));
}
