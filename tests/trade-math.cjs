const assert=require('node:assert/strict'),m=require('../src/analysis/trade-math');
const base={entry:1000,stop:950,lot:100,risk:.01,capital:1e7,targets:[1100,1200]};
const p=m.size(base,()=>5);
assert.equal(p.lots,20);assert.equal(p.loss,100000);assert.equal(p.targets[1].r,4);
assert.equal(m.size({...base,risk:1},()=>5).lots,100);
assert.equal(m.size({...base,short:true,stop:1100,targets:[800]},()=>5).targets[0].r,2);
assert.throws(()=>m.size({...base,stop:952},()=>5));
assert.equal(m.average({existing:20,avg:100,additional:10,price:70}).cost,90);
assert.ok(Math.abs(m.amounts({entry:100,exit:110,shares:10,buy:.01,sell:.01}).pnl-79)<1e-8);
