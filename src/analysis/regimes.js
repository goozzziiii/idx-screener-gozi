// Explicit future labels for descriptive research only. Never feed chart signals.
const RegimeStudy=(()=>{
  const math=typeof module==='undefined'?Relationships:require('./relationships');
  const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
  function forward(index,universe,h){
    if(!Number.isInteger(h)||h<1)throw RangeError('Invalid forward horizon');
    const basket=math.basket(universe.map(math.returns));
    return index.map((bar,i)=>{
      if(i+h>=index.length)return null;
      const path=basket.slice(i,i+h);
      const benchmark=index[i+h].close/bar.close-1;
      if(!Number.isFinite(benchmark)||index.slice(i,i+h+1).some(b=>!(b.close>0)))return null;
      const move=path.length===h&&path.every(Number.isFinite)?path.reduce((v,r)=>v*(1+r),1)-1:null;
      return {benchmark,move,excess:move==null?null:move-benchmark};
    });
  }
  function sentiment(index,universe,sessions,h){
    const outcomes=forward(index,universe,h),split=Math.floor(index.length*.7);
    const rows=[],counts=new Map();
    sessions.forEach((s,j)=>{
      const i=j+1,prev=sessions[j-1],future=outcomes[i];
      if(!s.label)return;
      if(prev?.label){
        const key=prev.label+' → '+s.label;
        counts.set(key,(counts.get(key)||0)+1);
      }
      if(!future||i<split&&i+h>=split)return;
      rows.push({...s,...future,test:i>=split});
    });
    const summary=['All','Extreme Fear','Fear','Neutral','Greed','Extreme Greed'].map(label=>{
      const group=rows.filter(r=>label==='All'||r.label===label);
      const avg=(sample,key)=>mean(sample.map(r=>r[key]).filter(Number.isFinite));
      const early=group.filter(r=>!r.test),late=group.filter(r=>r.test);
      return {label,n:group.length,early:avg(early,'benchmark'),late:avg(late,'benchmark'),held:late.length,
        excess:avg(group,'excess'),paired:group.filter(r=>r.excess!=null).length};
    });
    const relation=(sample,fn)=>math.pair(sample.map(fn),sample.map(r=>r.benchmark)).r;
    const reference=relation(rows,r=>r.score);
    const components=['Momentum','Breadth','Strength','Volume','Inverse volatility'].map((name,k)=>({
      name,r:relation(rows,r=>r.parts[k]),leaveOut:relation(rows,r=>(5*r.score-r.parts[k])/4)
    }));
    return {summary,components,reference,counts:[...counts]};
  }
  const zone=p=>p.x>=100?p.y>=100?'LEADING':'WEAKENING':p.y>=100?'IMPROVING':'LAGGING';
  function rotation(index,universe,points,h,scores=[]){
    const outcomes=forward(index,universe,h),rows=new Map(points.map(p=>[p.date,p]));
    const moods=new Map(scores.map(p=>[p.time,p.score]));
    const states=['LEADING','WEAKENING','LAGGING','IMPROVING'];
    const groups=states.map(label=>({label,counts:[0,0,0,0],excess:[],breadth:[],mood:[],momentum:[]}));
    let last;
    for(const [i,bar] of index.entries()){
      const point=rows.get(bar.time);
      if(!point){last=null;continue;}
      const current=states.indexOf(zone(point));
      if(last)last.counts[current]++;
      const g=groups[current],x=outcomes[i]?.excess;
      g.momentum.push(point.y);
      if(Number.isFinite(x)){
        g.excess.push(x);g.breadth.push(point.breadth);g.mood.push(moods.get(bar.time));
      }
      last=g;
    }
    return groups.map((g,i)=>{
      const total=g.counts.reduce((x,y)=>x+y,0),m=mean(g.momentum);
      const sd=g.momentum.length<2?null:Math.sqrt(g.momentum.reduce((s,v)=>s+(v-m)**2,0)/(g.momentum.length-1));
      return {label:g.label,n:g.excess.length,average:mean(g.excess),counts:g.counts,total,
        persistence:total?g.counts[i]/total:null,sd,breadth:math.pair(g.breadth,g.excess),mood:math.pair(g.mood,g.excess)};
    });
  }
  return {sentiment,forward,mean,zone,rotation};
})();
if(typeof module!=='undefined')module.exports=RegimeStudy;
