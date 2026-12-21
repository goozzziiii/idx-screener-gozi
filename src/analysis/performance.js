// Single-instrument, closed-trade equity. Ratios are fractions throughout.
const PerformanceStudy=(()=>{
  const sum=a=>a.reduce((x,y)=>x+y,0);
  const mean=a=>a.length?sum(a)/a.length:null;
  function closed(trades){
    const wins=trades.filter(t=>t.netPnL>0).map(t=>t.netPnL);
    const losses=trades.filter(t=>t.netPnL<0).map(t=>t.netPnL);
    return {winRate:trades.length?wins.length/trades.length:null,
      expectancy:mean(trades.map(t=>t.netPnL)),profitFactor:losses.length?sum(wins)/-sum(losses):null,
      avgWin:mean(wins),avgLoss:mean(losses),payoff:wins.length&&losses.length?mean(wins)/-mean(losses):null,
    };
  }
  function stats(result,capital,frame,reference=[]){
    const {candles,trades,openPosition}=result;
    const periods={'1d':252,'1w':52,'1m':12}[frame];
    if(!periods||!(capital>0)||!candles.length)throw RangeError('Missing performance inputs');
    if(!Number.isFinite(capital)||candles.some((b,i)=>!b||!Number.isFinite(Date.parse(b.time))||
        i&&b.time<=candles[i-1].time||![b.high,b.low,b.close].every(Number.isFinite)||
        b.low<=0||b.low>b.close||b.close>b.high))throw RangeError('Invalid performance observations');
    if(result.equityCurve && result.equityCurve.length!==candles.length)throw Error('Incomplete equity curve');
    const pnl=Array(candles.length).fill(0),occupied=new Set(),details=[];
    let winning=0,losing=0,maxWins=0,maxLosses=0,notional=0;
    for(const t of trades){
      if(!Number.isInteger(t.entryIdx)||!Number.isInteger(t.exitIdx)||t.entryIdx<0||
          t.exitIdx<t.entryIdx||t.exitIdx>=candles.length||![t.entry,t.exit,t.lots,t.netPnL].every(Number.isFinite)||
          t.entry<=0||t.exit<=0||t.lots<=0)throw RangeError('Invalid ledger trade');
      const shares=100*t.lots;
      pnl[t.exitIdx]+=t.netPnL;
      notional+=shares*(t.entry+t.exit);
      winning=t.netPnL>0?winning+1:0;
      losing=t.netPnL<0?losing+1:0;
      maxWins=Math.max(maxWins,winning);maxLosses=Math.max(maxLosses,losing);
      for(let i=t.entryIdx;i<=t.exitIdx;i++)occupied.add(i);
      // Omit unknowable extremes before entry or after exit.
      const held=candles.slice(t.entryIdx+(t.execution==='next'?0:1),t.exitIdx);
      const moves=[0,t.exit/t.entry-1,...held.flatMap(b=>[b.high/t.entry-1,b.low/t.entry-1])];
      details.push({duration:t.exitIdx-t.entryIdx+1,net:t.netPnL/(shares*t.entry),
        mfe:Math.max(...moves),mae:Math.min(...moves)});
    }
    if(openPosition){
      for(let i=openPosition.entryIdx;i<candles.length;i++)occupied.add(i);
      notional+=openPosition.entry*100*openPosition.lots;
    }
    const benchmark=new Map(reference.map(b=>[b.time,b.close]));
    const base=benchmark.get(candles[0].time);
    const aligned=reference.length===benchmark.size&&
      reference.filter(b=>b.time>=candles[0].time&&b.time<=candles.at(-1).time).length===candles.length&&
      candles.every(b=>Number.isFinite(benchmark.get(b.time))&&benchmark.get(b.time)>0);
    let wealth=capital,peak=capital,underwater=0,longest=0,worst=0,trough=-1,recovery=null;
    const returns=[],curve=[],monthly={},annual={};
    candles.forEach(({time},i)=>{
      const r=pnl[i]/wealth;
      wealth+=pnl[i];
      returns.push(r);
      const reported=result.equityCurve?.[i];
      if(result.equityCurve&&(!reported||reported.time!==time||reported.value!==Math.round(wealth)))
        throw Error('Ledger and equity curve disagree');
      if(!(wealth>0))throw RangeError('Non-positive equity');
      peak=Math.max(peak,wealth);
      const dd=wealth/peak-1;
      underwater=dd<0?underwater+1:0;
      longest=Math.max(longest,underwater);
      if(dd<worst){worst=dd;trough=i;recovery=null;}
      if(dd===0&&trough>=0&&recovery===null)recovery=i-trough;
      const month=String(time).slice(0,7),year=month.slice(0,4);
      monthly[month]=(1+(monthly[month]??0))*(1+r)-1;
      annual[year]=(1+(annual[year]??0))*(1+r)-1;
      curve.push({time,dd,value:wealth,relative:wealth/capital-1,benchmark:aligned?benchmark.get(time)/base-1:null});
    });
    if(result.netRp!=null&&Math.abs(wealth-capital-result.netRp)>1e-5)throw Error('Net P&L mismatch');
    const n=returns.length,avg=mean(returns);
    const vol=n>1?Math.sqrt(sum(returns.map(r=>(r-avg)**2))/(n-1)*periods):null;
    const downside=Math.sqrt(mean(returns.map(r=>Math.min(0,r)**2))*periods);
    const elapsed=(Date.parse(candles.at(-1).time)-Date.parse(candles[0].time))/86400000;
    const total=wealth/capital-1;
    const cagr=elapsed>=365&&wealth>0?Math.expm1(Math.log(wealth/capital)*365.2425/elapsed):null;
    const metrics={total,cagr,vol,sharpe:vol?avg*periods/vol:null,sortino:downside?avg*periods/downside:null,
      calmar:cagr!=null&&worst<0?cagr/-worst:null,worst,longest,recovery,...closed(trades),
      exposure:occupied.size/n,turnover:notional/mean(curve.map(r=>r.value)),frequency:trades.length*periods/n,
      mfe:mean(details.map(t=>t.mfe)),mae:mean(details.map(t=>t.mae)),maxWins,maxLosses,
      benchmark:curve.at(-1).benchmark,excess:aligned?total-curve.at(-1).benchmark:null};
    return {metrics,curve,details,monthly,annual};
  }
  return {stats,closed};
})();
if(typeof module!=='undefined')module.exports=PerformanceStudy;
