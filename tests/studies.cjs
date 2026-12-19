const {studySpecs,studyValues}=require('../src/analysis/studies');
const assert=require('node:assert/strict');
const bars=Array.from({length:120},(_,time)=>({time,close:time+1,high:time+2,low:time+.5}));
const volume=bars.map(b=>({time:b.time,value:b.close}));
function last(key){return studyValues(key,bars,{period:3,volume})[0].at(-1);}
assert.equal(last('regression'),120);
assert.equal(last('wma'),(118+2*119+3*120)/6);
assert.ok(Math.abs(last('vwma')-((118**2+119**2+120**2)/357))<1e-10);
assert.ok(Math.abs(last('atr')-2)<1e-10);
assert.equal(last('mfi'),100);
assert.equal(last('dmi'),100);
assert.equal(last('dema'),120);
assert.equal(last('tema'),120);
assert.equal(last('stddev'),Math.sqrt(2/3));
assert.equal(studyValues('wma',bars)[0][18],null);
assert.equal(studyValues('zscore',Array(20).fill(bars[0]))[0].at(-1),null);
assert.equal(studyValues('vwma',bars)[0].at(-1),null);
const gapped=bars.slice();gapped[100]={...bars[100],close:-2};
for(const key in studySpecs){
  const full=studyValues(key,gapped,{volume,benchmark:bars});
  const prefix=studyValues(key,gapped.slice(0,105),{volume,benchmark:bars});
  full.forEach((line,i)=>{
    assert.ok(line.some(Number.isFinite),key);
    assert.ok(line.every(v=>v===null||Number.isFinite(v)),key);
    assert.deepEqual(line.slice(0,105),prefix[i],key);
  });
}
