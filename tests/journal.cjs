const assert=require('node:assert/strict'),j=require('../src/analysis/journal');
const row=j.validate({symbol:'TEST',entry:100,exit:110,shares:100,date:'2025-12-01',strategy:'A,B',note:'x "quoted"',buyPct:0,sellPct:0});
assert.equal(row.netPnL,1000);
assert.deepEqual(j.parse(j.csv([row])),[row]);
for(const bad of [{date:'2025-02-31'},{shares:-1},{note:'=1+1'},{symbol:'<b>'},{buyPct:'NaN'}])
  assert.throws(()=>j.validate({...row,...bad}));
assert.throws(()=>j.parse(j.csv([row])+',extra'));
