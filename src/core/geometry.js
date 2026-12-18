// Legacy GOZI orientation: 0 is the first anchor, 1 the second.
function fibPrice(start, end, ratio, reverse = false) {
  return start + (end - start) * (reverse ? 1 - ratio : ratio);
}
if (typeof module !== 'undefined') module.exports = {fibPrice};
