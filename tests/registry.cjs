const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const context = vm.createContext({});
for (const file of ['core/registry', 'features/indicators']) {
  vm.runInContext(fs.readFileSync('src/' + file + '.js', 'utf8').split('// 6. INDICATORS')[0], context);
}
context.registerIndicator({id:'close', validate:()=>true, compute:rows=>rows.at(-1).close});
const bars = [{time:1,close:10},{time:2,close:14}];
assert.equal(context.computeIndicator('close', bars),14);
assert.equal(context.calcMA(bars,'SMA',2)[0].value,12);
assert.throws(()=>context.calcMA(bars,'SMA',0));
