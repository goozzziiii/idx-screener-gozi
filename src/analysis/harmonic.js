// Ratio bands adapted from TechnicalAnalysisAutomation/harmonic_patterns.py (MIT).
// GOZI uses intersecting completion bands and explicit confirmation timestamps.
const harmonicRules={
  '5-0':[[1.13,1.618],[1.618,2.24],[.5,.5],[1,1]],
  ABCD:[null,[.382,.886],[1.13,2.618],[1,1]],
  'Alternate ABCD':[null,[.382,.886],[1.27,4.236],[1.27,1.618]],
  Gartley:[[.618,.618],[.382,.886],[1.13,1.618],[.786,.786]],
  Bat:[[.382,.5],[.382,.886],[1.618,2.618],[.886,.886]],
  'Alternate Bat':[[.382,.382],[.382,.886],[2,3.618],[1.13,1.13]],
  Butterfly:[[.786,.786],[.382,.886],[1.618,2.24],[1.27,1.41]],
  Crab:[[.382,.618],[.382,.886],[2.618,3.618],[1.618,1.618]],
  'Deep Crab':[[.886,.886],[.382,.886],[2,3.618],[1.618,1.618]],
  Cypher:[[.382,.618],[1.272,1.414],[1.13,2.618],[.786,.786]],
  Shark:[[.382,.886],[1.13,1.618],[1.618,2.24],[.886,1.13]]
};
function harmonicProjection(name,anchors,tolerance=.03){
  const [first,second,extension,terminal]=harmonicRules[name];
  const five=name==='5-0',short=!first,cypher=name==='Cypher',shark=name==='Shark';
  if(anchors.length!==(short?3:4)||!(tolerance>0&&tolerance<=.2))return;
  const durations=[];
  for(const [i,p] of anchors.entries()){
    if(p.time==null||!Number.isFinite(p.price)||p.price<=0||!Number.isInteger(p.index))return;
    if(i){
      const prev=anchors[i-1];
      if(p.index<=prev.index||p.time<=prev.time||p.price===prev.price)return;
      if(i>=2&&(p.price-prev.price)*(prev.price-anchors[i-2].price)>=0)return;
      durations.push(p.index-prev.index);
    }
  }
  const [a,b,c]=anchors.slice(-3).map(p=>p.price),x=anchors[0].price;
  const ab=Math.abs(a-b),bc=Math.abs(b-c),xa=Math.abs(x-a),xc=Math.abs(x-c);
  const sign=Math.sign(c-b);
  if(cypher&&(c-a)*sign<=0)return;
  if(five&&((x-b)*sign<=0||(c-a)*sign<=0))return;
  const ratios=[];
  function measure(label,value,band){
    const nearest=Math.max(band[0],Math.min(band[1],value));
    const error=Math.abs(Math.log(value/nearest))/Math.log1p(tolerance);
    ratios.push({label,value,band,error});
    return error<=1+1e-10;
  }
  if(first&&!measure(shark?'XA/OX':'AB/XA',ab/xa,first))return;
  if(!measure(cypher?'XC/XA':shark?'AB/XA':'BC/AB',cypher?xc/xa:bc/ab,second))return;
  const legs=[
    {label:shark?'BC/AB':'CD/BC',base:c,length:bc,band:extension},
    {label:short||five?'CD/AB':cypher?'CD/XC':shark?'XC/OX':'AD/XA',
      base:short||cypher||five?c:a,length:short||five?ab:cypher?xc:xa,band:terminal}
  ];
  const components=legs.map(({base,length,band,label})=>{
    const bounds=[band[0]/(1+tolerance),band[1]*(1+tolerance)].map(v=>base-sign*length*v);
    return {label,low:Math.min(...bounds),high:Math.max(...bounds)};
  });
  const low=Math.max(...components.map(p=>p.low)),high=Math.min(...components.map(p=>p.high));
  if(!(low>0&&high>=low))return;
  if(five?sign*((sign>0?low:high)-b)<=0:sign*(b-(sign>0?high:low))<=0)return;
  const projected=(low+high)/2, invalidation=sign>0?low:high;
  const prz={low,high,width:high-low,projected,invalidation,components};
  function evaluate(price=projected){
    if(price<low||price>high)return;
    ratios.splice(short?1:2);
    for(const leg of legs)if(!measure(leg.label,sign*(leg.base-price)/leg.length,leg.band))return;
    const parts={
      fibonacci:1-ratios.reduce((s,r)=>s+Math.min(1,r.error),0)/ratios.length,
      convergence:1/(1+prz.width/Math.abs(price-c)),geometry:1,
      consistency:Math.min(...durations)/Math.max(...durations)
    };
    const score=Math.round(100*(.55*parts.fibonacci+.2*parts.convergence+.1*parts.geometry+.15*parts.consistency));
    return {score,parts,ratios:ratios.slice()};
  }
  const projection=evaluate();
  if(!projection)return;
  return {prz,evaluate,projection,sign,labels:short?'ABCD':shark?'OXABC':'XABCD'};
}
function harmonicStream(options={}){
  const {percent=4,minBars=1,maxBars=100,fibTol=.03,atr=0}=options;
  const make=typeof module==='undefined'?swingStream:require('./swings').swingStream;
  const streams=[1,2].map(scale=>make({percent:percent*scale,atr:atr*scale,minBars}));
  const results=new Map(),open=new Map();
  let index=-1;
  function push(bar){
    const pivots=streams.map(stream=>stream.push(bar));
    index++;
    streams.forEach((stream,level)=>{
      const pivot=pivots[level];
      for(const [id,entry] of open){
        const {item,zone}=entry;
        if(item.level!==level)continue;
        const last=item.anchors.at(-1),{low,high}=zone.prz;
        if(index-last.index>maxBars)item.state='EXPIRED';
        else if(zone.sign>0?bar.low<low:bar.high>high)item.state='INVALIDATED';
        else if(pivot){
          const match=zone.evaluate(pivot.price);
          if(match&&pivot.index>last.index&&pivot.type===-last.type){
            Object.assign(item,match,{state:'CONFIRMED',anchors:[...item.anchors,pivot],confirmedAt:bar.time});
          }else item.state='INVALIDATED';
        }else if(bar.high>=low&&bar.low<=high){
          item.reachedAt??=bar.time;item.state='PRZ_REACHED';
        }
        if(!['FORMING','PRZ_REACHED'].includes(item.state)){
          item.endedAt=bar.time;open.delete(id);
        }
      }
      if(!pivot)return;
      for(const [name,[first]] of Object.entries(harmonicRules)){
        const points=stream.confirmed.slice(first?-4:-3);
        if(points.some((p,i)=>i&&p.index-points[i-1].index>maxBars))continue;
        const zone=harmonicProjection(name,points,fibTol);
        if(!zone)continue;
        const id=name+'-'+points.map(p=>p.time).join('-');
        if(results.has(id))continue;
        const {sign,prz,labels,projection}=zone;
        const item={id,name,level,labels,anchors:points,prz,...projection,
          direction:sign>0?'Bullish':'Bearish',detectedAt:bar.time,state:'FORMING'};
        const extreme=stream.provisional;
        if(index-pivot.index>maxBars)continue;
        if(sign>0?extreme.price<prz.low:extreme.price>prz.high)continue;
        if(bar.high>=prz.low&&bar.low<=prz.high){
          item.state='PRZ_REACHED';item.reachedAt=bar.time;
        }
        results.set(id,item);open.set(id,{zone,item});
      }
    });
  }
  return {push,streams,results};
}
// The overlay already appends the projected endpoint until confirmation.
function harmonicTargets(points){
  const completion=points.at(-1).price,previous=points.at(-2).price;
  return [33,66,100].map((percent,i)=>({
    id:'TP'+(i+1),percent,price:completion+(percent/100)*(previous-completion)
  }));
}
if(typeof module!=='undefined')module.exports={harmonicTargets,harmonicProjection,harmonicRules,harmonicStream};
