const CalendarStudy=(()=>{
  const math=typeof module==='undefined'?Relationships:require('./relationships');
  const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
  function summarize(a){
    const sorted=a.slice().sort((x,y)=>x-y),n=a.length;
    const positive=n?a.filter(x=>x>0).length/n:null;
    // Wilson interval for the positive fraction. Descriptive independence assumption.
    const z=1.959963984540054,den=n+z*z;
    const centre=(n*positive+z*z/2)/den;
    const half=z*Math.sqrt(n*positive*(1-positive)+z*z/4)/den;
    return {n,positive,interval:n>=10?[Math.max(0,centre-half),Math.min(1,centre+half)]:null,mean:mean(a),median:n?(sorted[Math.floor(n/2)]+sorted[Math.floor((n-1)/2)])/2:null};
  }
  function measure(index,bars){
    if(index.length!==bars.length||index.length<2)throw RangeError('Choose at least two sessions');
    const ref=math.returns(index),r=math.returns(bars);
    const dates=index.map(b=>b.time);
    const days=Array.from({length:7},()=>[]),months={},years={};
    r.forEach((v,i)=>{
      const day=dates[i+1];
      if(v!=null)days[new Date(day).getUTCDay()].push(v);
      for(const [group,key] of [[months,day.slice(0,7)],[years,day.slice(0,4)]]){
        if(!Object.hasOwn(group,key))group[key]=0;
        group[key]=v==null||group[key]==null?null:(1+group[key])*(1+v)-1;
      }
    });
    const monthly=Array.from({length:12},()=>[]);
    for(const [key,v] of Object.entries(months)){
      if(v!=null&&key>dates[0].slice(0,7)&&key<dates.at(-1).slice(0,7))monthly[+key.slice(5)-1].push(v);
    }
    const valid=r.filter(Number.isFinite),n=valid.length;
    const full=n===r.length;
    const total=full?bars.at(-1).close/bars[0].close-1:null;
    const bench=index.at(-1).close/index[0].close-1;
    const avg=mean(valid),base=mean(ref);
    const varX=ref.reduce((s,v)=>s+(v-base)**2,0);
    const beta=full&&n>=20&&varX>0?r.reduce((s,v,i)=>s+(v-avg)*(ref[i]-base),0)/varX:null;
    const vol=full&&n>=20?Math.sqrt(252*valid.reduce((s,v)=>s+(v-avg)**2,0)/(n-1)):null;
    return {n,total,relative:full?(1+total)/(1+bench)-1:null,beta,vol,months,years,days:days.map(summarize),monthly:monthly.map(summarize)};
  }
  function range(index,bars){
    const last=index.at(-1),start=Date.parse(last.time)-364*86400000;
    const first=index.findIndex(b=>Date.parse(b.time)>start);
    if(first<1||bars.length!==index.length)return null;
    const window=bars.slice(first);
    if(window.length<2||window.some(b=>!b||!Number.isFinite(b.high)||!Number.isFinite(b.low)||!(b.low>0&&b.high>=b.close&&b.low<=b.close)))return null;
    const end=window.at(-1),high=Math.max(...window.map(b=>b.high)),low=Math.min(...window.map(b=>b.low));
    return {high,low,fromHigh:end.close/high-1,fromLow:end.close/low-1,
      newHigh:end.high>Math.max(...window.slice(0,-1).map(b=>b.high)),newLow:end.low<Math.min(...window.slice(0,-1).map(b=>b.low))};
  }
  return {measure,range};
})();
if(typeof module!=='undefined')module.exports=CalendarStudy;
