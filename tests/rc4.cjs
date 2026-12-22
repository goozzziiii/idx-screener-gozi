const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const compare = require('../src/app/compare.js');
const bars = (...values) => values.map((close,time)=>({time,close}));
const ref = bars(90,100,120,0,100);
const data = {IHSG:ref, A:bars(0,50,54,52,55), B:bars(60,60,72,66,null)};
for (const [mode,expected] of [['base',108],['pct',8],['ratio',90],['excess',-12]]) {
  const report = compare(ref,data,'IHSG',mode);
  assert.equal(report.start,1);
  assert.ok(Math.abs(report.lines[1].points[1].value-expected)<1e-10);
  assert.deepEqual(report.lines[1].points[2],{time:3});
  assert.deepEqual(report.lines[2].points[3],{time:4});
}
assert.equal(compare(ref,{...data,C:bars(null,0,-1)},'IHSG','base'),null);
assert.equal(compare(ref,data,'missing','pct'),null);

const presets = fs.readFileSync('src/features/backtest.js','utf8').split('let savedUserScript')[0];
const code = vm.runInNewContext(presets+';SCRIPT_PRESETS.bull_crt');
const evaluate = new Function('ctx',code+';return onBar(ctx)');
const prior = {open:102,high:110,low:100,close:105};
const event = {...prior,low:97};
const run = last=>evaluate({candles:[prior,prior,prior,prior,last],snapTick:x=>x});
assert.deepEqual(run(event),{action:'BUY',entry:105,sl:97,tp:121});
for(const invalid of [prior,{...event,high:111},{...event,close:99},{...prior,high:113}]){
  assert.equal(run(invalid),null);
}

(async()=>{
  const metadata={scope:'demo',research:'a',as_of:'end'};
  const req={start:'start',end:'end',event:'crt',symbols:['TEST','DEMO'],frame:'1d',regime:'any',horizon:20};
  let loads=0;
  const fetch=async()=>({ok:++loads>1,json:()=>({scope:'demo',dataset:'a',through:'end',start:'start',
    reports:{'1d/crt/DEMO,TEST':{20:{n:1,rows:[['DEMO','day','end',.1,.2,0]]}}}})});
  const study=vm.runInNewContext(fs.readFileSync('src/app/static-study.js','utf8')+';staticStudy',{fetch,screenerData:{metadata}});
  for(const bad of [{rules:{}},{horizon:70},{regime:'up'},{symbols:['REAL']},{symbols:[]}]){
    await assert.rejects(study({...req,...bad}),/Unsupported/);
  }
  assert.equal(loads,0);
  await assert.rejects(study(req),/unavailable/);
  assert.equal((await study(req)).observations[0].simple,.1);
  await assert.rejects(study({...req,start:'x'}),/dates/);
  await assert.rejects(study({...req,frame:'intraday'}),/Combination/);
  metadata.research='b';
  await assert.rejects(study(req),/Dataset changed/);
  assert.equal(loads,2);
  console.log('RC4 comparison, CRT and static study limits passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
