const assert = require('node:assert/strict');
const {fibPrice} = require('../src/core/geometry.js');
for (const [a,b] of [[100,200],[200,100]]) {
  assert.equal(fibPrice(a,b,0),a);
  assert.equal(fibPrice(a,b,1),b);
  assert.equal(fibPrice(a,b,0.5),150);
  assert.equal(fibPrice(a,b,0.25,true),fibPrice(b,a,0.25));
}
assert.equal(fibPrice(100,200,1.5),250);
assert.equal(fibPrice(200,100,0.618),138.2);
for (const [start,end] of [[5250,6200],[6200,5250]]) {
  for (const ratio of [-0.272,0,0.236,0.382,0.618,0.786,1,1.618]) {
    const mirror = fibPrice(start,end,ratio,true);
    assert.ok(Math.abs(mirror-fibPrice(end,start,ratio))<1e-8);
    assert.ok(Math.abs(mirror+fibPrice(start,end,ratio)-start-end)<1e-8);
  }
}
