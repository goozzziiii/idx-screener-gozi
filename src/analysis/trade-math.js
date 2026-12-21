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
    const {capital,risk,entry,stop,targets,lot,short}=params;
    if(!Number.isSafeInteger(lot)||lot<=0||!(capital>0&&Number.isFinite(capital)&&risk>0&&risk<=1)||
      !targets.length||![entry,stop,...targets].every(p=>Number.isSafeInteger(p)&&p>0&&p%tick(p)===0))
      throw RangeError('Check capital, risk, whole lot size and IDX ticks');
    const side=short?-1:1;
    if((entry-stop)*side<=0||targets.some(t=>(t-entry)*side<=0))throw RangeError('Check stop and target direction');
    const quote=exit=>amounts({...params,exit,shares:lot});
    const loss=-quote(stop).pnl;
    const cost=short?Math.max(quote(stop).netBuy,entry*lot):quote(stop).netBuy;
    const lots=Math.floor(Math.min(capital*risk/loss,capital/cost));
    return {lots,loss:lots*loss,cost:lots*cost,even:quote(stop).even,targets:targets.map(exit=>{
      const profit=quote(exit).pnl;
      return {exit,profit:profit*lots,r:profit/loss};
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
