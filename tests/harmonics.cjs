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

const {extensionPrice,channelEnd,ellipseBounds,lineEnds}=require('../src/core/geometry.js');
assert.equal(extensionPrice(100,200,150,1.618),311.8);
assert.equal(extensionPrice(200,100,150,.5),100);
assert.equal(extensionPrice(200,100,150,.5,true),200);
assert.equal(extensionPrice(100,200,150,0),150);
const a={x:10,y:20},b={x:30,y:10};
assert.deepEqual(channelEnd(a,b,{x:4,y:24}),{x:24,y:14});
assert.deepEqual(ellipseBounds(b,a),{cx:20,cy:15,rx:10,ry:5});
assert.deepEqual(lineEnds(b,a,60,true,true),[{x:0,y:25},{x:60,y:-5}]);
assert.deepEqual(lineEnds(a,b,60,false,true),[a,{x:60,y:-5}]);
const {projectionLines}=require('../src/core/geometry.js');
const anchors=[{x:0,y:20},{x:10,y:0},{x:10,y:20}];
assert.equal(projectionLines('pitchfork',anchors,100,100).length,4);
assert.equal(projectionLines('fibtime',anchors,100,100)[5][0].x,80);
assert.equal(projectionLines('fibchannel',anchors,100,100)[2][0].x,5);
assert.equal(projectionLines('fibfan',anchors,100,100)[0][1].x,100);
