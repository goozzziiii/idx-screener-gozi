const TradeMath=(()=>{
  function amounts({entry,exit,buy=0,sell=0,slip=0,short=false,shares}){
    if(!Number.isSafeInteger(shares)||shares<1||![entry,exit].every(x=>Number.isFinite(x)&&x>0)||
       ![buy,sell,slip].every(x=>Number.isFinite(x)&&x>=0&&x<1))throw RangeError('Check prices, quantity and fees');
    const debit=(1+buy)*(1+slip),credit=(1-sell)*(1-slip);
    const purchase=shares*(short?exit:entry),sale=shares*(short?entry:exit);
    return {purchase,sale,netBuy:purchase*debit,netSell:sale*credit,pnl:sale*credit-purchase*debit,
      even:entry*(short?credit/debit:debit/credit)};
  }
  function size(params,tick){
    const {capital,risk,entry,stop,targets,lot,short,gap=stop}=params;
    if(!Number.isSafeInteger(lot)||lot<=0||!(capital>0&&Number.isFinite(capital)&&risk>0&&risk<=1)||
      !Array.isArray(targets)||!targets.length||![entry,stop,gap,...targets].every(p=>Number.isSafeInteger(p)&&p>0&&p%tick(p)===0))
      throw RangeError('Check capital, risk, whole lot size and IDX ticks');
    const side=short?-1:1;
    if((entry-stop)*side<=0||targets.some(t=>(t-entry)*side<=0))throw RangeError('Check stop and target direction');
    if((stop-gap)*side<0)throw RangeError('Gap fill must be at or beyond the stop');
    const quote=exit=>amounts({...params,exit,shares:lot});
    const planned=quote(stop),stress=quote(gap);
    const loss=-planned.pnl,stressedLoss=-stress.pnl;
    const cost=short?Math.max(stress.netBuy,entry*lot):planned.netBuy;
    const riskLimit=Math.floor(capital*risk/stressedLoss),capitalLimit=Math.floor(capital/cost);
    const lots=Math.min(riskLimit,capitalLimit);
    if(!Number.isSafeInteger(lots*lot)||![loss,stressedLoss,cost,planned.even].every(Number.isFinite))
      throw RangeError('Position exceeds supported numeric range');
    // The tick band is determined by the exit price, not by the entry.
    const step=tick(planned.even);
    const evenTick=(short?Math.floor:Math.ceil)(planned.even/step)*step;
    return {lots,shares:lots*lot,loss:lots*loss,stressedLoss:lots*stressedLoss,
      limitedBy:riskLimit<capitalLimit?'risk':riskLimit>capitalLimit?'capital':'risk and capital',
      cost:lots*cost,even:planned.even,evenTick:evenTick>0?evenTick:null,targets:targets.map(exit=>{
      const profit=quote(exit).pnl;
      if(!Number.isFinite(profit*lots))throw RangeError('Target exceeds supported numeric range');
      return {exit,profit:profit*lots,r:profit/loss,stressR:profit/stressedLoss};
    })};
  }
  function average({existing,avg,additional,price,buy=0,sell=0}){
    const extra=amounts({entry:price,exit:price,shares:additional,buy,sell});
    amounts({entry:avg,exit:price,shares:existing});
    const cost=(existing*avg+extra.netBuy)/(existing+additional);
    return {cost,capital:extra.netBuy,even:cost/(1-sell)};
  }
  return {amounts,size,average};
})();
if(typeof module!=='undefined')module.exports=TradeMath;
