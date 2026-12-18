const indicators = new Map();
function registerIndicator(definition) {
  const {id, compute, validate} = definition;
  if (!id || indicators.has(id) || typeof compute !== 'function' || typeof validate !== 'function')
    throw new TypeError('Invalid or duplicate indicator');
  indicators.set(id, Object.freeze(definition));
}

function computeIndicator(id, candles, params) {
  const indicator = indicators.get(id);
  const options = {...indicator.defaultParams, ...params};
  if (!indicator.validate(options)) throw new RangeError(id);
  return indicator.compute(candles, options);
}

const commands = new Map();
const preferences = {
  read(key) {
    try { return JSON.parse(localStorage.getItem('gozi_v1_' + key)); }
    catch { return null; }
  },
  write(key, value) {
    try { localStorage.setItem('gozi_v1_' + key, JSON.stringify(value)); }
    catch { /* Storage may be disabled. */ }
  }
};
