const assert=require('node:assert/strict');
const {classicValues,classicPeriods}=require('../src/analysis/canonical');
const {studyValues}=require('../src/analysis/studies');
const bars=Array.from({length:120},(_,i)=>({time:i,close:100+i,low:99+i,high:101+i}));
const flat=bars.map(b=>({...b,close:100}));
assert.equal(classicValues('rsi',flat)[0][14],50);
assert.equal(classicValues('ema',bars,{period:2})[0][1],100.5);
assert.equal(classicValues('rsi',bars)[0][14],100);
assert.equal(classicValues('rsi',bars.slice().reverse())[0][14],0);
assert.equal(classicValues('macd',bars)[1][32],null);
for(const key in classicPeriods){
  const broken=bars.slice();broken[60]={close:null};
  const full=classicValues(key,broken);
  for(const end of [20,45,61,90])assert.deepEqual(classicValues(key,broken.slice(0,end)),full.map(a=>a.slice(0,end)));
  for(const line of full){
    assert.equal(line[60],null);assert.ok(Number.isFinite(line.at(-1)));
  }
}
const kama=studyValues('kama',bars)[0];
// ER=1 for a unit ramp. Lag converges geometrically to 5/4.
for(let i=10;i<120;i++)assert.ok(Math.abs(kama[i]-(100+i-1.25*(1-(5/9)**(i-9))))<1e-10);
const trend=studyValues('supertrend',bars)[0];
assert.deepEqual(trend.slice(9,17),[115,115,115,115,115,115,115,110]);
const sar=studyValues('sar',bars)[0];
assert.deepEqual(sar.slice(0,4),[null,99,99,99.16]);
const descending=bars.map(b=>({time:b.time,close:400-b.close,low:400-b.high,high:400-b.low}));
studyValues('sar',descending)[0].slice(1).forEach((s,i)=>assert.ok(Math.abs(s+sar[i+1]-400)<1e-9));
