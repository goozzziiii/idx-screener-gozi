// Price-only cross-section. The benchmark defines every return interval.
const FactorStudy=(()=>{
  const node=typeof module!=='undefined';
  const rel=node?require('./relationships'):Relationships;
  const {rank}=node?require('./breadth'):MarketMath;
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  const variance=a=>{
    const m=mean(a);
    return a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1);
  };
  // Flat geometric paths can produce rounding noise when divided.
  const constant=a=>Math.max(...a)-Math.min(...a)<=8*Number.EPSILON*Math.max(1,...a.map(Math.abs));
  const annual=a=>constant(a)?0:100*Math.sqrt(252*variance(a));
  const correlation=(x,y)=>constant(x)||constant(y)?null:rel.pair(x,y,'pearson',x.length).r;
  const validDay=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\d$/.test(t)&&
    Number.isFinite(Date.parse(t))&&new Date(t).toISOString().startsWith(t);
  function check(bars){
    let last='';
    for(const b of bars){
      if(!validDay(b?.time)||b.time<=last)return 'Invalid or unordered date';
      if(!Number.isFinite(b.close)||b.close<=0)return 'Invalid close';
      last=b.time;
    }
  }
  function windowOf(index,n,end){
    if(!Number.isInteger(n)||n<2||!validDay(end))throw Error('Invalid selection');
    const prefix=index.filter(b=>b.time<=end);
    const bars=prefix.slice(-n-1);
    if(prefix.slice(0,-n-1).some(b=>b.time>=bars[0].time))throw Error('Overlapping IHSG dates');
    if(bars.length!==n+1||bars.at(-1).time!==end||check(bars))throw Error('Incomplete IHSG window');
    const base=bars[0].close;
    return {n,end,start:bars[0].time,dates:bars.map(b=>b.time),returns:rel.returns(bars),
      path:bars.map(b=>100*(b.close/base-1))};
  }
  function measure(w,symbol,bars){
    const reject=reason=>({symbol,reason});
    if(!Array.isArray(bars)||!bars.length)return reject('History unavailable');
    if(bars.some(b=>typeof b?.time!=='string'))return reject('Invalid or unordered date');
    const slice=bars.filter(b=>b.time>=w.start&&b.time<=w.end);
    const problem=check(slice);
    if(problem)return reject(problem);
    if(slice.at(-1)?.time!==w.end)return reject('Missing last session');
    if(slice.length!==w.dates.length||slice.some((b,i)=>b.time!==w.dates[i]))return reject('Session mismatch');
    const x=rel.returns(slice),y=w.returns;
    const path=slice.map(b=>100*(b.close/slice[0].close-1));
    let peak=0;
    const underwater=slice.map(b=>{
      peak=Math.max(peak,b.close);
      return 100*(b.close/peak-1);
    });
    const active=x.map((r,i)=>r-y[i]);
    const momentum=path.at(-1),vol=annual(x),tracking=annual(active);
    const mx=mean(x),my=mean(y),vy=variance(y);
    const beta=constant(y)?null:constant(x)?0:x.reduce((s,v,i)=>s+(v-mx)*(y[i]-my),0)/((x.length-1)*vy);
    const corr=correlation(x,y);
    if(![vol,tracking,momentum,...path].every(Number.isFinite))return reject('Undefined return');
    return {symbol,momentum,excess:momentum-w.path.at(-1),vol,tracking,corr,
      beta:Number.isFinite(beta)?beta:null,drawdown:Math.min(...underwater),path,underwater,returns:x};
  }
  // Give tied values the same mid-percentile, as in the screener.
  function score(rows){
    const sample=rows.map(r=>r.momentum);
    return rows.map(r=>({...r,percentile:rank(r.momentum,sample)}));
  }
  function rolling(row,w,n=20){
    if(!Number.isInteger(n)||n<2||n>w.n)return [];
    return row.returns.slice(n-1).map((_,i)=>{
      const x=row.returns.slice(i,i+n),y=w.returns.slice(i,i+n);
      return {time:w.dates[i+n],vol:annual(x),corr:correlation(x,y)};
    });
  }
  // End-of-session description. Current window is excluded from its reference distribution.
  function regime(index,end){
    if(!end||index.length<81||index.at(-1)?.time!==end||check(index))return null;
    const returns=rel.returns(index.slice(-273));
    const history=[];
    for(let i=20;i<returns.length;i++)history.push(annual(returns.slice(i-20,i)));
    const vol=annual(returns.slice(-20));
    if(![vol,...history].every(Number.isFinite))return null;
    const percentile=rank(vol,history);
    return {vol,percentile,n:history.length,label:percentile>=80?'Elevated':percentile<=20?'Quiet':'Typical'};
  }
  return {windowOf,measure,score,rolling,regime};
})();
if(typeof module!=='undefined')module.exports=FactorStudy;
