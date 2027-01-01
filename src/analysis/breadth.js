// All indices below are positions on the benchmark calendar, never per-stock offsets.
const MarketMath=(()=>{
  const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
  const ratio=(a,b)=>a>0&&b>0?a/b:null;
  const pct=(a,b)=>b?100*a/b:null;
  function rank(value,sample){
    if(!Number.isFinite(value)||!sample.length)return null;
    return 100*sample.reduce((s,v)=>s+(v<value?1:v===value?.5:0),0)/sample.length;
  }
  function align(benchmark,series){
    const byTime=new Map(series?.candles.map(b=>[b.time,b])||[]);
    const volume=new Map(series?.volume.map(b=>[b.time,b.value])||[]);
    return benchmark.map(b=>{
      const bar=byTime.get(b.time);
      return bar?.close>0?{...bar,volume:volume.get(b.time)}:null;
    });
  }
  function sentiment(index,universe){
    const minimum=Math.max(20,Math.ceil(universe.length/2));
    const sessions=[];
    let ad=0;
    for(let i=1;i<index.length;i++){
      const row={time:index[i].time,n:0,adv:0,dec:0,high:0,low:0,extremes:0,volumes:0};
      let up=0,down=0;
      for(const series of universe){
        const b=series[i],prev=series[i-1];
        if(!b||!prev)continue;
        row.n++;
        const sign=Math.sign(b.close-prev.close);
        row.adv+=Number(sign>0);row.dec+=Number(sign<0);
        if(Number.isFinite(b.volume)&&b.volume>=0){
          row.volumes++;
          if(sign>0)up+=b.volume;
          if(sign<0)down+=b.volume;
        }
        if(i>=20){
          const prior=series.slice(i-20,i);
          if(!prior.every(Boolean))continue;
          row.extremes++;
          row.high+=Number(b.high>Math.max(...prior.map(p=>p.high)));
          row.low+=Number(b.low<Math.min(...prior.map(p=>p.low)));
        }
      }
      const net=row.adv-row.dec;
      if(row.n>=minimum)row.ad=ad+=net;
      if(i>=20&&Math.min(row.n,row.volumes,row.extremes)>=minimum&&up+down>0){
        const returns=index.slice(i-19,i+1).map((b,j)=>Math.log(b.close/index[i-20+j].close));
        const avg=mean(returns);
        row.raw=[index[i].close/index[i-20].close-1,net/row.n,(row.high-row.low)/row.extremes,
          (up-down)/(up+down),-Math.sqrt(mean(returns.map(r=>(r-avg)**2)))];
        const history=sessions.slice(-120).filter(s=>s.raw);
        if(history.length>=60){
          row.parts=row.raw.map((v,k)=>rank(v,history.map(s=>s.raw[k])));
          row.score=mean(row.parts);
          row.label=['Extreme Fear','Fear','Neutral','Greed','Extreme Greed'][Math.min(4,Math.floor(row.score/20))];
        }
      }
      sessions.push(row);
    }
    return {sessions,minimum};
  }
  function rotation(index,series,members,window,length){
    const tail=[];
    const last=index.length-1;
    const required=Math.ceil(members.length/2);
    for(let i=last-length+1;i<=last;i++){
      if(i<window+4)continue;
      const rows=[];
      for(const ticker of members){
        const bars=series.get(ticker);
        if(!bars)continue;
        const now=ratio(bars[i]?.close,bars[i-window]?.close);
        const prior=ratio(bars[i-4]?.close,bars[i-4-window]?.close);
        if(now&&prior)rows.push({ticker,now,prior});
      }
      if(rows.length<required||!rows.length)continue;
      const performance=mean(rows.map(r=>r.now));
      const benchmark=index[i].close/index[i-window].close;
      const rs=performance/benchmark;
      const prior=mean(rows.map(r=>r.prior))/(index[i-4].close/index[i-4-window].close);
      tail.push({date:index[i].time,x:rs*100,y:100*rs/prior,n:rows.length,
        change:(performance-1)*100,benchmark:(benchmark-1)*100,breadth:pct(rows.filter(r=>r.now>1).length,rows.length)});
    }
    return tail;
  }
  function rankWindow(index,window){
    const end=index.at(-1);
    if(!end||index.some((b,i)=>typeof b?.time!=='string'||!b.time||i&&index[i-1].time>=b.time))return null;
    const start=window==='YTD'?index.findLast(b=>b.time.slice(0,4)<end.time.slice(0,4)):index.at(-1-Number(window));
    if(!start||start.time>=end.time)return null;
    if(![start.close,end.close].every(v=>Number.isFinite(v)&&v>0))return null;
    return {start,end,benchmark:end.close/start.close};
  }
  // Retain only the observed endpoints for each symbol while scanning a universe.
  function endpoints(candles,period){
    if(!period||!candles?.length||candles.at(-1)?.time!==period.end.time)return null;
    if(candles.some((b,i)=>!b?.time||i&&candles[i-1].time>=b.time))return null;
    const first=candles.find(b=>b.time===period.start.time),last=candles.at(-1);
    return [first?.close,last.close].every(v=>Number.isFinite(v)&&v>0)?[first,last]:null;
  }
  function performanceRanks(index,stocks,series,window){
    const period=rankWindow(index,window);
    const result=new Map();
    if(!period)return result;
    const {end,benchmark}=period;
    const sectors=new Map(),all=[];
    for(const row of stocks){
      const pair=endpoints(series.get(row.ticker),period);
      if(!pair||row.last_date!==end.time||result.has(row.ticker))continue;
      const excess=100*(pair[1].close/pair[0].close-benchmark);
      if(!Number.isFinite(excess))continue;
      all.push(excess);
      const group=row.sector;
      if(group&&group!=='IDX Equity'&&group!=='-'){
        if(!sectors.has(group))sectors.set(group,[]);
        sectors.get(group).push(excess);
      }
      result.set(row.ticker,{excess,group});
    }
    for(const item of result.values()){
      item.marketRank=rank(item.excess,all);
      const peers=sectors.get(item.group);
      if(peers?.length>1){
        item.sectorRank=rank(item.excess,peers);
        item.sectorExcess=item.excess-mean(peers);
      }
    }
    return result;
  }
  const themes={
    Coal:/Coal/, 'Oil & gas':/^Oil & Gas/,Gold:/^Gold$/,Aluminum:/^Aluminum$/,Renewables:/Utilities - Renewable/,
    Banking:/^Banks/,Insurance:/^Insurance/,Software:/^Software/,Telecom:/^Telecom Services$/,
    Construction:/Construction|Building Materials/,Automotive:/^Auto /,Retail:/Retail|Department Stores|Grocery Stores/,
    Property:/^Real Estate/,Healthcare:/^Medical|Diagnostics|Drug Manufacturers/,Pharmaceuticals:/^Drug Manufacturers|Pharmaceutical/,
    Logistics:/Trucking|Logistics|Marine Shipping|Railroads/,Aviation:/^Airlines|Airports/,Travel:/Travel|Lodging|Resorts/,
    Agriculture:/Farm Products|Agricultural Inputs/,Food:/Foods|Food Distribution|Confectioners/,
    Beverages:/Beverages/,Utilities:/^Utilities/,Metals:/Mining|Steel|Aluminum|^Gold$|Metal Fabrication/,
    Chemicals:/Chemicals/,Media:/Broadcasting|Entertainment|Publishing|Advertising/,Apparel:/Apparel|Textile|Footwear/,
    'Capital markets':/Capital Markets|Asset Management|Stock Exchanges/,Electronics:/Electronics|Computer Hardware|Electronic Components/,
    'IT services':/Information Technology Services/,Packaging:/Packaging|Paper & Paper/,Shipping:/Marine Shipping/
  };
  const classification=name=>name&&!['-','IDX Equity'].includes(name)?name:null;
  function groups(stocks,macro,custom=[],indices=()=>[]){
    const map=new Map();
    const add=(mode,name,ticker)=>{
      if(!classification(name))return;
      const id=mode+'/'+name;
      if(!map.has(id))map.set(id,{name,mode,members:[]});
      map.get(id).members.push(ticker);
    };
    for(const s of stocks){
      for(const id of indices(s))add('index',id,s.ticker);
      add('sector',s.sector,s.ticker);add('industry',s.industry,s.ticker);
      for(const [name,re] of Object.entries(themes))if(re.test(s.industry||''))add('theme',name,s.ticker);
    }
    for(const key of ['rrg','rrg_theme','rrg_konglo'])
      for(const group of macro?.[key]||[])for(const s of group.members||[])add(key,group.sector,s);
    for(const group of custom)for(const s of group.members)add('custom',group.name,s);
    return [...map.values()];
  }
  return {rank,align,sentiment,rotation,groups,classification,rankWindow,endpoints,performanceRanks};
})();
if(typeof module!=='undefined')module.exports=MarketMath;
