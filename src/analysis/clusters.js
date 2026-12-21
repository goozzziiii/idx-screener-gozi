// Average linkage and Kruskal on one common complete return panel.
const Clusters=(()=>{
  const math=typeof module==='undefined'?Relationships:require('./relationships');
  function tree(series,method,window,k){
    const n=series.length;
    if(n<2||n>24||!Number.isInteger(k)||k<1||k>n||!Number.isInteger(window)||window<10||
      series.some(a=>a.length!==series[0].length))throw RangeError('Invalid cluster inputs');
    const ids=series[0].map((_,i)=>i).slice(-window).filter(i=>series.every(a=>Number.isFinite(a[i])));
    if(ids.length<Math.ceil(window*.8))throw RangeError('Need ≥80% common bars. Remove sparse or stale assets.');
    const aligned=series.map(values=>ids.map(i=>values[i]));
    const edges=[],dist=Array.from({length:n},()=>Array(n).fill(0));
    for(let i=0;i<n;i++)for(let j=0;j<i;j++){
      const {distance,r}=math.pair(aligned[i],aligned[j],method,2);
      if(!Number.isFinite(distance)||distance<0||distance>2)throw RangeError('Constant series or undefined distance. Change assets.');
      dist[i][j]=dist[j][i]=distance;
      edges.push({source:i,target:j,r,distance,label:r.toFixed(3)});
    }
    edges.sort((a,b)=>a.distance-b.distance);
    const roots=series.map((_,i)=>i),mst=[];
    for(const e of edges){
      const a=roots[e.source],b=roots[e.target];
      if(a===b)continue;
      mst.push(e);
      roots.forEach((v,i)=>{if(v===b)roots[i]=a;});
    }
    const active=series.map((_,i)=>({members:[i],height:0}));
    let groups;
    while(active.length){
      if(active.length===k)groups=active.map(g=>g.members);
      if(active.length===1)break;
      let best;
      for(let i=1;i<active.length;i++)for(let j=0;j<i;j++){
        const a=active[i].members,b=active[j].members;
        let sum=0;
        for(const p of a)for(const q of b)sum+=dist[p][q];
        const height=sum/(a.length*b.length);
        if(!best||height<best.height)best={i,j,height};
      }
      const {i,j,height}=best;
      const [a]=active.splice(i,1),[b]=active.splice(j,1);
      active.push({a,b,height,members:[...a.members,...b.members]});
    }
    const membership=series.map((_,i)=>groups.findIndex(g=>g.includes(i)));
    const summaries=groups.map(g=>{
      const daily=ids.map((_,j)=>g.reduce((sum,i)=>sum+aligned[i][j],0)/g.length);
      return {members:g,return:daily.reduce((v,r)=>v*(1+r),1)-1,
        breadth:g.filter(i=>aligned[i].at(-1)>0).length/g.length};
    });
    return {ids,membership,summaries,root:active[0],mst,edges};
  }
  function agreement(a,b){
    if(a.length!==b.length||a.length<2)return null;
    let equal=0,total=0;
    for(let i=1;i<a.length;i++)for(let j=0;j<i;j++){
      total++;if((a[i]===a[j])===(b[i]===b[j]))equal++;
    }
    return equal/total;
  }
  // Prefer a high-coverage compatible seed pair, then expand one common panel.
  function eligible(series,window,method){
    const minimum=Math.ceil(window*.8);
    const ids=series[0].map((_,i)=>i).slice(-window);
    const rows=series.map((a,i)=>{
      const sample=ids.map(j=>a[j]).filter(Number.isFinite);
      const reason=sample.length<minimum?'insufficient valid returns':
        new Set(sample).size<2?'constant returns':null;
      return {i,n:sample.length,reason};
    });
    const candidates=rows.filter(r=>!r.reason).sort((a,b)=>b.n-a.n).map(r=>r.i);
    function check(group){
      const common=ids.filter(j=>group.every(i=>Number.isFinite(series[i][j])));
      if(common.length<minimum)return 'insufficient shared sessions';
      const aligned=group.map(i=>common.map(j=>series[i][j]));
      for(let i=0;i<group.length;i++){
        if(new Set(aligned[i]).size<2)return 'constant on shared sessions';
        for(let j=0;j<i;j++)if(!Number.isFinite(math.pair(aligned[i],aligned[j],method,minimum).distance))
          return 'undefined distance on shared sessions';
      }
      return null;
    }
    let keep=[];
    outer:for(const a of candidates)for(const b of candidates){
      if(a!==b&&!check([a,b])){keep=[a,b];break outer;}
    }
    for(const i of candidates)if(!keep.includes(i)){
      rows[i].reason=keep.length?check([...keep,i]):'no compatible pair';
      if(!rows[i].reason)keep.push(i);
    }
    return {minimum,rows,keep:keep.sort((a,b)=>a-b)};
  }
  return {tree,agreement,eligible};
})();
if(typeof module!=='undefined')module.exports=Clusters;
