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
