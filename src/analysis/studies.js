// GOZI adaptations of Vela classics/math.ts window conventions, HMA and ALMA.
// Apache-2.0. See docs/licenses/Vela.txt. Aligned nulls and grouped plots for GOZI.
const studySpecs={
  sar:['Parabolic SAR',0],ichimoku:['Ichimoku · 9 / 26 / 52',0],squeeze:['TTM Squeeze · momentum / compression',20,1],
  wma:['Weighted MA',20],rma:['Wilder RMA',14],hma:['Hull MA',20],dema:['DEMA',20],tema:['TEMA',20],
  kama:['KAMA',10],alma:['ALMA',20],vwma:['VWMA',20],donchian:['Donchian Channel',20],
  supertrend:['SuperTrend',10],boll:['Bollinger Bands',20],kc:['Keltner Channel',20],
  regression:['Linear regression',20],atr:['ATR',14,1],roc:['Rate of Change',12,1],
  stochPrice:['Stochastic %K / %D',14,1],wr:['Williams %R',14,1],cci:['CCI',20,1],
  ao:['Awesome Oscillator',34,1],dmi:['ADX / +DI / −DI',14,1],
  bandwidth:['Bollinger Band Width',20,1],hv:['Historical volatility · annualized %',20,1],
  obv:['OBV',0,1],cmf:['Chaikin Money Flow',20,1],mfi:['Money Flow Index',14,1],
  volumeMA:['Volume SMA',20,1],rvol:['Relative volume',20,1],adl:['Accumulation / Distribution',0,1],
  zscore:['Z-Score',20,1],stddev:['Standard deviation',20,1],
  relativeIHSG:['Relative Strength / IHSG',0,1]
};
const adjustableSource=new Set('wma rma hma dema tema kama alma vwma boll kc regression roc bandwidth hv zscore stddev'.split(' '));
function studyValues(key,bars,{period:n=studySpecs[key][1],source='close',volume=[],benchmark=[]}={}) {
  const finite=Number.isFinite;
  const sum=a=>a.reduce((s,x)=>s+x,0), mean=a=>sum(a)/a.length;
  const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
  const safe=(x,y)=>y?x/y:null;
  const roll=(a,len,fn=mean)=>a.map((_,i)=>{
    if(i+1<len)return null;
    const w=a.slice(i+1-len,i+1);
    return w.every(finite)?fn(w,i):null;
  });
  const combine=(a,b,f)=>a.map((x,i)=>finite(x)&&finite(b[i])?f(x,b[i],i):null);
  function smooth(a,len,alpha=2/(len+1)) {
    let count=0,value=0;
    return a.map(x=>{
      if(!finite(x)){count=value=0;return null;}
      if(++count<=len)value+=(x-value)/count;
      else value+=alpha*(x-value);
      return count<len?null:value;
    });
  }
  const wma=(a,len)=>roll(a,len,w=>sum(w.map((x,j)=>x*(j+1)))*2/(len*(len+1)));
  const valid=bars.map(b=>b && [b.high,b.low,b.close].every(finite)&&b.low>0&&b.low<=b.close&&b.close<=b.high);
  const field=k=>bars.map((b,i)=>valid[i]&&finite(b[k])&&b[k]>0?b[k]:null);
  const h=field('high'),l=field('low'),c=field('close'),x=adjustableSource.has(key)?field(source):c;
  const vol=new Map(volume.map(b=>[b.time,b.value]));
  const v=bars.map((b,i)=>{const z=vol.get(b?.time);return valid[i]&&finite(z)&&z>=0?z:null;});
  const diff=(a,f=(x,y)=>x-y)=>a.map((z,i)=>finite(z)&&finite(a[i-1])?f(z,a[i-1]):null);
  const mid=combine(h,l,(a,b)=>(a+b)/2),typ=combine(mid,c,(a,b)=>(2*a+b)/3);
  const tr=combine(h,l,(a,b,i)=>Math.max(a,c[i-1]??a)-Math.min(b,c[i-1]??b));
  const atr=()=>smooth(tr,n,1/n);
  const channel=(m,w,k)=>[m,combine(m,w,(a,b)=>a+k*b),combine(m,w,(a,b)=>a-k*b)];
  const regression=w=>mean(w)+6*sum(w.map((z,j)=>z*(j-(n-1)/2)))/(n*(n+1));
  switch(key){
    case 'ichimoku':{
      const center=len=>combine(roll(h,len,w=>Math.max(...w)),roll(l,len,w=>Math.min(...w)),(a,b)=>(a+b)/2);
      const tenkan=center(9),kijun=center(26),shift=a=>a.map((_,i)=>a[i-26]??null);
      return [tenkan,kijun,shift(combine(tenkan,kijun,(a,b)=>(a+b)/2)),shift(center(52))];
    }
    case 'sar':{
      let bull,extreme,stop,step;
      return [c.map((z,i)=>{
        if(!finite(z)||!finite(c[i-1])){stop=null;return null;}
        if(stop==null){
          bull=z>=c[i-1];step=.02;
          extreme=bull?Math.max(h[i-1],h[i]):Math.min(l[i-1],l[i]);
          return stop=bull?Math.min(l[i-1],l[i]):Math.max(h[i-1],h[i]);
        }
        stop+=step*(extreme-stop);
        stop=bull?Math.min(stop,l[i-1],l[i-2]):Math.max(stop,h[i-1],h[i-2]);
        if(bull?l[i]<stop:h[i]>stop){
          stop=extreme;bull=!bull;extreme=bull?h[i]:l[i];step=.02;
        }else if(bull?h[i]>extreme:l[i]<extreme){
          extreme=bull?h[i]:l[i];step=Math.min(.2,step+.02);
        }
        return stop;
      })];
    }
    case 'squeeze':{
      const center=combine(roll(h,n,w=>Math.max(...w)),roll(l,n,w=>Math.min(...w)),(a,b)=>(a+b)/2);
      const momentum=combine(center,roll(c,n),(a,b,i)=>c[i]-(a+b)/2);
      const state=combine(roll(c,n,sd),roll(tr,n),(a,b)=>Number(2*a<1.5*b));
      return [roll(momentum,n,regression),state];
    }
    case 'wma':return [wma(x,n)];
    case 'rma':return [smooth(x,n,1/n)];
    case 'hma':return [wma(combine(wma(x,Math.floor(n/2)),wma(x,n),(a,b)=>2*a-b),Math.round(Math.sqrt(n)))];
    case 'alma':{
      const weights=Array.from({length:n},(_,i)=>Math.exp(-.5*((i-.85*(n-1))*6/n)**2));
      return [roll(x,n,w=>sum(w.map((z,i)=>z*weights[i]))/sum(weights))];
    }
    case 'dema':case 'tema':{
      const a=smooth(x,n),b=smooth(a,n);
      return [key==='dema'?combine(a,b,(u,w)=>2*u-w):combine(combine(a,b,(u,w)=>3*(u-w)),smooth(b,n),(u,w)=>u+w)];
    }
    case 'kama':{
      let prev=null;
      return [roll(x,n+1,(w,i)=>{
        const er=Math.abs(w[n]-w[0])/(sum(w.slice(1).map((a,j)=>Math.abs(a-w[j])))||1);
        if(prev===null||!finite(x[i-n-1]))prev=w[n-1];
        prev+=(w[n]-prev)*(2/31+er*(2/3-2/31))**2;
        return prev;
      })];
    }
    case 'vwma':return [combine(roll(combine(x,v,(a,b)=>a*b),n),roll(v,n),safe)];
    case 'donchian':case 'wr':case 'stochPrice':{
      const hi=roll(h,n,w=>Math.max(...w)),lo=roll(l,n,w=>Math.min(...w));
      if(key==='donchian')return [combine(hi,lo,(a,b)=>(a+b)/2),hi,lo];
      const k=combine(hi,lo,(a,b,i)=>safe(100*(c[i]-(key==='wr'?a:b)),a-b));
      return key==='wr'?[k]:[k,roll(k,3)];
    }
    case 'atr':return [atr()];
    case 'supertrend':{
      let up,down,bull=false;
      return [atr().map((a,i)=>{
        if(a===null){up=down=undefined;bull=false;return null;}
        const u=mid[i]+3*a,d=mid[i]-3*a;
        up=up===undefined||c[i-1]>up?u:Math.min(up,u);
        down=down===undefined||c[i-1]<down?d:Math.max(down,d);
        bull=bull?c[i]>=down:c[i]>up;
        return bull?down:up;
      })];
    }
    case 'dmi':{
      const pos=diff(h),neg=diff(l,(a,b)=>b-a),ranges=smooth(tr.map((z,i)=>pos[i]==null?null:z),n,1/n);
      const di=(a,b)=>combine(smooth(combine(a,b,(u,v)=>u>v&&u>0?u:0),n,1/n),ranges,(a,b)=>safe(100*a,b));
      const plus=di(pos,neg),minus=di(neg,pos);
      return [smooth(combine(plus,minus,(a,b)=>safe(100*Math.abs(a-b),a+b)),n,1/n),plus,minus];
    }
    case 'boll':return channel(roll(x,n),roll(x,n,sd),2);
    case 'kc':return channel(smooth(x,n),atr(),2);
    case 'bandwidth':return [roll(x,n,w=>400*sd(w)/mean(w))];
    case 'hv':return [roll(diff(x,(a,b)=>Math.log(a/b)),n,w=>100*sd(w)*Math.sqrt(252*n/(n-1)))];
    case 'roc':return [roll(x,n+1,w=>100*(w[n]/w[0]-1))];
    case 'ao':return [combine(roll(mid,5),roll(mid,n),(a,b)=>a-b)];
    case 'cci':return [roll(typ,n,w=>{const m=mean(w);return safe(w[n-1]-m,.015*mean(w.map(a=>Math.abs(a-m))));})];
    case 'volumeMA':return [roll(v,n)];
    case 'rvol':return [combine(v,[null,...roll(v,n)],safe)];
    case 'adl':case 'cmf':case 'obv':{
      let total=0;
      const flow=combine(v,c,(a,b,i)=>key==='obv'?a*Math.sign(b-(c[i-1]??b)):a*(2*b-h[i]-l[i])/(h[i]-l[i]||1));
      if(key==='cmf')return [combine(roll(flow,n),roll(v,n),safe)];
      return [flow.map((z,i)=>{
        if(z===null){total=0;return null;}
        if(key==='obv'&&v[i-1]==null)return 0;
        return total+=z;
      })];
    }
    case 'mfi':return [roll(combine(diff(typ),v,(d,a,i)=>Math.sign(d)*typ[i]*a),n,
      w=>safe(100*sum(w.filter(a=>a>0)),sum(w.map(Math.abs))))];
    case 'regression':return [roll(x,n,regression)];
    case 'stddev':return [roll(x,n,sd)];
    case 'zscore':return [roll(x,n,w=>safe(w[n-1]-mean(w),sd(w)))];
    case 'relativeIHSG':{
      const ref=new Map(benchmark.map(b=>[b.time,b.close]));
      return [combine(c,bars.map(b=>ref.get(b?.time)),(a,b)=>b>0?a/b:null)];
    }
    default:throw new RangeError(key);
  }
}
if(typeof module!=='undefined') module.exports={studyValues,studySpecs};
