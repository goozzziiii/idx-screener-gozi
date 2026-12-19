// KDE uses observed closes only. Fibonacci confluence uses confirmed swings only.
const GoziLevels=(()=>{
  function sample(bars,lookback,limit){
    if(!Number.isInteger(lookback)||lookback<2||lookback>2000||!Number.isInteger(limit)||limit<1||limit>20)
      throw RangeError('Invalid level window');
    return bars.slice(-lookback);
  }
  function kde(bars,{lookback=150,bandwidth=1,limit=4}={}){
    const a=sample(bars,lookback,limit).map(b=>b.close);
    if(a.length<2)return [];
    if(!(bandwidth>0&&bandwidth<=100)||!a.every(x=>Number.isFinite(x)&&x>0))throw RangeError('Invalid KDE input');
    const h=a.at(-1)*bandwidth/100;
    const min=Math.min(...a),max=Math.max(...a);
    const density=x=>a.reduce((s,p)=>s+Math.exp(-.5*((p-x)/h)**2),0)/(a.length*h*Math.sqrt(2*Math.PI));
    const bins=Math.min(1024,Math.max(64,Math.ceil(5*(max-min)/h)));
    const step=(max-min)/bins;
    const curve=Array.from({length:bins+1},(_,i)=>density(min+i*step));
    const peaks=[];
    for(let i=0;i<=bins;i++){
      if((i&&curve[i]<=curve[i-1])||(i<bins&&curve[i]<curve[i+1]))continue;
      let left=Math.max(min,min+(i-1)*step),right=Math.min(max,min+(i+1)*step);
      for(let j=0;j<22&&left<right;j++){
        const third=(right-left)/3;
        if(density(left+third)<density(right-third))left+=third;else right-=third;
      }
      const price=(left+right)/2;
      peaks.push({price,density:density(price),bandwidth:h,observations:a.length,
        nearby:a.filter(p=>Math.abs(p-price)<=h).length,asOf:bars.at(-1).time});
    }
    return peaks.sort((a,b)=>b.density-a.density).slice(0,limit);
  }
  function fibonacci(bars,scales,{lookback=200,limit=4,tolerance=.5,atrMultiple=0,
    retracements=[.382,.5,.618,.786],extensions=[1.272,1.618]}={}){
    const window=sample(bars,lookback,limit);
    if(!window.length)return [];
    if(!(tolerance>0&&tolerance<=10&&atrMultiple>=0&&atrMultiple<=10))throw RangeError('Invalid tolerance');
    const levels=(v,min,max)=>{
      const a=Array.isArray(v)?v:String(v).split(',').map(Number);
      if(a.length>20||!a.every(r=>Number.isFinite(r)&&r>min&&r<=max))throw RangeError('Invalid Fibonacci levels');
      return [...new Set(a)];
    };
    const retrace=levels(retracements,0,1),extend=levels(extensions,1,10);
    const study=typeof module==='undefined'?studyValues:require('./studies').studyValues;
    const atr=atrMultiple?study('atr',bars)[0].at(-1):0;
    if(atrMultiple&&!(atr>0))return [];
    const sources=[],seen=new Set();
    for(const {confirmed} of scales){
      for(let i=1;i<confirmed.length;i++){
        const a=confirmed[i-1],b=confirmed[i];
        if(a.index<bars.length-window.length||!(b.confirmationIndex<bars.length)||
           !(a.confirmationIndex<=b.index)||a.price===b.price)continue;
        const id=a.time+'/'+b.time;
        if(seen.has(id))continue;
        seen.add(id);
        for(const [kind,ratios] of [['retracement',retrace],['extension',extend]]){
          for(const ratio of ratios){
            const price=kind==='retracement'?b.price-(b.price-a.price)*ratio:a.price+(b.price-a.price)*ratio;
            if(price>0)sources.push({id,kind,ratio,price,confirmedAt:b.confirmedAt});
          }
        }
      }
    }
    sources.sort((a,b)=>a.price-b.price);
    const clusters=[];
    for(let i=0;i<sources.length;){
      const low=sources[i].price;
      const width=atrMultiple?atr*atrMultiple:low*tolerance/100;
      let j=i+1;
      while(j<sources.length&&sources[j].price-low<=width)j++;
      const group=sources.slice(i,j);
      const swings=new Set(group.map(s=>s.id)).size;
      if(swings>=2){
        const high=group.at(-1).price;
        clusters.push({low,high,price:(low+high)/2,swings,sources:group,asOf:bars.at(-1).time});
      }
      i=j;
    }
    return clusters.sort((a,b)=>b.swings-a.swings||a.high-a.low-(b.high-b.low)).slice(0,limit);
  }
  return {kde,fibonacci};
})();
if(typeof module!=='undefined')module.exports=GoziLevels;
