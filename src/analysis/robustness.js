// Closed, non-overlapping execution windows. Fixed specification, no test-set search.
const Robustness=(()=>{
  const perf=typeof module==='undefined'?PerformanceStudy:require('./performance');
  function split(n,gap=1){
    if(!Number.isInteger(n)||!Number.isInteger(gap)||gap<1)throw RangeError('Invalid embargo');
    const a=Math.floor(.6*n),b=Math.floor(.8*n);
    const windows=[[0,a],[a+gap,b],[b+gap,n]];
    if(windows.some(([l,r])=>r-l<50))throw RangeError('Need at least 50 bars per split after embargo');
    return windows;
  }
  function simulate(values,seed=1616,block=10){
    if(!Number.isInteger(seed)||!Number.isInteger(block)||block<1||values.some(v=>!Number.isFinite(v)||v<=-1))
      throw RangeError('Invalid simulation');
    if(values.length<10*block||values.filter(v=>v!==0).length<10)return null;
    const n=values.length;
    let state=seed>>>0;
    function draw(){
      state=(Math.imul(1664525,state)+1013904223)>>>0;
      return Math.floor(state/4294967296*n);
    }
    const growth=[],loss=[];
    for(let m=0;m<1000;m++){
      let equity=1,peak=1,dd=0,j=0;
      for(let i=0;i<n;i++){
        if(i%block===0)j=draw();
        equity*=1+values[j++%n];
        peak=Math.max(peak,equity);dd=Math.min(dd,equity/peak-1);
      }
      growth.push(equity-1);loss.push(dd);
    }
    function interval(a){
      a.sort((x,y)=>x-y);
      return [.025,.5,.975].map(q=>{
        const pos=q*(a.length-1),i=Math.floor(pos);
        return a[i]+(a[i+1]-a[i])*(pos-i);
      });
    }
    return {seed,block,returnCI:interval(growth),drawdown:interval(loss)};
  }
  // Right-align complete forward blocks on the validation cutoff. Never use the test tail.
  function windows(n,{gap=1,pastBars=0,forwardBars=0}={}){
    const [train,validation,test]=split(n,gap);
    const width=forwardBars||validation[1]-validation[0];
    if(![pastBars,forwardBars].every(x=>Number.isSafeInteger(x)&&(x===0||x>=50)))
      throw RangeError('Each window needs 50 or more whole bars');
    const folds=[];
    for(let end=validation[1];end-width-gap>=(pastBars||50)&&folds.length<12;end-=width+gap){
      const pivot=end-width,cutoff=pivot-gap;
      folds.unshift({past:[pastBars?cutoff-pastBars:0,cutoff],future:[pivot,end]});
    }
    if(!folds.length)throw RangeError('Windows exceed development history. Shorten past or forward bars.');
    return {train,validation,test,folds};
  }
  function forwardSummary(folds){
    const blocks=folds.map(f=>f.future);
    const sorted=blocks.map(b=>b.total).sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);
    return {count:blocks.length,active:blocks.filter(b=>b.trades>0).length,
      trades:blocks.reduce((s,b)=>s+b.trades,0),
      median:sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2,
      worst:Math.min(...blocks.map(b=>b.dd))};
  }
  function validate(data,options,frame,evaluate,settings={}){
    const {gap=1,seed=1616,targetShock=0}=settings;
    if(![0,.1,.25,.5].includes(targetShock))throw RangeError('Invalid target shock');
    if(options.mode!=='next')throw RangeError('Choose Next open before running validation');
    const {candles,volume}=data;
    if(!Array.isArray(volume)||new Set(volume.map(v=>v.time)).size!==volume.length||
      candles.some((c,i)=>!c?.time||i&&candles[i-1].time>=c.time))throw RangeError('Invalid observation order');
    const {train,validation,test,folds:plan}=windows(candles.length,settings);
    const spans=[train,validation,test,...plan.flatMap(f=>[f.past,f.future])];
    if(spans.some(([left,right])=>right-left<settings.minimumBars))
      throw RangeError('Window too short for indicator warm-up and next-open execution');
    const cache=new Map();
    function run([start,end],risk=1,extraFee=0,extraSlip=0,targetScale=1){
      const key=[start,end,risk,extraFee,extraSlip,targetScale].join('/');
      if(cache.has(key))return cache.get(key);
      const bars=candles.slice(start,end),first=bars[0].time,last=bars.at(-1).time;
      const inputs={...options,riskPct:options.riskPct*risk,feeBuy:options.feeBuy+extraFee,
        feeSell:options.feeSell+extraFee,bps:options.bps+extraSlip};
      if(targetScale!==1)inputs.targetScale=targetScale;
      const result=evaluate({candles:bars,volume:volume.filter(v=>v.time>=first&&v.time<=last)},inputs);
      if(result.openPosition)throw Error('Incomplete exit at boundary');
      const report=perf.stats(result,options.initCapital,frame);
      const out={first,last,bars:bars.length,trades:result.trades.length,total:report.metrics.total,
        dd:report.metrics.worst,returns:report.curve.map((b,i)=>b.value/(report.curve[i-1]?.value??options.initCapital)-1)};
      cache.set(key,out);
      return out;
    }
    const base=run(train),sensitivity=[];
    // Train only. Scenarios are never used for ranking or parameter selection.
    for(const risk of [.5,1,1.5]){
      const values=[];
      for(const [fee,slip] of [[0,0],[.001,0],[0,10],[.001,10]]){
        values.push(options.bps+slip>1000||Math.max(options.feeBuy,options.feeSell)+fee>=1?
          null:run(train,risk,fee,slip).total);
      }
      sensitivity.push({risk,values});
    }
    const targets=targetShock?[1-targetShock,1,1+targetShock].map(scale=>({
      scale,...run(train,1,0,0,scale)
    })):[];
    const folds=plan.map(({past,future})=>({past:run(past),future:run(future)}));
    const simulation=simulate(base.returns,seed);
    return {train:base,validation:run(validation),folds,forward:forwardSummary(folds),
      sensitivity,targets,simulation,gap,test:run(test)};
  }
  return {validate,simulate,split,windows};
})();
if(typeof module!=='undefined')module.exports=Robustness;
