const assert=require('node:assert/strict');
const {harmonicGeometry,drawingAnchors}=require('../src/core/geometry.js');
assert.deepEqual(harmonicGeometry([100,200,150,175,125]),{
  orientation:'Bullish',ratios:{'AB/XA':.5,'BC/AB':.5,'CD/BC':2,'AD/XA':.75}
});
assert.deepEqual(harmonicGeometry([100,150,125,175]),{
  orientation:'Bearish',ratios:{'BC/AB':.5,'CD/BC':2,'CD/AB':1}
});
assert.equal(harmonicGeometry([5,5,5,5]).ratios['BC/AB'],null);
assert.equal(harmonicGeometry([1,2,3]),null);
assert.deepEqual(drawingAnchors({p1:1,p2:2,p3:3,p4:4,p5:5}),[1,2,3,4,5]);
