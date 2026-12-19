// Consecutive confirmed pivots only. A completion is the first subsequent close outside the boundaries.
const patternDefaults={family:'All',direction:'Both',percent:4,tolerance:.02,minScore:60,
  showForming:true,showConfirmed:true,limit:2};
function detectShapes(bars,levels,config={}){
  const {tolerance:t}= {...patternDefaults,...config};
  const found=new Map();
  const near=(a,b)=>Math.abs(a-b)<=t*Math.min(a,b);
  const line=(a,b)=>i=>a.price+(b.price-a.price)*(i-a.index)/(b.index-a.index);
  for(const {confirmed} of levels){
    for(let j=2;j<confirmed.length;j++){
      const tip=confirmed[j];
      function add(name,family,points,dir,upper,lower,error,edges=[]){
        const id=name+'-'+points.map(p=>p.time).join('/');
        if(found.has(id)||tip.confirmationIndex>=bars.length)return;
        if(points.some((p,i)=>!Number.isFinite(p.price)||p.price<=0||p.index>=p.confirmationIndex||
          (i&&(p.index<=points[i-1].index||p.type===points[i-1].type||
          p.type*(p.price-points[i-1].price)<=0))))return;
        const score=Math.round(100*(1-.5*Math.min(1,error/t)));
        const item={id,name,family,points,edges,dir,score,state:'FORMING',detectedAt:tip.confirmedAt};
        const start=tip.confirmationIndex,expiry=start+Math.min(80,tip.index-points[0].index);
        for(let k=start;k<bars.length;k++){
          if(k>expiry||upper(k)<=lower(k)){item.state='EXPIRED';item.endedAt=bars[k].time;break;}
          const side=bars[k].close>upper(k)?1:bars[k].close<lower(k)?-1:0;
          if(!side)continue;
          item.state=!dir||dir===side?'CONFIRMED':'INVALIDATED';
          if(item.state==='CONFIRMED'){item.dir=side;item.confirmedAt=bars[k].time;}
          item.endedAt=bars[k].time;
          break;
        }
        found.set(id,item);
      }
      for(const count of [3,5]){
        if(j+1<count)continue;
        const points=confirmed.slice(j+1-count,j+1);
        const [a,b,c,d]=points;
        if(!near(a.price,tip.price))continue;
        const top=tip.type===1;
        const shoulder=count===5&&(c.price-Math.max(a.price,tip.price))>t*c.price;
        const inverse=count===5&&(Math.min(a.price,tip.price)-c.price)>t*c.price;
        if(count===5&&near(a.price,c.price)&&near(c.price,tip.price)){
          const outer=top?Math.max(a.price,c.price,tip.price):Math.min(a.price,c.price,tip.price);
          const neck=top?Math.min(b.price,d.price):Math.max(b.price,d.price);
          add(top?'Triple Top':'Triple Bottom','Reversal',points,-tip.type,
            ()=>Math.max(outer,neck),()=>Math.min(outer,neck),
            Math.max(Math.abs(a.price-c.price),Math.abs(a.price-tip.price),Math.abs(c.price-tip.price))/a.price);
          continue;
        }
        if(count===5&&!(top?shoulder:inverse))continue;
        const ceiling=()=>top?Math.max(a.price,tip.price):Math.min(a.price,tip.price);
        const neck=count===3?()=>b.price:line(b,d);
        const name=count===3?(top?'Double Top':'Double Bottom'):(top?'Head and Shoulders':'Inverse Head and Shoulders');
        add(name,'Reversal',points,-tip.type,top?ceiling:neck,top?neck:ceiling,
          Math.abs(a.price-tip.price)/a.price);
      }
      if(j<5)continue;
      const points=confirmed.slice(j-5,j+1),highs=points.filter(p=>p.type>0),lows=points.filter(p=>p.type<0);
      const upper=line(highs[0],highs[2]),lower=line(lows[0],lows[2]);
      const error=Math.max(...points.map(p=>Math.abs((p.type>0?upper:lower)(p.index)/p.price-1)));
      const first=points[0].index,last=tip.index;
      if(error>t||upper(first)<=lower(first)||upper(last)<=lower(last))continue;
      const slope=f=>Math.abs(f(last)-f(first))<=t*tip.price?0:Math.sign(f(last)-f(first));
      const u=slope(upper),l=slope(lower);
      const w0=upper(first)-lower(first),w1=upper(last)-lower(last);
      const edges=[upper,lower].map(fn=>[first,last].map(index=>({index,price:fn(index)})));
      let name,dir=0;
      if(!u&&!l)name='Horizontal Channel / Rectangle';
      else if(!u&&l>0){name='Ascending Triangle';dir=1;}
      else if(u<0&&!l){name='Descending Triangle';dir=-1;}
      else if(u<0&&l>0)name='Symmetrical Triangle';
      else if(w1>w0*1.2)name='Broadening Formation';
      else if(u===l&&w1<w0*.8){name=u>0?'Rising Wedge':'Falling Wedge';dir=-u;}
      else if(u===l)name=u>0?'Ascending Channel':'Descending Channel';
      if(!name)continue;
      const pole=confirmed[j-6];
      if(pole&&Math.abs(pole.price-points[0].price)>2*w0&&last-first<=3*(first-pole.index)){
        const sign=points[0].type;
        const flag=u===l&&u===-sign&&Math.abs(w1/w0-1)<=.2;
        if(flag||u<0&&l>0){
          add((sign>0?'Bull ':'Bear ')+(flag?'Flag':'Pennant'),'Continuation',[pole,...points],sign,upper,lower,error,edges);
          continue;
        }
      }
      add(name,'Geometry',points,dir,upper,lower,error,edges);
    }
  }
  return [...found.values()];
}
if(typeof module!=='undefined')module.exports={detectShapes};
