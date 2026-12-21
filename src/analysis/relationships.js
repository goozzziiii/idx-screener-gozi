// Aligned arithmetic returns. Missing elements always stay missing.
const Relationships=(()=>{
  const mean=a=>a.reduce((sum,x)=>sum+x,0)/a.length;
  const finite=Number.isFinite;
  function returns(bars){
    return bars.slice(1).map((bar,i)=>{
      const a=bars[i]?.close,b=bar?.close;
      return finite(a)&&finite(b)&&a>0&&b>0?b/a-1:null;
    });
  }
  function basket(series){
    if(!series.length)return [];
    return series[0].map((_,i)=>{
      const sample=series.map(a=>a[i]).filter(finite);
      return sample.length>=Math.ceil(.8*series.length)?mean(sample):null;
    });
  }
  function ranks(a){
    const order=a.map((_,i)=>i).sort((i,j)=>a[i]-a[j]),out=[];
    for(let i=0,j;i<a.length;i=j){
      j=i+1;
      while(j<a.length&&a[order[i]]===a[order[j]])j++;
      for(let k=i;k<j;k++)out[order[k]]=(i+j+1)/2;
    }
    return out;
  }
  function pair(a,b,method='pearson',minimum=10){
    if(a.length!==b.length||!['pearson','spearman'].includes(method)||minimum<2)throw RangeError('Alignment required');
    let x=[],y=[];
    for(let i=0;i<a.length;i++)if(finite(a[i])&&finite(b[i])){x.push(a[i]);y.push(b[i]);}
    const n=x.length,empty={n,r:null,distance:null};
    if(n<minimum)return empty;
    if(method==='spearman'){x=ranks(x);y=ranks(y);}
    if(x.every(v=>v===x[0])||y.every(v=>v===y[0]))return empty;
    const mx=mean(x),my=mean(y);
    let xx=0,yy=0,xy=0;
    for(let i=0;i<n;i++){
      const u=x[i]-mx,v=y[i]-my;
      xx+=u*u;yy+=v*v;xy+=u*v;
    }
    if(!xx||!yy)return empty;
    const r=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)));
    return {n,r,distance:Math.sqrt(2*(1-r))};
  }
  function rolling(a,b,method,window){
    const values=[];
    for(let i=window;i<=a.length;i++)
      values.push(pair(a.slice(i-window,i),b.slice(i-window,i),method,Math.max(10,Math.ceil(window*.8))).r);
    const valid=values.filter(finite),avg=mean(valid);
    return {values,sd:valid.length>1?Math.sqrt(valid.reduce((s,x)=>s+(x-avg)**2,0)/(valid.length-1)):null};
  }
  return {pair,returns,basket,rolling};
})();
if(typeof module!=='undefined')module.exports=Relationships;
