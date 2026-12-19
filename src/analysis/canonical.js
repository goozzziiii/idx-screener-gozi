// Named numeric contract. Legacy chart/strategy calculations remain the default.
const mathVersion='GOZI-TA-1.4.1';
const classicPeriods={sma:20,ema:20,rsi:14,macd:26,stochRSI:10};
let precisionMode=typeof preferences!=='undefined'&&preferences.read('mathVersion')===mathVersion;

function classicValues(id,bars,{period=classicPeriods[id],fast=12,signal=9,window=10,k=5,d=5}={}){
  if(![period,fast,signal,window,k,d].every(n=>Number.isInteger(n)&&n>0))throw RangeError('Invalid period');
  const finite=Number.isFinite;
  const close=bars.map(b=>finite(b?.close)&&b.close>0?b.close:null);
  function average(a,n,alpha=0){
    let total=0,count=0,value=0;
    return a.map((x,i)=>{
      if(!finite(x)){total=count=value=0;return null;}
      count++;
      if(count<=n||alpha===0){
        total+=x;
        if(count>n)total-=a[i-n];
        value=total/n;
      }else value+=alpha*(x-value);
      return count<n?null:value;
    });
  }
  const ema=(a,n)=>average(a,n,2/(n+1));
  const sub=(a,b)=>a.map((x,i)=>finite(x)&&finite(b[i])?x-b[i]:null);
  if(id==='sma')return [average(close,period)];
  if(id==='ema')return [ema(close,period)];
  if(id==='macd'){
    const line=sub(ema(close,fast),ema(close,period)),sig=ema(line,signal);
    return [line,sig,sub(line,sig)];
  }
  if(!['rsi','stochRSI'].includes(id))throw RangeError(id);
  const changes=sub(close,[null,...close]);
  const side=sign=>average(changes.map(v=>v==null?null:Math.max(0,sign*v)),period,1/period);
  const losses=side(-1);
  const rsi=side(1).map((gain,i)=>gain===null?null:gain+losses[i]===0?50:100*gain/(gain+losses[i]));
  if(id==='rsi')return [rsi];
  const raw=rsi.map((z,i)=>{
    const w=rsi.slice(Math.max(0,i+1-window),i+1);
    if(w.length!==window||!w.every(finite))return null;
    const min=Math.min(...w),max=Math.max(...w);
    return max-min<1e-12?50:100*(z-min)/(max-min);
  });
  const a=average(raw,k);
  return [a,average(a,d)];
}
function alignedPoints(bars,arr){
  return arr.map((value,i)=>value==null?{time:bars[i].time}:{time:bars[i].time,value});
}
if(typeof module!=='undefined')module.exports={classicValues,classicPeriods,mathVersion};
