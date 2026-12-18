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
