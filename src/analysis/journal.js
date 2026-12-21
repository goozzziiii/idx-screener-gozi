const JournalLite=(()=>{
  const math=typeof module==='undefined'?TradeMath:require('./trade-math');
  const keys=['date','symbol','entry','exit','shares','buyPct','sellPct','strategy','note'];
  function validate(input){
    const row={...input};
    if(!/^\d{4}-\d\d-\d\d$/.test(row.date)||new Date(row.date).toISOString().slice(0,10)!==row.date||
       !/^[A-Z0-9]{1,12}$/.test(row.symbol))throw Error('Check exit date and symbol');
    for(const k of ['entry','exit','shares','buyPct','sellPct']){
      if(String(row[k]??'').trim()==='')throw Error('Missing '+k);
      row[k]=Number(row[k]);
    }
    for(const k of ['strategy','note']){
      if(typeof row[k]!=='string'||row[k].length>1000||/[\r\n]/.test(row[k])||/^[\s]*[=+@-]/.test(row[k]))
        throw Error('Use one line of plain text without a formula prefix');
    }
    const result=math.amounts({...row,buy:row.buyPct/100,sell:row.sellPct/100});
    if(!Number.isFinite(result.pnl))throw Error('Check price range');
    return {...row,netPnL:result.pnl};
  }
  function csv(rows){
    return [keys.join(','),...rows.map(row=>keys.map(k=>'"'+String(row[k]).replaceAll('"','""')+'"').join(','))].join('\r\n');
  }
  function parse(text){
    const [head,...lines]=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/);
    if(head!==keys.join(',')||!lines.length)throw Error('Use the exported UTF-8 CSV schema');
    return lines.map(line=>{
      const fields=[];
      const re=/(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
      for(let i=0;i<keys.length;i++){
        const m=re.exec(line);
        if(!m||Boolean(m[3])!==(i<keys.length-1))throw Error('Malformed CSV');
        fields.push(m[1]==null?m[2]:m[1].replaceAll('""','"'));
      }
      return validate(Object.fromEntries(keys.map((key,i)=>[key,fields[i]])));
    });
  }
  return {validate,csv,parse};
})();
if(typeof module!=='undefined')module.exports=JournalLite;
