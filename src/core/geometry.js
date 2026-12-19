// Legacy GOZI orientation: 0 is the first anchor, 1 the second.
function fibPrice(start, end, ratio, reverse = false) {
  return start + (end - start) * (reverse ? 1 - ratio : ratio);
}
if (typeof module !== 'undefined') module.exports = {fibPrice};

function lineEnds(a,b,width,left,right) {
  if (a.x===b.x) return [a,b];
  const at = x=>({x,y:a.y+(x-a.x)*(b.y-a.y)/(b.x-a.x)});
  return [left?at(0):a.x<b.x?a:b, right?at(width):a.x<b.x?b:a];
}

const anchorKeys=['p1','p2','p3','p4','p5','p6'];
function drawingAnchors(obj) {
  return anchorKeys.map(key=>obj[key]).filter(Boolean);
}

// Ratios use original prices, independent of zoom, axis mode and bar spacing.
function harmonicGeometry(prices) {
  if (![4,5].includes(prices.length) || !prices.every(Number.isFinite)) return null;
  const [a,b,c,d]=prices.slice(-4);
  const ab=Math.abs(a-b),bc=Math.abs(b-c),cd=Math.abs(c-d);
  const ratio=(n,base)=>base ? n/base : null;
  const ratios={'BC/AB':ratio(bc,ab),'CD/BC':ratio(cd,bc)};
  if(prices.length===5) {
    const xa=Math.abs(prices[0]-a);
    ratios['AB/XA']=ratio(ab,xa);
    ratios['AD/XA']=ratio(Math.abs(a-d),xa);
  } else ratios['CD/AB']=ratio(cd,ab);
  return {orientation:d<c?'Bullish':d>c?'Bearish':'Flat',ratios};
}
if(typeof module!=='undefined') Object.assign(module.exports,{drawingAnchors,harmonicGeometry});

function extensionPrice(start,end,origin,ratio,reverse=false) {
  return origin+(end-start)*ratio*(reverse?-1:1);
}
function channelEnd(a,b,c) {
  return {x:c.x+b.x-a.x,y:c.y+b.y-a.y};
}
function ellipseBounds(a,b) {
  return {cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,rx:Math.abs(a.x-b.x)/2,ry:Math.abs(a.y-b.y)/2};
}
if(typeof module!=='undefined') Object.assign(module.exports,{extensionPrice,channelEnd,ellipseBounds,lineEnds});

// Screen geometry only. The persisted anchors remain in bar and price coordinates.
function projectionLines(type,[a,b,c],width,height) {
  const ratio=[0,.382,.5,.618,1];
  function ray(p,q){
    const dx=q.x-p.x,dy=q.y-p.y;
    if(!dx&&!dy)return [p,q];
    const t=Math.max(1,Math.min(dx?(dx>0?width-p.x:-p.x)/dx:Infinity,dy?(dy>0?height-p.y:-p.y)/dy:Infinity));
    return [p,{x:p.x+t*dx,y:p.y+t*dy}];
  }
  if(type==='pitchfork'){
    const m={x:(b.x+c.x)/2,y:(b.y+c.y)/2};
    return [[b,c],...[a,b,c].map(p=>ray(p,{x:p.x+m.x-a.x,y:p.y+m.y-a.y}))];
  }
  if(type==='gann'){
    if(a.x===b.x||a.y===b.y)return [[a,b]];
    return [1/8,1/4,1/3,1/2,1,2,3,4,8].map(r=>ray(a,{x:b.x,y:a.y+(b.y-a.y)*r}));
  }
  if(type==='fibfan')return ratio.map(r=>ray(a,{x:b.x,y:a.y+(b.y-a.y)*r}));
  if(type==='fibchannel')return ratio.map(r=>{
    const start={x:a.x+(c.x-a.x)*r,y:a.y+(c.y-a.y)*r};
    return [start,{x:start.x+b.x-a.x,y:start.y+b.y-a.y}];
  });
  const dx=b.x-a.x;
  const steps=type==='fibtime'?[0,1,2,3,5,8,13,21,34,55,89,144]:Array.from({length:Math.min(150,Math.ceil(width/Math.max(1,Math.abs(dx)))+1)},(_,i)=>i);
  return (dx?steps:[0]).map(k=>[0,height].map(y=>({x:a.x+dx*k,y})));
}
if(typeof module!=='undefined')module.exports.projectionLines=projectionLines;
