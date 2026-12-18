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

const anchorKeys=['p1','p2','p3','p4','p5'];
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
